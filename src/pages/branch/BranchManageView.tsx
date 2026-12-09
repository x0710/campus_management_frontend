/**
 * 支部端 / 党委学院端：支部管理（所属支部及其下级组织的成员信息）。
 * 两端共用本组件，仅侧栏高亮与详情页返回来源（fromModuleKey）不同。
 *
 * 组织定位（规则已抽到 composables/usePortalOrg.ts，与支部/学院工作台共用）：
 *   1. GET /api/credentials/me                   当前登录用户 uid
 *   2. GET /api/organization-members?uids={uid}  该用户全部任职组织
 *   3. 对每个任职组织 GET /api/organizations/{id}/tree →「根 → 该组织」链路（含 level）
 *   4. 链路深度（上级组织数量 = 链条数 - 1）命中 ancestorDepths 即为目标组织：
 *      支部端传 BRANCH_ANCESTOR_DEPTHS(3 或 4)，学院端传 ACADEMY_ANCESTOR_DEPTHS(1)；
 *      多个任职组织命中时取任职列表中的第一个；均未命中则回退为该用户第一个任职组织，
 *      保证层级不完全匹配的账号进入本页也能看到自己组织的人员（而非空白页）。
 *
 * 组织树展示（需求：目标组织还有下级才展示组织树）：
 *   GET /api/organizations/{id}/subsidiaries 判断该组织是否还有直接下级；
 *   有下级 → 加载全部组织（listAllOrganizations）取「该组织 + 其全部下级」子树并展示组织树；
 *   无下级 → 仅传该组织本身，由 OrgMembersExplorer 以 showOrgTree=false 仅展示成员表。
 *
 * 复用说明（代码要求 1）：组织树、成员分页表格与「双击成员进入详情页」全部复用公共组件
 * OrgMembersExplorer（showOrgTree=false 时隐藏组织树、以 orgs[0] 为唯一组织）；
 * 成员列表列头统一启用 partyScoreColumns（支部端 / 学院端均以「先锋指数」「先锋等级」列代替「工作地点」列，
 * 数据口径为党建加分总分，与支部端「支部管理」一致）；
 * 「导出表格」在支部端（branch_m5）与二级党委端（academy_m5）开启，导出「党员信息」与「成绩信息」两个工作表；
 * 成员详情页经 ?from={fromModuleKey} 让侧栏高亮本模块，并在该来源下隐藏编辑入口。
 * 所有组织/成员查询均走会话缓存（cachedGet），退出登录由 invalidate() 统一清空。
 *
 * 跨页跳转：学院工作台点击某支部成绩排名时，按路由 state 传入 focusOrgId，
 * 本页组织树挂载后滚动定位到该支部（选中态由 uiState 按 fromModuleKey 记忆）。
 */
import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { extractErrorReason } from '../../api/common'
import { listAllOrganizations, listSubsidiaries } from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import OrgMembersExplorer from '../../components/OrgMembersExplorer'
import type { OrgNode } from '../../components/OrgMembersExplorer'
import { resolvePortalOrg } from '../../composables/usePortalOrg'
import { useT } from '../../i18n'

/**
 * 收集以 rootId 为顶点的组织子树（顶点 + 全部下级）。
 *
 * @param all 全部组织列表（必填；含 parent_id 用于建树）
 * @param rootId 顶点组织 ID（必填）
 * @returns 子树组织数组（顶点置 parent_id=null 作为树根展示，顺序为从顶点起的广度优先；找不到顶点时返回空数组）
 */
