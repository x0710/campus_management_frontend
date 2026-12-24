import type { Field, Labels } from './workbook'

export function text(label: Labels, max = 32767): Field<string> {
  return { label, hint: max < 32767 ? `≤ ${max}` : undefined, parse(value, tr) {
    if (value.length > max) throw new Error(tr(`最多 ${max} 个字符`, `Max ${max} characters`))
    return value
  } }
}
export function optional<T>(field: Field<T>): Field<T | undefined> {
  return { ...field, optional: true, parse: (s, tr) => s ? field.parse(s, tr) : undefined }
}
export function integer(label: Labels, min = 1, max = Number.MAX_SAFE_INTEGER): Field<number> {
  return { label, hint: max === Number.MAX_SAFE_INTEGER ? `≥ ${min}` : `${min} – ${max}`, parse(s, tr) {
    if (!/^\d+$/.test(s) || Number(s) < min || Number(s) > max) throw new Error(tr('整数超出范围或格式有误', 'Invalid integer or out of range'))
    return Number(s)
  } }
}
export function decimal(label: Labels, max: number): Field<string> {
  return { label, hint: `0 – ${max}`, parse(s, tr) {
    if (!/^\d+(\.\d+)?$/.test(s) || Number(s) > max) throw new Error(tr('数值超出范围或格式有误', 'Invalid decimal or out of range'))
    return s
  } }
}
export function choice<const T extends string>(label: Labels, choices: readonly T[]): Field<T> {
  return { label, choices, parse(s, tr) {
    const value = choices.find(v => v === s)
    if (!value) throw new Error(tr('请使用下拉选项', 'Use a listed value'))
    return value
  } }
}
export const bool = (label: Labels): Field<boolean> => ({
  label, choices: ['是', '否', 'TRUE', 'FALSE'],
  parse(s, tr) {
    if (['是', 'TRUE', '1'].includes(s.toUpperCase())) return true
    if (['否', 'FALSE', '0'].includes(s.toUpperCase())) return false
    throw new Error(tr('请填写是或否', 'Use TRUE or FALSE'))
  },
})
export function date(label: Labels): Field<string> {
  return { label, hint: 'YYYY-MM-DD', parse(s, tr) {
    const d = new Date(s)
    if (!/^\d{4}-\d\d-\d\d$/.test(s) || !Number.isFinite(+d) || d.toISOString().slice(0, 10) !== s) {
      throw new Error(tr('请输入有效日期 YYYY-MM-DD', 'Use a valid date YYYY-MM-DD'))
    }
    return s
  } }
}
export function timestamp(label: Labels): Field<string> {
  return { label, dateTime: true, hint: 'YYYY-MM-DD HH:mm:ss / ISO 8601', parse(s, tr) {
    date(label).parse(s.slice(0, 10), tr)
    if (!/^\d{4}-\d\d-\d\d[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(s) || !Number.isFinite(Date.parse(s.replace(' ', 'T')))) {
      throw new Error(tr('请输入日期和时间', 'Include date and time'))
    }
    return new Date(s.replace(' ', 'T')).toISOString()
  } }
}
export function unix(label: Labels): Field<number> {
  return { ...timestamp(label), parse: (s, tr) => Math.floor(Date.parse(timestamp(label).parse(s, tr)) / 1000),
    format: v => new Date(Number(v) * 1000).toISOString() }
}
