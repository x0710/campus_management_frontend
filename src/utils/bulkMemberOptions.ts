/**
 * 批量添加新成员模板的「名称 → 编码」下拉选项工具。
 *
 * 供模板生成（bulkMemberTemplate.ts）与表格解析（bulkMemberCheck.ts）共用：
 * 模板下拉展示组织 / 身份 / 角色的名称，解析时再按同一份选项映射回后端需要的
 * 组织 ID、身份编码与角色 ID，避免用户直接抄写内部编码。
 */

/** 组织下拉选项 */
export interface BulkMemberOrgOption {
  /** 下拉展示文本（名称重复时追加编码） */
  label: string
  /** 组织 ID */
  id: number
  /** 组织编码 */
  code: string
  /** 组织原始名称 */
  name: string
}

/** 身份（职位）下拉选项 */
export interface BulkMemberPositionOption {
  /** 下拉展示文本（名称重复时追加编码） */
  label: string
  /** 身份编码 */
  code: string
  /** 身份原始名称 */
  name: string
}

/** 系统角色下拉选项 */
export interface BulkMemberRoleOption {
  /** 下拉展示文本（名称重复时追加编码） */
  label: string
  /** 角色 ID */
  id: number
  /** 角色编码 */
  code: string
  /** 角色原始名称 */
  name: string
}

/**
 * 计算同名项数量，供重名时追加编码生成唯一展示文本。
 * @param names 名称列表（必填）
 * @returns Map<string, number> 名称 → 出现次数
 */
function countNames(names: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return counts
}

/**
 * 生成下拉展示文本：名称唯一时直接用名称，重名时追加（编码）。
 * @param name 原始名称（必填）
 * @param code 编码（必填）
 * @param count 同名数量（必填）
 * @returns string 展示文本
 */
function buildLabel(name: string, code: string, count: number): string {
  return count > 1 && code ? `${name}（${code}）` : name
}

/**
 * 生成组织下拉选项。
 * @param orgs 组织列表（必填）
 * @returns BulkMemberOrgOption[] 按展示文本排序
 */
export function buildOrgOptions(
  orgs: { id: number; name: string; code: string }[],
): BulkMemberOrgOption[] {
  const named = orgs.map((org) => ({
    ...org,
    displayName: org.name?.trim() || org.code || String(org.id),
  }))
  const counts = countNames(named.map((org) => org.displayName))
  return named
    .map((org) => ({
      label: buildLabel(org.displayName, org.code, counts.get(org.displayName) ?? 0),
      id: org.id,
      code: org.code,
      name: org.displayName,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'))
}

/**
 * 生成身份（职位）下拉选项。
 * @param positions 身份列表（必填）
 * @returns BulkMemberPositionOption[] 按展示文本排序
 */
export function buildPositionOptions(
  positions: { code: string; name: string }[],
): BulkMemberPositionOption[] {
  const named = positions.map((position) => ({
    ...position,
    displayName: position.name?.trim() || position.code,
  }))
  const counts = countNames(named.map((position) => position.displayName))
  return named
    .map((position) => ({
      label: buildLabel(position.displayName, position.code, counts.get(position.displayName) ?? 0),
      code: position.code,
      name: position.displayName,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'))
}

/**
 * 生成系统角色下拉选项。
 * @param roles 角色列表（必填）
 * @returns BulkMemberRoleOption[] 按展示文本排序
 */
export function buildRoleOptions(
  roles: { id: number; name: string; code: string }[],
): BulkMemberRoleOption[] {
  const named = roles.map((role) => ({
    ...role,
    displayName: role.name?.trim() || role.code || String(role.id),
  }))
  const counts = countNames(named.map((role) => role.displayName))
  return named
    .map((role) => ({
      label: buildLabel(
        role.displayName,
        role.code || String(role.id),
        counts.get(role.displayName) ?? 0,
      ),
      id: role.id,
      code: role.code,
      name: role.displayName,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'))
}

/**
 * 把用户在表格中填写的值解析为下拉选项。
 * 依次按展示文本、编码、唯一原始名称匹配；用于兼容旧模板手填的编码 / ID。
 * @param raw 用户填写值（必填）
 * @param options 下拉选项列表（必填）
 * @returns 匹配项；找不到或名称不唯一时返回 null
 */
export function resolveBulkOption<T extends { label: string; code: string; name: string }>(
  raw: string,
  options: T[],
): T | null {
  const text = raw.trim()
  if (!text) return null
  const upper = text.toUpperCase()
  const byLabel = options.find((option) => option.label.toUpperCase() === upper)
  if (byLabel) return byLabel
  const byCode = options.find((option) => option.code.toUpperCase() === upper)
  if (byCode) return byCode
  const byName = options.filter((option) => option.name === text)
  return byName.length === 1 ? byName[0] : null
}
