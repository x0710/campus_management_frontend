/**
 * 考勤接口：
 * - GET   /api/course-enrollments/mine/attendance                学生按学期查询本人出勤记录
 * - GET   /api/course-sessions/{session}/weeks/{week}/attendance 分页查看点名名单与全班各出勤状态人数
 * - PUT   /api/course-sessions/{session}/weeks/{week}/attendance 按授课表中的时段 ID 和教学周发起点名
 * - PATCH /api/course-sessions/{session}/weeks/{week}/attendance 批量登记出勤
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 发起或登记出勤后失效点名册缓存，同时失效本人出勤记录缓存。
 *
 * 注意：session 为授课表（教学班上课时段）的时段 ID，week 为教学周（从 1 起）。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PageQuery, PaginatedResponse } from './types/common'
import type {
  AttendanceSheet,
  CourseAttendanceUpdateRequest,
  MyCourseAttendanceQuery,
} from './types/courseAttendance'

/**
 * GET /api/course-enrollments/mine/attendance 学生按学期查询本人的出勤记录（force=true 绕过会话缓存）
 * 导出的接口定义仅给出分页结构（data 为占位 schema），未提供出勤记录条目的具体字段，
 * 因此这里不臆造字段，按 unknown 返回，展示前需按后端实际返回断言。
 * @param params 类型：MyCourseAttendanceQuery；默认值：无；是否必填：必填（semester 必填）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<unknown>>
 */
export function queryMyCourseAttendance(
  params: MyCourseAttendanceQuery,
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<unknown>>(
    '/course-enrollments/mine/attendance',
    params as unknown as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/course-sessions/{session}/weeks/{week}/attendance 分页查看本次点名名单和全班各出勤状态人数（force=true 绕过会话缓存）
 * 尚未发起点名或时段不存在时后端返回 404。
 * @param sessionId 类型：number；默认值：无；是否必填：必填（授课表时段 ID）
 * @param week 类型：number；默认值：无；是否必填：必填（教学周，从 1 起）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<AttendanceSheet>
 */
export function queryCourseAttendanceSheet(
  sessionId: number,
  week: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<AttendanceSheet>(
    `/course-sessions/${sessionId}/weeks/${week}/attendance`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * PUT /api/course-sessions/{session}/weeks/{week}/attendance 按授课表中的时段 ID 和教学周发起点名
 * 首次发起时保存当时的学生名单；点名册已存在时后端返回 204。
 * @param sessionId 类型：number；默认值：无；是否必填：必填（授课表时段 ID）
 * @param week 类型：number；默认值：无；是否必填：必填（教学周，从 1 起）
 * @returns 类型：Promise<void>（201 已建立点名册 / 204 已存在，均无正文）
 */
export async function openCourseAttendanceSheet(
  sessionId: number,
  week: number,
): Promise<void> {
  await http.put(`/course-sessions/${sessionId}/weeks/${week}/attendance`)
  invalidate('GET /course-sessions')
  invalidate('GET /course-enrollments')
}

/**
 * PATCH /api/course-sessions/{session}/weeks/{week}/attendance 批量登记出勤，未提交的学生保留原状态
 * 每批 1 到 200 条，学生 ID 须唯一；名单、周次或状态无效时后端返回 400。
 * @param sessionId 类型：number；默认值：无；是否必填：必填（授课表时段 ID）
 * @param week 类型：number；默认值：无；是否必填：必填（教学周，从 1 起）
 * @param body 类型：CourseAttendanceUpdateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>（成功 204 无正文）
 */
export async function updateCourseAttendanceMarks(
  sessionId: number,
  week: number,
  body: CourseAttendanceUpdateRequest,
): Promise<void> {
  await http.patch(`/course-sessions/${sessionId}/weeks/${week}/attendance`, body)
  invalidate('GET /course-sessions')
  invalidate('GET /course-enrollments')
}
