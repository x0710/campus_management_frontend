/**
 * 宿舍报修模块常量（代码要求 7：常量集中放在 config/，便于复用）。
 *
 * 本文件集中维护：
 * - 工单状态 / 状态变更动作的展示顺序、Tag 配色与按钮样式；
 * - 不同视角（本人 / 受理队列）下按状态可执行的动作；
 * - 列表分页大小、表单与说明的字符上限；
 * - 受理队列统计卡片的字段与文案 key。
 *
 * 文案统一走 i18n 的 `repair.*` 命名空间；本文件只做枚举映射，不写业务文案。
 */
import type {
  RepairAction,
  RepairQueueSummary,
  RepairStatus,
} from '../api/types/repairs'
import type { TranslateFn } from '../i18n'

/** 报修面板视角：mine=本人提交的工单；queue=受理队列（资料端） */
export type RepairPanelMode = 'mine' | 'queue'

/** 工单状态展示顺序（筛选下拉、状态统计卡片共用） */
export const REPAIR_STATUS_ORDER: RepairStatus[] = [
  'submitted',
  'in_progress',
  'resolved',
  'closed',
]

/** 工单状态 → antd Tag 配色（夜间模式由 antd Tag 自动适配） */
export const REPAIR_STATUS_COLOR: Record<RepairStatus, string> = {
  submitted: 'blue',
  in_progress: 'processing',
  resolved: 'gold',
  closed: 'default',
}

/** 工单状态 → 操作历史时间线节点颜色（antd Timeline 预设色） */
export const REPAIR_STATUS_TIMELINE_COLOR: Record<RepairStatus, string> = {
  submitted: 'blue',
  in_progress: 'blue',
  resolved: 'green',
  closed: 'gray',
}

/** 状态变更动作展示顺序（详情弹窗操作按钮共用） */
export const REPAIR_ACTION_ORDER: RepairAction[] = [
  'claim',
  'release',
  'resolve',
  'confirm',
  'reopen',
]

/** 状态变更动作 → 按钮样式配置（类型 + 是否危险操作，颜色统一由 antd 主题控制） */
export const REPAIR_ACTION_BUTTON: Record<
  RepairAction,
  { type: 'primary' | 'default'; danger: boolean }
> = {
  claim: { type: 'primary', danger: false },
  release: { type: 'default', danger: false },
  resolve: { type: 'primary', danger: false },
  confirm: { type: 'primary', danger: false },
  reopen: { type: 'default', danger: false },
}

/** 状态变更动作是否需要填写操作说明（退回原因 / 处理结果） */
export const REPAIR_ACTION_REQUIRES_COMMENT: Record<RepairAction, boolean> = {
  claim: false,
  release: true,
  resolve: true,
  confirm: false,
  reopen: false,
}

/**
 * 工单状态 → 后端允许的动作。
 * 具体按钮还会叠加视角限制，见 REPAIR_MODE_ACTIONS / getRepairActions。
 */
export const REPAIR_STATUS_ACTIONS: Record<RepairStatus, RepairAction[]> = {
  submitted: ['claim'],
  in_progress: ['release', 'resolve'],
  resolved: ['confirm'],
  closed: ['reopen'],
}

/**
 * 视角 → 该视角下可展示的动作。
 * - mine：提交人视角，只保留「确认关闭 / 重新打开」；
 * - queue：受理人视角，展示接单 / 退回 / 提交处理结果 / 确认关闭 / 重新打开；
 *   具体动作是否真正允许仍由后端按权限与当前状态校验（403 / 409 由页面提示）。
 */
export const REPAIR_MODE_ACTIONS: Record<RepairPanelMode, RepairAction[]> = {
  mine: ['confirm', 'reopen'],
  queue: ['claim', 'release', 'resolve', 'confirm', 'reopen'],
}

/** 工单列表每页条数（代码要求 12：每页最多 100 行） */
export const REPAIR_PAGE_SIZE = 100

/** 新建工单表单字段长度上限 */
export const REPAIR_TITLE_MAX_LENGTH = 120
export const REPAIR_LOCATION_MAX_LENGTH = 128
export const REPAIR_DESCRIPTION_MAX_LENGTH = 2000
/** 补充说明 / 操作说明长度上限（后端限制 1-1000 字） */
export const REPAIR_COMMENT_MAX_LENGTH = 1000

/** 单张工单最多可上传的附件数量 */
export const REPAIR_ATTACHMENT_MAX_COUNT = 5

/** 受理队列统计卡片：字段 + i18n 文案 key（5 个数量卡片） */
export const REPAIR_SUMMARY_FIELDS: {
  key: keyof RepairQueueSummary
  labelKey: string
}[] = [
  { key: 'submitted', labelKey: 'repair.summary_submitted' },
  { key: 'in_progress', labelKey: 'repair.summary_in_progress' },
  { key: 'resolved', labelKey: 'repair.summary_resolved' },
  { key: 'closed', labelKey: 'repair.summary_closed' },
  { key: 'my_in_progress', labelKey: 'repair.summary_my_in_progress' },
]

/**
 * 工单状态展示文案
 * @param status 类型：RepairStatus；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string
 */
export function getRepairStatusLabel(status: RepairStatus, t: TranslateFn): string {
  return t(`repair.status_${status}`)
}

/**
 * 状态变更动作展示文案
 * @param action 类型：RepairAction；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string
 */
export function getRepairActionLabel(action: RepairAction, t: TranslateFn): string {
  return t(`repair.action_${action}`)
}

/**
 * 计算当前状态下、当前视角可执行的动作（状态限制与视角限制取交集）
 * @param status 类型：RepairStatus；默认值：无；是否必填：必填
 * @param mode 类型：RepairPanelMode；默认值：无；是否必填：必填
 * @returns 类型：RepairAction[]（按 REPAIR_ACTION_ORDER 排序）
 */
export function getRepairActions(
  status: RepairStatus,
  mode: RepairPanelMode,
): RepairAction[] {
  const allowedByMode = REPAIR_MODE_ACTIONS[mode]
  return REPAIR_ACTION_ORDER.filter(
    (action) =>
      REPAIR_STATUS_ACTIONS[status].includes(action) && allowedByMode.includes(action),
  )
}
