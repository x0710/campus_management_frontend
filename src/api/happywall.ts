/**
 * 校园墙（happywall，快乐墙）接口：
 *
 * 帖子与评论（权限 happywall.post.* / happywall.comment.* / happywall.reaction.set）
 * - GET    /api/happywall/posts                                    分页浏览广场或本人有效帖子（happywall.post.read）
 * - POST   /api/happywall/posts                                    发布帖子（happywall.post.create，201 返回新 ID）
 * - GET    /api/happywall/posts/{id}                               帖子详情（happywall.post.read）
 * - DELETE /api/happywall/posts/{id}                               删除帖子（happywall.post.delete，204）
 * - GET    /api/happywall/posts/{id}/attachments                   帖子附件短时下载链接（需登录，导出规范未单列权限）
 * - GET    /api/happywall/posts/{id}/comments                      分页查看评论（happywall.comment.read）
 * - POST   /api/happywall/posts/{id}/comments                      发表评论（happywall.comment.create，201 返回新 ID）
 * - PUT    /api/happywall/posts/{id}/comments-enabled              作者开关评论（happywall.post.comments_set，204）
 * - PUT    /api/happywall/posts/{id}/favorite                      设置/取消本人收藏（happywall.post.favorite，204）
 * - PUT    /api/happywall/posts/{id}/pinned-comment                设置/取消置顶评论（happywall.post.pin，204）
 * - PUT    /api/happywall/posts/{id}/reaction                      设置/取消情绪回应（happywall.reaction.set，204）
 * - PATCH  /api/happywall/posts/{id}/resolved                      标记/取消已解决（happywall.post.resolve，204）
 * - DELETE /api/happywall/comments/{id}                            删除评论（happywall.comment.delete，204）
 * - GET    /api/happywall/comments/{id}/attachments                评论附件短时下载链接（需登录，导出规范未单列权限）
 *
 * 批量操作（统一返回逐项结果数组，每项含 index/status/data/error/id，失败不回滚其他项）
 * - POST   /api/happywall/bottles/batch                            批量投放漂流瓶（happywall.bottle.create）
 * - DELETE /api/happywall/bottles/batch                            批量删除漂流瓶（happywall.bottle.delete）
 * - GET    /api/happywall/bottles/replies/batch                    批量分页读取瓶子回复（happywall.bottle_reply.read）
 * - POST   /api/happywall/bottles/replies/batch                    批量回复漂流瓶（happywall.bottle_reply.create）
 * - GET    /api/happywall/capsules/batch                           批量读取时间胶囊（happywall.capsule.read）
 * - POST   /api/happywall/capsules/batch                           批量创建时间胶囊（happywall.capsule.create）
 * - DELETE /api/happywall/capsules/batch                           批量删除时间胶囊（happywall.capsule.delete）
 * - DELETE /api/happywall/comments/batch                           批量删除评论（happywall.comment.delete）
 * - DELETE /api/happywall/daily-answers/batch                      批量删除话题回答（happywall.daily_answer.delete）
 * - GET    /api/happywall/daily-topics/answers/batch               批量分页读取话题回答（happywall.daily_answer.read）
 * - POST   /api/happywall/daily-topics/answers/batch               批量回答话题（happywall.daily_answer.create）
 * - GET    /api/happywall/daily-topics/batch                       批量读取话题详情（happywall.daily_topic.read）
 * - POST   /api/happywall/daily-topics/batch                       批量创建每日话题（happywall.daily_topic.create）
 * - DELETE /api/happywall/daily-topics/batch                       批量删除话题（happywall.daily_topic.delete）
 * - GET    /api/happywall/posts/batch                              批量读取帖子详情（happywall.post.read）
 * - POST   /api/happywall/posts/batch                              批量发布帖子（happywall.post.create）
 * - DELETE /api/happywall/posts/batch                              批量删除帖子（happywall.post.delete）
 * - PUT    /api/happywall/posts/comments-enabled/batch             批量开关评论（happywall.post.comments_set）
 * - GET    /api/happywall/posts/comments/batch                     批量分页读取评论（happywall.comment.read）
 * - POST   /api/happywall/posts/comments/batch                     批量发表评论（happywall.comment.create）
 * - PUT    /api/happywall/posts/favorite/batch                     批量设置/取消收藏（happywall.post.favorite）
 * - PUT    /api/happywall/posts/pinned-comment/batch               批量设置/取消置顶评论（happywall.post.pin）
 * - PUT    /api/happywall/posts/reaction/batch                     批量设置/取消情绪回应（happywall.reaction.set）
 * - PATCH  /api/happywall/posts/resolved/batch                     批量设置已解决状态（happywall.post.resolve）
 *
 * 时间胶囊（权限 happywall.capsule.*，仅本人可读，未到期正文为 null）
 * - GET    /api/happywall/capsules            分页查看本人胶囊（happywall.capsule.read）
 * - POST   /api/happywall/capsules            封存胶囊（happywall.capsule.create，201 返回新 ID）
 * - GET    /api/happywall/capsules/{id}       本人胶囊详情（happywall.capsule.read）
 * - DELETE /api/happywall/capsules/{id}       删除本人胶囊（happywall.capsule.delete，204）
 *
 * 昵称档案（权限 happywall.profile.*）
 * - GET    /api/happywall/profile                 查看本人昵称档案（happywall.profile.read）
 * - PUT    /api/happywall/profile/nickname        设置或修改本人昵称（happywall.profile.update，200 返回档案）
 *
 * 每日话题（权限 happywall.daily_topic.* / happywall.daily_answer.*）
 * - GET    /api/happywall/daily-topics                        分页回顾今天及过去话题（happywall.daily_topic.read）
 * - POST   /api/happywall/daily-topics                        安排话题（happywall.daily_topic.create，201 返回新 ID）
 * - GET    /api/happywall/daily-topics/today                  今天的每日话题（happywall.daily_topic.read，可能为 null）
 * - GET    /api/happywall/daily-topics/{id}                   话题详情（happywall.daily_topic.read）
 * - DELETE /api/happywall/daily-topics/{id}                   删除话题（happywall.daily_topic.delete，204）
 * - GET    /api/happywall/daily-topics/{id}/answers           分页查看回答（happywall.daily_answer.read）
 * - POST   /api/happywall/daily-topics/{id}/answers           回答今天的话题（happywall.daily_answer.create，201 返回新 ID）
 * - DELETE /api/happywall/daily-answers/{id}                  删除回答（happywall.daily_answer.delete，204）
 * - GET    /api/happywall/daily-answers/{id}/attachments      回答附件短时下载链接（需登录，导出规范未单列权限）
 *
 * 漂流瓶（权限 happywall.bottle.* / happywall.bottle_reply.*，全部匿名）
 * - POST   /api/happywall/bottles                    投放漂流瓶（happywall.bottle.create，201 返回新 ID）
 * - POST   /api/happywall/bottles/catch              随机捞取一只（happywall.bottle.catch，无可用瓶子返回 null）
 * - GET    /api/happywall/bottles/mine               分页查看本人投放记录（happywall.bottle.read）
 * - DELETE /api/happywall/bottles/{id}               删除瓶子（happywall.bottle.delete，204）
 * - GET    /api/happywall/bottles/{id}/replies       分页查看瓶子回复（happywall.bottle_reply.read）
 * - POST   /api/happywall/bottles/{id}/replies       回复已捞取的瓶子（happywall.bottle_reply.create，201 返回新 ID）
 *
 * 积分与成就（权限 happywall.growth.read / happywall.growth.check_in，身份只从 JWT 获取）
 * - GET    /api/happywall/growth                  本人成长概览（happywall.growth.read）
 * - GET    /api/happywall/growth/achievements     全部成就及本人进度（happywall.growth.read）
 * - POST   /api/happywall/growth/check-in         当日签到（happywall.growth.check_in，重复签到 awarded=false）
 * - GET    /api/happywall/growth/points           分页查看本人积分账本（happywall.growth.read）
 * - GET    /api/happywall/growth/rules            积分规则、每日上限、成就条件与等级门槛（happywall.growth.read）
 *
 * 查询统一走会话缓存 cachedGet：相同查询条件只请求一次，手动刷新传 force=true 绕过缓存；
 * 写操作（创建/更新/删除/签到）后失效全部校园墙缓存，保证下次读取拿到最新数据。
 *
 * 注意：
 * - 批量操作的 uids 查询参数按后端 explode=false 约定以逗号分隔发送（如 ?uids=1,2,3）；
 * - 所有时间字段均为带时区的 RFC3339 字符串，不返回数字时间戳；
 * - 匿名内容不返回作者账号 ID，`is_mine` 只表示当前登录人是否为作者。
 */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import type { PaginatedResponse, PageQuery } from './types/common'
