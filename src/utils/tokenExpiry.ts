/**
 * 前端本地判断登录 Token 是否过期（解析 JWT 载荷中的 exp，不向后端发请求）。
 *
 * 说明：
 * - Token 由后端签发为 JWT（`header.payload.signature` 三段），exp 为秒级时间戳；
 * - 不是标准 JWT、或载荷中没有 exp 时返回「无法判断」，此时仍由后端 401 兜底（见 api/http.ts）；
 * - 解析过程不校验签名：只用于前端提前退出登录，真正的权限校验仍在后端。
 */
import { TOKEN_EXPIRY_SKEW_MS } from '../config/auth'

/**
 * 把 Base64URL 片段还原为 UTF-8 文本（JWT 载荷可能包含中文等非 ASCII 字符）。
 * @param segment 类型：string；默认值：无；是否必填：必填（JWT 的某一段）
 * @returns 类型：string；解码后的 JSON 文本
 */
function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/**
 * 读取 JWT 的过期时间。
 * @param token 类型：string | null | undefined；默认值：无；是否必填：可选（登录态 Token）
 * @returns 类型：number | null；过期时间（毫秒时间戳）；无法判断时返回 null
 */
export function readTokenExpiresAt(token: string | null | undefined): number | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as { exp?: unknown }
    const exp = payload.exp
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null
  } catch {
    // 载荷不是合法 JSON 时按「无法判断」处理，回落到后端 401
    return null
  }
}

/**
 * 判断 Token 是否已过期（含 TOKEN_EXPIRY_SKEW_MS 提前量）。
 * @param token 类型：string | null | undefined；默认值：无；是否必填：可选（登录态 Token）
 * @param now 类型：number；默认值：Date.now()；是否必填：可选（当前时间，毫秒）
 * @returns 类型：boolean；true 表示已过期；无法判断过期时间时返回 false（交由后端 401 兜底）
 */
export function isTokenExpired(
  token: string | null | undefined,
  now: number = Date.now(),
): boolean {
  const expiresAt = readTokenExpiresAt(token)
  return expiresAt !== null && now >= expiresAt - TOKEN_EXPIRY_SKEW_MS
}
