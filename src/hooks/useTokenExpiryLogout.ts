/**
 * 全局 Token 过期监听（党建项目与校园项目共用）。
 *
 * 登录态变化时解析 JWT 的 exp 并计时：到点后直接清理接口缓存与登录态，
 * 由路由守卫 RequireAuth 跳回登录页重新登录，全程不向后端发请求。
 *
 * 补充说明：
 * - 非标准 JWT / 没有 exp 时不启动计时，仍由后端 401 兜底（api/http.ts）；
 * - 后台标签页的计时器会被浏览器节流甚至暂停，因此回到前台（focus / visibilitychange）时补一次判断；
 * - 到期清理时先清缓存再清登录态，避免下一位登录用户读到上一位用户的数据（代码要求 17）。
 */
import { useEffect } from 'react'
import { invalidate } from '../api/cache'
import { TOKEN_EXPIRY_MAX_TIMER_MS } from '../config/auth'
import { useAuthStore } from '../store/auth'
import { readTokenExpiresAt } from '../utils/tokenExpiry'

/**
 * 监听当前登录 Token，过期后自动退出登录（回到登录页）。
 * @returns 类型：void
 */
export function useTokenExpiryLogout(): void {
  const token = useAuthStore((s) => s.token)

  useEffect(() => {
    if (!token) return
    const expiresAt = readTokenExpiresAt(token)
    // 无法判断过期时间（如后端换成不透明 Token）时不做前端计时，交由 401 兜底
    if (expiresAt === null) return

    let timer = 0
    let fired = false

    /** 到期处理：先失效接口会话缓存，再清空登录态 */
    const logout = () => {
      if (fired) return
      fired = true
      invalidate()
      useAuthStore.getState().clearAuth()
    }

    /** 分段计时：剩余时间超过 setTimeout 上限时分多次等待，避免溢出后立即触发 */
    const schedule = () => {
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) {
        logout()
        return
      }
      timer = window.setTimeout(schedule, Math.min(remaining, TOKEN_EXPIRY_MAX_TIMER_MS))
    }
    schedule()

    /** 后台节流 / 休眠后回到前台时补一次判断 */
    const recheck = () => {
      if (Date.now() >= expiresAt) logout()
    }
    document.addEventListener('visibilitychange', recheck)
    window.addEventListener('focus', recheck)

    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', recheck)
      window.removeEventListener('focus', recheck)
    }
  }, [token])
}
