/** 后端接口根地址，包含接口前缀；修改环境变量后需重新启动或构建。 */

import { appPath } from './appBase'

export const API_BASE = (import.meta.env?.VITE_API_BASE?.trim() || appPath('api')).replace(/\/+$/, '')

/** 将接口返回的相对附件地址接到配置的根地址，兼容历史 /api 前缀。 */
export function resolveApiUrl(url: string, base = API_BASE): string {
  if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(url)) return url
  const path = `/${url.replace(/^\/+/, '')}`
  const basePath = new URL(base || '/', 'http://localhost').pathname.replace(/\/+$/, '')
  const prefix = basePath && (path === basePath || path.startsWith(`${basePath}/`))
    ? basePath
    : /^\/api(?:\/|$)/.test(path) ? '/api' : ''
  return `${base}${path.slice(prefix.length)}`
}

/** 判断附件地址是否属于 API，兼容后端仍返回 /api 前缀的情况。 */
export function isApiUrl(url: string): boolean {
  return /^\/?api(?:\/|$)/.test(url) || (API_BASE !== '' &&
    (url === API_BASE || url.startsWith(`${API_BASE}/`)))
}

/**
 * 规范化附件地址：
 * - 后端可能返回带内网/本机主机名的绝对地址（如 http://127.0.0.1:8000/api/files/1?token=…），
 *   这种地址在浏览器里不可达，统一改写成当前配置的 API 根地址；
 * - 其余地址仍按 resolveApiUrl 规则补全前缀。
 * @param url 类型：string；默认值：无；是否必填：必填（附件地址）
 * @returns 类型：string；可在浏览器直接请求的地址
 */
export function normalizeFileUrl(url: string): string {
  const value = url.trim()
  if (!value) return value
  try {
    const parsed = new URL(value, 'http://localhost')
    // 只改写 /files/{id} 这类文件地址，避免误改普通外链
    if (/\/files\/\d+$/.test(parsed.pathname)) {
      return resolveApiUrl(`${parsed.pathname}${parsed.search}`)
    }
  } catch {
    /* 无法解析时走原有补全逻辑 */
  }
  return resolveApiUrl(value)
}
