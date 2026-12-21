import { api } from './http'
import type { PaginatedResponse as Page } from '../types/common'
import type { UserInfo } from '../types/auth'
import type {
  HappywallPostDto,
  HappywallCommentDto as ApiComment,
  HappywallDailyTopicDto as ApiTopic,
  HappywallDailyAnswerDto as ApiAnswer,
  HappywallBottleDto as ApiBottle,
  HappywallBottleReplyDto,
  HappywallCapsuleDto as ApiCapsule,
  HappywallUserProfile,
  HappywallCreatePostRequest as CreatePostInput,
} from '../types/happywall'

export type { ApiComment, ApiTopic, ApiAnswer, ApiBottle, ApiCapsule, CreatePostInput, Page }

// 旧校园墙后端仅提供回应总数，部分版本不返回个人收藏和回应状态。
export type ApiPost = Omit<HappywallPostDto, 'is_favorited' | 'my_reaction'> &
  Partial<Pick<HappywallPostDto, 'is_favorited' | 'my_reaction'>>
export type ApiBottleReply = Omit<HappywallBottleReplyDto, 'is_mine'> & {
  nickname?: string
  is_mine?: boolean
}

const q = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

// ---------------- 昵称档案 ----------------

export const getProfile = (token: string) => api.get<HappywallUserProfile>('/happywall/profile', token)

export const setNickname = (token: string, nickname: string) =>
  api.put<HappywallUserProfile>('/happywall/profile/nickname', { nickname }, token)

// ---------------- 帖子 ----------------

export const listPosts = (
  token: string,
  opts: { page?: number; pageSize?: number; category?: string; mine?: boolean } = {},
) =>
  api.get<Page<ApiPost>>(
    `/happywall/posts${q({ page: opts.page, page_size: opts.pageSize, category: opts.category, mine: opts.mine ? 'true' : undefined })}`,
    token,
  )

export const getPost = (token: string, id: number) => api.get<ApiPost>(`/happywall/posts/${id}`, token)

/** 创建成功直接返回整数 ID。 */
export const createPost = (token: string, input: CreatePostInput) =>
  api.post<number>('/happywall/posts', input, token)

export const deletePost = (token: string, id: number) => api.del<void>(`/happywall/posts/${id}`, token)

/** kind 传 null 表示取消本人回应。 */
export const setReaction = (
  token: string,
  id: number,
  kind: 'hug' | 'understand' | 'cheer' | 'same' | null,
) => api.put<void>(`/happywall/posts/${id}/reaction`, { kind }, token)

export const resolvePost = (token: string, id: number, resolved: boolean) =>
  api.patch<void>(`/happywall/posts/${id}/resolved`, { resolved }, token)

/** commentId 传 null 表示取消置顶。 */
export const pinComment = (token: string, id: number, commentId: number | null) =>
  api.put<void>(`/happywall/posts/${id}/pinned-comment`, { comment_id: commentId }, token)

// ---------------- 评论 ----------------

export const listComments = (
  token: string,
  postId: number,
  opts: { page?: number; pageSize?: number } = {},
) =>
  api.get<Page<ApiComment>>(
    `/happywall/posts/${postId}/comments${q({ page: opts.page, page_size: opts.pageSize })}`,
    token,
  )

export const createComment = (
  token: string,
  postId: number,
  input: { content: string; nickname?: string; anonymous?: boolean },
) => api.post<number>(`/happywall/posts/${postId}/comments`, input, token)

export const deleteComment = (token: string, commentId: number) =>
  api.del<void>(`/happywall/comments/${commentId}`, token)

// ---------------- 每日话题 ----------------

export const listTopics = (token: string, opts: { page?: number; pageSize?: number } = {}) =>
  api.get<Page<ApiTopic>>(`/happywall/daily-topics${q({ page: opts.page, page_size: opts.pageSize })}`, token)

export const getTodayTopic = (token: string) =>
  api.get<ApiTopic | null>('/happywall/daily-topics/today', token)

export const getTopic = (token: string, id: number) =>
  api.get<ApiTopic>(`/happywall/daily-topics/${id}`, token)

export const createTopic = (token: string, input: { day: string; content: string }) =>
  api.post<number>('/happywall/daily-topics', input, token)

export const deleteTopic = (token: string, id: number) =>
  api.del<void>(`/happywall/daily-topics/${id}`, token)

