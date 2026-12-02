/**
 * 请假接口层：请假记录查询/详情、创建、撤回、软删除与时间冲突检查。
 * 查询类走会话缓存 cachedGet，写操作后失效 'GET /leaves' 缓存，保证列表取到最新数据。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PaginatedResponse } from './types/common'
import type {
  CancelLeaveRequest,
  LeaveConflict,
  LeaveCreateRequest,
  LeaveDetail,
  LeaveInfo,
  LeaveQuery,
  LeaveStatistics,
  LeaveTemplate,
} from './types/leaves'

/**
 * GET /api/leaves 分页查询请假记录（学生只能看到本人的，由后端过滤；会话内缓存）。
 * force=true 可绕过缓存（手动刷新）。
 * @param params 类型：LeaveQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<LeaveInfo>>
 */
export function queryLeaves(params: LeaveQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<LeaveInfo>>(
    '/leaves',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/leaves 学生提交请假申请，成功后返回新建记录 ID（u64）。
 * 400 表示时间冲突或参数错误，错误信息由调用方展示。
 * @param data 类型：LeaveCreateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export function createLeave(data: LeaveCreateRequest) {
  return http
    .post<number>('/leaves', data)
    .then((res) => {
      invalidate('GET /leaves')
      return res.data
    })
}

/**
 * GET /api/leaves/check-conflict 检查时间段是否与待审批/已批准请假冲突。
 * 属于提交前的实时校验，结果随后端状态快速变化，不做缓存，每次都请求最新结果。
 * @param params 类型：{ start_time: string end_time: string exclude_id?: number }；默认值：无；是否必填：必填
 * @returns 类型：Promise<LeaveConflict>
 */
export function checkLeaveConflict(params: {
  start_time: string
  end_time: string
  exclude_id?: number
}) {
  return http
    .get<LeaveConflict>('/leaves/check-conflict', { params })
    .then((res) => res.data)
}

/**
 * GET /api/leaves/{id} 获取请假详情（会话内缓存）。
 * 审批列表中的 instance_id 即请假记录的 approval_id，按后端运行时约定用该值作为路径 id 查询。
 * force=true 可绕过缓存（手动刷新）。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<LeaveDetail>
 */
export function getLeave(id: number, force?: boolean) {
  return cachedGet<LeaveDetail>(`/leaves/${id}`, undefined, { force })
}

/**
 * GET /api/leaves/by-approval/{id} 通过通用审批待办中的审批实例 ID 查看请假详情。
 * 审批列表里拿到的是审批实例 ID，用它直接取对应请假详情，无需先查请假 ID。
 * force=true 可绕过缓存（手动刷新）。
 * @param approvalId 类型：number；默认值：无；是否必填：必填（审批实例 ID）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<LeaveDetail>
 */
export function getLeaveByApproval(approvalId: number, force?: boolean) {
  return cachedGet<LeaveDetail>(`/leaves/by-approval/${approvalId}`, undefined, { force })
}

/**
 * GET /api/leaves/templates 获取本人组织链上已启用的请假审批模板（会话内缓存）。
 * 创建请假时把返回的模板 ID 作为 template_id 提交。
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<LeaveTemplate[]>
 */
export function queryLeaveTemplates(force?: boolean) {
  return cachedGet<LeaveTemplate[]>('/leaves/templates', undefined, { force })
}

/**
 * GET /api/leaves/{id}/attachments/{file_id} 获取一条有效期为五分钟的请假附件下载链接（text/plain 纯文本）。
 * 链接短时有效且每次需重新签发，因此不做会话缓存，避免读到已过期链接。
 * @param id 类型：number；默认值：无；是否必填：必填（请假 ID）
 * @param fileId 类型：number；默认值：无；是否必填：必填（附件文件 ID）
 * @returns 类型：Promise<string>
 */
export function getLeaveAttachmentLink(id: number, fileId: number): Promise<string> {
  return http
    .get<string>(`/leaves/${id}/attachments/${fileId}`, { responseType: 'text' })
    .then((res) => res.data)
}

/**
 * GET /api/leaves/statistics 获取当前用户的请假统计（各状态、各类型数量，会话内缓存）。
 * @param force 是否绕过会话缓存；默认 false，手动刷新时传 true
 * @returns Promise<LeaveStatistics>
 */
export function getLeaveStatistics(force?: boolean): Promise<LeaveStatistics> {
  return cachedGet<LeaveStatistics>('/leaves/statistics', undefined, { force })
}

/**
 * PATCH /api/leaves/{id}/cancel 撤回请假申请（仅本人、仅待审批状态，成功返回 204）。
 * 400 表示状态非待审批，403 表示非本人，错误信息由调用方展示。
 * @param reason 撤回原因（可选，最长 200 字）
 * @returns 类型：Promise<void>
 */
export function cancelLeave(id: number, reason?: string): Promise<void> {
  const body: CancelLeaveRequest | undefined =
    reason !== undefined ? { reason } : undefined
  return http.patch(`/leaves/${id}/cancel`, body).then((res) => {
    invalidate('GET /leaves')
    return res.data
  })
}

/**
 * DELETE /api/leaves/{id} 软删除请假记录（仅本人、仅已驳回/已撤回可删，成功返回 204）。
 * 400 表示当前状态不允许删除，错误信息由调用方展示。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export function deleteLeave(id: number): Promise<void> {
  return http.delete(`/leaves/${id}`).then((res) => {
    invalidate('GET /leaves')
    return res.data
  })
}
