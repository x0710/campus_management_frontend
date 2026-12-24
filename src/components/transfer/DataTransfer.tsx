import { DownloadOutlined, ImportOutlined } from '@ant-design/icons'
import { Alert, App, Button, Modal, Popconfirm, Progress, Space, Table } from 'antd'
import { useRef, useState } from 'react'
import axios from 'axios'
import { extractErrorReason } from '../../api/common'
import { useRequestSequence } from '../../composables/useRequestSequence'
import { useT } from '../../i18n'
import { useImportPreview } from '../../store/importPreview'
import { useSettingsStore } from '../../store/settings'
import { PageLimitError } from '../../utils/pagination'
import { downloadXlsx } from '../../utils/xlsx'
import { analyze, exportSheet, language, submitRows, template } from '../../utils/transfer/workbook'
import type { AnalysisRow, ExportFields, ImportSpec, Labels } from '../../utils/transfer/workbook'
import type { ExportRows } from '../../utils/transfer/exportRows'

interface Props {
  spec?: ImportSpec
  name?: Labels
  fields?: ExportFields
  rows: ExportRows
  onImported?: () => void
  disabled?: boolean
}

export default function DataTransfer({ spec, name, fields, rows, onImported, disabled }: Props) {
  const tr = language(useSettingsStore(s => s.locale))
  const t = useT()
  const { message } = App.useApp()
  const [exporting, setExporting] = useState(false)
  const requests = useRequestSequence()
  const title = tr(...(name ?? spec?.name ?? ['数据', 'Data']))
  const exportRows = async () => {
    const current = requests.begin()
    setExporting(true)
    try {
      const list = typeof rows === 'function' ? await rows(current) : rows
      if (!current()) return
      if (!list.length) return void message.info(t('common.noData'))
      downloadXlsx(title + '.xlsx', [exportSheet(title, fields ?? spec?.fields ?? {}, list, tr)])
      message.success(tr(`已导出 ${list.length} 条`, `Exported ${list.length} rows`))
    } catch (error) {
      if (current()) message.error(error instanceof PageLimitError
        ? tr(`导出超过 ${error.limit} 条，请缩小筛选范围。`, `Limit: ${error.limit} rows. Narrow your filters.`)
        : extractErrorReason(error, t))
    } finally {
      if (current()) setExporting(false)
    }
  }
  return <>
    {spec && onImported && <ImportButton spec={spec} disabled={disabled || exporting} onImported={onImported} />}
    <Button icon={<DownloadOutlined />} loading={exporting} disabled={disabled}
      onClick={exportRows}>{tr('导出', 'Export')}</Button>
  </>
}

export function ImportButton({ spec, onImported, disabled }: Required<Pick<Props, 'spec' | 'onImported'>> & Pick<Props, 'disabled'>) {
  const tr = language(useSettingsStore(s => s.locale))
  const preview = useImportPreview(s => !!s.preview)
  const [open, setOpen] = useState(false)
  return <>
    <Button icon={<ImportOutlined />} disabled={disabled || preview}
      onClick={() => setOpen(true)}>{tr('批量导入', 'Import')}</Button>
    {open && <ImportDialog spec={spec} close={() => setOpen(false)} refresh={onImported} />}
  </>
}

