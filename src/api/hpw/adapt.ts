// API 响应 → 现有界面类型（types.ts）的适配层。
//
// 目的：让视图改动尽量小。但有三处是后端本身的限制，适配只能如实标注：
// 1. user_id：后端不返回作者 ID，只能给 is_mine 时填自己，其余为 0。
//    依赖 user_id 的「他人主页」「关注」不能用这套数据。
// 2. anonymous：后端直接返回展示用昵称（如「匿名同学」），前端不再自行判断，
//    统一置 false，避免出现「匿名同学」又被当成实名的错误。
// 3. reactions：后端只给四个总数，不返回「我选了哪个」，所以 reactions 为空对象，
//    选中态与逐人计数请改用 counts。
import type { ApiAnswer, ApiBottle, ApiComment, ApiCapsule, ApiPost, ApiTopic } from './wall'
import type { Answer, Bottle, Capsule, Category, Comment, Post, Reaction, Topic } from '../../types/hpw'

export interface PostView extends Post {
  is_mine: boolean
  counts: Record<Reaction, number>
}

export function toPost(post: ApiPost, meId: number | null): PostView {
  return {
    id: post.id,
    user_id: post.is_mine && meId ? meId : 0,
    nickname: post.nickname,
    category: post.category as Category,
    content: post.content,
    anonymous: false,
    comments_enabled: post.comments_enabled,
    resolved: post.resolved,
    pinned_comment_id: post.pinned_comment_id,
    created_at: post.created_at,
    expires_at: post.expires_at,
    reactions: {},
    is_mine: post.is_mine,
    counts: { hug: post.hugs, understand: post.understands, cheer: post.cheers, same: post.sames },
  }
}

export interface CommentView extends Comment {
  is_mine: boolean
}

export function toComment(comment: ApiComment, postId: number, meId: number | null): CommentView {
  return {
    id: comment.id,
    post_id: postId,
    user_id: comment.is_mine && meId ? meId : 0,
    nickname: comment.nickname,
    content: comment.content,
    anonymous: false,
    created_at: comment.created_at,
    is_mine: comment.is_mine,
  }
}

export function toTopic(topic: ApiTopic): Topic {
  // 列表接口本身就带 answer_count，带上它「话题回顾」才能显示真实回答数
  return {
    id: topic.id,
    day: topic.day,
    content: topic.content,
    created_at: topic.created_at,
    answer_count: topic.answer_count,
  }
}

export interface AnswerView extends Answer {
  is_mine: boolean
}

export function toAnswer(answer: ApiAnswer, topicId: number, meId: number | null): AnswerView {
  return {
    id: answer.id,
    topic_id: topicId,
    user_id: answer.is_mine && meId ? meId : 0,
    nickname: answer.nickname,
    content: answer.content,
    anonymous: false,
    created_at: answer.created_at,
    is_mine: answer.is_mine,
  }
}

export interface BottleView extends Bottle {
  is_mine: boolean
}

export function toBottle(bottle: ApiBottle, meId: number | null): BottleView {
  return {
    id: bottle.id,
    user_id: bottle.is_mine && meId ? meId : 0,
    kind: bottle.kind as Bottle['kind'],
    content: bottle.content,
    created_at: bottle.created_at,
    expires_at: bottle.expires_at,
    catches: {},
    is_mine: bottle.is_mine,
  }
}

export interface CapsuleView extends Capsule {
  /** 后端判定是否已到开启时间；未开启时 content 为 null。 */
  unlocked: boolean
}

export function toCapsule(capsule: ApiCapsule, meId: number | null): CapsuleView {
  return {
    id: capsule.id,
    user_id: meId ?? 0,
    title: capsule.title,
    content: capsule.content ?? '',
    unlock_at: capsule.unlock_at,
    created_at: capsule.created_at,
    unlocked: capsule.unlocked,
  }
}

/** 回应总数（后端口径），替代旧的 reactionsCount。 */
export const reactionTotal = (post: PostView) =>
  post.counts.hug + post.counts.understand + post.counts.cheer + post.counts.same