function collectSubtree(all: OrganizationInfo[], rootId: number): OrganizationInfo[] {
  const root = all.find((o) => o.id === rootId)
  if (!root) return []

  // parent_id -> children 建树，随后从顶点做广度优先遍历
  const childrenByParent = new Map<number, OrganizationInfo[]>()
  for (const o of all) {
    if (o.parent_id == null) continue
    const arr = childrenByParent.get(o.parent_id)
    if (arr) arr.push(o)
    else childrenByParent.set(o.parent_id, [o])
  }

  const result: OrganizationInfo[] = []
  const queue: OrganizationInfo[] = [root]
  while (queue.length > 0) {
    const node = queue.shift()!
    // 顶点组织置为根节点，避免其上级不在子树中时无法在树上展示
    result.push(node.id === rootId ? { ...node, parent_id: null } : node)
    const kids = childrenByParent.get(node.id)
    if (kids) queue.push(...kids)
  }
  return result
}

interface BranchManageViewProps {
  /** 侧栏高亮与详情页返回目标使用的模块 key（支部端 branch_m5 / 学院端 academy_m5） */
  fromModuleKey: string
  /** 目标组织的祖先深度：支部端 BRANCH_ANCESTOR_DEPTHS，学院端 ACADEMY_ANCESTOR_DEPTHS */
  ancestorDepths: readonly number[]
}

/**
 * 支部端 / 党委学院端：支部管理（目标组织及其下级组织成员查看）
 * @param { fromModuleKey, ancestorDepths, } 类型：BranchManageViewProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function BranchManageView({
  fromModuleKey,
  ancestorDepths,
}: BranchManageViewProps) {
  const t = useT()
  const location = useLocation()

  /** 从学院工作台点击支部排名跳转时透传的目标支部 ID（用于组织树滚动定位） */
  const focusOrgId = (location.state as { focusOrgId?: number } | null)?.focusOrgId ?? null

  const [orgs, setOrgs] = useState<OrgNode[]>([])
  /** 目标组织是否还有下级：有下级才展示组织树（需求） */
  const [showOrgTree, setShowOrgTree] = useState(false)
  const [orgsLoading, setOrgsLoading] = useState(true)
  const [orgsError, setOrgsError] = useState<string | null>(null)

  /** 解析目标层级组织并加载其组织范围（force=true 绕过组织缓存，代码要求 5） */
  const loadOrgs = useCallback(
    async (force?: boolean) => {
      setOrgsLoading(true)
      setOrgsError(null)
      try {
        // 1) 当前登录用户的全部任职组织，并按组织树深度判定目标组织（均未命中时回退第一个任职组织）
        const { orgId, mine } = await resolvePortalOrg(ancestorDepths)
        if (orgId === null) {
          setOrgs([])
          setShowOrgTree(false)
          return
        }

        // 2) 目标组织还有下级 → 展示「目标组织 + 全部下级」组织树；否则仅展示本组织成员表
        const children = await listSubsidiaries(orgId)
        if (children.length > 0) {
          const all = await listAllOrganizations(force)
          setOrgs(collectSubtree(all, orgId))
          setShowOrgTree(true)
        } else {
          const self = mine.find((o) => o.organization_id === orgId)
          setOrgs([{ id: orgId, name: self?.organization_name ?? '' }])
          setShowOrgTree(false)
        }
      } catch (err) {
        // 401 由 http 拦截器统一处理登录态，此处不重复提示
        if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
          setOrgsError(extractErrorReason(err, t))
        }
      } finally {
        setOrgsLoading(false)
      }
    },
    [ancestorDepths, t],
  )

  useEffect(() => {
    void loadOrgs()
  }, [loadOrgs])

  return (
    <OrgMembersExplorer
      orgs={orgs}
      orgsLoading={orgsLoading}
      orgsError={orgsError}
      onReloadOrgs={(force?: boolean) => void loadOrgs(force)}
      fromModuleKey={fromModuleKey}
      showOrgTree={showOrgTree}
      autoSelectFirst={showOrgTree}
      autoSelectFirstWithMembers
      partyScoreColumns
      showBulkAdd
      exportMemberInfo={fromModuleKey === 'branch_m5' || fromModuleKey === 'academy_m5'}
      showCreatedDateFilter={false}
      focusOrgId={focusOrgId}
    />
  )
}
