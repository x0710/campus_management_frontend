/**
 * 宿舍报修接口（后端 /api/repairs）：
 * - GET   /api/repairs                                  分页查询本人提交的工单（需登录）
 * - POST  /api/repairs                                  提交工单（成功 201 返回新工单 ID）
 * - GET   /api/repairs/queue                            按授权组织范围查看待处理工单（需登录）
 * - GET   /api/repairs/queue/summary                    查看受理队列各状态数量与本人办理数（需登录）
 * - GET   /api/repairs/{id}                             工单详情（状态、附件 ID、操作历史；需登录）
 * - GET   /api/repairs/{id}/attachments/{file_id}       换取 5 分钟有效的附件下载链接（需登录）
 * - POST  /api/repairs/{id}/comments                    提交人/接单人在未关闭工单中补充说明（204）
 * - PATCH /api/repairs/{id}/status                      接单、退回、提交处理结果、确认关闭、重新打开（204）
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 写操作（提交工单/补充说明/状态变更）后失效 'GET /repairs' 前缀，
 * 同时清掉列表、受理队列、统计与详情的缓存，保证下次读取拿到最新数据。
 *
 * 注意：
 * - 附件先通过文件上传接口（POST /api/files）上传拿到文件 ID，再放入 attachment_ids 提交；
 *   下载时用附件链接接口换取短时 URL，该链接仅 5 分钟有效，故不写入会话缓存。
 * - 状态枚举为 submitted / in_progress / resolved / closed，
 *   状态变更动作为 claim / release / resolve / confirm / reopen；
 *   当前状态不支持该动作时后端返回 409，无权限返回 403，错误信息由调用方展示。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PaginatedResponse } from './types/common'
import type {
  RepairChangeRequest,
  RepairCommentRequest,
  RepairCreateRequest,
  RepairDetail,
  RepairQuery,
  RepairQueueSummary,
  RepairTicket,
} from './types/repairs'

/**
 * GET /api/repairs 分页查询本人提交的工单（force=true 绕过会话缓存）
 * @param params 类型：RepairQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<RepairTicket>>
 */
export function queryRepairs(params: RepairQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<RepairTicket>>(
    '/repairs',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/repairs 提交一张宿舍报修工单，返回新工单 ID
 * @param body 类型：RepairCreateRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createRepair(body: RepairCreateRequest): Promise<number> {
  const res = await http.post<number>('/repairs', body)
  invalidate('GET /repairs')
  return res.data
}

/**
 * GET /api/repairs/queue 按授权的组织范围分页查询待处理工单（force=true 绕过会话缓存）
 * @param params 类型：RepairQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<RepairTicket>>
 */
export function queryRepairQueue(params: RepairQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<RepairTicket>>(
    '/repairs/queue',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/repairs/queue/summary 查看本人可见受理队列的各状态数量与本人办理数（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<RepairQueueSummary>
 */
export function getRepairQueueSummary(force?: boolean) {
  return cachedGet<RepairQueueSummary>('/repairs/queue/summary', undefined, { force })
}

/**
 * GET /api/repairs/{id} 获取工单详情：当前状态、附件文件 ID 与操作历史（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<RepairDetail>
 */
export function getRepair(id: number, force?: boolean) {
  return cachedGet<RepairDetail>(`/repairs/${id}`, undefined, { force })
}

/**
 * GET /api/repairs/{id}/attachments/{file_id} 获取一条有效期为五分钟的附件下载链接（text/plain 纯文本）。
 * 链接短时有效且每次需重新签发，因此不做会话缓存，避免读到已过期链接。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param fileId 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<string>
 */
export function getRepairAttachmentLink(id: number, fileId: number): Promise<string> {
  return http
    .get<string>(`/repairs/${id}/attachments/${fileId}`, { responseType: 'text' })
    .then((res) => res.data)
}

/**
 * POST /api/repairs/{id}/comments 提交人/当前接单人在未关闭工单中补充说明（成功返回 204）
 * 409 表示工单已关闭，403 表示无权操作，错误信息由调用方展示。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：RepairCommentRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function addRepairComment(
  id: number,
  body: RepairCommentRequest,
): Promise<void> {
  await http.post(`/repairs/${id}/comments`, body)
  invalidate('GET /repairs')
}

/**
 * PATCH /api/repairs/{id}/status 变更工单状态：接单、说明原因后退回待接单、提交处理结果、确认关闭或重新打开（成功返回 204）
 * 409 表示当前状态不支持该动作，403 表示无权操作，错误信息由调用方展示。
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：RepairChangeRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function changeRepairStatus(
  id: number,
  body: RepairChangeRequest,
): Promise<void> {
  await http.patch(`/repairs/${id}/status`, body)
  invalidate('GET /repairs')
}
