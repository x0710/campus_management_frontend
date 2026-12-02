/**
 * 教学班模块类型定义：上课时段、教学班列表/详情、教学周时段、创建/替换与容量、状态变更请求、查询参数。
 * 注意：selection_start_at / selection_end_at 为「Unix 秒时间戳」（后端 int64），不是 RFC3339 字符串；
 * weekday 1 表示周一、7 表示周日；start_minute / end_minute 为从当天 00:00 起算的分钟数。
 * 供 api/courseOfferings.ts 的请求函数与各视图复用。
 */

/** 上课时段（api.json: SessionItem） */
export interface OfferingSession {
  /** 星期，1 表示周一，7 表示周日 */
  weekday: number
  /** 起始教学周 */
  start_week: number
  /** 结束教学周 */
  end_week: number
  /** 上课开始时间（从当天 00:00 起算的分钟数） */
  start_minute: number
  /** 上课结束时间（从当天 00:00 起算的分钟数） */
  end_minute: number
  /** 上课地点 */
  location: string
}

/**
 * 教学周时段（api.json: TimetableEntry = SessionItem + 课程/教学班信息）。
 * 学生课表与教师授课课表返回同一结构，故定义在教学班模块共用。
 */
export interface TimetableEntry extends OfferingSession {
  /** 时段 ID */
  session_id: number
  /** 教学班 ID */
  offering_id: number
  course_id: number
  /** 课程代码（可为空） */
  course_code: string | null
  course_name: string
  /** 任课教师姓名（可为空） */
  teacher_name: string | null
}

/** 教学班列表项（api.json: OfferingItem） */
export interface CourseOfferingItem {
  id: number
  course_id: number
  /** 课程代码（可为空） */
  course_code: string | null
  course_name: string
  teacher_id: number
  /** 任课教师姓名（可为空） */
  teacher_name: string | null
  /** 学期标识，例如 2026-2027-1 */
  semester: string
  /** 容量 */
  capacity: number
  /** 已选人数 */
  enrolled_count: number
  /** 教学班状态（后端以字符串返回：草稿 / 已发布 / 已关闭） */
  status: string
  /** 选课开始时刻（Unix 秒时间戳） */
  selection_start_at: number
  /** 选课结束时刻（Unix 秒时间戳） */
  selection_end_at: number
}

/** 教学班详情（api.json: OfferingDetail） */
export interface CourseOfferingDetail extends CourseOfferingItem {
  /** 全部上课时段 */
  sessions: OfferingSession[]
}

/** 创建/替换教学班的上课时段（api.json: CreateSession） */
export interface CourseOfferingSessionInput {
  /** 星期，1 表示周一，7 表示周日 */
  weekday: number
  start_week: number
  end_week: number
  /** 从当天 00:00 起算的分钟数 */
  start_minute: number
  /** 从当天 00:00 起算的分钟数 */
  end_minute: number
  location: string
}

/**
 * 创建教学班请求（api.json: CreateOffering）。
 * PUT /api/course-offerings/{id} 复用同一结构，整体替换草稿的课程、教师、容量、选课窗口与全部时段。
 */
export interface CourseOfferingCreateRequest {
  course_id: number
  teacher_id: number
  /** 学期标识，例如 2026-2027-1 */
  semester: string
  capacity: number
  /** 选课开始时刻（Unix 秒时间戳） */
  selection_start_at: number
  /** 选课结束时刻（Unix 秒时间戳） */
  selection_end_at: number
  sessions: CourseOfferingSessionInput[]
}

/** 调整教学班容量请求（api.json: OfferingCapacity，容量范围 1-10000） */
export interface CourseOfferingCapacityRequest {
  capacity: number
}

/** 教学班状态变更动作（api.json: OfferingStatusAction） */
export type CourseOfferingStatusAction = 'publish' | 'close'

/** 教学班状态变更请求（api.json: ChangeOfferingStatus） */
export interface CourseOfferingStatusRequest {
  action: CourseOfferingStatusAction
}

/** 教学班列表查询参数（GET /api/course-offerings） */
export interface CourseOfferingQuery {
  /** 学期标识 */
  semester?: string | null
  /** 按课程代码或课程名称模糊搜索 */
  keyword?: string | null
  /** 仅显示已发布、选课时间内且有余量的教学班 */
  only_available?: boolean | null
}

/** 教学周时段查询参数（学生课表 / 教师授课课表共用） */
export interface TimetableQuery {
  /** 学期标识（必填） */
  semester: string
  /** 教学周，从 1 起；省略时返回全学期的时段 */
  week?: number | null
}

/** iCalendar 导出参数（学生课表 / 教师授课课表共用） */
export interface TimetableCalendarQuery {
  /** 学期标识（必填） */
  semester: string
  /** 第一教学周的星期一，YYYY-MM-DD；校内上课时间按 UTC+8 换算 */
  term_start: string
}
