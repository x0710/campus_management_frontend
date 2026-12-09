import assert from 'node:assert/strict'
import test from 'node:test'
import { groupApprovalFlow } from '../src/utils/approvalFlow.ts'
import { getApprovalInstanceSteps } from '../src/api/approvals.ts'
import { http } from '../src/api/http.ts'

test('实际节点按顺序完整展示，保留无意见节点，同顺序的转交节点按 ID 匹配', () => {
  const steps = [
    { id: 4, step_order: 3, status: 'waiting' },
    { id: 1, step_order: 1, status: 'approved' },
    { id: 2, step_order: 2, status: 'approved' },
    { id: 3, step_order: 2, status: 'pending' },
  ]
  const records = [
    { id: 11, instance_step_id: 2, step_order: 2, decision: 'transfer', created_at: '2026-12-09T10:00:00Z' },
    { id: 10, instance_step_id: 2, step_order: 2, decision: 'agree', created_at: '2026-12-09T09:00:00Z' },
  ]
  const result = groupApprovalFlow(steps, records)
  assert.deepEqual(result.nodes.map(({ step }) => step.id), [1, 2, 3, 4])
  assert.deepEqual(result.nodes.map(({ records }) => records.map(r => r.id)), [[], [10, 11], [], []])
  assert.deepEqual(result.unmatchedRecords, [])
  assert.equal(steps[0].id, 4)
  assert.equal(records[0].id, 11)
  assert.deepEqual(groupApprovalFlow([], records).unmatchedRecords.map(r => r.id), [10, 11])
})

test('实际节点查询使用只读实例接口，不查询当前用户待办，也不推进流程', async () => {
  const original = http.defaults.adapter
  const calls = []
  const steps = [{ id: 1, instance_id: 876171613518144, step_order: 1, status: 'pending' }]
  http.defaults.adapter = async config => {
    calls.push(config)
    return { config, status: 200, data: steps }
  }
  try {
    assert.deepEqual(await getApprovalInstanceSteps(876171613518144, true), steps)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].method, 'get')
    assert.equal(calls[0].url, '/approvals/876171613518144/steps')
    assert.equal(calls[0].params, undefined)
    http.defaults.adapter = async () => { throw new Error('无权查看该流程') }
    await assert.rejects(getApprovalInstanceSteps(876171613518144, true), /无权查看该流程/)
  } finally {
    http.defaults.adapter = original
  }
})
