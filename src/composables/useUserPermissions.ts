/**
 * 当前登录用户权限判断 Hook（代码要求 34：按接口返回的权限决定按钮是否展示）。
 *
 * 数据来源：GET /api/rbac/permissions/me（仅需登录，走会话缓存，多个页面复用同一次请求）。
 * 超级管理员（is_super_admin=true）按拥有全部权限处理，与后端放行口径一致。
 *
 * 容错策略：权限接口尚未返回或查询失败时按「允许」处理（fail-open），
 * 避免因权限接口异常把功能入口整体隐藏；真正的越权操作仍由后端返回 403 兜底，
 * 调用方通过 useErrorFeedback 展示带状态码的错误提示。
 */
import { useCallback, useEffect, useState } from 'react'
import { getCurrentUserPermissions } from '../api/rbac'

/** 权限判断结果 */
export interface UserPermissionsState {
  /** 判断当前用户是否拥有指定权限码（权限未就绪时返回 true） */
  can: (code: string) => boolean
  /** 权限码是否仍在加载（供需要展示骨架/禁用态的场景使用） */
  loading: boolean
}

/**
 * 判断权限码集合是否包含目标权限，支持后端返回的通配符（`*`、`happywall.*`）。
 *
 * @param granted 类型：Set<string>；默认值：无；是否必填：必填（当前用户权限码集合）
 * @param code 类型：string；默认值：无；是否必填：必填（目标权限码）
 * @returns 类型：boolean；默认值：无；是否必填：无（拥有权限时为 true）
 */
function matchesPermission(granted: Set<string>, code: string): boolean {
  if (granted.has(code)) return true
  for (const grantedCode of granted) {
    if (grantedCode === '*') return true
    if (grantedCode.endsWith('.*') && code.startsWith(grantedCode.slice(0, -1))) {
      return true
    }
  }
  return false
}

/** 已加载的权限快照 */
interface PermissionGrant {
  /** 权限码集合 */
  codes: Set<string>
  /** 是否超级管理员：后端对超管放行全部权限 */
  superAdmin: boolean
}

/**
 * 查询当前登录用户的权限码，并返回权限判断函数。
 *
 * @returns 类型：UserPermissionsState；默认值：无；是否必填：无
 */
export function useUserPermissions(): UserPermissionsState {
  const [grant, setGrant] = useState<PermissionGrant | null>(null)

  useEffect(() => {
    let cancelled = false
    void getCurrentUserPermissions()
      .then((res) => {
        if (cancelled) return
        setGrant({
          codes: new Set(res.permissions ?? []),
          superAdmin: res.is_super_admin === true,
        })
      })
      .catch(() => {
        // 权限接口失败：保持 null（fail-open），由后端 403 兜底
        if (!cancelled) setGrant(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const can = useCallback(
    (code: string) =>
      grant === null || grant.superAdmin || matchesPermission(grant.codes, code),
    [grant],
  )

  return { can, loading: grant === null }
}
