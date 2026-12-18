/**
 * 学生信息接口（后端 campus-student）：
 * - GET  /api/students                    分页查询学生（权限 student.read）
 * - GET  /api/students/{no}               按学号查询学生详情（本人可直接查询，他人需权限与数据范围）
 * - POST /api/students/batch/lookup       按学号批量查档
 * - POST /api/students/batch/preview      批量预检（全部校验后回滚）
 * - POST /api/students/batch/apply        批量提交（失败回滚整批）
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import { BATCH_REQUEST_TIMEOUT_MS } from '../config/http'
import type { PaginatedResponse } from './types/common'
import type {
  StudentBatchRequest,
  StudentBatchResult,
  StudentDetail,
  StudentInfo,
  StudentLookupItem,
  StudentLookupRequest,
  StudentQuery,
} from './types/students'

/**
 * GET /api/students 分页查询学生（force=true 绕过会话缓存）
 * @param params 类型：StudentQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentInfo>>
 */
export function queryStudents(
  params: StudentQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentInfo>> {
  return cachedGet<PaginatedResponse<StudentInfo>>(
    '/students',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * 拉取全部学生（分页接口循环取完），供按组织过滤学生等前端筛选场景使用。
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<StudentInfo[]>
 */
export async function listAllStudents(force?: boolean): Promise<StudentInfo[]> {
  const pageSize = 100
  const all: StudentInfo[] = []
  for (let page = 1; ; page += 1) {
    const res = await queryStudents({ page, page_size: pageSize }, force)
    all.push(...res.data)
    if (page >= res.total_pages) break
  }
  return all
}

/**
 * GET /api/students/{no} 按学号查询学生详情（force=true 绕过会话缓存）
 * @param studentNo 类型：string；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<StudentDetail>
 */
export function getStudent(studentNo: string, force?: boolean): Promise<StudentDetail> {
  return cachedGet<StudentDetail>(
    `/students/${encodeURIComponent(studentNo)}`,
    undefined,
    { force },
  )
}

/**
 * POST /api/students/batch/lookup 按学号批量查档（权限 student.read）。
 * 只返回已建档学生，按输入顺序排列，不含证件号和家庭联系方式；只读，不失效缓存。
 * @param payload 类型：StudentLookupRequest；默认值：无；是否必填：必填（student_nos 非空）
 * @param signal 取消信号（可选）
 * @returns 类型：Promise<StudentLookupItem[]>
 */
export function lookupStudents(
  payload: StudentLookupRequest,
  signal?: AbortSignal,
): Promise<StudentLookupItem[]> {
  return http
    .post<StudentLookupItem[]>('/students/batch/lookup', payload, {
      signal,
      timeout: BATCH_REQUEST_TIMEOUT_MS,
    })
    .then((res) => res.data)
}

/**
 * POST /api/students/batch/preview 批量预检：执行全部校验后回滚，不写入任何数据。
 * 结果 committed 恒为 false，user_ids 与操作顺序一一对应。
 * @param payload 类型：StudentBatchRequest；默认值：无；是否必填：必填（1~500 项）
 * @param signal 取消信号（可选）
 * @returns 类型：Promise<StudentBatchResult>
 */
export function previewStudentBatch(
  payload: StudentBatchRequest,
  signal?: AbortSignal,
): Promise<StudentBatchResult> {
  return http
    .post<StudentBatchResult>('/students/batch/preview', payload, {
      signal,
      timeout: BATCH_REQUEST_TIMEOUT_MS,
    })
    .then((res) => res.data)
}

/**
 * POST /api/students/batch/apply 按顺序批量提交，任一项失败回滚整批。
 * 成功后会写入学生、用户、组织、任职与档案记录，需失效对应列表缓存。
 * @param payload 类型：StudentBatchRequest；默认值：无；是否必填：必填（1~500 项）
 * @param signal 取消信号（可选）
 * @returns 类型：Promise<StudentBatchResult>
 */
export async function applyStudentBatch(
  payload: StudentBatchRequest,
  signal?: AbortSignal,
): Promise<StudentBatchResult> {
  const res = await http.post<StudentBatchResult>('/students/batch/apply', payload, {
    signal,
    timeout: BATCH_REQUEST_TIMEOUT_MS,
  })
  for (const prefix of [
    '/students',
    '/users',
    '/organizations',
    '/organization-members',
    '/profile-details',
    // 批量登记可写入处分 / 获奖 / 日常记录，这些独立列表接口缓存同样需要失效
    '/violations',
    '/rewardings',
    '/records',
  ]) {
    invalidate(`GET ${prefix}`)
  }
  return res.data
}
