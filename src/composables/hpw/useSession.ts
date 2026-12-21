import { field, derived, subscribe } from '../../store/hpw/state'
import { db } from '../../store/hpw/data'
import { localProfile } from '../../store/hpw/localProfile'
import { openModal } from './useModal'
import {
  token,
  currentUser,
  nickname,
  isAdmin,
  signOut as apiSignOut,
  restoreSession,
  signIn,
} from '../../api/hpw/session'
import type { Person } from '../../types/hpw'

// 两种身份来源：
// 1. API 模式：有 JWT，身份来自 /api/credentials/me，权限由后端决定。
// 2. 本机演示模式：没有 JWT，沿用原来的演示账号（离线体验包靠这个工作）。
const storedDemo = (() => {
  try {
    const raw = localStorage.getItem('campus-wall-session')
    return raw ? Number(raw) : null
  } catch {
    return null
  }
})()

/** 演示模式下的本机用户 ID；API 模式下不使用。 */
export const session = field<number | null>(storedDemo)

/** 当前是否连着真实后端。 */
export const apiMode = derived(() => !!token.value)

export const me = derived<Person | null>(() => {
  if (token.value) {
    if (!currentUser.value) return null
    return {
      id: currentUser.value.uid,
      username: currentUser.value.username,
      nickname: nickname.value || currentUser.value.username,
      enabled: true,
      name: '',
      email: '',
      phone: '',
      role: isAdmin.value ? 'admin' : 'student',
      // 后端还没有这四项，先读本机缓存（见 store/localProfile.ts）
      college: localProfile.value.college,
      major: localProfile.value.major,
      entry_year: localProfile.value.entry_year,
      bio: localProfile.value.bio,
    }
  }
  return db.people.find((p) => p.id === session.value && p.enabled) || null
})

export const admin = derived(() => (token.value ? isAdmin.value : me.value?.role === 'admin'))

export function requireLogin() {
  if (me.value) return true
  void openModal('login')
  return false
}

/** 真实登录；失败时抛错由调用方展示。 */
export async function loginWithPassword(username: string, password: string) {
  await signIn(username, password)
}

/** 退出：API 模式清 token，演示模式清本机 ID。 */
export async function logoutAll() {
  if (token.value) await apiSignOut()
  session.value = null
}

/** 启动时恢复：有 token 就刷新身份。 */
export async function bootSession() {
  await restoreSession()
}

subscribe(session, (value) => {
  try {
    if (value) localStorage.setItem('campus-wall-session', String(value))
    else localStorage.removeItem('campus-wall-session')
  } catch {
    /* storage can be unavailable */
  }
})

export { token, currentUser, nickname, isAdmin }
