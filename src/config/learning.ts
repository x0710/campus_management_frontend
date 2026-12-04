/**
 * 学习中心常量：任务类型、配色、分页与输入限制。
 * 文案统一走 i18n（learningCenter.taskKind_* 等）。
 */
import type { SubmissionStatus } from '../api/types/courseAssignments'

/** 学习任务类型（后端 kind 为字符串，这里给出常用取值与顺序） */
export const LEARNING_TASK_KINDS = ['assignment', 'exam', 'review'] as const

/** 学习任务类型 → Tag 配色 */
export const LEARNING_TASK_KIND_COLOR: Record<string, string> = {
  assignment: 'blue',
  exam: 'red',
  review: 'purple',
}

/** 作业提交状态 → Tag 配色 */
export const SUBMISSION_STATUS_COLOR: Record<SubmissionStatus, string> = {
  pending: 'default',
  submitted: 'processing',
  reviewed: 'green',
}

/** 学习中心分页大小（代码要求 12：每页最多 100 行） */
export const LEARNING_PAGE_SIZE = 10

/** 学分目标允许的输入范围 */
export const CREDIT_TARGET_MIN = 0
export const CREDIT_TARGET_MAX = 1000

/** 作业答案最大长度（后端允许 1-10000 字） */
export const ASSIGNMENT_ANSWER_MAX_LENGTH = 10000

/** 学习任务备注最大长度 */
export const LEARNING_TASK_NOTES_MAX_LENGTH = 500
