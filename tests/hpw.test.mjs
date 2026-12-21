import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reactionTotal, toCapsule, toPost } from '../src/api/hpw/adapt.ts'
import { derived, field, subscribe } from '../src/store/hpw/state.ts'
import { activityByDay, checkInStreak } from '../src/utils/hpw/activity.ts'

test('校园墙兼容未返回个人回应的旧帖子，保留展示昵称和本人标识', () => {
  const post = {
    id: 42,
    nickname: '匿名同学',
    is_mine: false,
    content: '校园动态',
    category: 'daily',
    comments_enabled: true,
    resolved: false,
    expires_at: null,
    pinned_comment_id: null,
    created_at: '2026-12-21T16:00:00Z',
    hugs: 1,
    understands: 2,
    cheers: 3,
    sames: 4,
  }
  const view = toPost(post, 7)
  assert.equal(view.user_id, 0)
  assert.equal(view.nickname, post.nickname)
  assert.equal(reactionTotal(view), 10)
  assert.equal(toPost({ ...post, is_mine: true }, 7).user_id, 7)
})

test('未解锁的时间胶囊保留后端锁定状态', () => {
  const capsule = toCapsule(
    {
      id: 9,
      title: '未来',
      unlocked: false,
      content: null,
      created_at: '2026-01-01T00:00:00Z',
      unlock_at: '2026-02-01T00:00:00Z',
    },
    7,
  )
  assert.equal(capsule.unlocked, false)
  assert.equal(capsule.content, '')
})

test('校园墙本地收藏随数组修改和整体替换更新，取消订阅后停止写入', () => {
  const saved = field([])
  const total = derived(() => saved.value.length)
  const snapshots = []
  const stop = subscribe(saved, (ids) => snapshots.push(ids), { deep: true })
  saved.value.push(27)
  saved.value.push(28)
  assert.equal(total.value, 2)
  saved.value = [28]
  stop()
  saved.value.push(29)
  assert.deepEqual(snapshots, [[27], [27, 28], [28]])
})

test('个人活跃记录按北京时间归日、去重并隔离账号', () => {
  const event = { id: 'post:1', user_id: 7, kind: 'post', created_at: '2026-12-21T16:01:00Z' }
  const days = activityByDay([event, event, { ...event, user_id: 8, id: 'post:2' }], 7)
  assert.deepEqual([...days], [['2026-12-22', { posts: 1, replies: 0 }]])
  assert.equal(checkInStreak(['2026-12-31', '2027-01-01'], '2027-01-02'), 2)
})
