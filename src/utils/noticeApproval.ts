/** 审批类通知解析：只识别后端给出的明确审批编号。 */

import type { Notice } from '../api/types/notices'

export function parseApprovalNotice(notice: Pick<Notice, 'category' | 'content'>) {
  if (notice.category !== 'approval') return null
  const readId = (pattern: RegExp) => {
    const value = Number(pattern.exec(notice.content)?.[1])
    return Number.isSafeInteger(value) && value > 0 ? value : undefined
  }
  return {
    stepId: readId(/步骤编号\s*[:：]\s*(\d+)(?!\d)/),
    instanceId: readId(/审批编号\s*[:：]\s*(\d+)(?!\d)/),
  }
}
