import { observable } from './state'
import type { Reaction } from '../../types/hpw'

// 后端只返回回应总数，不返回「我选了哪个」。
// 这里在本地记一份，让按钮高亮和「再点一次取消」在刷新后仍然成立。
// 只是显示用的缓存；真实状态以服务端计数为准。

const KEY = 'campus-wall-my-reactions'

function read(): Record<number, Reaction> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}')
    const out: Record<number, Reaction> = {}
    for (const [id, kind] of Object.entries(raw)) {
      if (['hug', 'understand', 'cheer', 'same'].includes(kind as string)) out[Number(id)] = kind as Reaction
    }
    return out
  } catch {
    return {}
  }
}

export const myReactions = observable<Record<number, Reaction>>(read())

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(myReactions))
  } catch {
    /* 存储不可用时仅保留内存态 */
  }
}

export const reactionOf = (postId: number): Reaction | null => myReactions[postId] ?? null

export function rememberReaction(postId: number, kind: Reaction | null) {
  if (kind) myReactions[postId] = kind
  else delete myReactions[postId]
  persist()
}

export function clearAllReactions() {
  for (const key of Object.keys(myReactions)) delete myReactions[Number(key)]
  persist()
}
