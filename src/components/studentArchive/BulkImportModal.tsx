/**
 * 通用 xlsx 批量导入弹窗（下载模板 → 填写 → 上传解析 → 逐行提交 → 结果汇总）。
 *
 * 适用于「一张表、若干列、逐行写接口」的批量录入场景；各业务只需传入列定义、
 * 模板说明、行解析与单行提交函数，导入流程、校验展示、进度与失败明细在本组件内统一实现，
 * 避免每个功能各写一份导入弹窗。
 *
 * 约定：
 * - 模板第 1 行为表头，从第 2 行开始填写；模板只写表头，不写示例数据行；
 * - 解析时逐行 trim，整行为空则跳过；行校验由 parseRow 负责；
 * - 只对校验通过的行调用 submitRow，返回 null 表示成功，返回字符串表示该行失败原因；
 * - 单行失败不中断其余行，结束后回调 onImported（由调用方刷新列表）。
 */
import {
  DownloadOutlined,
  FileExcelOutlined,
  ImportOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons'
import { Alert, App as AntdApp, Button, Modal, Space, Table, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { extractErrorReason } from '../../api/common'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useT } from '../../i18n'
import { downloadXlsx, type XlsxSheet } from '../../utils/xlsx'
import { readXlsx, type XlsxCellValue } from '../../utils/xlsxReader'

/** 数据起始行（1 基，第 1 行为表头） */
const BULK_IMPORT_DATA_START_ROW = 2

/** 行内多个校验错误的分隔符 */
const ISSUE_SEPARATOR = '; '

/** 模板列定义 */
export interface BulkImportColumn {
  /** 行数据里的字段名（与 parseRow 写入的 values 对应） */
  key: string
  /** 表头文案（同时用于模板表头） */
  title: string
  /** 预览表列宽（像素，默认沿用表格列宽）
   *  注意：Excel 模板列宽单位是「字符数」，与这里不同，模板宽度用 templateWidth */
  width?: number
  /** 模板里的列宽（Excel 字符宽，默认 16） */
  templateWidth?: number
  /** 是否必填列：模板表头标红，预览表空值显示占位符 */
  required?: boolean
  /** 自定义单元格渲染；不传时直接展示 values[key] */
  render?: (row: BulkImportRow) => ReactNode
}

/** 一行解析结果 */
export interface BulkImportRow {
  /** 表格行 key（用 Excel 行号，保证唯一） */
  key: string
  /** Excel 行号（1 基） */
  rowNo: number
  /** 该行各列文本（已 trim） */
  values: Record<string, string>
  /** 校验问题；为空表示可导入 */
  issues: string[]
}

/** 导入失败明细 */
interface ImportFailure {
  rowNo: number
  reason: string
}

/** 弹窗界面文案（由各业务按自己的 i18n 命名空间传入） */
export interface BulkImportText {
  download: string
  downloadHint: string
  /** 模板下载成功提示 */
  downloaded: string
  choose: string
  chooseHint: (row: number) => string
  selected: (name: string) => string
  rulesTitle: string
  /** 「说明」工作表两列表头：填写项 / 填写要求 */
  guideField: string
  guideDesc: string
  start: string
  importing: (done: number, total: number) => string
  close: string
  finish: string
  failureTitle: string
  colNo: string
  colStatus: string
  colReason: string
  valid: string
  summary: (stats: { rows: number; valid: number; invalid: number }) => string
  done: (stats: { success: number; failed: number }) => string
}

/** BulkImportModal 属性 */
export interface BulkImportModalProps {
  open: boolean
  /** 弹窗标题 */
  title: string
  /** 下载的模板文件名（带 .xlsx） */
  templateFileName: string
  /** 数据工作表名（上传时优先读取该表） */
  sheetName: string
  /** 「说明」工作表名 */
  guideSheetName: string
  /** 模板列定义 */
  columns: BulkImportColumn[]
  /** 「说明」工作表内容：[填写项, 填写要求] */
  guideRows: Array<[string, string]>
  /** 弹窗内规则列表（每项一行） */
  rules: string[]
  text: BulkImportText
  /** 解析单元格为一行数据（负责 trim 与行校验） */
  parseRow: (cells: string[], rowNo: number) => BulkImportRow
  /** 提交单行：返回 null 表示成功，返回字符串表示失败原因 */
  submitRow: (row: BulkImportRow) => Promise<string | null>
  onClose: () => void
  onImported: () => void
}

/** 单元格转字符串并 trim */
function cellText(value: XlsxCellValue | undefined): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 生成模板工作表：数据表只写表头，另附「说明」表。
 * @param props 类型：{ templateFileName 由调用方使用；本函数仅用 sheetName/guideSheetName/columns/guideRows/guideField/guideDesc/guideRowLabel }
 * @returns 类型：XlsxSheet[]
 */
function buildTemplateSheets(
  sheetName: string,
  guideSheetName: string,
  columns: BulkImportColumn[],
  guideRows: Array<[string, string]>,
  guideField: string,
  guideDesc: string,
): XlsxSheet[] {
  return [
    {
      name: sheetName,
      columns: columns.map((column) => ({
        header: column.title,
        width: column.templateWidth ?? 16,
        ...(column.required ? { headerStyle: 'danger' as const } : {}),
      })),
      // 不放示例数据行，避免用户未清空直接导入
      rows: [],
    },
    {
      name: guideSheetName,
      columns: [
        { header: guideField, width: 16 },
        { header: guideDesc, width: 66 },
      ],
      rows: guideRows.map(([field, desc]) => [field, desc]),
    },
  ]
}

/**
 * 通用批量导入弹窗。
 * @param props 类型：BulkImportModalProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function BulkImportModal({
  open,
  title,
  templateFileName,
  sheetName,
  guideSheetName,
  columns,
  guideRows,
  rules,
  text,
  parseRow,
  submitRow,
  onClose,
  onImported,
}: BulkImportModalProps) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [fileName, setFileName] = useState('')
  const [parsing, setParsing] = useState(false)
  const [rows, setRows] = useState<BulkImportRow[]>([])
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult] = useState<{ success: number; failures: ImportFailure[] } | null>(null)
  const importedRef = useRef(false)

  const validRows = useMemo(() => rows.filter((row) => row.issues.length === 0), [rows])
  const invalidCount = rows.length - validRows.length
  const busy = parsing || importing

  const tableColumns = useMemo<ColumnsType<BulkImportRow>>(
    () => [
      { title: text.colNo, key: 'rowNo', width: 70, render: (_, row) => row.rowNo },
      ...columns.map<ColumnsType<BulkImportRow>[number]>((column) => ({
        title: column.title,
        key: column.key,
        width: column.width,
        render: (_, row) =>
          column.render ? (
            column.render(row)
          ) : row.values[column.key] ? (
            row.values[column.key]
          ) : (
            <span className="cell-sub">—</span>
          ),
      })),
      {
        title: text.colStatus,
        key: 'status',
        width: 220,
        render: (_, row) =>
          row.issues.length === 0 ? (
            <span className="cell-sub">{text.valid}</span>
          ) : (
            <Typography.Text type="danger">{row.issues.join(ISSUE_SEPARATOR)}</Typography.Text>
          ),
      },
    ],
    [columns, text],
  )

  const failureColumns = useMemo<ColumnsType<ImportFailure>>(
    () => [
      { title: text.colNo, dataIndex: 'rowNo', key: 'rowNo', width: 80 },
      { title: text.colReason, dataIndex: 'reason', key: 'reason' },
    ],
    [text],
  )

  /**
   * 下载空白模板（含说明表）。
   * @returns 无返回值（void）
   */
  const downloadTemplate = () => {
    downloadXlsx(
      templateFileName,
      buildTemplateSheets(sheetName, guideSheetName, columns, guideRows, text.guideField, text.guideDesc),
    )
    message.success(text.downloaded)
  }

  /**
   * 打开系统文件选择框。
   * @returns 无返回值（void）
   */
  const pickFile = () => fileInputRef.current?.click()

  /**
   * 解析所选 xlsx：从第 2 行开始逐行 trim，空行跳过，其余交给 parseRow 校验。
   * @param event 类型：ChangeEvent<HTMLInputElement>；默认值：无；是否必填：必填
   * @returns 类型：Promise<void>
   */
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // 允许重复选择同一个文件
    event.target.value = ''
    if (!file) return
    setParsing(true)
    setResult(null)
    try {
      const { rows: data } = await readXlsx(file, sheetName)
      const parsed: BulkImportRow[] = []
      for (let index = BULK_IMPORT_DATA_START_ROW - 1; index < data.length; index += 1) {
        const cells = (data[index] ?? []).map(cellText)
        if (cells.every((value) => !value)) continue
        parsed.push(parseRow(cells, index + 1))
      }
      setFileName(file.name)
      setRows(parsed)
    } catch (err) {
      reportError(err)
    } finally {
      setParsing(false)
    }
  }

  /**
   * 串行提交所有校验通过的行，单行失败不中断。
   * @returns 类型：Promise<void>
   */
  const handleImport = async () => {
    if (validRows.length === 0) return
    setImporting(true)
    setResult(null)
    setProgress({ done: 0, total: validRows.length })
    let success = 0
    const failures: ImportFailure[] = []
    for (let index = 0; index < validRows.length; index += 1) {
      const row = validRows[index]
      try {
        const reason = await submitRow(row)
        if (reason) {
          failures.push({ rowNo: row.rowNo, reason })
        } else {
          success += 1
        }
      } catch (err) {
        failures.push({ rowNo: row.rowNo, reason: extractErrorReason(err, t) })
      }
      setProgress({ done: index + 1, total: validRows.length })
    }
    importedRef.current = true
    setImporting(false)
    setResult({ success, failures })
  }

  /**
   * 关闭弹窗；若已执行过导入则通知调用方刷新列表。
   * @returns 无返回值（void）
   */
  const handleClose = () => {
    if (importing) return
    const imported = importedRef.current
    importedRef.current = false
    setRows([])
    setFileName('')
    setResult(null)
    setProgress({ done: 0, total: 0 })
    if (imported) onImported()
    onClose()
  }

  const footer = result ? (
    <Button type="primary" onClick={handleClose}>
      {text.finish}
    </Button>
  ) : (
    <Space>
      <Button onClick={handleClose} disabled={importing}>
        {text.close}
      </Button>
      <Button
        type="primary"
        icon={<ImportOutlined />}
        loading={importing}
        disabled={validRows.length === 0 || parsing}
        onClick={handleImport}
      >
        {importing ? text.importing(progress.done, progress.total) : text.start}
      </Button>
    </Space>
  )

  return (
    <Modal
      open={open}
      title={title}
      width={920}
      mask={{ closable: !importing }}
      closable={!importing}
      onCancel={handleClose}
      footer={footer}
      destroyOnHidden
    >
      <Space wrap style={{ marginBottom: 12 }}>
        <Tooltip title={text.downloadHint}>
          <Button icon={<DownloadOutlined />} disabled={busy} onClick={downloadTemplate}>
            {text.download}
          </Button>
        </Tooltip>
        <Tooltip title={text.chooseHint(BULK_IMPORT_DATA_START_ROW)}>
          <Button icon={<FileExcelOutlined />} loading={parsing} disabled={busy} onClick={pickFile}>
            {text.choose}
          </Button>
        </Tooltip>
        {fileName && <Typography.Text type="secondary">{text.selected(fileName)}</Typography.Text>}
      </Space>

      {/* 隐藏的文件选择框：只接受 .xlsx */}
      <input ref={fileInputRef} type="file" accept=".xlsx" hidden onChange={handleFileChange} />

      {rows.length === 0 ? (
        <Alert
          type="info"
          showIcon
          style={{ marginTop: 12 }}
          title={text.rulesTitle}
          description={
            <ul className="bulk-rule-bar">
              {rules.map((rule) => (
                <li key={rule}>
                  <InfoCircleOutlined className="bulk-rule-icon" />
                  {rule}
                </li>
              ))}
            </ul>
          }
        />
      ) : (
        <>
          <p className="bulk-issue-summary">
            {text.summary({ rows: rows.length, valid: validRows.length, invalid: invalidCount })}
          </p>
          {result && (
            <Alert
              type={result.failures.length === 0 ? 'success' : 'warning'}
              showIcon
              style={{ marginBottom: 12 }}
              title={text.done({ success: result.success, failed: result.failures.length })}
            />
          )}
          <Table<BulkImportRow>
            rowKey="key"
            size="small"
            columns={tableColumns}
            dataSource={rows}
            pagination={false}
            scroll={{ y: 280, x: 'max-content' }}
            locale={{ emptyText: t('common.noData') }}
          />
          {result && result.failures.length > 0 && (
            <>
              <p className="bulk-issue-summary">{text.failureTitle}</p>
              <Table<ImportFailure>
                rowKey="rowNo"
                size="small"
                columns={failureColumns}
                dataSource={result.failures}
                pagination={false}
                scroll={{ y: 180 }}
                locale={{ emptyText: t('common.noData') }}
              />
            </>
          )}
        </>
      )}
    </Modal>
  )
}