import type {
  HappywallAchievementProgress,
  HappywallBatchItem,
  HappywallBottleDto,
  HappywallBottleReplyDto,
  HappywallBottleReplyRequest,
  HappywallCapsuleDto,
  HappywallCheckInResult,
  HappywallCommentDto,
  HappywallCommentsEnabledRequest,
  HappywallContentAttachment,
  HappywallCreateBottleRequest,
  HappywallCreateCapsuleRequest,
  HappywallCreateCommentRequest,
  HappywallCreateDailyAnswerRequest,
  HappywallCreateDailyTopicRequest,
  HappywallCreatePostRequest,
  HappywallDailyAnswerDto,
  HappywallDailyTopicDto,
  HappywallFavoriteRequest,
  HappywallGrowthRules,
  HappywallGrowthSummary,
  HappywallPinCommentRequest,
  HappywallPointPage,
  HappywallPostDto,
  HappywallPostQuery,
  HappywallReactionRequest,
  HappywallResolveRequest,
  HappywallUpdateNicknameRequest,
  HappywallUserProfile,
} from './types/happywall'

/** 写操作成功后失效整个校园墙模块的 GET 缓存 */
function invalidateHappywall(): void {
  invalidate('GET /happywall')
}

/* ------------------------------ 帖子 ------------------------------ */

