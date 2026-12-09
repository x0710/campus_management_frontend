import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createOrganizationOverviewStats } from '../src/utils/organizationOverviewStats.ts'

const average = async () => ({ average_score: '1.25' })

test('组织人数缓存区分职位未就绪与空集合，并复用同一职位集合', async () => {
  const requests = []
  const stats = createOrganizationOverviewStats(async (batch) => {
    requests.push(batch)
    return batch.map(() => ({ member_count: 2 }))
  }, average)
  assert.equal((await stats.load(1, null)).reserveMemberCount, null)
  assert.equal((await stats.load(1, [])).reserveMemberCount, 0)
  const results = await Promise.all([stats.load(1, ['B', 'A']), stats.load(1, ['A', 'B', 'A'])])
  assert.deepEqual(results.map(row => row.reserveMemberCount), [4, 4])
  assert.equal(requests.length, 3)
  assert.deepEqual(requests[2].slice(1).map(item => item.position), ['A', 'B'])
})

test('人数请求失败后可重试，平均分失败时保留人数', async () => {
  let attempts = 0
  let averageAttempts = 0
  const stats = createOrganizationOverviewStats(async () => {
    if (++attempts === 1) throw Error('counts')
    return [{ member_count: 3, ethnic_counts: { 汉族: 2, 苗族: 1 } }]
  }, async () => {
    if (++averageAttempts === 2) throw Error('average')
    return average()
  })
  assert.equal((await stats.load(2, [])).memberCount, null)
  assert.deepEqual(await stats.load(2, []), {
    memberCount: 3, reserveMemberCount: 0, minorityCount: 1, averageScore: null,
  })
  assert.equal((await stats.load(2, [])).averageScore, '1.25')
  assert.equal(attempts, 2)
})

test('刷新后旧请求失败不能驱逐新结果', async () => {
  let fail
  let attempts = 0
  const stats = createOrganizationOverviewStats(async () => {
    if (++attempts === 1) return new Promise((_, reject) => { fail = reject })
    return [{ member_count: 4 }]
  }, average)
  const stale = stats.load(1, [])
  stats.clear()
  await stats.load(1, [])
  fail(Error('stale'))
  await stale
  assert.equal((await stats.load(1, [])).memberCount, 4)
  assert.equal(attempts, 2)
})
