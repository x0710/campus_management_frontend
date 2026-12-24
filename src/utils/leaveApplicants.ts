import { mapInBatches } from './mapInBatches'

/** 相同审批实例只查一次。404 表示非请假业务，其他错误保留未知申请人的行。 */
export async function resolveLeaveApplicants<T extends { instance_id: number }>(
  steps: readonly T[],
  lookup: (id: number) => Promise<{ user_id: number }>,
  isNotFound: (reason: unknown) => boolean,
  isCurrent: () => boolean,
) {
  const applicants = new Map<number, number | null>()
  const ids = [...new Set(steps.map(step => step.instance_id))]
  await mapInBatches(ids, async id => {
    if (!isCurrent()) return
    try {
      applicants.set(id, (await lookup(id)).user_id)
    } catch (error) {
      if (!isNotFound(error)) applicants.set(id, null)
    }
  }, 8)
  if (!isCurrent()) return []
  return steps.flatMap(step => {
    const applicant_id = applicants.get(step.instance_id)
    return applicant_id === undefined ? [] : [{ ...step, applicant_id }]
  })
}
