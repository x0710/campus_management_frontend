/** 职务编码 → 展示名称 / 编码的统一 hook。 */

import { useCallback } from 'react'
import { myRolesResource } from '../store/referenceData'
import { useSharedResource } from './useSharedResource'
import { useT } from '../i18n'
import { usePositionNames } from './usePositionNames'

/**
 * 职位统一展示：普通用户只看名称，管理员附带编码（可用 withCode 关闭）；提交值仍使用原编码。
 * @param enabled 是否拉取职位字典（可选，默认 true）
 * @param withCode 管理员是否附带编码（可选，默认 true；false 时一律只显示名称，如学校党委端组织成员管理）
 * @returns 类型：(code: string, name?: string | null | undefined) => string
 */
export function usePositionLabel(enabled = true, withCode = true) {
  return usePositionFormatter(usePositionNames(enabled), enabled, withCode)
}

/**
 * 已有职位详情的页面直接格式化，不额外拉取整份字典。
 * @param names 类型：ReadonlyMap<string, string>；默认值：无；是否必填：必填
 * @param enabled 是否读取当前用户角色（可选，默认 true）
 * @param withCode 管理员是否附带编码（可选，默认 true；false 时只显示名称）
 * @returns 类型：(code: string, name?: string | null | undefined) => string
 */
export function usePositionFormatter(
  names: ReadonlyMap<string, string>,
  enabled = true,
  withCode = true,
) {
  const t = useT()
  const { data: roles } = useSharedResource(myRolesResource, enabled)
  const isAdmin = roles.some((role) => ['admin', 'super_admin'].includes(role.code))
  return useCallback((code: string, name?: string | null) => {
    const label = name?.trim() || names.get(code)?.trim() || t('common.unknown')
    return isAdmin && withCode && code ? `${label}（${code}）` : label
  }, [names, isAdmin, withCode, t])
}
