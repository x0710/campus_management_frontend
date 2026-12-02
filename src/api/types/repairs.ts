/**
 * 宿舍报修模块类型定义：工单状态/操作枚举、工单列表项与详情、受理队列统计、
 * 分页查询参数与创建/补充说明/状态变更请求体。
 * 字段名与后端 JSON 完全一致（snake_case）；i64 统一用 number 表示；可空字段用 `| null`。
 *
 * 注意：
 * - 工单列表接口返回通用 PaginatedResponse，列表项为 RepairTicket（不含附件 ID 与操作历史）。
 * - RepairEvent（操作历史条目）由 kind 区分「状态变更 / 补充说明」，
 *   状态变更时 comment 为操作说明（退回原因、处理结果等），补充说明时 comment 为正文。
 * - 附件上传复用文件接口（POST /api/files），本模块只提交并展示附件文件 ID。
 */
import type { PageQuery, CreatedDateQuery } from './common'

/** 工单状态（api.json: RepairStatus）：已提交 / 处理中 / 已处理待确认 / 已关闭 */
export type RepairStatus = 'submitted' | 'in_progress' | 'resolved' | 'closed'

/** 工单状态变更动作（api.json: RepairAction）：接单 / 退回待接单 / 提交处理结果 / 确认关闭 / 重新打开 */
export type RepairAction = 'claim' | 'release' | 'resolve' | 'confirm' | 'reopen'

/** 报修工单（api.json: RepairTicket，列表项即该结构） */
export interface RepairTicket {
  id: number
  /** 提交人用户 ID */
  requester_id: number
  /** 工单归属组织 ID（决定受理队列的可见范围） */
  organization_id: number
  /** 接单人用户 ID；未接单时为 null */
  assignee_id: number | null
  /** 工单标题 */
  title: string
  /** 报修位置（如宿舍楼栋、房间号） */
  location: string
  /** 故障描述 */
  description: string
  status: RepairStatus
  /** 提交时间（RFC3339） */
  created_at: string
  /** 最后更新时间（RFC3339） */
  updated_at: string
}

/** 工单操作历史类型（api.json: RepairEventKind）：状态变更 / 补充说明 */
export type RepairEventKind = 'status' | 'comment'

/** 工单操作历史条目（api.json: RepairEvent） */
export interface RepairEvent {
  /** 事件类型：状态变更或补充说明 */
  kind: RepairEventKind
  /** 操作人用户 ID */
  actor_id: number
  /** 事件发生后的工单状态 */
  status: RepairStatus
  /** 操作说明 / 补充说明正文 */
  comment: string
  /** 事件时间（RFC3339） */
  created_at: string
}

/** 报修工单详情（api.json: RepairDetail = RepairTicket + 附件 ID 列表 + 操作历史） */
export interface RepairDetail extends RepairTicket {
  /** 附件文件 ID 列表（附件下载需再用详情接口的 file_id 换取短时链接） */
  attachment_ids: number[]
  /** 操作历史（接单、退回、提交结果、确认关闭、重新打开等） */
  history: RepairEvent[]
}

/** 受理队列统计（api.json: QueueSummary） */
export interface RepairQueueSummary {
  /** 待接单数量 */
  submitted: number
  /** 处理中数量 */
  in_progress: number
  /** 已处理待确认数量 */
  resolved: number
  /** 已关闭数量 */
  closed: number
  /** 当前由本人接单且正在处理的数量 */
  my_in_progress: number
}

/** 工单分页查询参数（GET /api/repairs 与 GET /api/repairs/queue 共用，提交日期为 UTC） */
export interface RepairQuery extends PageQuery, CreatedDateQuery {
  /** 按工单状态筛选 */
  status?: RepairStatus
  /** 按接单人用户 ID 筛选，可与工单状态组合 */
  assignee_id?: number
  /** 在标题和位置中模糊搜索 */
  keyword?: string
}

/** 创建工单请求（POST /api/repairs） */
export interface RepairCreateRequest {
  /** 工单标题（必填） */
  title: string
  /** 报修位置（必填） */
  location: string
  /** 故障描述（必填） */
  description: string
  /** 附件文件 ID 列表（可选，先用 POST /api/files 上传取得 id） */
  attachment_ids?: number[]
}

/** 补充说明请求（POST /api/repairs/{id}/comments） */
export interface RepairCommentRequest {
  /** 补充说明，1 到 1000 个字符 */
  comment: string
}

/** 状态变更请求（PATCH /api/repairs/{id}/status） */
export interface RepairChangeRequest {
  /** 变更动作（接单 / 退回 / 提交处理结果 / 确认关闭 / 重新打开） */
  action: RepairAction
  /** 操作说明（退回原因、处理结果等） */
  comment?: string
}
