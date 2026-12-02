/**
 * 选课模块类型定义：本人选课记录、余位提醒、容量与换班请求。
 * 注意：SeatAlert.selection_end_at 为「Unix 秒时间戳」（后端 int64），
 * enrolled_at / dropped_at / created_at 为 RFC3339 日期时间字符串。
 * 课表相关结构（TimetableEntry / TimetableQuery / TimetableCalendarQuery）复用教学班模块，避免重复声明。
 */

/** 选课记录（api.json: EnrollmentItem） */
export interface EnrollmentItem {
  id: number
  /** 教学班 ID */
  offering_id: number
  course_id: number
  /** 课程代码（可为空） */
  course_code?: string | null
  course_name: string
  /** 任课教师姓名（可为空） */
  teacher_name?: string | null
  /** 学期标识，例如 2026-2027-1 */
  semester: string
  /** 选课状态（后端以字符串返回） */
  status: string
  /** 选课时间（RFC3339） */
  enrolled_at: string
  /** 退选时间（RFC3339，未退选时为空） */
  dropped_at?: string | null
}

/** 余位提醒（api.json: SeatAlert） */
export interface SeatAlert {
  /** 教学班 ID */
  offering_id: number
  course_name: string
  /** 学期标识 */
  semester: string
  /** 该教学班选课结束时刻（Unix 秒时间戳） */
  selection_end_at: number
  /** 订阅时间（RFC3339） */
  created_at: string
}

/** 换班请求（api.json: SwitchSection） */
export interface CourseSectionSwitchRequest {
  /** 目标教学班 ID（须与本班同学期同课程） */
  target_offering_id: number
}
