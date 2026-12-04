/**
 * 选课与课表常量：分页大小、课程块配色、教学周范围等，
 * 供学生选课中心与我的课表复用（代码要求 7：常量集中放 config）。
 */

/**
 * 选课中心/课表表格每页条数（代码要求 12：每页最多 100 行）。
 * 注意：课程管理页用的是 config/course.ts 的 COURSE_PAGE_SIZE（100），
 * 两者语义不同，命名刻意区分，避免 import 串用。
 */
export const COURSE_CENTER_PAGE_SIZE = 20

/** 课表教学周范围（后端教学周从 1 起） */
export const TIMETABLE_WEEK_MIN = 1
export const TIMETABLE_WEEK_MAX = 20

/**
 * 课表课程块配色：按课程 ID 取模，保证同一门课颜色稳定。
 * 色值直接用于 `borderColor` / `background`，夜间模式下仍保留足够对比度。
 */
export const TIMETABLE_COLORS = [
  '#2f54eb',
  '#0fa968',
  '#722ed1',
  '#fa8c16',
  '#13c2c2',
  '#d4380d',
  '#eb2f96',
  '#faad14',
  '#7cb305',
  '#08979c',
  '#9254de',
  '#c41d7f',
]

/** 选课提醒/容量等 Tag 颜色 */
export const COURSE_OFFERING_STATUS_COLOR: Record<string, string> = {
  draft: 'default',
  published: 'green',
  closed: 'orange',
}

/** 我的选课状态颜色（后端以字符串返回，未知状态回退灰色） */
export const ENROLLMENT_STATUS_COLOR: Record<string, string> = {
  enrolled: 'green',
  dropped: 'default',
}
