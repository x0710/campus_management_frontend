import { observable, derived, field } from './state'
import * as api from '../../api/hpw/wall'
import {
  toPost,
  toComment,
  toTopic,
  toAnswer,
  toBottle,
  toCapsule,
  type AnswerView,
  type BottleView,
  type CapsuleView,
  type CommentView,
  type PostView,
} from '../../api/hpw/adapt'
import { token, currentUser } from '../../api/hpw/session'
import type { Topic, Category, BottleKind, Reaction } from '../../types/hpw'

// API 模式的数据仓库。演示模式不走这里，界面仍读 data.ts 的本机库。
//
// 约定：
// - 所有 load 函数在没登录时直接返回，不抛错。
// - 分页是服务端分页，posts 会按需累加；切换分类或搜索时 reset。
// - 搜索只能搜「已加载的页」，后端没有搜索接口。

export const wall = observable({
  // 广场
  posts: [] as PostView[],
  page: 1,
  pageSize: 8,
  total: 0,
  totalPages: 0,
  loading: false,
  error: '',
  category: 'all' as string,
  // 详情
  detail: null as PostView | null,
  detailLoading: false,
  detailError: '',
  comments: [] as CommentView[],
  /** 每个帖子的评论总数：列表页用它显示「N 条评论」（后端列表不带这个字段） */
  commentCounts: {} as Record<number, number>,
  // 话题
  today: null as Topic | null,
  todayAnswerCount: 0,
  hasAnswered: false,
  topics: [] as Topic[],
  answers: [] as AnswerView[],
  /** 当前 answers 属于哪个话题：切换话题时用来丢弃过期响应、避免空白重复请求 */
  answersTopicId: null as number | null,
  answersLoading: false,
  // 我的发布
  myPosts: [] as PostView[],
  // 漂流瓶
  bottles: [] as BottleView[],
  caughtBottle: null as BottleView | null,
  bottleReplies: [] as Awaited<ReturnType<typeof api.listBottleReplies>>['data'],
  // 时间胶囊
  capsules: [] as CapsuleView[],
})

export const hasMorePosts = derived(() => wall.page < wall.totalPages)

const meId = () => currentUser.value?.uid ?? null

/**
 * 请求序号：切分类 / 刷新 / 发帖后的重载会互相覆盖。
 * 只有最后发出的那个请求能写状态，旧请求即使晚到也直接丢弃，
 * 避免「新分类被旧分类数据覆盖」和「刷新被 loading 静默吞掉」。
 */
let postsSeq = 0

/** 加载/追加广场帖子。reset=true 时从第一页重来。 */
export async function loadPosts(reset = false) {
  const auth = token.value
  if (!auth) return
  const seq = ++postsSeq
  const page = reset ? 1 : wall.page + 1
  const category = wall.category
  wall.loading = true
  wall.error = ''
  try {
    const result = await api.listPosts(auth, {
      page,
      pageSize: wall.pageSize,
      category: category === 'all' ? undefined : category,
    })
    // 已经有更新的请求发出：这一份结果对应的是旧分类/旧页码，不能写回
    if (seq !== postsSeq) return
    const items = result.data.map((p) => toPost(p, meId()))
    wall.posts = reset ? items : [...wall.posts, ...items]
    wall.page = result.page
    wall.total = result.total
    wall.totalPages = result.total_pages
  } catch (error) {
    if (seq === postsSeq) wall.error = readableError(error)
  } finally {
    if (seq === postsSeq) wall.loading = false
  }
}

/** 切换分类：清空并重载。 */
export async function setCategory(category: string) {
  if (wall.category === category) return
  wall.category = category
  wall.posts = []
  wall.page = 0
  wall.totalPages = 0
  await loadPosts(true)
}

/** 刷新当前已加载的内容（写操作成功后调用）。 */
export async function refreshPosts() {
  const pages = Math.max(1, wall.page)
  if (!token.value) return
  for (let i = 0; i < pages; i += 1) await loadPosts(i === 0)
}

