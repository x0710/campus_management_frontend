/** 请假相关常量，供列表标签、详情弹窗等多处复用。 */
 
import type { LeaveType } from '../api/types/leaves'
import type { ApprovalStepStatus } from '../api/types/approvals'

/**
 * 请假相关常量集中定义，供列表标签、详情弹窗等多处复用。
 * 文案走 i18n（key 后缀与类型编码一致），这里仅放与展示样式相关的静态映射。
 */

/** 请假类型 → Tag 配色（夜间模式下 antd Tag 自动适配） */
export const LEAVE_TYPE_COLOR: Record<LeaveType, string> = {
  personal: 'blue',
  sick: 'orange',
  public: 'green',
  other: 'default',
}

/**
 * 请假审批状态 → Tag 配色。
 * 请假状态取自审批实例步骤状态（waiting/pending/approved/rejected/skipped）。
 */
export const LEAVE_STATUS_COLOR: Record<ApprovalStepStatus, string> = {
  waiting: 'default',
  pending: 'processing',
  approved: 'green',
  rejected: 'red',
  skipped: 'orange',
}

/** i18n key 后缀：t(`leaveDetail.type_${type}`) */
export const LEAVE_TYPE_KEY_SUFFIX: Record<LeaveType, string> = {
  personal: 'personal',
  sick: 'sick',
  public: 'public',
  other: 'other',
}

/**
 * 填写请假时间后触发冲突检查的防抖延迟（毫秒）。
 * 时间选择器（日期 + 时分）改动频繁，延迟合并可避免每次改动都请求 check-conflict。
 */
export const LEAVE_CONFLICT_CHECK_DEBOUNCE_MS = 500

/** 请假申请整体状态 → Tag 配色（用于独立详情页页头） */
export const LEAVE_REQUEST_STATUS_COLOR: Record<
  'pending' | 'approved' | 'rejected' | 'cancelled',
  string
> = {
  pending: 'processing',
  approved: 'green',
  rejected: 'red',
  cancelled: 'default',
}