function ImportDialog({ spec, close, refresh }: { spec: ImportSpec; close: () => void; refresh: () => void }) {
  const tr = language(useSettingsStore(s => s.locale))
  const t = useT()
  const title = tr(...spec.name)
  const file = useRef<HTMLInputElement>(null)
  const requests = useRequestSequence()
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<AnalysisRow[]>([])
  const [fileName, setFileName] = useState('')
  const [done, setDone] = useState(0)
  const locked = useRef(false)
  const issues = rows.filter(row => row.issues.length)
  const completed = rows.length > 0 && done === rows.length
  const read = async (input: File) => {
    const current = requests.begin()
    setRows([])
    setError('')
    setDone(0)
    setFileName(input.name)
    setBusy('reading')
    try {
      if (!/\.xlsx$/i.test(input.name)) throw new Error(tr('请选择 .xlsx 文件', 'Select an .xlsx file'))
      const { readXlsx } = await import('../../utils/xlsxReader')
      const times = Object.values(spec.fields).flatMap((f, i) => f.dateTime ? [i] : [])
      const sheet = await readXlsx(input, title, times)
      if (!current()) return
      const prepared = spec.prepare ? await spec.prepare(current) : spec
      if (current()) setRows(analyze(prepared, sheet.rows, tr))
    } catch (err) {
      if (current()) setError(err instanceof Error ? err.message : t('common.loadFailed'))
    } finally {
      if (current()) setBusy(null)
    }
  }
  const submit = async () => {
    if (locked.current || busy || error || completed || issues.length || !rows.length) return
    locked.current = true
    const current = requests.begin()
    setBusy('saving')
    let count = 0
    try {
      await submitRows(spec, rows, current, n => { count = n; setDone(n) })
    } catch (err) {
      if (!current()) return
      const reason = !axios.isAxiosError(err) && err instanceof Error ? err.message : extractErrorReason(err, t)
      const failed = rows[count]!
      setError(tr(`从第 ${failed.line} 行起未确认成功，请先核对再重试。`, `Verify row ${failed.line} before retrying. `) + reason)
      setRows(rows.map(row => row === failed ? { ...failed, issues: [reason] } : row))
    } finally {
      if (current()) {
        setBusy(null)
        locked.current = false
        if (count) refresh()
      }
    }
  }
  const line = tr('行号', 'Row')
  const problem = tr('问题', 'Issue')
  const saveIssues = () => downloadXlsx(title + '-errors.xlsx', [{
    name: problem, columns: [{ header: line }, { header: problem, width: 90 }],
    rows: issues.flatMap(row => row.issues.map(issue => [row.line, issue])),
  }])
  const saveTemplate = (rest: AnalysisRow[]) => downloadXlsx(title + (rest.length ? '-remaining' : '-template') + '.xlsx',
    template(spec, tr, rest.map(row => row.cells)))
  return <Modal open width={950} title={title + ' · ' + tr('批量导入', 'Import')} onCancel={close}
    closable={!busy} keyboard={!busy} mask={{ closable: false }}
    footer={<Space wrap>
      {!!issues.length && <Button onClick={saveIssues}>{tr('下载错误日志', 'Download errors')}</Button>}
      {error && rows.length > 0 && <Button onClick={() => saveTemplate(rows.slice(done))}>{tr('下载未确认行', 'Download unconfirmed rows')}</Button>}
      <Button disabled={!!busy} onClick={close}>{t('common.close')}</Button>
      {!completed && !error && !issues.length && rows.length > 0 && <Popconfirm
        title={tr(`确认提交 ${rows.length} 条记录？`, `Submit ${rows.length} records?`)}
        description={tr('已成功的记录不会自动回滚。', 'Rows already saved cannot be rolled back automatically.')}
        onConfirm={submit} disabled={!!busy}>
        <Button type="primary" loading={busy === 'saving'}>{tr('开始导入', 'Start import')}</Button>
      </Popconfirm>}
    </Space>}>
    <Space orientation="vertical" style={{ width: '100%' }} size={12}>
      <Alert type="info" showIcon title={tr('下载样表，从第 5 行填写。上传后先校验，确认后才提交。', 'Fill the template from row 5. Upload to validate, then confirm to submit.')} />
      {spec.warning && <Alert type="warning" showIcon title={tr(...spec.warning)} />}
      <Space wrap>
        <Button onClick={() => saveTemplate([])} icon={<DownloadOutlined />}>{tr('下载样表', 'Template')}</Button>
        <input hidden ref={file} type="file" accept=".xlsx" onChange={event => {
          const input = event.target.files?.[0]
          event.target.value = ''
          if (input) void read(input)
        }} />
        <Button disabled={!!busy} loading={busy === 'reading'} onClick={() => file.current?.click()}
          icon={<ImportOutlined />}>{tr('导入表格并分析', 'Upload and analyze')}</Button>
        <span style={{ overflowWrap: 'anywhere' }}>{fileName}</span>
      </Space>
      {error && <Alert type="error" showIcon title={error} />}
      {rows.length > 0 && <>
        <strong>{tr(`共 ${rows.length} 行，异常 ${issues.length} 行，已提交 ${done} 行`, `${rows.length} rows, ${issues.length} with errors, ${done} saved`)}</strong>
        {(busy === 'saving' || done > 0) && <Progress percent={Math.floor(done / rows.length * 100)} status={error ? 'exception' : undefined} />}
        <Table<AnalysisRow> rowKey="line" size="small" dataSource={rows} pagination={{ pageSize: 10, showSizeChanger: false }}
          scroll={{ x: 330 + Object.keys(spec.fields).length * 160, y: 320 }}
          columns={[
            { title: line, dataIndex: 'line', width: 72, fixed: 'left' },
            { title: tr('校验与提交状态', 'Status'), width: 250, render: (_, row) =>
              row.issues.length ? <span style={{ color: 'var(--ant-color-error, #cf3434)' }}>{row.issues.join(' / ')}</span>
                : row.line <= (rows[done - 1]?.line ?? 0) ? tr('已提交', 'Saved') : tr('校验通过', 'Validated') },
            ...Object.values(spec.fields).map((f, i) => ({ title: tr(...f.label), key: i, width: 160,
              render: (_: unknown, row: AnalysisRow) => <span style={{ overflowWrap: 'anywhere' }}>{row.cells[i]}</span> })),
          ]} />
      </>}
    </Space>
  </Modal>
}
