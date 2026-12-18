/**
 * 组织树工具（党委学校端「组织成员管理」与「组织概览」共用）：
 * - collectOrgSubtree：按固定根节点裁剪出「该节点 + 全部下级」的组织集合；
 * - buildOrgTreeData：按名称/编码关键词过滤并构建 antd Tree 的 treeData（保留匹配节点的祖先链）；
 * - listOrgDescendantIds：列出某个组织的全部下级组织 ID（不含自身），用于递归统计人数；
 * - listOrgChainIds：列出某个组织的祖先链（含自身），用于展开到指定组织节点；
 * - excludePartyOrgTree：校园侧组织树过滤掉「学院党委」容器及其全部下级（党建门户根组织在其子树内时不过滤）；
 * - isPartyOrgTreeMember：判断组织是否位于「学院党委」子树内。
 *
 * 说明：这些函数均为纯函数，不发起请求；组织数据统一由调用方通过
 * listAllOrganizations() 拉取后传入（代码要求 1、5）。
 */
import type { TreeProps } from 'antd/es/tree'
import type { OrganizationInfo } from '../api/types/organizations'
import { SCHOOL_COLLEGE_PARENT_ORG_ID } from '../config/organization'

/** 组织链查询所需的最小字段（OrganizationInfo / 任职组织等均可直接传入） */
export interface OrgChainNode {
  /** 组织 ID（必填） */
  id: number
  /** 上级组织 ID（可选，缺省或 null 表示根节点） */
  parent_id?: number | null
}

/**
 * 列出某个组织在组织树上的祖先链（含自身），用于展开到该节点（如搜索命中、跨页跳转定位）。
 * @param orgs 组织集合（必填；需包含 parent_id 以便向上追溯）
 * @param orgId 目标组织 ID（必填）
 * @returns 从目标组织到根的 ID 数组（第一项为目标组织自身）；目标不在集合中时为空数组
 */
export function listOrgChainIds(orgs: OrgChainNode[], orgId: number): number[] {
  const keys: number[] = []
  let cur = orgs.find((org) => org.id === orgId)
  while (cur) {
    keys.push(cur.id)
    const parentId = cur.parent_id
    cur = parentId != null ? orgs.find((org) => org.id === parentId) : undefined
  }
  return keys
}

/**
 * 按固定根节点裁剪组织集合。
 * @param orgs 全部组织（必填，可能为空数组）
 * @param rootOrgId 根组织 ID（可选）；不传时原样返回全部组织（按顶级组织 parent_id=null 建树）
 * @returns 根组织及其全部下级的组织数组（顺序为深度优先前序）
 */
export function collectOrgSubtree(
  orgs: OrganizationInfo[],
  rootOrgId?: number,
): OrganizationInfo[] {
  if (rootOrgId === undefined) return orgs

  const byParent = new Map<number, OrganizationInfo[]>()
  for (const org of orgs) {
    if (org.parent_id == null) continue
    const siblings = byParent.get(org.parent_id)
    if (siblings) siblings.push(org)
    else byParent.set(org.parent_id, [org])
  }

  const result: OrganizationInfo[] = []
  const walk = (id: number) => {
    const org = orgs.find((item) => item.id === id)
    if (!org) return
    result.push(org)
    for (const child of byParent.get(id) ?? []) walk(child.id)
  }
  walk(rootOrgId)
  return result
}

/**
 * 构建左侧组织树数据。
 * @param orgsInTree 展示范围内的组织集合（必填，通常为 collectOrgSubtree 的结果）
 * @param keyword 搜索关键词（可选，空串表示不过滤；仅前端按名称/编码模糊匹配）
 * @param rootOrgId 固定根节点 ID（可选）；不传时以 parent_id=null 的组织为根
 * @param showCode 节点标题是否附带组织编码（可选，默认 true；false 时只显示组织名称）
 * @returns antd Tree 的 treeData（节点标题为「名称（编码）」或「名称」）
 */