export const listAnswers = (
  token: string,
  topicId: number,
  opts: { page?: number; pageSize?: number } = {},
) =>
  api.get<Page<ApiAnswer>>(
    `/happywall/daily-topics/${topicId}/answers${q({ page: opts.page, page_size: opts.pageSize })}`,
    token,
  )

export const createAnswer = (
  token: string,
  topicId: number,
  input: { content: string; nickname?: string; anonymous?: boolean },
) => api.post<number>(`/happywall/daily-topics/${topicId}/answers`, input, token)

export const deleteAnswer = (token: string, answerId: number) =>
  api.del<void>(`/happywall/daily-answers/${answerId}`, token)

// ---------------- 漂流瓶 ----------------

export interface CreateBottleInput {
  kind: 'normal' | 'help' | 'blessing' | 'question' | 'story'
  content: string
  /** 1–168 小时，默认 168。 */
  lifetime_hours?: number
}

export const createBottle = (token: string, input: CreateBottleInput) =>
  api.post<number>('/happywall/bottles', input, token)

/** 捞一个瓶子；24 小时内不会重复捞到同一只，无可用瓶子时需处理错误。 */
export const catchBottle = (token: string) =>
  api.post<ApiBottle | null>('/happywall/bottles/catch', undefined, token)

export const myBottles = (token: string, opts: { page?: number; pageSize?: number } = {}) =>
  api.get<Page<ApiBottle>>(
    `/happywall/bottles/mine${q({ page: opts.page, page_size: opts.pageSize })}`,
    token,
  )

export const deleteBottle = (token: string, id: number) => api.del<void>(`/happywall/bottles/${id}`, token)

export const listBottleReplies = (
  token: string,
  bottleId: number,
  opts: { page?: number; pageSize?: number } = {},
) =>
  api.get<Page<ApiBottleReply>>(
    `/happywall/bottles/${bottleId}/replies${q({ page: opts.page, page_size: opts.pageSize })}`,
    token,
  )

export const createBottleReply = (token: string, bottleId: number, content: string) =>
  api.post<number>(`/happywall/bottles/${bottleId}/replies`, { content }, token)

// ---------------- 时间胶囊 ----------------

export const listCapsules = (token: string, opts: { page?: number; pageSize?: number } = {}) =>
  api.get<Page<ApiCapsule>>(`/happywall/capsules${q({ page: opts.page, page_size: opts.pageSize })}`, token)

export const getCapsule = (token: string, id: number) =>
  api.get<ApiCapsule>(`/happywall/capsules/${id}`, token)

/** unlock_at 必须是以 +08:00 结尾的 RFC3339，且在未来 1825 天内。 */
export const createCapsule = (token: string, input: { title: string; content: string; unlock_at: string }) =>
  api.post<number>('/happywall/capsules', input, token)

export const deleteCapsule = (token: string, id: number) => api.del<void>(`/happywall/capsules/${id}`, token)

// ---------------- 管理：用户 / 档案 ----------------

export interface ApiUserInfo {
  uid: number
  name: string | null
}

export type ApiCredential = UserInfo

export const listUsers = (
  token: string,
  opts: { page?: number; pageSize?: number; keyword?: string; status?: string; ids?: string } = {},
) =>
  api.get<Page<ApiUserInfo>>(
    `/users${q({ page: opts.page, page_size: opts.pageSize, keyword: opts.keyword, status: opts.status, ids: opts.ids })}`,
    token,
  )

export const getUser = (token: string, id: number) => api.get<unknown>(`/users/${id}`, token)

export const listProfileDetails = (
  token: string,
  opts: { page?: number; pageSize?: number; keyword?: string; user_id?: number } = {},
) =>
  api.get<Page<Record<string, unknown>>>(
    `/profile-details${q({ page: opts.page, page_size: opts.pageSize, keyword: opts.keyword, user_id: opts.user_id })}`,
    token,
  )

export const listCredentials = (
  token: string,
  opts: { page?: number; pageSize?: number; keyword?: string } = {},
) =>
  api.get<Page<ApiCredential>>(
    `/credentials${q({ page: opts.page, page_size: opts.pageSize, keyword: opts.keyword })}`,
    token,
  )

export const credentialOf = (token: string, uid: number) =>
  api.get<ApiCredential>(`/credentials/${uid}`, token)
