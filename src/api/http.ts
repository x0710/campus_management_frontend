/** 全局 axios 实例与请求/响应拦截器（JWT 鉴权、401 处理、错误透传）。 */

import axios from 'axios'
import { API_BASE } from '../config/api'
import { publishCacheInvalidation } from './cacheInvalidation'
import { useAuthStore } from '../store/auth'
import { activeImportPreview } from '../store/importPreview'
import { useSettingsStore } from '../store/settings'
import { isTokenExpired } from '../utils/tokenExpiry'

/**
 * 全局 axios 实例：
 * - baseURL 统一使用 API_BASE，通过 VITE_API_BASE 配置（默认跟随站点基础路径的 /api）
 * - 请求拦截器自动附带 JWT（Bearer Token）
 * - 响应拦截器统一处理登录失效（401）：清除本地登录态，由 React Router 客户端跳转到登录页
 */
export const http = axios.create({
  baseURL: API_BASE,
  timeout: 15_000,
})

/**
 * 允许单个请求声明「401 不代表登录失效」。
 * 附件下载/预览使用业务接口签发的短时令牌，令牌过期同样返回 401；
 * 若按全局规则清理登录态，用户只是点了一下附件就会被踢下线。
 */
export interface SoftAuthConfig {
  /** true 时该请求的 401 只抛给调用方，不清理登录态 */
  skipAuthLogout?: boolean
}

/**
 * 给请求配置打上「401 不清理登录态」标记（用于附件等短时令牌请求）。
 * @param config 类型：T；默认值：无；是否必填：必填（axios 请求配置）
 * @returns 类型：T & SoftAuthConfig；带软失败标记的新配置
 */
export function withSoftAuth<T extends object>(config: T): T & SoftAuthConfig {
  return { ...config, skipAuthLogout: true }
}

http.interceptors.request.use((config) => {
  const readOnlyPost = config.url === '/organizations/member-counts'
  const accountAction = config.url === '/login' || /^\/credentials\/\d+\/impersonate$/.test(config.url ?? '')
  if (activeImportPreview() && config.method !== 'get' && !readOnlyPost && !accountAction) {
    const reason = useSettingsStore.getState().locale === 'zh'
      ? '模拟导入为只读预览，请先退出模拟再修改真实数据。'
      : 'Import preview is read-only. Exit the preview before changing real data.'
    throw new axios.AxiosError(reason, 'ERR_PREVIEW_READ_ONLY', config, undefined, {
      config, status: 409, statusText: 'Preview is read-only', headers: {}, data: reason,
    })
  }
  const token = useAuthStore.getState().token
  /*
   * 本地过期判定：Token 已过期时不再把请求发给后端，直接清缓存与登录态，
   * 由路由守卫 RequireAuth 跳回登录页（代码要求：过期后不向后端发请求）。
   * 登录 / CAS 回调本身不参与该判断，避免带着旧 Token 无法重新登录。
   */
  const authFree = config.url === '/login' || config.url === '/auth/cas/callback'
  if (token && !authFree && isTokenExpired(token)) {
    publishCacheInvalidation()
    useAuthStore.getState().clearAuth()
    throw new axios.AxiosError('Token expired', 'ERR_TOKEN_EXPIRED', config, undefined, {
      config,
      status: 401,
      statusText: 'Token expired',
      headers: {},
      data: 'Token expired',
    })
  }
  if (token && config.url !== '/auth/cas/callback' && !config.headers.has('Authorization')) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      error.config?.url !== '/login' &&
      error.config?.url !== '/auth/cas/callback' &&
      // 附件等短时令牌请求的 401 只表示链接失效，不能据此清理登录态
      (error.config as SoftAuthConfig | undefined)?.skipAuthLogout !== true &&
      // 切换身份前的在途请求不能清除新会话。
      error.config?.headers?.Authorization === `Bearer ${useAuthStore.getState().token}`
    ) {
      // 先清空接口会话缓存再清登录态，避免下一位登录用户读到上一位用户的数据（代码要求 17）
      publishCacheInvalidation()
      useAuthStore.getState().clearAuth()
      /*
       * 这里不再使用 window.location.assign('/login') 强制整页跳转：
       * 生产环境前端由 Nginx 静态托管时，若未配置 history fallback，
       * 直接请求 /login 会被 Nginx 当作静态路径并返回 404。
       * clearAuth() 更新 token 后，RequireAuth 会立即通过 React Router
       * 在客户端跳转到 /login，不会产生新的页面请求。
       */
    }
    return Promise.reject(error)
  },
)