export async function loadPostDetail(id: number) {
  if (!token.value) return
  wall.detailLoading = true
  wall.detailError = ''
  wall.detail = null
  wall.comments = []
  try {
    const [post, comments] = await Promise.all([
      api.getPost(token.value, id),
      api.listComments(token.value, id, { page: 1, pageSize: 50 }),
    ])
    wall.detail = toPost(post, meId())
    wall.comments = comments.data.map((c) => toComment(c, id, meId()))
    if (typeof comments.total === 'number') wall.commentCounts[id] = comments.total
  } catch (error) {
    wall.detailError = readableError(error)
  } finally {
    wall.detailLoading = false
  }
}

/**
 * 只取一条评论来拿总数：列表页每张卡一个轻请求，避免把整页评论都拉下来。
 */
export async function ensureCommentCount(postId: number): Promise<number | undefined> {
  if (!token.value) return undefined
  if (typeof wall.commentCounts[postId] === 'number') return wall.commentCounts[postId]
  const page = await api.listComments(token.value, postId, { page: 1, pageSize: 1 })
  if (typeof page.total === 'number') wall.commentCounts[postId] = page.total
  return wall.commentCounts[postId]
}

export async function sendComment(postId: number, content: string, anonymous: boolean) {
  if (!token.value) return
  await api.createComment(token.value, postId, { content, anonymous })
  const comments = await api.listComments(token.value, postId, { page: 1, pageSize: 50 })
  wall.comments = comments.data.map((c) => toComment(c, postId, meId()))
  if (typeof comments.total === 'number') wall.commentCounts[postId] = comments.total
}

export async function reactTo(postId: number, kind: Reaction) {
  if (!token.value) return
  await api.setReaction(token.value, postId, kind)
  await reloadOne(postId)
}

export async function clearReaction(postId: number) {
  if (!token.value) return
  await api.setReaction(token.value, postId, null)
  await reloadOne(postId)
}

async function reloadOne(postId: number) {
  if (!token.value) return
  const post = await api.getPost(token.value, postId)
  const adapted = toPost(post, meId())
  const index = wall.posts.findIndex((p) => p.id === postId)
  if (index >= 0) wall.posts[index] = adapted
  if (wall.detail?.id === postId) wall.detail = adapted
}

export async function deletePost(id: number) {
  if (!token.value) return
  await api.deletePost(token.value, id)
  wall.posts = wall.posts.filter((p) => p.id !== id)
  wall.total = Math.max(0, wall.total - 1)
  invalidateAllPosts()
  if (wall.detail?.id === id) wall.detail = null
}

export async function deleteComment(commentId: number) {
  if (!token.value) return
  await api.deleteComment(token.value, commentId)
  wall.comments = wall.comments.filter((c) => c.id !== commentId)
  const ownerId = wall.detail?.id
  if (ownerId && wall.commentCounts[ownerId] !== undefined)
    wall.commentCounts[ownerId] = Math.max(0, wall.commentCounts[ownerId] - 1)
  const post = wall.detail
  if (post?.pinned_comment_id === commentId) post.pinned_comment_id = null
}

export async function pinComment(postId: number, commentId: number | null) {
  if (!token.value) return
  await api.pinComment(token.value, postId, commentId)
  if (wall.detail?.id === postId) wall.detail.pinned_comment_id = commentId
}

export async function resolvePost(postId: number, resolved: boolean) {
  if (!token.value) return
  await api.resolvePost(token.value, postId, resolved)
  if (wall.detail?.id === postId) wall.detail.resolved = resolved
  const index = wall.posts.findIndex((p) => p.id === postId)
  if (index >= 0) wall.posts[index].resolved = resolved
}

/** 发布帖子。成功后刷新第一页。 */
export async function publishPost(input: {
  category: Category
  content: string
  anonymous: boolean
  comments_enabled: boolean
  lifetime: number
}) {
  if (!token.value) return 0
  const id = await api.createPost(token.value, {
    category: input.category,
    content: input.content,
    anonymous: input.anonymous,
    comments_enabled: input.comments_enabled,
    lifetime_hours: input.lifetime || undefined,
  })
  invalidateAllPosts()
  await loadPosts(true)
  return id
}

