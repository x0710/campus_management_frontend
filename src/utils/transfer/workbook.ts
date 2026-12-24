import { BULK_DATA_START_ROW } from '../../config/bulkMembers'
import type { Locale } from '../../types/locale'
import { xlsxColumnName, type XlsxSheet } from '../xlsx'
import type { XlsxCellValue } from '../xlsxReader'

export type Labels = [string, string]
export type Text = (zh: string, en: string) => string
export const language = (locale: Locale): Text => (zh, en) => locale === 'zh' ? zh : en
export interface Field<T = unknown> {
  label: Labels
  parse: (value: string, tr: Text) => T
  optional?: boolean
  choices?: readonly string[]
  hint?: string
  dateTime?: boolean
  format?: (value: unknown) => string
}
export type Fields = Record<string, Field>
export interface ImportSpec {
  name: Labels
  fields: Fields
  unique?: string[]
  check?: (values: Record<string, unknown>, tr: Text) => void
  submit: (values: Record<string, unknown>) => Promise<unknown>
  batch?: { size: number; save: (rows: Record<string, unknown>[]) => Promise<unknown> }
  prepare?: (current: () => boolean) => Promise<ImportSpec>
  warning?: Labels
}
type Parsed<F extends Fields> = { [K in keyof F]: ReturnType<F[K]['parse']> }
export function defineImport<F extends Fields>(name: Labels, fields: F,
  submit: (values: Parsed<F>) => Promise<unknown>,
  options: {
    batch?: { size: number; save: (rows: Parsed<F>[]) => Promise<unknown> }
    unique?: (keyof F & string)[]
    check?: (values: Parsed<F>, tr: Text) => void
    warning?: Labels
  } = {},
): ImportSpec {
  const { batch } = options
  return { name, fields, unique: options.unique, warning: options.warning,
    submit: row => submit(row as Parsed<F>),
    batch: batch && { size: batch.size, save: rows => batch.save(rows as Parsed<F>[]) },
    check: (row, tr) => options.check?.(row as Parsed<F>, tr) }
}

export interface AnalysisRow {
  line: number
  cells: string[]
  values: Record<string, unknown>
  issues: string[]
}
export function template(spec: ImportSpec, tr: Text, rows: string[][] = []): XlsxSheet[] {
  const fields = Object.values(spec.fields)
  const headers = fields.map(f => tr(...f.label))
  const rules = fields.map(f => f.choices?.join(' / ') ?? f.hint ?? '')
  const required = fields.map(f => f.optional ? tr('选填', 'Optional') : tr('必填', 'Required'))
  return [{
    name: tr(...spec.name),
    columns: headers.map((header, i) => ({ header, width: 26, headerStyle: fields[i]?.optional ? undefined : 'danger' })),
    rows: [required, rules, [tr('从第 5 行开始填写 ↓', 'Start at row 5 ↓'), tr(...spec.name)], ...rows],
    dataValidations: fields.flatMap((field, i) => {
      const col = xlsxColumnName(i)
      return field.choices ? [{ sqref: `${col}${BULK_DATA_START_ROW}:${col}1048576`, values: [...field.choices] }] : []
    }),
  }, {
    name: tr('填写说明', 'Instructions'),
    columns: [tr('字段', 'Field'), tr('必填性', 'Required'), tr('填写格式及选项', 'Format and choices')].map((header, i) => ({ header, width: i === 2 ? 78 : 26 })),
    rows: headers.map((header, i) => [header, required[i], rules[i] || tr('文本', 'Text')]),
  }]
}

