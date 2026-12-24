import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveLeaveApplicants } from '../src/utils/leaveApplicants.ts'

test('审批列表复用实例查询，保留步骤顺序，区分非请假实例与临时失败', async () => {
  const calls = []
  const steps = [1, 2, 3, 1].map(instance_id => ({ instance_id }))
  const result = await resolveLeaveApplicants(steps, async id => {
    calls.push(id)
    if (id === 2) throw 404
    if (id === 3) throw 503
    return { user_id: 10 }
  }, reason => reason === 404, () => true)
  assert.deepEqual(calls, [1, 2, 3])
  assert.deepEqual(result.map(row => row.applicant_id), [10, null, 10])
})

test('切换查询后停止发起后续批次并丢弃旧结果', async () => {
  let current = true
  let calls = 0
  const steps = Array.from({ length: 100 }, (_, instance_id) => ({ instance_id }))
  const result = await resolveLeaveApplicants(steps, async () => {
    calls++
    await Promise.resolve()
    current = false
    return { user_id: 10 }
  }, () => false, () => current)
  assert.equal(calls, 8)
  assert.deepEqual(result, [])
})