export function buildOrgTreeData(
  orgsInTree: OrganizationInfo[],
  keyword: string,
  rootOrgId?: number,
  showCode = true,
): TreeProps['treeData'] {
  const kw = keyword.trim().toLowerCase()
  const filtered = kw
    ? orgsInTree.filter(
        (o) => o.name.toLowerCase().includes(kw) || o.code.toLowerCase().includes(kw),
      )
    : orgsInTree

  // 保留匹配节点的祖先链，使树结构完整
  const visible = new Set<number>()
  for (const o of filtered) {
    let cur: OrganizationInfo | undefined = o
    while (cur) {
      visible.add(cur.id)
      cur = cur.parent_id != null ? orgsInTree.find((x) => x.id === cur!.parent_id) : undefined
    }
  }

  const byParent = new Map<number | null, OrganizationInfo[]>()
  for (const o of orgsInTree) {
    if (kw && !visible.has(o.id)) continue
    const arr = byParent.get(o.parent_id)
    if (arr) arr.push(o)
    else byParent.set(o.parent_id, [o])
  }

  const build = (list?: OrganizationInfo[]): NonNullable<TreeProps['treeData']> =>
    (list ?? []).map((o) => ({
      key: o.id,
      title: showCode ? `${o.name}（${o.code}）` : o.name,
      children: build(byParent.get(o.id)),
    }))

  const roots =
    rootOrgId !== undefined
      ? orgsInTree.filter((o) => o.id === rootOrgId)
      : orgsInTree.filter((o) => o.parent_id === null)
  return build(roots)
}

/**
 * 列出某个组织的全部下级组织 ID（不含自身）。
 * @param orgs 组织集合（必填，至少应包含目标组织的下级）
 * @param orgId 目标组织 ID（必填）
 * @returns 全部下级组织 ID（顺序为深度优先前序；不存在下级时为空数组）
 */
export function listOrgDescendantIds(orgs: OrgChainNode[], orgId: number): number[] {
  const byParent = new Map<number, number[]>()
  for (const org of orgs) {
    if (org.parent_id == null) continue
    const arr = byParent.get(org.parent_id)
    if (arr) arr.push(org.id)
    else byParent.set(org.parent_id, [org.id])
  }

  const result: number[] = []
  const walk = (id: number) => {
    for (const childId of byParent.get(id) ?? []) {
      result.push(childId)
      walk(childId)
    }
  }
  walk(orgId)
  return result
}

/**
 * 判断组织是否位于「学院党委」子树内（含该容器本身）。
 * @param orgs 全部组织（必填；需包含 parent_id 以便向上追溯）
 * @param orgId 目标组织 ID（必填）
 * @returns 类型：boolean；位于「学院党委」子树内返回 true
 */
export function isPartyOrgTreeMember(orgs: OrgChainNode[], orgId: number): boolean {
  const byId = new Map(orgs.map((org) => [org.id, org]))
  const seen = new Set<number>()
  let current: number | null = orgId
  while (current !== null && !seen.has(current)) {
    if (current === SCHOOL_COLLEGE_PARENT_ORG_ID) return true
    seen.add(current)
    current = byId.get(current)?.parent_id ?? null
  }
  return false
}

/**
 * 过滤掉「学院党委」容器及其全部下级组织（校园侧组织树不展示党建组织）。
 * 若 keepRootId 本身位于该子树内（党建门户），则原样返回，避免破坏党建页面。
 * @param orgs 全部组织（必填）
 * @param keepRootId 固定根组织 ID（可选）；传入党建门户根组织时不做过滤
 * @returns 类型：OrganizationInfo[]；可直接传给 collectOrgSubtree / buildOrgTreeData
 */
export function excludePartyOrgTree(
  orgs: OrganizationInfo[],
  keepRootId?: number | null,
): OrganizationInfo[] {
  if (keepRootId != null && isPartyOrgTreeMember(orgs, keepRootId)) return orgs
  // 兜底：除固定容器外，名称以「党委」结尾的组织也连同下级一起隐藏
  const excluded = new Set<number>([SCHOOL_COLLEGE_PARENT_ORG_ID])
  for (const id of listOrgDescendantIds(orgs, SCHOOL_COLLEGE_PARENT_ORG_ID)) excluded.add(id)
  for (const org of orgs) {
    if (!org.name.trim().endsWith('党委')) continue
    excluded.add(org.id)
    for (const id of listOrgDescendantIds(orgs, org.id)) excluded.add(id)
  }
  return orgs.filter((org) => !excluded.has(org.id))
}
