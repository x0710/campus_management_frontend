/**
 * 校园墙昵称档案 Hook。
 *
 * 背景：发布帖子、评论与每日话题回答时，若本人尚未设置校园墙昵称，后端要求请求体必须携带
 * 1 至 24 字的 `nickname`；已设置档案时会忽略请求中的昵称。
 * 本 Hook 只查询「是否已设置昵称」（GET /api/happywall/profile，走会话缓存），
 * 供表单决定是否展示必填的昵称输入框；不回填、不展示档案内容（代码要求 8）。
 *
 * 容错：档案接口失败时按「需要填写昵称」处理，避免发布时被后端 400 拦下；
 * 若实际已有档案，服务端会忽略该昵称，不影响发布结果。
 */
import { useEffect, useState } from 'react'
import { getHappywallProfile } from '../api/happywall'

/** 昵称更新事件订阅者：设置昵称成功后让各页面重新判断是否仍需补填昵称 */
const nicknameUpdatedListeners = new Set<() => void>()

/**
 * 通知所有使用 useHappywallNickname 的页面：本人校园墙昵称已更新。
 * 由昵称设置组件在保存成功后调用。
 *
 * @returns 类型：void；默认值：无；是否必填：无
 */
export function notifyHappywallNicknameUpdated(): void {
  for (const listener of nicknameUpdatedListeners) listener()
}

/** 校园墙昵称档案状态 */
export interface HappywallNicknameState {
  /** 提交内容时是否必须填写昵称（未设置档案或档案查询失败时为 true） */
  requiresNickname: boolean
  /** 档案是否仍在加载 */
  loading: boolean
}

/**
 * 查询本人是否已设置校园墙昵称。
 *
 * @returns 类型：HappywallNicknameState；默认值：无；是否必填：无
 */
export function useHappywallNickname(): HappywallNicknameState {
  const [state, setState] = useState<HappywallNicknameState>({
    requiresNickname: false,
    loading: true,
  })
  // 昵称保存成功后自增，触发档案重新查询
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const listener = () => setVersion((value) => value + 1)
    nicknameUpdatedListeners.add(listener)
    return () => {
      nicknameUpdatedListeners.delete(listener)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void getHappywallProfile(version > 0)
      .then((profile) => {
        if (cancelled) return
        setState({ requiresNickname: !profile.nickname, loading: false })
      })
      .catch(() => {
        if (cancelled) return
        setState({ requiresNickname: true, loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [version])

  return state
}