export function analyze(spec: ImportSpec, rows: XlsxCellValue[][], tr: Text): AnalysisRow[] {
  const fields = Object.entries(spec.fields)
  const matches = (locale: Locale) => {
    const sheet = template(spec, language(locale))[0]!
    const expected = [sheet.columns.map(c => c.header), ...sheet.rows]
    return expected.every((line, i) => line.every((cell, j) => String(rows[i]?.[j] ?? '').trim() === String(cell ?? ''))
      && !rows[i]?.slice(line.length).some(cell => String(cell ?? '').trim()))
  }
  if (!matches('zh') && !matches('en')) {
    throw new Error(tr('表头或说明行不匹配，请下载本模块样表，从第 5 行填写。', 'Use this module’s template and start at row 5.'))
  }
  const seen = new Map<string, number>()
  const result: AnalysisRow[] = []
  rows.forEach((row, index) => {
    if (index < BULK_DATA_START_ROW - 1 || !row.some(v => String(v ?? '').trim())) return
    const line = index + 1
    const issues: string[] = []
    const values: Record<string, unknown> = {}
    const cells = fields.map(([key, f], i) => {
      const value = String(row[i] ?? '').trim()
      try {
        if (!value && !f.optional) throw new Error(tr('不能为空', 'Required'))
        if (typeof row[i] === 'number' && Math.abs(Number(row[i])) >= 1e15) throw new Error(tr('长编号须用文本格式', 'Use text for long IDs'))
        if (value.length > 32767) throw new Error(tr('超出 Excel 单元格长度', 'Exceeds Excel cell limit'))
        values[key] = f.parse(value, tr)
      } catch (e) {
        issues.push(tr(...f.label) + ' · ' + (e instanceof Error ? e.message : String(e)))
      }
      return value
    })
    if (row.slice(fields.length).some(v => String(v ?? '').trim())) issues.push(tr('存在样表之外的列', 'Unexpected columns'))
    if (!issues.length) {
      try { spec.check?.(values, tr) } catch (e) { issues.push(e instanceof Error ? e.message : String(e)) }
      const keys = spec.unique?.every(k => values[k] != null && values[k] !== '') ? spec.unique : Object.keys(values)
      const identity = JSON.stringify(keys.map(k => values[k]))
      const first = seen.get(identity)
      if (first) issues.push(tr(`与第 ${first} 行重复`, `Duplicate of row ${first}`))
      else seen.set(identity, line)
    }
    result.push({ line, cells, values, issues })
  })
  if (!result.length) throw new Error(tr('第 5 行起没有数据', 'No data from row 5 onwards'))
  return result
}

export type ExportFields = Record<string, string | Labels | Field>
export function exportSheet(name: string, fields: ExportFields, rows: readonly object[], tr: Text): XlsxSheet {
  const entries = Object.entries(fields)
  return {
    name,
    columns: entries.map(([key, f]) => ({
      header: typeof f === 'string' ? tr(f, key) : tr(...(Array.isArray(f) ? f : f.label)), width: 24,
    })),
    rows: rows.map(row => entries.map(([key, f]) => {
      const value = Reflect.get(row, key)
      if (value == null) return ''
      if (typeof f === 'object' && !Array.isArray(f) && f.format) return f.format(value)
      if (typeof value === 'number' && Math.abs(value) < 1e15 && !/(^|_)(id|uid|no)$/.test(key)) return value
      return String(value)
    })),
  }
}

/** 复用业务接口，按确认成功的批次记录进度。失败后停止，避免重交已成功行。 */
export async function submitRows(spec: ImportSpec, rows: AnalysisRow[], current: () => boolean, progress: (completed: number) => void) {
  if (!rows.length || rows.some(row => row.issues.length)) throw new Error('Invalid import')
  const size = spec.batch?.size ?? 1
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('Invalid batch size')
  for (let index = 0; index < rows.length; index += size) {
    if (!current()) return
    if (spec.batch) await spec.batch.save(rows.slice(index, index + size).map(row => row.values))
    else await spec.submit(rows[index]!.values)
    if (!current()) return
    progress(Math.min(index + size, rows.length))
  }
}

/** 限定组织树的页面沿用同一份可见范围，整表在确认前校验。 */
export function inScope(spec: ImportSpec, key: string, ids: Set<number>) {
  return { ...spec, check(row: Record<string, unknown>, tr: Text) {
    spec.check?.(row, tr)
    if (!ids.has(Number(row[key]))) throw new Error(tr('不在当前可选范围内', 'Outside the current scope'))
  } }
}