/**
 * GET /api/happywall/posts 分页浏览广场或本人的有效帖子（force=true 绕过会话缓存）
 * @param params 类型：HappywallPostQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallPostDto>>
 */
export function queryHappywallPosts(params: HappywallPostQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<HappywallPostDto>>(
    '/happywall/posts',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/happywall/posts/{id} 查看一条有效帖子的详情与互动汇总（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallPostDto>
 */
export function getHappywallPost(id: number, force?: boolean) {
  return cachedGet<HappywallPostDto>(`/happywall/posts/${id}`, undefined, { force })
}

/**
 * POST /api/happywall/posts 发布文字帖子或一句话墙内容，返回新帖子 ID
 * @param body 类型：HappywallCreatePostRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallPost(body: HappywallCreatePostRequest): Promise<number> {
  const res = await http.post<number>('/happywall/posts', body)
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/posts/{id} 删除本人帖子或管理删除他人帖子（软删除）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallPost(id: number): Promise<void> {
  await http.delete(`/happywall/posts/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/posts/{id}/attachments 获取有效帖子的附件及五分钟短时下载链接（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallContentAttachment[]>
 */
export function getHappywallPostAttachments(id: number, force?: boolean) {
  return cachedGet<HappywallContentAttachment[]>(
    `/happywall/posts/${id}/attachments`,
    undefined,
    { force },
  )
}

/**
 * PUT /api/happywall/posts/{id}/comments-enabled 作者开启或关闭帖子评论
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：HappywallCommentsEnabledRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function setHappywallCommentsEnabled(
  id: number,
  body: HappywallCommentsEnabledRequest,
): Promise<void> {
  await http.put(`/happywall/posts/${id}/comments-enabled`, body)
  invalidateHappywall()
}

/**
 * PUT /api/happywall/posts/{id}/favorite 设置或取消本人的私人收藏（幂等）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：HappywallFavoriteRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function setHappywallFavorite(
  id: number,
  body: HappywallFavoriteRequest,
): Promise<void> {
  await http.put(`/happywall/posts/${id}/favorite`, body)
  invalidateHappywall()
}

/**
 * PUT /api/happywall/posts/{id}/pinned-comment 设置、更换或取消自己帖子的一条置顶评论
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：HappywallPinCommentRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function setHappywallPinnedComment(
  id: number,
  body: HappywallPinCommentRequest,
): Promise<void> {
  await http.put(`/happywall/posts/${id}/pinned-comment`, body)
  invalidateHappywall()
}

/**
 * PUT /api/happywall/posts/{id}/reaction 设置、更换或取消本人对帖子的情绪回应
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：HappywallReactionRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function setHappywallReaction(
  id: number,
  body: HappywallReactionRequest,
): Promise<void> {
  await http.put(`/happywall/posts/${id}/reaction`, body)
  invalidateHappywall()
}

/**
 * PATCH /api/happywall/posts/{id}/resolved 标记或取消标记提问与失物招领已解决
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param body 类型：HappywallResolveRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function setHappywallResolved(
  id: number,
  body: HappywallResolveRequest,
): Promise<void> {
  await http.patch(`/happywall/posts/${id}/resolved`, body)
  invalidateHappywall()
}

/* ------------------------------ 评论 ------------------------------ */

/**
 * GET /api/happywall/posts/{id}/comments 分页查看评论并优先展示置顶回复（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填（帖子 ID）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallCommentDto>>
 */
export function queryHappywallComments(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<HappywallCommentDto>>(
    `/happywall/posts/${id}/comments`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/posts/{id}/comments 在有效且允许评论的帖子下发表评论，返回新评论 ID
 * @param id 类型：number；默认值：无；是否必填：必填（帖子 ID）
 * @param body 类型：HappywallCreateCommentRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallComment(
  id: number,
  body: HappywallCreateCommentRequest,
): Promise<number> {
  const res = await http.post<number>(`/happywall/posts/${id}/comments`, body)
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/comments/{id} 删除评论并自动清除对应置顶（软删除）
 * @param id 类型：number；默认值：无；是否必填：必填（评论 ID，不是帖子 ID）
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallComment(id: number): Promise<void> {
  await http.delete(`/happywall/comments/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/comments/{id}/attachments 获取可见评论的附件及五分钟短时下载链接（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填（评论 ID）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallContentAttachment[]>
 */
export function getHappywallCommentAttachments(id: number, force?: boolean) {
  return cachedGet<HappywallContentAttachment[]>(
    `/happywall/comments/${id}/attachments`,
    undefined,
    { force },
  )
}

/* ------------------------------ 批量操作 ------------------------------ */

/**
 * POST /api/happywall/posts/batch 批量发布帖子，逐项返回结果（成功项 data 为新帖子 ID）
 * @param bodies 类型：HappywallCreatePostRequest[]；默认值：无；是否必填：必填（1 至 100 项）
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallPosts(
  bodies: HappywallCreatePostRequest[],
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>('/happywall/posts/batch', bodies)
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/posts/batch 批量读取帖子详情（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<HappywallPostDto>[]>
 */
export function batchQueryHappywallPosts(uids: number[], force?: boolean) {
  return cachedGet<HappywallBatchItem<HappywallPostDto>[]>(
    '/happywall/posts/batch',
    { uids: uids.join(',') },
    { force },
  )
}

/**
 * DELETE /api/happywall/posts/batch 批量删除帖子，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallPosts(uids: number[]): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/posts/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * PUT /api/happywall/posts/comments-enabled/batch 批量开启或关闭帖子评论，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param body 类型：HappywallCommentsEnabledRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchSetHappywallCommentsEnabled(
  uids: number[],
  body: HappywallCommentsEnabledRequest,
): Promise<HappywallBatchItem[]> {
  const res = await http.put<HappywallBatchItem[]>('/happywall/posts/comments-enabled/batch', body, {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/posts/comments/batch 批量分页读取评论，page/page_size 对每个目标分别分页（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<PaginatedResponse<HappywallCommentDto>>[]>
 */
export function batchQueryHappywallComments(
  uids: number[],
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<HappywallBatchItem<PaginatedResponse<HappywallCommentDto>>[]>(
    '/happywall/posts/comments/batch',
    { uids: uids.join(','), ...params } as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/posts/comments/batch 批量发表评论（请求体作用于所有目标），逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param body 类型：HappywallCreateCommentRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallComments(
  uids: number[],
  body: HappywallCreateCommentRequest,
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>(
    '/happywall/posts/comments/batch',
    body,
    { params: { uids: uids.join(',') } },
  )
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/comments/batch 批量删除评论，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个评论 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallComments(
  uids: number[],
): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/comments/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * PUT /api/happywall/posts/favorite/batch 批量设置或取消本人的私人收藏，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param body 类型：HappywallFavoriteRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchSetHappywallFavorite(
  uids: number[],
  body: HappywallFavoriteRequest,
): Promise<HappywallBatchItem[]> {
  const res = await http.put<HappywallBatchItem[]>('/happywall/posts/favorite/batch', body, {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * PUT /api/happywall/posts/pinned-comment/batch 批量设置或取消置顶评论（请求体为与 uids 一一对应的数组）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param bodies 类型：HappywallPinCommentRequest[]；默认值：无；是否必填：必填（与 uids 顺序一一对应）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchSetHappywallPinnedComments(
  uids: number[],
  bodies: HappywallPinCommentRequest[],
): Promise<HappywallBatchItem[]> {
  const res = await http.put<HappywallBatchItem[]>(
    '/happywall/posts/pinned-comment/batch',
    bodies,
    { params: { uids: uids.join(',') } },
  )
  invalidateHappywall()
  return res.data
}

/**
 * PUT /api/happywall/posts/reaction/batch 批量设置或取消情绪回应（请求体作用于所有目标）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param body 类型：HappywallReactionRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchSetHappywallReactions(
  uids: number[],
  body: HappywallReactionRequest,
): Promise<HappywallBatchItem[]> {
  const res = await http.put<HappywallBatchItem[]>('/happywall/posts/reaction/batch', body, {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * PATCH /api/happywall/posts/resolved/batch 批量设置已解决状态（请求体作用于所有目标）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个帖子 ID，逗号分隔发送）
 * @param body 类型：HappywallResolveRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchSetHappywallResolved(
  uids: number[],
  body: HappywallResolveRequest,
): Promise<HappywallBatchItem[]> {
  const res = await http.patch<HappywallBatchItem[]>('/happywall/posts/resolved/batch', body, {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/* ------------------------------ 时间胶囊 ------------------------------ */

/**
 * GET /api/happywall/capsules 分页查看本人的私人时间胶囊（force=true 绕过会话缓存）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallCapsuleDto>>
 */
export function queryHappywallCapsules(params: PageQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<HappywallCapsuleDto>>(
    '/happywall/capsules',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/capsules 封存一个仅本人可见的时间胶囊，返回新胶囊 ID
 * @param body 类型：HappywallCreateCapsuleRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallCapsule(body: HappywallCreateCapsuleRequest): Promise<number> {
  const res = await http.post<number>('/happywall/capsules', body)
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/capsules/{id} 查看本人一个胶囊的标题、开启状态与正文（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallCapsuleDto>
 */
export function getHappywallCapsule(id: number, force?: boolean) {
  return cachedGet<HappywallCapsuleDto>(`/happywall/capsules/${id}`, undefined, { force })
}

/**
 * DELETE /api/happywall/capsules/{id} 删除本人未开启或已开启的时间胶囊
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallCapsule(id: number): Promise<void> {
  await http.delete(`/happywall/capsules/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/capsules/batch 批量读取时间胶囊（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个胶囊 ID，逗号分隔发送）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<HappywallCapsuleDto>[]>
 */
export function batchQueryHappywallCapsules(uids: number[], force?: boolean) {
  return cachedGet<HappywallBatchItem<HappywallCapsuleDto>[]>(
    '/happywall/capsules/batch',
    { uids: uids.join(',') },
    { force },
  )
}

/**
 * POST /api/happywall/capsules/batch 批量创建时间胶囊，逐项返回结果（成功项 data 为新胶囊 ID）
 * @param bodies 类型：HappywallCreateCapsuleRequest[]；默认值：无；是否必填：必填（1 至 100 项）
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallCapsules(
  bodies: HappywallCreateCapsuleRequest[],
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>('/happywall/capsules/batch', bodies)
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/capsules/batch 批量删除时间胶囊，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个胶囊 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallCapsules(
  uids: number[],
): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/capsules/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/* ------------------------------ 昵称档案 ------------------------------ */

/**
 * GET /api/happywall/profile 查看本人的校园墙昵称档案（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallUserProfile>
 */
export function getHappywallProfile(force?: boolean) {
  return cachedGet<HappywallUserProfile>('/happywall/profile', undefined, { force })
}

/**
 * PUT /api/happywall/profile/nickname 设置或修改本人的校园墙昵称，返回更新后的档案
 * @param body 类型：HappywallUpdateNicknameRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallUserProfile>
 */
export async function updateHappywallNickname(
  body: HappywallUpdateNicknameRequest,
): Promise<HappywallUserProfile> {
  const res = await http.put<HappywallUserProfile>('/happywall/profile/nickname', body)
  invalidateHappywall()
  return res.data
}

/* ------------------------------ 每日话题 ------------------------------ */

/**
 * GET /api/happywall/daily-topics 分页回顾今天及过去的每日话题（force=true 绕过会话缓存）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallDailyTopicDto>>
 */
export function queryHappywallDailyTopics(params: PageQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<HappywallDailyTopicDto>>(
    '/happywall/daily-topics',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/daily-topics 按指定自然日安排每日话题，返回新话题 ID
 * @param body 类型：HappywallCreateDailyTopicRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallDailyTopic(
  body: HappywallCreateDailyTopicRequest,
): Promise<number> {
  const res = await http.post<number>('/happywall/daily-topics', body)
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/daily-topics/today 获取中国标准时间今天的每日话题（无话题时为 null；force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallDailyTopicDto | null>
 */
export function getHappywallTodayDailyTopic(force?: boolean) {
  return cachedGet<HappywallDailyTopicDto | null>('/happywall/daily-topics/today', undefined, {
    force,
  })
}

/**
 * GET /api/happywall/daily-topics/{id} 查看已到日期的话题详情（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallDailyTopicDto>
 */
export function getHappywallDailyTopic(id: number, force?: boolean) {
  return cachedGet<HappywallDailyTopicDto>(`/happywall/daily-topics/${id}`, undefined, { force })
}

/**
 * DELETE /api/happywall/daily-topics/{id} 删除每日话题并关闭其公开回答入口
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallDailyTopic(id: number): Promise<void> {
  await http.delete(`/happywall/daily-topics/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/daily-topics/{id}/answers 分页查看今天或历史话题下的回答（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填（话题 ID）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallDailyAnswerDto>>
 */
export function queryHappywallDailyAnswers(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<HappywallDailyAnswerDto>>(
    `/happywall/daily-topics/${id}/answers`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/daily-topics/{id}/answers 向今天的话题提交一句话回答，返回新回答 ID
 * @param id 类型：number；默认值：无；是否必填：必填（话题 ID）
 * @param body 类型：HappywallCreateDailyAnswerRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallDailyAnswer(
  id: number,
  body: HappywallCreateDailyAnswerRequest,
): Promise<number> {
  const res = await http.post<number>(`/happywall/daily-topics/${id}/answers`, body)
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/daily-answers/{id} 删除本人回答或管理删除他人回答
 * @param id 类型：number；默认值：无；是否必填：必填（回答 ID，不是话题 ID）
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallDailyAnswer(id: number): Promise<void> {
  await http.delete(`/happywall/daily-answers/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/daily-answers/{id}/attachments 获取可见每日回答的附件及五分钟短时下载链接（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填（每日回答 ID）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallContentAttachment[]>
 */
export function getHappywallDailyAnswerAttachments(id: number, force?: boolean) {
  return cachedGet<HappywallContentAttachment[]>(
    `/happywall/daily-answers/${id}/attachments`,
    undefined,
    { force },
  )
}

/**
 * GET /api/happywall/daily-topics/batch 批量读取话题详情（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个话题 ID，逗号分隔发送）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<HappywallDailyTopicDto>[]>
 */
export function batchQueryHappywallDailyTopics(uids: number[], force?: boolean) {
  return cachedGet<HappywallBatchItem<HappywallDailyTopicDto>[]>(
    '/happywall/daily-topics/batch',
    { uids: uids.join(',') },
    { force },
  )
}

/**
 * POST /api/happywall/daily-topics/batch 批量创建每日话题，逐项返回结果（成功项 data 为新话题 ID）
 * @param bodies 类型：HappywallCreateDailyTopicRequest[]；默认值：无；是否必填：必填（1 至 100 项）
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallDailyTopics(
  bodies: HappywallCreateDailyTopicRequest[],
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>(
    '/happywall/daily-topics/batch',
    bodies,
  )
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/daily-topics/batch 批量删除话题，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个话题 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallDailyTopics(
  uids: number[],
): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/daily-topics/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/daily-topics/answers/batch 批量分页读取话题回答，page/page_size 对每个目标分别分页（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个话题 ID，逗号分隔发送）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<PaginatedResponse<HappywallDailyAnswerDto>>[]>
 */
export function batchQueryHappywallDailyAnswers(
  uids: number[],
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<HappywallBatchItem<PaginatedResponse<HappywallDailyAnswerDto>>[]>(
    '/happywall/daily-topics/answers/batch',
    { uids: uids.join(','), ...params } as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/daily-topics/answers/batch 批量回答话题（请求体作用于所有目标），逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个话题 ID，逗号分隔发送）
 * @param body 类型：HappywallCreateDailyAnswerRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallDailyAnswers(
  uids: number[],
  body: HappywallCreateDailyAnswerRequest,
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>(
    '/happywall/daily-topics/answers/batch',
    body,
    { params: { uids: uids.join(',') } },
  )
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/daily-answers/batch 批量删除话题回答，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个回答 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallDailyAnswers(
  uids: number[],
): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/daily-answers/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/* ------------------------------ 漂流瓶 ------------------------------ */

/**
 * POST /api/happywall/bottles 投放一只匿名漂流瓶，返回新瓶子 ID
 * @param body 类型：HappywallCreateBottleRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallBottle(body: HappywallCreateBottleRequest): Promise<number> {
  const res = await http.post<number>('/happywall/bottles', body)
  invalidateHappywall()
  return res.data
}

/**
 * POST /api/happywall/bottles/catch 随机捞取一只其他用户的有效漂流瓶（无可用瓶子时返回 null）
 * @returns 类型：Promise<HappywallBottleDto | null>
 */
export async function catchHappywallBottle(): Promise<HappywallBottleDto | null> {
  const res = await http.post<HappywallBottleDto | null>('/happywall/bottles/catch')
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/bottles/mine 分页查看本人投放的漂流瓶（force=true 绕过会话缓存）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallBottleDto>>
 */
export function queryHappywallMyBottles(params: PageQuery = {}, force?: boolean) {
  return cachedGet<PaginatedResponse<HappywallBottleDto>>(
    '/happywall/bottles/mine',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * DELETE /api/happywall/bottles/{id} 删除本人瓶子或管理删除他人瓶子
 * @param id 类型：number；默认值：无；是否必填：必填
 * @returns 类型：Promise<void>
 */
export async function deleteHappywallBottle(id: number): Promise<void> {
  await http.delete(`/happywall/bottles/${id}`)
  invalidateHappywall()
}

/**
 * GET /api/happywall/bottles/{id}/replies 按投放和捞取关系分页查看瓶子回复（force=true 绕过会话缓存）
 * @param id 类型：number；默认值：无；是否必填：必填（漂流瓶 ID）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HappywallBottleReplyDto>>
 */
export function queryHappywallBottleReplies(
  id: number,
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<PaginatedResponse<HappywallBottleReplyDto>>(
    `/happywall/bottles/${id}/replies`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/bottles/{id}/replies 回复本人已捞取的有效漂流瓶，返回新回复 ID
 * @param id 类型：number；默认值：无；是否必填：必填（漂流瓶 ID）
 * @param body 类型：HappywallBottleReplyRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<number>
 */
export async function createHappywallBottleReply(
  id: number,
  body: HappywallBottleReplyRequest,
): Promise<number> {
  const res = await http.post<number>(`/happywall/bottles/${id}/replies`, body)
  invalidateHappywall()
  return res.data
}

/**
 * POST /api/happywall/bottles/batch 批量投放漂流瓶，逐项返回结果（成功项 data 为新瓶子 ID）
 * @param bodies 类型：HappywallCreateBottleRequest[]；默认值：无；是否必填：必填（1 至 100 项）
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallBottles(
  bodies: HappywallCreateBottleRequest[],
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>('/happywall/bottles/batch', bodies)
  invalidateHappywall()
  return res.data
}

/**
 * DELETE /api/happywall/bottles/batch 批量删除漂流瓶，逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个瓶子 ID，逗号分隔发送）
 * @returns 类型：Promise<HappywallBatchItem[]>
 */
export async function batchDeleteHappywallBottles(uids: number[]): Promise<HappywallBatchItem[]> {
  const res = await http.delete<HappywallBatchItem[]>('/happywall/bottles/batch', {
    params: { uids: uids.join(',') },
  })
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/bottles/replies/batch 批量分页读取漂流瓶回复，page/page_size 对每个目标分别分页（force=true 绕过会话缓存）
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个瓶子 ID，逗号分隔发送）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallBatchItem<PaginatedResponse<HappywallBottleReplyDto>>[]>
 */
export function batchQueryHappywallBottleReplies(
  uids: number[],
  params: PageQuery = {},
  force?: boolean,
) {
  return cachedGet<HappywallBatchItem<PaginatedResponse<HappywallBottleReplyDto>>[]>(
    '/happywall/bottles/replies/batch',
    { uids: uids.join(','), ...params } as Record<string, unknown>,
    { force },
  )
}

/**
 * POST /api/happywall/bottles/replies/batch 批量回复漂流瓶（请求体作用于所有目标），逐项返回结果
 * @param uids 类型：number[]；默认值：无；是否必填：必填（1 至 100 个瓶子 ID，逗号分隔发送）
 * @param body 类型：HappywallBottleReplyRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<HappywallBatchItem<number>[]>
 */
export async function batchCreateHappywallBottleReplies(
  uids: number[],
  body: HappywallBottleReplyRequest,
): Promise<HappywallBatchItem<number>[]> {
  const res = await http.post<HappywallBatchItem<number>[]>(
    '/happywall/bottles/replies/batch',
    body,
    { params: { uids: uids.join(',') } },
  )
  invalidateHappywall()
  return res.data
}

/* ------------------------------ 积分与成就 ------------------------------ */

/**
 * GET /api/happywall/growth 查看本人的积分、等级、今日所得、签到状态与解锁成就数量（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallGrowthSummary>
 */
export function getHappywallGrowthSummary(force?: boolean) {
  return cachedGet<HappywallGrowthSummary>('/happywall/growth', undefined, { force })
}

/**
 * GET /api/happywall/growth/achievements 查看全部成就及本人的进度、奖励和解锁时间（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallAchievementProgress[]>
 */
export function queryHappywallAchievements(force?: boolean) {
  return cachedGet<HappywallAchievementProgress[]>(
    '/happywall/growth/achievements',
    undefined,
    { force },
  )
}

/**
 * POST /api/happywall/growth/check-in 当日签到并自动解锁达到条件的成就
 * @returns 类型：Promise<HappywallCheckInResult>
 */
export async function checkInHappywall(): Promise<HappywallCheckInResult> {
  const res = await http.post<HappywallCheckInResult>('/happywall/growth/check-in')
  invalidateHappywall()
  return res.data
}

/**
 * GET /api/happywall/growth/points 分页查看本人的积分账本，按流水 ID 倒序（force=true 绕过会话缓存）
 * @param params 类型：PageQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallPointPage>
 */
export function queryHappywallPoints(params: PageQuery = {}, force?: boolean) {
  return cachedGet<HappywallPointPage>(
    '/happywall/growth/points',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/happywall/growth/rules 查看积分规则、每日上限、成就条件与等级门槛（force=true 绕过会话缓存）
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<HappywallGrowthRules>
 */
export function getHappywallGrowthRules(force?: boolean) {
  return cachedGet<HappywallGrowthRules>('/happywall/growth/rules', undefined, { force })
}
