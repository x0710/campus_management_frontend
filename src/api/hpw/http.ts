import type { LoginResponse as AccountLogin } from '../types/auth'
import { apiBaseUrl, CONNECTION_TIMEOUT_MS, needsCertTrust, apiTrustUrl } from './config'

// 校园墙 HTTP 适配层。后端只提供 HTTPS（自签名证书）。
// 开发期 base 为 /api，由 Vite 代理代发 HTTPS 并忽略自签证书；
// 离线包需要绝对地址时通过 VITE_API_BASE_URL 注入。
//
// 约定：成功响应是 JSON；错误正文是纯文本；创建接口直接返回整数 ID；204 无正文。

export interface ApiError extends Error {
  status: number
  body: string
  kind?: 'http' | 'network' | 'timeout' | 'invalid-response'
}

/** 带超时的 fetch，避免网络不通时界面一直转圈。 */
export async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CONNECTION_TIMEOUT_MS)
  try {
    const response = await fetch(`${apiBaseUrl()}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? controller.signal,
    })

    if (!response.ok) {
      const body = (await response.text().catch(() => '')) || `请求失败（${response.status}）`
      const message = /<\s*(?:!doctype|html)\b/i.test(body)
        ? `接口返回 ${response.status}，请检查网站的 API 地址与服务器转发配置`
        : body
      throw Object.assign(new Error(message), { status: response.status, body, kind: 'http' }) as ApiError
    }
    if (response.status === 204) return undefined as T

    const text = await response.text()
    if (!text) return undefined as T
    // 创建接口直接返回数字 ID。
    if (/^-?\d+$/.test(text.trim())) return Number(text) as T
    try {
      return JSON.parse(text) as T
    } catch {
      throw Object.assign(new Error('接口返回了非 JSON 内容，请检查网站的 API 地址与服务器转发配置'), {
        status: response.status,
        body: 'invalid-json',
        kind: 'invalid-response',
      }) as ApiError
    }
  } catch (error) {
    // HTTP / 响应格式错误已有确切证据，不能再改写成网络或证书错误。
    if (typeof (error as Partial<ApiError>)?.status === 'number') throw error
    if ((error as Error).name === 'AbortError') {
      throw Object.assign(new Error('连接后端超时，请检查网络或后端地址'), {
        status: 0,
        body: 'timeout',
        kind: 'timeout',
      }) as ApiError
    }
    // 浏览器不会向 JS 暴露 TLS / CORS 等失败的细节，不根据猜测归责后端。
    const reason = needsCertTrust()
      ? `无法完成后端请求，请检查网络、证书及跨域配置；证书检查地址：${apiTrustUrl()}`
      : '无法完成后端请求，请检查网络及网站的 API 转发配置'
    throw Object.assign(new Error(reason), {
      status: 0,
      body: String((error as Error).message || error),
      kind: 'network',
    }) as ApiError
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  get: <T>(path: string, token?: string) => request<T>(path, { method: 'GET' }, token),
  post: <T>(path: string, body?: unknown, token?: string) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }, token),
  put: <T>(path: string, body?: unknown, token?: string) =>
    request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) }, token),
  patch: <T>(path: string, body?: unknown, token?: string) =>
    request<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }, token),
  del: <T>(path: string, token?: string) => request<T>(path, { method: 'DELETE' }, token),
}

// 兼容未返回上次登录时间的校园墙后端。
export type LoginResponse = Omit<AccountLogin, 'last_login_at'> & Partial<Pick<AccountLogin, 'last_login_at'>>
