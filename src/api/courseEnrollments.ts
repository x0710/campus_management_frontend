/**
 * 选课接口：
 * - GET    /api/course-enrollments/mine                    查询本人全部选课记录
 * - GET    /api/course-enrollments/mine/seat-alerts        查询本人仍在选课期内、尚待发送的余位提醒
 * - GET    /api/course-enrollments/mine/timetable          按学期和教学周查询本人实际选上的课程
 * - GET    /api/course-enrollments/mine/timetable.ics      导出本人已选课程的 iCalendar 文件
 * - POST   /api/course-offerings/{id}/enrollments          选课（返回选课记录 ID）
 * - DELETE /api/course-offerings/{id}/enrollments/mine     退选
 * - POST   /api/course-offerings/{id}/switch               同学期同课程的两个教学班间换班
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 选课 / 退选 / 换班会改变教学班已选人数，故同时失效选课与教学班两个缓存前缀。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type {
  CourseSectionSwitchRequest,
  EnrollmentItem,
  SeatAlert,
} from './types/courseEnrollments'
import type {
  TimetableCalendarQuery,
  TimetableEntry,
  TimetableQuery,
} from './types/courseOfferings'

/**
 * GET /api/course-enrollments/mine 查询本人全部选课记录（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<EnrollmentItem[]>
 */
export function queryMyEnrollments(force?: boolean) {
  return cachedGet<EnrollmentItem[]>('/course-enrollments/mine', undefined, { force })
}

/**
 * GET /api/course-enrollments/mine/seat-alerts 查询本人仍在选课期内、尚待发送的余位提醒（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<SeatAlert[]>
 */
export function queryMySeatAlerts(force?: boolean) {
  return cachedGet<SeatAlert[]>(
    '/course-enrollments/mine/seat-alerts',
    undefined,
    { force },
  )
}

/**
 * GET /api/course-enrollments/mine/timetable 按学期和教学周查询本人实际选上的课程（force=true 绕过会话缓存）
 * @param params 类型：TimetableQuery；默认值：无；是否必填：必填（semester 必填，week 省略时返回全学期时段）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<TimetableEntry[]>
 */
export function queryMyTimetable(params: TimetableQuery, force?: boolean) {
  return cachedGet<TimetableEntry[]>(
    '/course-enrollments/mine/timetable',
    params as unknown as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/course-enrollments/mine/timetable.ics 导出本人已选课程的 iCalendar 文件
 * 返回 text/calendar 纯文本内容（不走会话缓存，需由调用方自行触发下载）；
 * 所选学期没有课程时后端返回 204，此时内容为空字符串。
 * @param params 类型：TimetableCalendarQuery；默认值：无；是否必填：必填
 * @returns 类型：Promise<string>
 */
export async function exportMyTimetableIcs(
  params: TimetableCalendarQuery,
): Promise<string> {
  const res = await http.get<string>('/course-enrollments/mine/timetable.ics', {
    params,
    responseType: 'text',
  })
  return res.data
}

/**
 * POST /api/course-offerings/{id}/enrollments 选课，返回选课记录 ID
 * 已满、时间冲突或不在选课时间时后端返回 409。
 * @param offeringId 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function enrollCourseOffering(offeringId: number): Promise<number> {
  const res = await http.post<number>(`/course-offerings/${offeringId}/enrollments`)
  invalidate('GET /course-enrollments')
  invalidate('GET /course-offerings')
  return res.data
}

/**
 * DELETE /api/course-offerings/{id}/enrollments/mine 退选本人该教学班
 * @param offeringId 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function dropCourseOffering(offeringId: number): Promise<void> {
  await http.delete(`/course-offerings/${offeringId}/enrollments/mine`)
  invalidate('GET /course-enrollments')
  invalidate('GET /course-offerings')
}

/**
 * POST /api/course-offerings/{id}/switch 在同学期同课程的两个教学班间换班，返回目标班选课记录 ID
 * 两个班均须开放；换班失败时保留原名额（后端返回 409）。
 * @param offeringId 类型：number；默认值：无；是否必填：必填（原教学班 ID）
 * @param body 类型：CourseSectionSwitchRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function switchCourseSection(
  offeringId: number,
  body: CourseSectionSwitchRequest,
): Promise<number> {
  const res = await http.post<number>(`/course-offerings/${offeringId}/switch`, body)
  invalidate('GET /course-enrollments')
  invalidate('GET /course-offerings')
  return res.data
}
