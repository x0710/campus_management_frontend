/**
 * 教学班管理常量集中定义（代码要求 7：常量统一放 config/，便于复用）。
 * 包含：分页大小、教学班状态配色与状态归一化、学期/教学周/星期/容量/分钟取值范围、
 * Unix 秒时间戳的展示格式与格式化工具、ICS 导出文件信息。
 * 文案仍走 i18n（teachingOffering.*），本文件只负责无语言相关的取值与配色。
 */
import dayjs from 'dayjs'

/** 教学班列表每页行数（代码要求 12：表格每页最多 100 行） */
export const TEACHING_OFFERING_PAGE_SIZE = 100

/** 作业列表 / 提交名单每页行数（代码要求 12：表格每页最多 100 行） */
export const TEACHING_ASSIGNMENT_PAGE_SIZE = 100

/** 教学班状态归一化后的三个取值（后端可能返回中文或英文，见 normalizeOfferingStatus） */
export type OfferingStatusKey = 'draft' | 'published' | 'closed'

/** 教学班状态 → 归一化取值（同时兼容后端中文与英文序列化） */
const OFFERING_STATUS_ALIASES: Record<string, OfferingStatusKey> = {
  draft: 'draft',
  published: 'published',
  closed: 'closed',
  '草稿': 'draft',
  '已发布': 'published',
  '已关闭': 'closed',
}

/** 教学班状态 → Tag 配色（夜间模式下 antd Tag 自动适配） */
export const OFFERING_STATUS_COLOR: Record<OfferingStatusKey, string> = {
  draft: 'default',
  published: 'green',
  closed: 'red',
}

/** 教学班状态 → i18n 文案 key */
export const OFFERING_STATUS_I18N_KEY: Record<OfferingStatusKey, string> = {
  draft: 'teachingOffering.statusDraft',
  published: 'teachingOffering.statusPublished',
  closed: 'teachingOffering.statusClosed',
}

/**
 * 归一化教学班状态：兼容后端返回的中文「草稿 / 已发布 / 已关闭」与英文 draft/published/closed。
 * @param status 类型：string；默认值：无；是否必填：必填
 * @returns 类型：OfferingStatusKey | null（无法识别时返回 null，调用方回退展示原始值）
 */
export function normalizeOfferingStatus(status: string): OfferingStatusKey | null {
  return OFFERING_STATUS_ALIASES[status.trim()] ?? OFFERING_STATUS_ALIASES[status.trim().toLowerCase()] ?? null
}

/** 教学班状态为草稿时允许整体替换（编辑） */
export function isDraftOffering(status: string): boolean {
  return normalizeOfferingStatus(status) === 'draft'
}

/** 容量取值范围（后端约束 1-10000） */
export const TEACHING_CAPACITY_MIN = 1
export const TEACHING_CAPACITY_MAX = 10000

/** 教学班默认容量（新建表单初始值） */
export const TEACHING_CAPACITY_DEFAULT = 40

/** 教学周取值范围（1-30 周） */
export const TEACHING_WEEK_MIN = 1
export const TEACHING_WEEK_MAX = 30

/** 教学周下拉选项（1-30） */
export const TEACHING_WEEK_OPTIONS: number[] = Array.from(
  { length: TEACHING_WEEK_MAX - TEACHING_WEEK_MIN + 1 },
  (_, index) => TEACHING_WEEK_MIN + index,
)

/** 星期取值：1 表示周一、7 表示周日（文案 key 为 teachingOffering.weekday_1..7） */
export const TEACHING_WEEKDAYS: number[] = [1, 2, 3, 4, 5, 6, 7]

/** 一天内分钟数取值范围（从当天 00:00 起算，1440 表示 24:00） */
export const TEACHING_MINUTE_MIN = 0
export const TEACHING_MINUTE_MAX = 1440

/** 默认上课时段：周一第 1-16 周 08:00-09:30 */
export const TEACHING_DEFAULT_SESSION = {
  weekday: 1,
  start_week: 1,
  end_week: 16,
  start_minute: 480,
  end_minute: 570,
  location: '',
} as const

/** 选课窗口 / 作业截止时间的展示与输入格式（Unix 秒 → 本地时间） */
export const SELECTION_TIME_FORMAT = 'YYYY-MM-DD HH:mm'

/** 作业截止时间输入格式（与选课窗口保持一致，单独导出便于业务区分） */
export const ASSIGNMENT_DUE_FORMAT = SELECTION_TIME_FORMAT

/** ICS 导出时 term_start（第一教学周星期一）的格式，必须为 YYYY-MM-DD */
export const TERM_START_FORMAT = 'YYYY-MM-DD'

/** ICS 文件 MIME 类型（downloadTextFile 的第三个参数） */
export const ICS_MIME_TYPE = 'text/calendar;charset=utf-8'

/**
 * 生成 ICS 下载文件名。
 * @param semester 类型：string；默认值：无；是否必填：必填（学期标识，如 2026-2027-1）
 * @returns 类型：string（如 teaching-timetable-2026-2027-1.ics）
 */
export function buildIcsFileName(semester: string): string {
  return `teaching-timetable-${semester.trim() || 'term'}.ics`
}

/**
 * 按当前日期推算学期标识（用于学期输入框默认值）。
 * 规则：9-12 月为当年第一学期，2-8 月为上一学年第二学期，1 月为上一学年第一学期。
 * @param now 类型：Date；默认值：new Date()；是否必填：可选
 * @returns 类型：string（如 2026-2027-1）
 */
export function currentSemester(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  if (month >= 9) return `${year}-${year + 1}-1`
  if (month >= 2) return `${year - 1}-${year}-2`
  return `${year - 1}-${year}-1`
}

/**
 * 把 Unix 秒时间戳格式化为本地时间文本；空值或非法值返回「—」。
 * @param seconds 类型：number | null | undefined；默认值：无；是否必填：必填
 * @param format 类型：string；默认值：SELECTION_TIME_FORMAT；是否必填：可选
 * @returns 类型：string
 */
export function formatTeachingTimestamp(
  seconds: number | null | undefined,
  format: string = SELECTION_TIME_FORMAT,
): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—'
  const value = dayjs(seconds * 1000)
  return value.isValid() ? value.format(format) : '—'
}

/**
 * 把「从当天 00:00 起算的分钟数」格式化为 HH:mm。
 * @param minute 类型：number；默认值：无；是否必填：必填
 * @returns 类型：string（如 480 → 08:00；1440 → 24:00）
 */
export function formatMinuteOfDay(minute: number): string {
  if (!Number.isFinite(minute)) return '—'
  const hour = Math.floor(minute / 60)
  const rest = minute % 60
  return `${String(hour).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

/**
 * 把上课起止分钟格式化为「08:00-09:30」。
 * @param startMinute 类型：number；默认值：无；是否必填：必填
 * @param endMinute 类型：number；默认值：无；是否必填：必填
 * @returns 类型：string
 */
export function formatMinuteRange(startMinute: number, endMinute: number): string {
  return `${formatMinuteOfDay(startMinute)}-${formatMinuteOfDay(endMinute)}`
}
