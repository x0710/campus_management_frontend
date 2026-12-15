/**
 * 资料端「学生档案批量导入」独立页面（参考党建批量添加新成员页面）。
 *
 * 流程：
 * 1. 页面内查看「填写说明」表；
 * 2. 下载 Excel 模板（含各数据表、填写说明、组织 / 班级职务隐藏来源表、两行示例与下拉选项）；
 * 3. 上传填写好的 .xlsx，按工作表解析并做本地校验，问题逐条列出、可导出日志；
 * 4. 本地校验通过后先调用预检接口（后端执行全部校验并回滚，不写库），
 *    预检通过后再确认提交（任一项失败整批回滚）；
 * 5. 后端单次最多 500 项操作，超出时自动按顺序分批（每批最多 500 项）发送；
 * 6. 提交成功后学生列表缓存已失效，返回「综合查询」即可看到最新数据。
 *
 * 另提供「批量查档」入口（按学号查已建档学生，双击查看学生档案）。
 */
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  FileSearchOutlined,
  ImportOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Modal,
  Space,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { listAllOrganizations } from '../../api/organizations'
import { listAllPositions } from '../../api/positions'
import { applyStudentBatch, previewStudentBatch } from '../../api/students'
import type { StudentBatchOperation } from '../../api/types/students'
import LookupTableCard from '../../components/LookupTableCard'
import StudentArchiveModal from '../../components/studentArchive/StudentArchiveModal'
import StudentLookupModal from '../../components/studentRecords/StudentLookupModal'
import {
  STUDENT_IMPORT_DATA_START_ROW,
  STUDENT_IMPORT_EXTENSION,
  STUDENT_IMPORT_SHEET_DEFS,
  STUDENT_IMPORT_SHEET_NAMES,
  STUDENT_IMPORT_TEMPLATE_FILE_NAME,
} from '../../config/studentImport'
import { getPortalPath } from '../../config/routes'
import { STUDENT_BATCH_MAX_OPERATIONS } from '../../config/studentRecords'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { downloadTextFile } from '../../utils/download'
import {
  buildImportSourceKeyPrefix,
  parseStudentImportSheets,
  type StudentImportIssue,
  type StudentImportResult,
} from '../../utils/studentImport'
import { buildStudentImportTemplateSheets } from '../../utils/studentImportTemplate'
import { downloadXlsx } from '../../utils/xlsx'
import { readXlsxSheets } from '../../utils/xlsxReader'

/** 一次导入分析的结果（含文件名，便于导出日志） */
interface StudentImportAnalysis {
  fileName: string
  result: StudentImportResult
}

/** 填写说明表行：每张数据表的一列一行 */
interface GuideRow {
  key: string
  sheet: string
  sheetDesc: string
  column: string
  required: boolean
  description: string
  sample: string
  searchText: string
}

/** 分批进度 */
interface BatchProgress {
  phase: 'preview' | 'apply'
  current: number
  total: number
}

/**
 * 把操作数组按后端单次上限分片。
 * @param operations 全部操作（必填）
 * @returns StudentBatchOperation[][] 每片最多 STUDENT_BATCH_MAX_OPERATIONS 项
 */
function chunkOperations(
  operations: StudentBatchOperation[],
): StudentBatchOperation[][] {
  const chunks: StudentBatchOperation[][] = []
  for (let index = 0; index < operations.length; index += STUDENT_BATCH_MAX_OPERATIONS) {
    chunks.push(operations.slice(index, index + STUDENT_BATCH_MAX_OPERATIONS))
  }
  return chunks.length > 0 ? chunks : [[]]
}

/**
 * 资料端学生档案批量导入页。
 * @returns 类型：Element
 */
