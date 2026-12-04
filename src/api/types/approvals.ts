/**
 * 审批实例模块类型定义：审批步骤状态/决定枚举、审批步骤条目、提交审批结果请求体与待办查询参数。
 * 供 api/approvals.ts 的请求函数与各视图复用。
 */

import type { CreatedDateQuery, PageQuery } from './common'

/** 审批步骤状态（api.json: ApprovalInstanceStepStatus；DB enum waiting/pending/approved/rejected/skipped） */
export type ApprovalStepStatus = 'waiting' | 'pending' | 'approved' | 'rejected' | 'skipped'

/** 审批决定（api.json: ApprovalRecordStatus；注意落库值 approve 由后端映射，前端仍传 agree） */
export type ApprovalDecision = 'agree' | 'reject' | 'transfer'

/** 审批步骤条目（api.json: ApprovalInstanceStep，GET /api/approvals 与 GET /api/party-scores/approvals 共用） */
export interface ApprovalInstanceStep {
  id: number
  instance_id: number
  /** 审批步骤所属组织 ID */
  organization_id: number
  step_order: number
  approver_id: number
  status: ApprovalStepStatus
  started_at: string
  finished_at: string | null
  /** 创建时间（RFC3339） */
  created_at: string
}

/** 审批意见记录（api.json: ApprovalRecordItem） */
export interface ApprovalRecordItem {
  id: number
  instance_id: number
  instance_step_id: number
  step_order: number
  operator_id: number
  decision: ApprovalDecision
  comment: string
  transfer_to: number | null
  created_at: string
}

/** PUT /api/approvals 请求体（api.json: ApprovalStepResultDto） */
export interface ApprovalStepResult {
  approval_instance_step_id: number
  /** 服务端会以当前登录用户覆盖该字段，契约要求必传 */
  user_id: number
  instance_id: number
  step_order: number
  decision: ApprovalDecision
  transfer_to?: number | null
  comment: string
}

/** GET /api/approvals 分页查询审批模板参数 */
export interface ApprovalTodoQuery extends CreatedDateQuery {
  /** 不传 approver_id/applicant_id 时，后端默认按"我的待办（approver_id=自己）"过滤 */
  approver_id?: number
  applicant_id?: number
  /** 按审批步骤所属组织 ID 精确筛选 */
  organization_id?: number
  status?: ApprovalStepStatus
  page?: number
  page_size?: number
}

/** 审批模板下拉选项（api.json: TemplateOption） */
export interface ApprovalTemplateOption {
  id: number
  /** 模板编码 */
  code: string
  /** 模板名称 */
  name: string
  /** 业务类型 */
  business_type: string
  organization_id: number
  organization_name: string
  /** 模板步骤数 */
  step_count: number
}

/**
 * 审批模板下拉选项分页（api.json: TemplateOptionsPage）。
 * 按模板 ID 降序返回；next_before_id 为下一页游标，为 null 表示已到末页。
 */
export interface ApprovalTemplateOptionsPage {
  items: ApprovalTemplateOption[]
  next_before_id: number | null
}

/** GET /api/approvals/templates/options 查询参数（均可选） */
export interface ApprovalTemplateOptionsQuery {
  /** 按名称或编码模糊搜索 */
  keyword?: string
  business_type?: string
  /** 按所属组织过滤；不传时按当前用户数据范围过滤 */
  organization_id?: number
  /** 是否只查启用模板，默认由后端决定 */
  enabled?: boolean
  /** 上一页返回的 next_before_id，作为本次游标 */
  before_id?: number
  limit?: number
}

/**
 * GET /api/users/{uid}/approvals 查询参数。
 * 申请人固定取路径 uid，查询中的 applicant_id / approver_id 会被后端忽略。
 */
export interface UserApprovalQuery extends PageQuery, CreatedDateQuery {
  /** 按审批步骤所属组织 ID 筛选 */
  organization_id?: number
  status?: ApprovalStepStatus
}
