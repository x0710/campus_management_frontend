import assert from 'node:assert/strict'
import test from 'node:test'
import { listInstances } from '../src/api/approvalInstances.ts'
import { getApprovalRecords } from '../src/api/approvals.ts'
import { http } from '../src/api/http.ts'

test('学校端使用业务数据范围列出实例，查看他人审批意见直接按实例编号请求', async () => {
  const adapter = http.defaults.adapter
  const requests = []
  http.defaults.adapter = async config => {
    requests.push([config.url, config.params])
    const data = config.url === '/leaves' ? [{ id: 9, approval_id: 27, status: 'approved' }]
      : config.url === '/party-scores' ? [
        { id: 8, user_id: 22, approved_score: '2', approval_status: 'approved' },
        { id: 7, approved_score: '-3', approval_instance_id: null },
      ] : []
    return { config, status: 200, data: config.url.endsWith('/records') ? data : { data, total: data.length } }
  }
  try {
    const query = { page: 2, page_size: 20, start_date: '2026-01-01' }
    const leaves = await listInstances('campus', query, true)
    assert.equal(leaves.data[0].instanceId, 27)
    assert.equal(requests[0][1].created_start_date, query.start_date)
    assert.equal(requests[0][1].page, 2)
    const scores = await listInstances('party', query, true)
    assert.deepEqual(scores.data.map(row => row.score.id), [8])
    assert.equal(requests[1][1].start_date, query.start_date)
    await getApprovalRecords(27, true)
    assert.deepEqual(requests.map(([url]) => url), ['/leaves', '/party-scores', '/approvals/27/records'])
  } finally {
    http.defaults.adapter = adapter
  }
})

test('实例意见读取失败时保留后端拒绝原因，成功的空数组才表示没有意见', async () => {
  const adapter = http.defaults.adapter
  try {
    const denied = Object.assign(new Error('该流程不在下级组织范围内'), { response: { status: 403 } })
    http.defaults.adapter = async () => { throw denied }
    await assert.rejects(getApprovalRecords(72, true), error => error === denied)
    http.defaults.adapter = async config => ({ config, status: 200, data: [] })
    assert.deepEqual(await getApprovalRecords(72, true), [])
  } finally {
    http.defaults.adapter = adapter
  }
})
