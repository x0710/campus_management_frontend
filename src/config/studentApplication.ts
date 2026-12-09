/**
 * 学生端「我的申请」相关常量（代码要求 7：常量统一放 config/）。
 *
 * 过渡实现说明（代码要求 3：不改后端）：
 * 校园后端暂未提供通用的「学生申请」接口，因此本页暂借党建活动的成绩申报通道
 * （POST /api/party-scores）创建审批实例，申请分数固定写 0，页面上不展示任何分数字段。
 * 后端补齐 POST /api/student-applications 后，只需替换 api/studentApplications.ts 的实现，
 * 本文件与页面无需改动。
 */

/** 申请书每页展示条数（代码要求 12：表格单页最多 100 行） */
export const STUDENT_APPLICATION_PAGE_SIZE = 100

/** 单次申请最多可上传的附件数量 */
export const STUDENT_APPLICATION_MAX_FILES = 10

/** 申请事由的最大字数（后端未限制，前端按 1 万字限制，代码要求 36） */
export const STUDENT_APPLICATION_REASON_MAX_LENGTH = 10_000

/** 申请类型输入搜索的防抖时长（毫秒）：停止输入 1 秒后再请求服务端模糊匹配 */
export const STUDENT_APPLICATION_TEMPLATE_SEARCH_DEBOUNCE_MS = 1000

/** 申请类型候选模板一次性拉取条数（后端单页上限 100） */
export const STUDENT_APPLICATION_TEMPLATE_FETCH_SIZE = 100

/**
 * 过渡方案固定申请分数：借用 /api/party-scores 时必填，写 0 表示不计任何积分。
 * 审批人核定后后端可能回写为其他值，因此页面上不展示分数，避免误解。
 */
export const STUDENT_APPLICATION_FIXED_SCORE = '0'

/**
 * 学生端申请不展示的审批模板业务类型：
 * - party：党建成绩申报，与学生申请互不混入（与审批指南口径一致）；
 * - leave：请假已有独立模块（学生端「请假申请」）与独立模板链，避免重复入口。
 */
export const STUDENT_APPLICATION_EXCLUDED_BUSINESS_TYPES: readonly string[] = ['party', 'leave']

/**
 * 学生申请审批状态：
 * - pending：审核中（审批尚未产生最终结果）
 * - approved：已通过（全部环节完成）
 * - rejected：已驳回（审批记录中存在驳回决定）
 * - cancelled：已撤回（申请人撤销）
 */
export type StudentApplicationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

/** 审批状态 → antd Tag 配色（亮色 / 夜间模式均使用预设语义色） */
export const STUDENT_APPLICATION_STATUS_COLOR: Record<StudentApplicationStatus, string> = {
  pending: 'processing',
  approved: 'success',
  rejected: 'error',
  cancelled: 'default',
}

/** 审批状态 → 提示条类型（与状态标签语义保持一致） */
export const STUDENT_APPLICATION_STATUS_ALERT_TYPE: Record<
  StudentApplicationStatus,
  'info' | 'success' | 'error'
> = {
  pending: 'info',
  approved: 'success',
  rejected: 'error',
  cancelled: 'info',
}

/**
 * 申请中心页签：请假申请沿用原有请假接口与表单，其他申请走后端审批模板。
 * 页签值写入 URL（?tab=…），刷新与从详情页返回时仍停留在原页签。
 */
export const STUDENT_APPLY_TAB_LEAVE = 'leave'

/** 申请中心「其他申请」页签值 */
export const STUDENT_APPLY_TAB_GENERAL = 'general'

/** 申请中心页签的 URL 查询参数名 */
export const STUDENT_APPLY_TAB_QUERY_KEY = 'tab'

/** 申请中心默认页签：请假是学生最高频的申请，默认落在请假页签 */
export const STUDENT_APPLY_DEFAULT_TAB = STUDENT_APPLY_TAB_LEAVE

/**
 * 判断 URL 中的页签值是否合法。
 * @param value 类型：string | null；默认值：无；是否必填：必填（URL 中的 tab 参数）
 * @returns 类型：boolean；是否为受支持的页签
 */
export function isStudentApplyTab(value: string | null): value is 'leave' | 'general' {
  return value === STUDENT_APPLY_TAB_LEAVE || value === STUDENT_APPLY_TAB_GENERAL
}
