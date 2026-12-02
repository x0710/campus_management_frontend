/**
 * 考勤模块类型定义：出勤状态枚举、出勤人数统计、点名册与批量登记请求。
 * 注意：opened_at / updated_at 为 RFC3339 日期时间字符串；counts 各项为 int64 人数。
 * 供 api/courseAttendance.ts 的请求函数与各视图复用。
 */
import type { PageQuery, PaginatedResponse } from './common'

/**
 * 出勤状态（api.json: AttendanceMark）。
 * 取值与 AttendanceCounts 的计数项一一对应：未登记 / 出勤 / 迟到 / 缺勤 / 请假。
 */
export type AttendanceMark = 'unmarked' | 'present' | 'late' | 'absent' | 'excused'

/** 全班各出勤状态人数（api.json: AttendanceCounts） */
export interface AttendanceCounts {
  /** 未登记 */
  unmarked: number
  /** 出勤 */
  present: number
  /** 迟到 */
  late: number
  /** 缺勤 */
  absent: number
  /** 请假 */
  excused: number
}

/** 点名册中的学生行（api.json: PaginatedResponse_AttendanceStudent 的 data 项） */
export interface AttendanceStudent {
  /** 学生 ID */
  student_id: number
  /** 本次点名状态 */
  mark: AttendanceMark
  /** 学生姓名（可为空） */
  name?: string | null
  /** 学号（可为空） */
  student_no?: string | null
  /** 最近一次登记时间（RFC3339，未登记时为空） */
  updated_at?: string | null
}

/** 点名册（api.json: AttendanceSheet） */
export interface AttendanceSheet {
  /** 发起时间（RFC3339） */
  opened_at: string
  /** 全班各出勤状态人数 */
  counts: AttendanceCounts
  /** 分页的学生点名名单 */
  students: PaginatedResponse<AttendanceStudent>
}

/** 学生出勤查询参数（GET /api/course-enrollments/mine/attendance） */
export interface MyCourseAttendanceQuery extends PageQuery {
  /** 学期标识（必填） */
  semester: string
}

/** 单个学生的出勤登记（api.json: StudentMark） */
export interface AttendanceStudentMark {
  student_id: number
  mark: AttendanceMark
}

/** 批量登记出勤请求（api.json: AttendanceUpdate，每批 1 到 200 条，学生 ID 须唯一） */
export interface CourseAttendanceUpdateRequest {
  students: AttendanceStudentMark[]
}
