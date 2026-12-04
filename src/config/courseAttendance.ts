/**
 * 课堂考勤相关常量（代码要求 7：常量集中放 config/，避免在页面内重复声明）。
 * 只放出勤状态配色 / 顺序 / 翻译 key 前缀、分页大小、周次范围与输入限制；
 * 中文 / English 文案统一走 i18n 的 courseAttendance.* 命名空间。
 */
import type { AttendanceMark } from '../api/types/courseAttendance'

/** 出勤状态 → Tag 配色（antd 预设色，夜间模式自动适配） */
export const ATTENDANCE_MARK_COLOR: Record<AttendanceMark, string> = {
  unmarked: 'default',
  present: 'green',
  late: 'orange',
  absent: 'red',
  excused: 'blue',
}

/** 出勤状态枚举顺序（统计条、下拉选项与批量标记共用） */
export const ATTENDANCE_MARK_OPTIONS: AttendanceMark[] = [
  'unmarked',
  'present',
  'late',
  'absent',
  'excused',
]

/**
 * 出勤状态文案的 i18n key 前缀：完整 key 为 `${前缀}${状态}`，
 * 对应 courseAttendance.mark_unmarked / mark_present / mark_late / mark_absent / mark_excused。
 */
export const ATTENDANCE_MARK_LABEL_PREFIX = 'courseAttendance.mark_'

/** 点名名单每页条数（后端 page_size 上限 100，这里取 50 便于教师逐页核对） */
export const COURSE_ATTENDANCE_PAGE_SIZE = 50

/** 批量登记出勤单次最多提交的学生数（后端限制 1-200 条） */
export const ATTENDANCE_MARK_BATCH_MAX = 200

/** 批量登记出勤单次最少提交的学生数（后端限制至少 1 条） */
export const ATTENDANCE_MARK_BATCH_MIN = 1

/** 教学周最小值（教学周从 1 起） */
export const TEACHING_WEEK_MIN = 1

/** 教学周最大值（1-20 周） */
export const TEACHING_WEEK_MAX = 20

/** 学期标识输入框最大长度（如 2026-2027-1） */
export const COURSE_ATTENDANCE_SEMESTER_MAX_LENGTH = 20
