import { appPath } from '../../config/appBase'
// 校园墙 API 连接配置。
//
// 三种运行方式，接口基址来源不同：
//   1. 开发（yarn dev:hpw）：页面同源 → /campus/hpw/api/...，由 Vite 代理转发到 https 目标并跳过自签证书校验
//   2. 离线单文件（校园墙体验版.html）：构建时写死绝对地址（VITE_API_BASE_URL），file:// 直接访问
//   3. 用户手动改地址：设置页里填的后端地址存在 localStorage，优先于构建值
//
// 注意：浏览器直接访问自签 HTTPS 会报 ERR_CERT_AUTHORITY_INVALID，
// 需要先打开一次后端地址信任证书（设置页里有链接），之后 fetch 才通。

const STORAGE_KEY = 'campus-wall-api-base'

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const defaultApi = appPath('api')
const configured = nodeEnv.VITE_API_BASE_URL || metaEnv.VITE_API_BASE_URL || metaEnv.VITE_API_BASE

/** 默认采用交赛内网地址；显式配置可切换到比赛提供的域名。 */
export const API_ORIGIN = nodeEnv.VITE_API_ORIGIN || metaEnv.VITE_API_ORIGIN || 'https://192.168.132.178:1309'

/** 接口基址一律带 /api 段，避免拼出 /login 这种缺前缀的 404 */
function normalizeBase(value: string): string {
  const base = value.replace(/\/+$/, '')
  if (!base) return defaultApi
  return /\/api$/.test(base) ? base : `${base}/api`
}

function readStoredBase(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw && raw.trim() ? raw.trim() : ''
  } catch {
    return ''
  }
}

function defaultBase(): string {
  const stored = readStoredBase()
  if (stored) return normalizeBase(stored)
  // 显式构建配置在所有部署方式下都生效，不能仅在 file:// 下读取。
  // 默认使用站点基路径下的 /api：开发由 Vite 转发，生产由服务器反向代理转发。
  return normalizeBase(configured || defaultApi)
}

let currentBase = defaultBase()

/** 当前接口基址（每次调用现取，设置页改完立即生效） */
export function apiBaseUrl(): string {
  return currentBase
}

/** 是否为绝对地址（离线包 / 手动指定）；false 表示走开发代理的相对 /api */
export function apiIsAbsolute(): boolean {
  return /^https?:\/\//i.test(currentBase)
}

/** 后端来源，例如 https://aiksxd.xyz:61309 */
export function apiOrigin(): string {
  if (!apiIsAbsolute()) return API_ORIGIN
  return currentBase.replace(/\/api$/, '')
}

/** 改后端地址：传空字符串表示恢复默认（构建值 / 开发代理） */
export function setApiBase(value: string): string {
  const raw = value.trim()
  try {
    if (raw) localStorage.setItem(STORAGE_KEY, raw)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  currentBase = normalizeBase(raw || configured || defaultApi)
  return currentBase
}

/** 是否为「离线单文件体验版」：file:// 打开且构建时没写后端地址 → 只能用本机演示数据 */
export function isOfflineDemo(): boolean {
  if (typeof location === 'undefined') return false
  return location.protocol === 'file:' && !configured
}

/** 该地址是否需要用户先信任自签证书（https 且不是本机） */
export function needsCertTrust(): boolean {
  // 相对 /api 由服务器连接后端，浏览器不需要信任上游的自签证书。
  if (!apiIsAbsolute()) return false
  const origin = apiOrigin()
  return /^https:/i.test(origin) && !/^https:\/\/(localhost|127\.0\.0\.1)/i.test(origin)
}

/** 证书信任引导地址 */
export function apiTrustUrl(): string {
  return `${apiOrigin()}/swagger-ui/`
}

/** 兼容旧引用：等价于 apiBaseUrl() */
export const API_BASE_URL = normalizeBase(configured || defaultApi)

export const CONNECTION_TIMEOUT_MS = 10000
