import type { ApprovalInstanceStep, ApprovalRecordItem } from '../api/types/approvals'

/** 实际节点决定流程顺序，意见按节点 ID 关联，不能用可能重复的 step_order 代替。 */
export function groupApprovalFlow(steps: ApprovalInstanceStep[], records: ApprovalRecordItem[]) {
  const byStep = new Map<number, ApprovalRecordItem[]>()
  for (const record of records) {
    const list = byStep.get(record.instance_step_id) ?? []
    list.push(record)
    byStep.set(record.instance_step_id, list)
  }
  const nodes = [...steps].sort((a, b) => a.step_order - b.step_order).map(step => {
    const opinions = byStep.get(step.id) ?? []
    byStep.delete(step.id)
    return { step, records: opinions.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id) }
  })
  // 接口部分失败或两次读取间发生转交时，仍保留未匹配的历史意见。
  return { nodes, unmatchedRecords: [...byStep.values()].flat().sort((a, b) => a.step_order - b.step_order || a.created_at.localeCompare(b.created_at)) }
}
