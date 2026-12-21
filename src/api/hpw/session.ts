import type { UserInfo } from '../types/auth'
import { field, derived } from '../../store/hpw/state'
import { api, type LoginResponse } from './http'

// 真实会话：JWT 存 localStorage，界面通过 token/currentUser 判断身份。
// 与旧的演示会话（useSession.ts 里的 session 用户 ID）不同，这里不再从
// 本机 people 表推断身份，而是每个请求带 Authorization: Bearer。

const TOKEN_KEY = 'campus-wall-jwt'

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export const token = field<string | null>(readToken())

export type CurrentUser = UserInfo

/** 账号层面的身份（/api/credentials/me）。 */
export const currentUser = field<CurrentUser | null>(null)

/** 校园昵称档案（/api/happywall/profile），未设置时 nickname 为 null。 */
export const nickname = field<string | null>(null)

/** 管理权限：后端没有返回 role，只能用管理接口探测。 */
export const isAdmin = field(false)

export const signedIn = derived(() => !!token.value)

export function setToken(value: string | null) {
  token.value = value
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 存储不可用时仅保留内存态 */
  }
}

/** 登录：保留真实 HTTP 错误；成功取得 token 并确认身份后才建立会话。 */
export async function signIn(username: string, password: string): Promise<LoginResponse> {
  let result: LoginResponse
  try {
    result = await api.post<LoginResponse>('/login', { username: username.trim(), password })
  } catch (error) {
    if ((error as { status?: number }).status === 401) {
      throw Object.assign(new Error('账号或密码错误，请检查后重试'), { status: 401 })
    }
    throw error
  }
  if (typeof result?.token !== 'string' || !result.token.trim()) {
    throw new Error('登录接口未返回有效登录凭据，请检查 API 地址与接口配置')
  }
  setToken(result.token)
  // 登录接口成功不代表身份接口可用，不能在加载身份失败后仍提示登录成功。
  if (!(await refreshSession())) {
    await signOut()
    throw new Error('登录后未能读取账号信息，请重试；若持续出现，请检查身份接口与部署配置')
  }
  return result
}

export async function signOut() {
  setToken(null)
  currentUser.value = null
  nickname.value = null
  isAdmin.value = false
}

/**
 * 刷新身份信息。
 * token 失效（401）时自动退出，避免界面停在“看起来已登录”的状态。
 */
export async function refreshSession(): Promise<boolean> {
  if (!token.value) return false
  try {
    const [me, profile] = await Promise.all([
      api.get<CurrentUser>('/credentials/me', token.value),
      api.get<{ nickname: string | null }>('/happywall/profile', token.value),
    ])
    currentUser.value = me
    nickname.value = profile.nickname
    isAdmin.value = await probeAdmin()
    return true
  } catch (error) {
    const status = (error as { status?: number }).status
    if (status === 401 || status === 403 || status === 404) await signOut()
    return false
  }
}

/**
 * 用管理接口探测权限：能读用户列表就是管理员。
 * 后端未提供 role 字段，这是唯一可靠方式；普通账号访问会得到 403。
 */
async function probeAdmin(): Promise<boolean> {
  if (!token.value) return false
  try {
    await api.get<unknown>('/users?page=1&page_size=1', token.value)
    return true
  } catch {
    return false
  }
}

/** 启动时若已有 token，静默恢复会话。 */
export async function restoreSession() {
  if (token.value) await refreshSession()
}
