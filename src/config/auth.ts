/**
 * 登录页相关常量（代码要求 7：常量统一收敛到 config/）。
 */

import { resolveApiUrl } from './api'
import { appPath } from './appBase'


/** 「记住用户名」在 localStorage 中的存储键 */
export const REMEMBERED_USERNAME_KEY = 'campus-remembered-user'

/** 「记住密码」在 localStorage 中的存储键 */
export const REMEMBERED_PASSWORD_KEY = 'campus-remembered-password'

/** 密码在本机保留的时长：一天后自动失效并从本地清除。 */
export const REMEMBERED_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000

/**
 * Token 过期判定的提前量（毫秒）。
 *
 * 到达「exp - 提前量」即视为过期：避免正好卡在到期瞬间仍发出请求，被后端以 401 拒绝，
 * 造成一次无意义的网络往返。
 */
export const TOKEN_EXPIRY_SKEW_MS = 1000

/** setTimeout 单次最大延时（约 24.8 天），超过需分段重复计时，避免溢出后立即触发 */
export const TOKEN_EXPIRY_MAX_TIMER_MS = 2_147_483_647

/** 前端公开回调页，须由 Nginx 返回 index.html，与后端验票接口分开。 */
export const CAS_CALLBACK_PATH = appPath('auth/cas/callback')
/** 先由后端创建 state 和流程 Cookie，再重定向至学校认证中心。 */
export const CAS_LOGIN_URL = resolveApiUrl('/auth/cas/login')
export const CAS_LOGOUT_URL = resolveApiUrl('/auth/cas/logout')
