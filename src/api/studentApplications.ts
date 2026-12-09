/**
 * 学生端「我的申请」接口层（过渡实现）。
 *
 * 现状（代码要求 3：禁止改动后端代码）：
 * 校园后端还没有通用的「学生申请」接口，唯一带「审批模板 + 事由 + 附件 + 审批实例」
 * 的创建通道是党建活动的成绩申报 POST /api/party-scores，因此本模块把该通道
 * 包装成学生申请的语义：申请分数固定写 0（STUDENT_APPLICATION_FIXED_SCORE），
 * 页面不展示任何分数字段。后端提供 POST /api/student-applications 后，
 * 只需把本文件各函数改为对应接口，页面与常量无需改动。
 *
 * 使用到的既有接口：
 *   GET  /api/approvals/templates              申请类型（只取启用中的校园模板）
 *   GET  /api/approvals/templates/{id}         申请类型的审批说明
 *   POST /api/party-scores                     提交申请（过渡通道，分数固定 0）
 *   GET  /api/party-scores?user_id=…           我的申请列表（分页）
 *   GET  /api/party-scores/{id}                申请详情（含附件地址）
 *   DELETE /api/approvals/{id}                 撤回申请（按审批实例 ID）
 *
 * 查询走 api/partyScores.ts 的会话缓存；写操作后失效申请列表与审批相关缓存（代码要求 25）。
 */
import { invalidate } from './cache'
import { getApprovalTemplateDetail, queryApprovalTemplates } from './approvalmodel'
import { cancelApproval } from './approvals'
import { createPartyScore, getPartyScore, hydratePartyScoreRows, queryPartyScores } from './partyScores'
import type { ApprovalTemplate, ApprovalTemplateDetail } from './types/approvalmodel'
import type { PaginatedResponse } from './types/common'
import type { PartyScore, PartyScoreDetail, PartyScoreQuery } from './types/partyScores'
import {
  STUDENT_APPLICATION_EXCLUDED_BUSINESS_TYPES,
  STUDENT_APPLICATION_FIXED_SCORE,
  STUDENT_APPLICATION_PAGE_SIZE,
  STUDENT_APPLICATION_TEMPLATE_FETCH_SIZE,
} from '../config/studentApplication'

/** 提交学生申请的表单入参 */
export interface StudentApplicationCreateInput {
  /** 申请类型（审批模板 ID，必填） */
  template_id: number
  /** 申请事由（必填，提交前由调用方 trim） */
  reason: string
  /** 附件文件 ID 列表（必填，无附件传空数组；需先调用 POST /api/files 上传） */
  files: number[]
}

/** 我的申请列表查询参数（page/page_size 为服务端分页，user_id 由本模块补齐） */
export type StudentApplicationQuery = Omit<PartyScoreQuery, 'user_id'>

/**
 * 判断模板是否可作为学生申请类型：启用中且不属于党建侧业务类型。
 * @param template 审批模板（必填）
 * @returns boolean 可作为学生申请类型时返回 true
 */
function isUsableTemplate(template: ApprovalTemplate): boolean {
  return !!template.enabled && !STUDENT_APPLICATION_EXCLUDED_BUSINESS_TYPES.includes(template.business_type)
}

/**
 * 拉取可用作学生申请类型的审批模板（服务端按关键字模糊匹配名称 / 编码）。
 * @param keyword 搜索关键字（可选，空值表示取全部可用模板）
 * @param force 是否绕过会话缓存重新请求（可选，默认 false；手动刷新传 true）
 * @returns Promise<ApprovalTemplate[]> 可用模板列表（必返回，可能为空）
 */
export async function listStudentApplicationTemplates(
  keyword?: string,
  force?: boolean,
): Promise<ApprovalTemplate[]> {
  const res = await queryApprovalTemplates(
    {
      enabled: true,
      page: 1,
      page_size: STUDENT_APPLICATION_TEMPLATE_FETCH_SIZE,
      keyword: keyword?.trim() ? keyword.trim() : undefined,
    },
    force,
  )
  return res.data.filter(isUsableTemplate)
}

/**
 * 拉取申请类型详情（用于展示「审批说明」）。
 * @param templateId 审批模板 ID（必填）
 * @param force 是否绕过会话缓存重新请求（可选，默认 false）
 * @returns Promise<ApprovalTemplateDetail> 模板详情（含描述与审批步骤）
 */
export function getStudentApplicationTemplate(
  templateId: number,
  force?: boolean,
): Promise<ApprovalTemplateDetail> {
  return getApprovalTemplateDetail(templateId, force)
}

/**
 * 提交学生申请。
 * 过渡实现：调用 POST /api/party-scores，申请分数固定为 0；
 * 申请人由后端按登录身份确定，附件随 files 一并提交。
 * @param input 表单入参（template_id / reason / files，均必填）
 * @returns Promise<{ id: number; approval_instance_id: number }> 新建申请 ID 与审批实例 ID
 */
export function createStudentApplication(input: StudentApplicationCreateInput) {
  return createPartyScore({
    template_id: input.template_id,
    requested_score: STUDENT_APPLICATION_FIXED_SCORE,
    reason: input.reason,
    files: input.files,
  })
}

/**
 * 查询本人提交的学生申请（显式按 user_id 过滤，接口不会自动限定当前用户）。
 * 列表摘要缺少 template_id / 时间时用详情接口补齐，便于展示申请类型与提交时间。
 * @param query 查询参数（page / page_size / 日期区间，均可选）
 * @param userId 当前登录用户 ID（必填）
 * @param force 是否绕过会话缓存重新请求（可选，默认 false）
 * @returns Promise<PaginatedResponse<PartyScore>> 分页申请记录
 */
export async function queryMyStudentApplications(
  query: StudentApplicationQuery,
  userId: number,
  force?: boolean,
): Promise<PaginatedResponse<PartyScore>> {
  const res = await queryPartyScores(
    {
      ...query,
      user_id: userId,
      page_size: query.page_size ?? STUDENT_APPLICATION_PAGE_SIZE,
    },
    force,
  )
  return { ...res, data: await hydratePartyScoreRows(res.data, force) }
}

/**
 * 查询学生申请详情（含附件下载地址与审批实例 ID）。
 * @param id 申请 ID（必填）
 * @param force 是否绕过会话缓存重新请求（可选，默认 false）
 * @returns Promise<PartyScoreDetail> 申请详情
 */
export function getStudentApplication(id: number, force?: boolean): Promise<PartyScoreDetail> {
  return getPartyScore(id, force)
}

/**
 * 撤回学生申请：按审批实例 ID 撤销审批并失效相关缓存。
 * 仅审批实例发起人（申请人本人）或拥有 approval.delete 权限的管理员可撤回。
 * @param instanceId 审批实例 ID（必填）
 * @returns Promise<void>
 */
export async function cancelStudentApplication(instanceId: number): Promise<void> {
  await cancelApproval(instanceId)
  // 撤回会改变申请记录的审批状态与流转记录，同步失效列表与详情缓存（代码要求 25）
  invalidate('GET /party-scores')
  invalidate('GET /approvals/')
}
