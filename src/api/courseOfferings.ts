/**
 * 教学班接口（后端 /api/course-offerings）：
 * - GET    /api/course-offerings                       查询教学班列表（含全部上课时段）
 * - POST   /api/course-offerings                       创建草稿教学班（同步创建全部时段，返回新 ID）
 * - PUT    /api/course-offerings/{id}                  整体替换草稿教学班的课程、教师、容量、选课窗口与时段
 * - PUT    /api/course-offerings/{id}/capacity         调整容量（已关闭的班级锁定容量）
 * - PATCH  /api/course-offerings/{id}/status           发布 / 关闭选课
 * - GET    /api/course-offerings/{id}/conflicts        教师或教室时段冲突检查（分页）
 * - GET    /api/course-offerings/{id}/roster           授课教师按学号分页查看在班学生
 * - PUT    /api/course-offerings/{id}/seat-alert       订阅该教学班的余位提醒
 * - DELETE /api/course-offerings/{id}/seat-alert       取消余位提醒
 * - GET    /api/course-offerings/teaching/timetable    教师按学期/教学周查看本人授课时段
 * - GET    /api/course-offerings/teaching/timetable.ics 导出本人授课时段的 iCalendar 文件
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 写操作后失效全部教学班缓存，换班 / 容量变化会同时影响选课缓存，故一并失效。
 *
 * 注意：selection_start_at / selection_end_at 为 Unix 秒时间戳（后端 int64），不是日期字符串。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PageQuery, PaginatedResponse } from './types/common'
import type {
  CourseOfferingCapacityRequest,
  CourseOfferingCreateRequest,
  CourseOfferingDetail,
  CourseOfferingQuery,
  CourseOfferingStatusRequest,
  TimetableCalendarQuery,
  TimetableEntry,
  TimetableQuery,
} from './types/courseOfferings'

/**
 * GET /api/course-offerings 查询教学班列表（force=true 绕过会话缓存）
 * @param params 类型：CourseOfferingQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<CourseOfferingDetail[]>
 */
export function queryCourseOfferings(
  params: CourseOfferingQuery = {},
  force?: boolean,
) {
  return cachedGet<CourseOfferingDetail[]>(
    '/course-offerings',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/course-offerings 创建草稿教学班，返回新教学班 ID
 * @param body 类型：CourseOfferingCreateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createCourseOffering(
  body: CourseOfferingCreateRequest,
): Promise<number> {
  const res = await http.post<number>('/course-offerings', body)
  invalidate('GET /course-offerings')
  return res.data
}

/**
 * PUT /api/course-offerings/{id} 整体替换草稿教学班（课程、教师、容量、选课窗口与全部时段）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseOfferingCreateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文；已发布或已关闭时后端返回 409）
 */
export async function replaceCourseOffering(
  id: number,
  body: CourseOfferingCreateRequest,
): Promise<void> {
  await http.put(`/course-offerings/${id}`, body)
  invalidate('GET /course-offerings')
}

/**
 * PUT /api/course-offerings/{id}/capacity 调整教学班容量
 * 已关闭的班级锁定容量，其他班级可调整到已选人数或以上。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseOfferingCapacityRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function setCourseOfferingCapacity(
  id: number,
  body: CourseOfferingCapacityRequest,
): Promise<void> {
  await http.put(`/course-offerings/${id}/capacity`, body)
  invalidate('GET /course-offerings')
}

/**
 * PATCH /api/course-offerings/{id}/status 发布或关闭教学班选课
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：CourseOfferingStatusRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function changeCourseOfferingStatus(
  id: number,
  body: CourseOfferingStatusRequest,
): Promise<void> {
  await http.patch(`/course-offerings/${id}/status`, body)
  invalidate('GET /course-offerings')
}

/**
 * GET /api/course-offerings/{id}/conflicts 检查本班时段内部及与同学期已发布、已关闭教学班的教师或教室冲突（force=true 绕过会话缓存）
 * 导出的接口定义仅给出分页结构（data 为占位 schema），未提供冲突条目的具体字段，
 * 因此这里不臆造字段，按 unknown 返回，展示前需按后端实际返回断言。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<unknown>>
 */
export function queryCourseOfferingConflicts(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<unknown>>(
    `/course-offerings/${id}/conflicts`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/course-offerings/{id}/roster 授课教师按学号分页查看仍在该教学班的学生（force=true 绕过会话缓存）
 * 导出的接口定义仅给出分页结构（data 为占位 schema），未提供学生条目的具体字段，
 * 因此这里不臆造字段，按 unknown 返回，展示前需按后端实际返回断言。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<unknown>>
 */
export function queryCourseOfferingRoster(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<unknown>>(
    `/course-offerings/${id}/roster`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * PUT /api/course-offerings/{id}/seat-alert 为本人订阅满班的下一次余位提醒
 * 退选、换班释放名额或扩容时发送一次站内通知。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function subscribeCourseOfferingSeatAlert(id: number): Promise<void> {
  await http.put(`/course-offerings/${id}/seat-alert`)
  invalidate('GET /course-enrollments')
}

/**
 * DELETE /api/course-offerings/{id}/seat-alert 取消本人对该教学班的余位提醒
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function unsubscribeCourseOfferingSeatAlert(id: number): Promise<void> {
  await http.delete(`/course-offerings/${id}/seat-alert`)
  invalidate('GET /course-enrollments')
}

/**
 * GET /api/course-offerings/teaching/timetable 查看本人授课的已发布和已关闭选课的教学班时段（force=true 绕过会话缓存）
 * @param params 类型：TimetableQuery；默认值：无；是否必填：必填（semester 必填，week 省略时返回全学期时段）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<TimetableEntry[]>
 */
export function queryTeachingTimetable(params: TimetableQuery, force?: boolean) {
  return cachedGet<TimetableEntry[]>(
    '/course-offerings/teaching/timetable',
    params as unknown as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/course-offerings/teaching/timetable.ics 导出本人授课时段的 iCalendar 文件
 * 返回 text/calendar 纯文本内容（不走会话缓存，需由调用方自行触发下载）；
 * 所选学期没有课程时后端返回 204，此时内容为空字符串。
 * @param params 类型：TimetableCalendarQuery；默认值：无；是否必填：必填
 * @returns 类型：Promise<string>
 */
export async function exportTeachingTimetableIcs(
  params: TimetableCalendarQuery,
): Promise<string> {
  const res = await http.get<string>('/course-offerings/teaching/timetable.ics', {
    params,
    responseType: 'text',
  })
  return res.data
}