/** 今日话题 + 往期列表。 */
export async function loadTopics() {
  if (!token.value) return
  try {
    const [today, list] = await Promise.all([
      api.getTodayTopic(token.value).catch(() => null),
      api.listTopics(token.value, { page: 1, pageSize: 30 }),
    ])
    wall.today = today ? toTopic(today) : null
    wall.todayAnswerCount = today?.answer_count ?? 0
    wall.hasAnswered = today?.has_answered ?? false
    wall.topics = list.data.map(toTopic)
  } catch {
    /* 话题区失败不应影响广场 */
  }
}

/** 回答请求序号：快速切话题时只接受最后一次请求的结果。 */
let answersSeq = 0

export async function loadAnswers(topicId: number) {
  const auth = token.value
  if (!auth) return
  const seq = ++answersSeq
  wall.answersLoading = true
  try {
    const result = await api.listAnswers(auth, topicId, { page: 1, pageSize: 100 })
    if (seq !== answersSeq) return
    wall.answers = result.data.map((a) => toAnswer(a, topicId, meId()))
    wall.answersTopicId = topicId
  } catch {
    if (seq === answersSeq) {
      wall.answers = []
      wall.answersTopicId = topicId
    }
  } finally {
    if (seq === answersSeq) wall.answersLoading = false
  }
}

export async function sendAnswer(topicId: number, content: string, anonymous: boolean) {
  if (!token.value) return
  await api.createAnswer(token.value, topicId, { content, anonymous })
  await Promise.all([loadAnswers(topicId), loadTopics()])
}

export async function deleteAnswer(answerId: number, topicId: number) {
  if (!token.value) return
  await api.deleteAnswer(token.value, answerId)
  await Promise.all([loadAnswers(topicId), loadTopics()])
}

/** 我的发布：后端支持 mine=true，直接拿自己的帖子。 */
export async function loadMyPosts() {
  if (!token.value) return
  try {
    const result = await api.listPosts(token.value, { page: 1, pageSize: 100, mine: true })
    wall.myPosts = result.data.map((p) => toPost(p, meId()))
  } catch {
    wall.myPosts = []
  }
}

/** 后端错误正文是纯文本，直接用；网络错误给出可操作提示。 */
export function readableError(error: unknown): string {
  const status = (error as { status?: number }).status
  const message = (error as Error)?.message || '请求失败'
  if (status === 401) return '登录已失效，请重新登录'
  if (status === 403) return '没有权限执行该操作'
  if (status === 404) return '内容不存在或已删除'
  if (/fetch|network|Failed/i.test(message)) return '连不上后端，请检查网络或证书是否已信任'
  return message
}

// ---------------- 全量索引（给前端搜索用） ----------------
// 后端没有搜索接口，keyword/q/search 参数都会被静默忽略。
// 做法：一次把所有分页拉完（每页 100，最多 50 页兜底），在内存里过滤。
// 现在总共十几条帖子，一次请求就够；数据涨到上千条需要后端加搜索。

export const allPosts = field<PostView[]>([])
export const allPostsLoaded = field(false)
export const allPostsLoading = field(false)
export const allPostsError = field('')

let allPostsSeq = 0
let allPostsPromise: Promise<void> | null = null

/**
 * 拉全量索引。返回同一个「在飞 Promise」：搜索等调用方 await 之后拿到的一定是
 * 加载完成的数据，不会再出现「全量还没好 → 搜索 0 条 → 加载完也不重算」。
 * 失败会写 allPostsError（原先的 catch 是静默的，界面拿不到任何提示）。
 */
