/**
 * 课程作业模块类型定义：作业列表项、提交状态枚举、作业提交详情、发布/延期/提交/批阅请求与查询参数。
 * 注意：due_at 为「Unix 秒时间戳」（后端 int64）；created_at / submitted_at / reviewed_at 为 RFC3339 日期时间字符串。
 * score 为 int64（0-100），非 Decimal，故按 number 处理。
 * 供 api/courseAssignments.ts 的请求函数与各视图复用。
 */
import type { PageQuery } from './common'

/** 作业列表项（api.json: AssignmentInfo，教师端本班作业与学生端我的作业共用） */
export interface AssignmentInfo {
  /** 作业 ID */
  id: number
  /** 所属教学班 ID */
  offering_id: number
  /** 学期标识 */
  semester: string
  /** 课程名称 */
  course_name: string
  /** 作业标题 */
  title: string
  /** 作业说明 */
  instructions: string
  /** 截止时刻（Unix 秒时间戳） */
  due_at: number
  /** 创建时间（RFC3339 日期时间字符串） */
  created_at: string
}

/** 作业提交状态（api.json: SubmissionStatus） */
export type SubmissionStatus = 'pending' | 'submitted' | 'reviewed'

/** 作业提交详情（api.json: Submission，含学生答案与教师评语） */
export interface CourseAssignmentSubmission {
  /** 学生 ID */
  student_id: number
  /** 答案版本号（批阅时需回传看到的版本） */
  revision: number
  /** 文本答案（未提交时为空） */
  answer?: string | null
  /** 教师评语（未批阅时为空） */
  feedback?: string | null
  /** 学生姓名（可为空） */
  name?: string | null
  /** 学号（可为空） */
  student_no?: string | null
  /** 得分（0-100，未批阅时为空） */
  score?: number | null
  /** 批阅时间（RFC3339，未批阅时为空） */
  reviewed_at?: string | null
  /** 提交时间（RFC3339，未提交时为空） */
  submitted_at?: string | null
}

/** 本人作业分页查询参数（GET /api/course-assignments/mine） */
export interface MyCourseAssignmentQuery extends PageQuery {
  /** 学期标识 */
  semester?: string | null
  /** 按提交状态筛选 */
  status?: SubmissionStatus | null
}

/** 发布作业请求（api.json: NewAssignment） */
export interface CourseAssignmentCreateRequest {
  title: string
  instructions: string
  /** 截止时刻（Unix 秒时间戳），到达后停止提交 */
  due_at: number
}

/** 延期请求（api.json: AssignmentDeadline） */
export interface CourseAssignmentDeadlineRequest {
  /** 延期后的截止时刻（Unix 秒时间戳） */
  due_at: number
}

/** 提交答案请求（api.json: SubmitAnswer） */
export interface CourseAssignmentSubmitRequest {
  /** 文本答案，1 到 10000 个字符 */
  answer: string
}

/** 批阅请求（api.json: ReviewAnswer） */
export interface CourseAssignmentReviewRequest {
  /** 教师打开答案时看到的 revision */
  revision: number
  /** 得分，0-100 */
  score: number
  /** 教师评语（可选） */
  feedback?: string
}