export default function StudentImportView() {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const fromModuleKey = new URLSearchParams(location.search).get('from') ?? 'archive_m7'

  const [analyzing, setAnalyzing] = useState(false)
  const [downloadingTemplate, setDownloadingTemplate] = useState(false)
  const [analysis, setAnalysis] = useState<StudentImportAnalysis | null>(null)
  const [issueOpen, setIssueOpen] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [applying, setApplying] = useState(false)
  const [previewed, setPreviewed] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [progress, setProgress] = useState<BatchProgress | null>(null)
  const [lookupOpen, setLookupOpen] = useState(false)
  const [archiveNo, setArchiveNo] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewAbortRef = useRef<AbortController | null>(null)
  const applyAbortRef = useRef<AbortController | null>(null)

  const busy = analyzing || downloadingTemplate || previewing || applying
  const analysisValid =
    analysis !== null &&
    analysis.result.issues.length === 0 &&
    analysis.result.operations.length > 0
  const operationCount = analysis?.result.operations.length ?? 0
  const chunkCount = Math.max(1, Math.ceil(operationCount / STUDENT_BATCH_MAX_OPERATIONS))

  useEffect(
    () => () => {
      previewAbortRef.current?.abort()
      applyAbortRef.current?.abort()
    },
    [],
  )

  /** 填写说明表：展开所有数据表的列定义 */
  const guideRows = useMemo<GuideRow[]>(
    () =>
      STUDENT_IMPORT_SHEET_DEFS.flatMap((def) =>
        def.columns.map((column, index) => {
          const sheet = t(def.labelKey)
          const columnLabel = t(column.labelKey)
          const description = t(column.descKey)
          return {
            key: `${def.key}:${column.key}:${index}`,
            sheet,
            sheetDesc: t(def.descKey),
            column: columnLabel,
            required: column.required,
            description,
            sample: column.sampleA,
            searchText: `${sheet} ${columnLabel} ${description}`.toLowerCase(),
          }
        }),
      ),
    [t],
  )

  /**
   * 加载模板 / 解析所需的组织与岗位引用数据（走会话缓存，不重复请求）。
   * @returns Promise<[OrganizationInfo[], PositionDetail[]]> 组织与岗位列表
   */
  const loadReferenceData = async () => {
    const [organizations, positions] = await Promise.all([
      listAllOrganizations(),
      listAllPositions(),
    ])
    return { organizations, positions }
  }

  /** 下载模板：组织 / 班级职务以隐藏工作表形式写入，并生成对应下拉选项 */
  const downloadTemplate = async () => {
    if (busy) return
    setDownloadingTemplate(true)
    try {
      const { organizations, positions } = await loadReferenceData()
      downloadXlsx(
        STUDENT_IMPORT_TEMPLATE_FILE_NAME,
        buildStudentImportTemplateSheets(t, organizations, positions),
      )
      message.success(t('studentImport.downloadDone'))
    } catch (err) {
      reportError(err)
    } finally {
      setDownloadingTemplate(false)
    }
  }

  /** 点击「导入表格并分析」：打开文件选择框 */
  const pickFile = () => {
    if (busy) return
    fileInputRef.current?.click()
  }

  /**
   * 选择文件后：读取全部数据工作表 → 解析并本地校验 → 有问题弹窗、无问题展示可预检状态。
   * @param event 文件框变更事件（必填）
   */
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith(STUDENT_IMPORT_EXTENSION)) {
      message.error(t('studentImport.analyzeOnlyXlsx'))
      return
    }
    setAnalyzing(true)
    setAnalysis(null)
    setPreviewed(false)
    try {
      const { sheets } = await readXlsxSheets(file, Object.values(STUDENT_IMPORT_SHEET_NAMES))
      let references: Awaited<ReturnType<typeof loadReferenceData>>
      try {
        references = await loadReferenceData()
      } catch (err) {
        reportError(err)
        return
      }
      const result = parseStudentImportSheets(sheets, t, {
        organizations: references.organizations,
        positions: references.positions,
        sourceKeyPrefix: buildImportSourceKeyPrefix(file.name, file.size, file.lastModified),
      })
      if (result.totalRows === 0 && result.issues.length === 0) {
        message.warning(
          t('studentImport.analyzeEmpty', { row: STUDENT_IMPORT_DATA_START_ROW }),
        )
        return
      }
      setAnalysis({ fileName: file.name, result })
      if (result.issues.length > 0) {
        setIssueOpen(true)
      } else if (result.operations.length === 0) {
        message.warning(t('studentImport.noOperations'))
      } else {
        message.success(
          t('studentImport.analyzePassed', {
            rows: result.totalRows,
            operations: result.operations.length,
          }),
        )
      }
    } catch (err) {
      message.error(
        t('studentImport.analyzeReadFailed', {
          reason: err instanceof Error ? err.message : String(err),
        }),
      )
    } finally {
      setAnalyzing(false)
    }
  }

  /**
   * 格式化单条校验问题：带工作表与行号（文件级问题只展示文案）。
   * @param issue 类型：StudentImportIssue；默认值：无；是否必填：必填
   * @returns 类型：string
   */
  const formatIssue = (issue: StudentImportIssue): string =>
    issue.row > 0
      ? t('studentImport.issue.line', {
          sheet: issue.sheet,
          row: issue.row,
          message: issue.message,
        })
      : issue.message

  /** 导出问题日志（纯文本，逐条列出弹窗里的问题） */
  const exportIssueLog = () => {
    if (!analysis) return
    const now = new Date()
    const pad = (value: number) => String(value).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
    const lines = [
      t('studentImport.logTitle'),
      t('studentImport.logFile', { name: analysis.fileName }),
      t('studentImport.logTime', { time: now.toLocaleString() }),
      t('studentImport.logCount', { n: analysis.result.issues.length }),
      '',
      ...analysis.result.issues.map((issue) => formatIssue(issue)),
    ]
    downloadTextFile(`student-import-issues-${stamp}.txt`, lines.join('\r\n'))
  }

  /** 预检：按每批最多 500 项依次调用后端预检接口（每批执行全部校验后回滚，不写入数据） */
  const runPreview = async () => {
    if (!analysis || !analysisValid) return
    previewAbortRef.current?.abort()
    const controller = new AbortController()
    previewAbortRef.current = controller
    setPreviewing(true)
    setPreviewed(false)
    const chunks = chunkOperations(analysis.result.operations)
    try {
      for (let index = 0; index < chunks.length; index += 1) {
        setProgress({ phase: 'preview', current: index + 1, total: chunks.length })
        await previewStudentBatch({ operations: chunks[index] }, controller.signal)
        if (controller.signal.aborted) return
      }
      setPreviewed(true)
      message.success(
        t('studentImport.previewSuccess', { n: analysis.result.operations.length }),
      )
    } catch (err) {
      if (!controller.signal.aborted) reportError(err)
    } finally {
      setPreviewing(false)
      setProgress(null)
    }
  }

  /**
   * 提交：仅在预检通过后调用；按每批最多 500 项顺序提交。
   * 某批失败时停止后续批次，并提示已提交的批次数（跨请求无法整批回滚）。
   */
  const runApply = async () => {
    if (!analysis || !previewed) return
    applyAbortRef.current?.abort()
    const controller = new AbortController()
    applyAbortRef.current = controller
    setApplying(true)
    const chunks = chunkOperations(analysis.result.operations)
    let done = 0
    try {
      for (let index = 0; index < chunks.length; index += 1) {
        setProgress({ phase: 'apply', current: index + 1, total: chunks.length })
        await applyStudentBatch({ operations: chunks[index] }, controller.signal)
        if (controller.signal.aborted) return
        done += 1
      }
      message.success(
        t('studentImport.applySuccess', { n: analysis.result.operations.length }),
      )
      setConfirmOpen(false)
      setAnalysis(null)
      setPreviewed(false)
    } catch (err) {
      if (controller.signal.aborted) {
        message.warning(t('studentImport.applyAborted'))
        setConfirmOpen(false)
        setPreviewed(false)
      } else {
        reportError(err)
        if (done > 0) {
          message.warning(t('studentImport.applyPartial', { done, failed: done + 1 }))
        }
        setPreviewed(false)
      }
    } finally {
      setApplying(false)
      setProgress(null)
    }
  }

  const guideColumns = useMemo<ColumnsType<GuideRow>>(
    () => [
      {
        title: t('studentImport.colSheet'),
        dataIndex: 'sheet',
        key: 'sheet',
        width: 170,
        render: (sheet: string, row: GuideRow) => (
          <Tooltip title={row.sheetDesc}>
            <Tag color="blue">{sheet}</Tag>
          </Tooltip>
        ),
      },
      {
        title: t('studentImport.colColumn'),
        dataIndex: 'column',
        key: 'column',
        width: 150,
      },
      {
        title: t('studentImport.colRequired'),
        dataIndex: 'required',
        key: 'required',
        width: 90,
        render: (required: boolean) =>
          required ? (
            <Tag color="red">{t('studentImport.requiredTag')}</Tag>
          ) : (
            <span className="cell-sub">—</span>
          ),
      },
      {
        title: t('studentImport.colDesc'),
        dataIndex: 'description',
        key: 'description',
        render: (description: string) => (
          <Tooltip title={description}>
            <span className="bulk-desc-cell">{description}</span>
          </Tooltip>
        ),
      },
      {
        title: t('studentImport.colSample'),
        dataIndex: 'sample',
        key: 'sample',
        width: 180,
        render: (sample: string) => <span className="bulk-sample-value">{sample}</span>,
      },
    ],
    [t],
  )

  const filterGuide = (row: GuideRow, keyword: string) =>
    row.searchText.includes(keyword.toLowerCase())

  const ruleBar = (
    <ul className="bulk-rule-bar">
      <li>
        <InfoCircleOutlined className="bulk-rule-icon" />
        {t('studentImport.guide.startRow')}
      </li>
      <li>
        <InfoCircleOutlined className="bulk-rule-icon" />
        {t('studentImport.guide.order')}
      </li>
      <li>
        <InfoCircleOutlined className="bulk-rule-icon" />
        {t('studentImport.guide.preview')}
      </li>
    </ul>
  )

  return (
    <div className="bulk-members-view">
      {/* 页头：标题 + 说明 + 操作（固定不滚动） */}
      <section className="panel-card bulk-hero-card">
        <div className="bulk-hero-main">
          <span className="bulk-hero-icon">
            <FileExcelOutlined />
          </span>
          <div className="bulk-hero-text">
            <h2 className="bulk-hero-title">{t('studentImport.pageTitle')}</h2>
            <p className="bulk-hero-desc">{t('studentImport.pageDesc')}</p>
            {analysis && (
              <p className="bulk-hero-desc">
                {analysis.fileName} ·{' '}
                {t('studentImport.summary', {
                  rows: analysis.result.totalRows,
                  operations: operationCount,
                })}
                {analysis.result.issues.length > 0
                  ? ` · ${t('studentImport.containsIssues', { n: analysis.result.issues.length })}`
                  : ''}
              </p>
            )}
            {progress && (
              <p className="bulk-hero-desc">
                {t(
                  progress.phase === 'preview'
                    ? 'studentImport.previewProgress'
                    : 'studentImport.applyProgress',
                  { current: progress.current, total: progress.total },
                )}
              </p>
            )}
          </div>
        </div>
        <Space wrap className="bulk-hero-actions">
          <Tooltip title={t('studentImport.backHint')}>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(`${getPortalPath(portalKey)}/${fromModuleKey}`)}
            >
              {t('studentImport.back')}
            </Button>
          </Tooltip>
          <Tooltip title={t('studentRecords.batchLookupTitle')}>
            <Button icon={<FileSearchOutlined />} onClick={() => setLookupOpen(true)}>
              {t('studentRecords.batchLookup')}
            </Button>
          </Tooltip>
          <Tooltip title={t('studentImport.downloadHint')}>
            <Button
              icon={<DownloadOutlined />}
              loading={downloadingTemplate}
              disabled={analyzing || previewing || applying}
              onClick={() => void downloadTemplate()}
            >
              {t('studentImport.downloadTemplate')}
            </Button>
          </Tooltip>
          <Tooltip
            title={t('studentImport.analyzeHint', { row: STUDENT_IMPORT_DATA_START_ROW })}
          >
            <Button
              icon={<FileExcelOutlined />}
              loading={analyzing}
              disabled={downloadingTemplate || previewing || applying}
              onClick={pickFile}
            >
              {t('studentImport.analyze')}
            </Button>
          </Tooltip>
          <Tooltip title={t('studentImport.previewHint')}>
            <Button
              icon={<CheckCircleOutlined />}
              loading={previewing}
              disabled={!analysisValid || busy}
              onClick={() => void runPreview()}
            >
              {t('studentImport.startPreview')}
            </Button>
          </Tooltip>
          <Tooltip title={t('studentImport.startImportHint')}>
            <Button
              type="primary"
              danger
              icon={<ImportOutlined />}
              disabled={!previewed || busy}
              onClick={() => setConfirmOpen(true)}
            >
              {t('studentImport.startImport')}
            </Button>
          </Tooltip>
        </Space>
      </section>

      <LookupTableCard<GuideRow>
        className="bulk-lookup-main"
        title={t('studentImport.tabGuide')}
        columns={guideColumns}
        rows={guideRows}
        rowKey={(row) => row.key}
        searchPlaceholder={t('common.search')}
        filter={filterGuide}
        banner={ruleBar}
      />

      {/* 隐藏的文件选择框：只接受 .xlsx */}
      <input
        ref={fileInputRef}
        type="file"
        accept={STUDENT_IMPORT_EXTENSION}
        hidden
        onChange={(event) => void handleFileChange(event)}
      />

      {/* 校验问题弹窗：逐条列出问题，可导出日志 */}
      <Modal
        open={issueOpen}
        title={t('studentImport.issueTitle', {
          n: analysis?.result.issues.length ?? 0,
        })}
        width={760}
        onCancel={() => setIssueOpen(false)}
        footer={[
          <Button key="export" icon={<DownloadOutlined />} onClick={exportIssueLog}>
            {t('studentImport.exportLog')}
          </Button>,
          <Button key="close" type="primary" onClick={() => setIssueOpen(false)}>
            {t('common.close')}
          </Button>,
        ]}
      >
        <p className="bulk-issue-summary">
          {t('studentImport.issueSummary', {
            file: analysis?.fileName ?? '',
            rows: analysis?.result.totalRows ?? 0,
            issues: analysis?.result.issues.length ?? 0,
          })}
        </p>
        <div className="bulk-issue-list">
          {analysis?.result.issues.map((issue, index) => (
            <div className="bulk-issue-item" key={`${issue.sheet}-${issue.row}-${index}`}>
              {formatIssue(issue)}
            </div>
          ))}
        </div>
      </Modal>

      {/* 确认提交：预检通过后才会打开 */}
      <Modal
        open={confirmOpen}
        title={t('studentImport.importTitle')}
        width={560}
        mask={{ closable: !applying }}
        closable={!applying}
        onCancel={() => {
          if (!applying) setConfirmOpen(false)
        }}
        footer={
          applying
            ? [
                <Button key="cancel" onClick={() => applyAbortRef.current?.abort()}>
                  {t('common.cancel')}
                </Button>,
              ]
            : [
                <Button key="cancel" onClick={() => setConfirmOpen(false)}>
                  {t('common.cancel')}
                </Button>,
                <Button
                  key="ok"
                  type="primary"
                  danger
                  loading={applying}
                  onClick={() => void runApply()}
                >
                  {t('studentImport.importConfirm')}
                </Button>,
              ]
        }
      >
        <Alert
          type="warning"
          showIcon
          title={t('studentImport.importConfirmTitle', { n: operationCount })}
          description={t('studentImport.importConfirmDesc')}
          style={{ marginBottom: 12 }}
        />
        {chunkCount > 1 && (
          <Alert
            type="info"
            showIcon
            title={t('studentImport.importChunksNote', {
              n: chunkCount,
              max: STUDENT_BATCH_MAX_OPERATIONS,
            })}
            style={{ marginBottom: 12 }}
          />
        )}
        <p>{t('studentImport.importNote')}</p>
      </Modal>

      {lookupOpen && (
        <StudentLookupModal
          onClose={() => setLookupOpen(false)}
          onOpenStudent={(studentNo) => {
            setLookupOpen(false)
            setArchiveNo(studentNo)
          }}
        />
      )}
      <StudentArchiveModal studentNo={archiveNo} onClose={() => setArchiveNo(null)} />
    </div>
  )
}