export function ensureAllPosts(): Promise<void> {
  const auth = token.value
  if (!auth || allPostsLoaded.value) return Promise.resolve()
  if (allPostsPromise) return allPostsPromise
  const seq = allPostsSeq
  allPostsLoading.value = true
  allPostsError.value = ''
  allPostsPromise = (async () => {
    try {
      const collected: PostView[] = []
      for (let page = 1; ; page += 1) {
        const result = await api.listPosts(auth, { page, pageSize: 100 })
        collected.push(...result.data.map((p) => toPost(p, meId())))
        if (page >= result.total_pages || page >= 50 || !result.data.length) break
      }
      // 期间发帖/删帖把索引判废了：这份数据已经过期，丢掉让新请求重来
      if (seq !== allPostsSeq) return
      allPosts.value = collected
      allPostsLoaded.value = true
    } catch (error) {
      if (seq === allPostsSeq) allPostsError.value = readableError(error)
    } finally {
      if (seq === allPostsSeq) {
        allPostsLoading.value = false
        allPostsPromise = null
      }
    }
  })()
  const pending = allPostsPromise
  return pending
}

export function invalidateAllPosts() {
  allPostsSeq += 1
  allPostsPromise = null
  allPostsLoading.value = false
  allPostsLoaded.value = false
  allPostsError.value = ''
  allPosts.value = []
}

/** 在已加载的全量帖子里按正文和昵称过滤。 */
export function matchPosts(keyword: string): PostView[] {
  const text = keyword.trim().toLowerCase()
  if (!text) return []
  return allPosts.value.filter((p) => `${p.content} ${p.nickname}`.toLowerCase().includes(text))
}

// ---------------- 漂流瓶 ----------------

export async function loadMyBottles() {
  if (!token.value) return
  try {
    const result = await api.myBottles(token.value, { page: 1, pageSize: 50 })
    wall.bottles = result.data.map((b) => toBottle(b, meId()))
  } catch {
    wall.bottles = []
  }
}

/** 捞一只瓶子。没有可捞的瓶子时后端返回错误，这里转成可读提示。 */
export async function catchOneBottle(): Promise<BottleView | null> {
  if (!token.value) return null
  const bottle = await api.catchBottle(token.value)
  if (!bottle) return null
  const adapted = toBottle(bottle, meId())
  wall.caughtBottle = adapted
  return adapted
}

export async function throwBottle(input: { kind: BottleKind; content: string; lifetime: number }) {
  if (!token.value) return 0
  const id = await api.createBottle(token.value, {
    kind: input.kind,
    content: input.content,
    lifetime_hours: input.lifetime,
  })
  await loadMyBottles()
  return id
}

export async function removeBottle(id: number) {
  if (!token.value) return
  await api.deleteBottle(token.value, id)
  wall.bottles = wall.bottles.filter((b) => b.id !== id)
  if (wall.caughtBottle?.id === id) wall.caughtBottle = null
}

export async function loadBottleReplies(bottleId: number) {
  if (!token.value) return
  try {
    const result = await api.listBottleReplies(token.value, bottleId, { page: 1, pageSize: 100 })
    wall.bottleReplies = result.data
  } catch {
    wall.bottleReplies = []
  }
}

export async function sendBottleReply(bottleId: number, content: string) {
  if (!token.value) return
  await api.createBottleReply(token.value, bottleId, content)
  await loadBottleReplies(bottleId)
}

// ---------------- 时间胶囊 ----------------

export async function loadCapsules() {
  if (!token.value) return
  try {
    const result = await api.listCapsules(token.value, { page: 1, pageSize: 100 })
    wall.capsules = result.data.map((c) => toCapsule(c, meId()))
  } catch {
    wall.capsules = []
  }
}

export async function createCapsule(input: { title: string; content: string; unlock_at: string }) {
  if (!token.value) return 0
  const id = await api.createCapsule(token.value, input)
  await loadCapsules()
  return id
}

export async function openCapsule(id: number): Promise<CapsuleView | null> {
  if (!token.value) return null
  const capsule = await api.getCapsule(token.value, id)
  return toCapsule(capsule, meId())
}

export async function removeCapsule(id: number) {
  if (!token.value) return
  await api.deleteCapsule(token.value, id)
  wall.capsules = wall.capsules.filter((c) => c.id !== id)
}
