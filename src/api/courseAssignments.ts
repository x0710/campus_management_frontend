/**
 * 课程作业接口：
 * - GET   /api/course-offerings/{id}/assignments                  教师分页查询本班作业及提交/批阅人数
 * - POST  /api/course-offerings/{id}/assignments                  向本教学班当前已选学生发布作业（返回作业 ID）
 * - GET   /api/course-assignments/mine                            查询发给本人的作业（可按学期、提交状态筛选）
 * - PUT   /api/course-assignments/{id}/deadline                   延长作业截止时刻
 * - GET   /api/course-assignments/{id}/submission                 学生查看本人答案与教师评语
 * - PUT   /api/course-assignments/{id}/submission                 在截止前提交或修改本人尚未批阅的文本答案
 * - GET   /api/course-assignments/{id}/submissions                教师分页查询接收人、答案版本及批阅结果
 * - PUT   /api/course-assignments/{id}/submissions/{student}/review 教师批阅或更正评语
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 写操作后失效作业缓存，发布/延期会同时改变教学班下的作业列表，故一并失效教学班前缀。
 *
 * 注意：due_at 为 Unix 秒时间戳（后端 int64），不是日期字符串。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PageQuery, PaginatedResponse } from './types/common'
import type {
  CourseAssignmentCreateRequest,
  CourseAssignmentDeadlineRequest,
  CourseAssignmentReviewRequest,
  CourseAssignmentSubmission,
  CourseAssignmentSubmitRequest,
  MyCourseAssignmentQuery,
} from './types/courseAssignments'

/**
 * GET /api/course-offerings/{id}/assignments 教师分页查询本班作业及各作业的提交、批阅人数（force=true 绕过会话缓存）
 * 导出的接口定义仅给出分页结构（data 为占位 schema），未提供作业条目的具体字段，
 * 因此这里不臆造字段，按 unknown 返回，展示前需按后端实际返回断言。
 * @param offeringId 类型：number；默认值：无；是否必填：必填
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<unknown>>
 */
export function queryOfferingAssignments(
  offeringId: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<unknown>>(
    `/course-offerings/${offeringId}/assignments`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/course-offerings/{id}/assignments 向本教学班当前已选学生发布作业（同时发送站内通知），返回作业 ID
 * @param offeringId 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseAssignmentCreateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function publishCourseAssignment(
  offeringId: number,
  body: CourseAssignmentCreateRequest,
): Promise<number> {
  const res = await http.post<number>(
    `/course-offerings/${offeringId}/assignments`,
    body,
  )
  invalidate('GET /course-offerings')
  invalidate('GET /course-assignments')
  return res.data
}

/**
 * GET /api/course-assignments/mine 查询发给本人的课程作业，可按学期和提交状态筛选（force=true 绕过会话缓存）
 * 导出的接口定义仅给出分页结构（data 为占位 schema），未提供作业条目的具体字段，
 * 因此这里不臆造字段，按 unknown 返回，展示前需按后端实际返回断言。
 * @param params 类型：MyCourseAssignmentQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<unknown>>
 */
export function queryMyCourseAssignments(
  params: MyCourseAssignmentQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<unknown>>(
    '/course-assignments/mine',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * PUT /api/course-assignments/{id}/deadline 延长作业截止时刻，尚未批阅的接收人会收到通知
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseAssignmentDeadlineRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function extendCourseAssignmentDeadline(
  id: number,
  body: CourseAssignmentDeadlineRequest,
): Promise<void> {
  await http.put(`/course-assignments/${id}/deadline`, body)
  invalidate('GET /course-assignments')
  invalidate('GET /course-offerings')
}

/**
 * GET /api/course-assignments/{id}/submission 学生查看本人提交的答案和教师评语（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<CourseAssignmentSubmission>
 */
export function getMyCourseSubmission(id: number, force?: boolean) {
  return cachedGet<CourseAssignmentSubmission>(
    `/course-assignments/${id}/submission`,
    undefined,
    { force },
  )
}

/**
 * PUT /api/course-assignments/{id}/submission 在截止前提交或修改本人尚未批阅的文本答案
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseAssignmentSubmitRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function submitCourseAssignment(
  id: number,
  body: CourseAssignmentSubmitRequest,
): Promise<void> {
  await http.put(`/course-assignments/${id}/submission`, body)
  invalidate('GET /course-assignments')
  invalidate('GET /course-offerings')
}

/**
 * GET /api/course-assignments/{id}/submissions 教师分页查询本次作业的接收人、答案版本及批阅结果（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<CourseAssignmentSubmission>>
 */
export function queryCourseAssignmentSubmissions(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<CourseAssignmentSubmission>>(
    `/course-assignments/${id}/submissions`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * PUT /api/course-assignments/{id}/submissions/{student}/review 教师针对看到的答案版本批阅或更正评语
 * 学生会收到结果更新通知。
 * @param id 类型：number；默认值：无；是否必填：必填（作业 ID）
 * @param studentId 类型：number；默认值：无；是否必填：必填（学生 ID）
 * @param body 类型：CourseAssignmentReviewRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function reviewCourseSubmission(
  id: number,
  studentId: number,
  body: CourseAssignmentReviewRequest,
): Promise<void> {
  await http.put(`/course-assignments/${id}/submissions/${studentId}/review`, body)
  invalidate('GET /course-assignments')
  invalidate('GET /course-offerings')
}
