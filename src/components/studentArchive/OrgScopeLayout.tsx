/**
 * 组织范围工作区（可复用）。
 *
 * 用途：资料端「班级任职」「个人资料更新」等页面左侧展示可搜索的组织树，
 * 选中组织后由右侧卡片按组织范围展示数据。
 * 数据：组织列表通过 GET /api/organizations 全量拉取（会话缓存）；刷新按钮 force=true
 *       绕过缓存（代码要求 5）；加载失败展示错误状态并可重试（代码要求 9）。
 */
import { ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Tooltip } from 'antd'
import type { ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { listAllOrganizations } from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import { useT } from '../../i18n'
import { excludePartyOrgTree } from '../../utils/orgTree'
import { buildOrgTreeData } from '../../utils/orgTree'
import OrganizationTreePanel from '../OrganizationTreePanel'

/**
 * 组织范围工作区：左侧组织树 + 右侧内容卡片。
 * @param props 类型：{ selectedOrgId: number | null; onSelectOrg: (org: OrganizationInfo | null) => void; children: ReactNode }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function OrgScopeLayout({
  selectedOrgId,
  onSelectOrg,
  children,
}: {
  /** 当前选中的组织 ID（为空表示未选择） */
  selectedOrgId: number | null
  /** 选中组织回调（取消选中时传 null） */
  onSelectOrg: (org: OrganizationInfo | null) => void
  /** 右侧内容（自行控制卡片头部与卡片体） */
  children: ReactNode
}) {
  const t = useT()
  const [orgs, setOrgs] = useState<OrganizationInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([])
  const [reloadSeq, setReloadSeq] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    listAllOrganizations(reloadSeq > 0)
      .then((rows) => {
        if (cancelled) return
        // 校园侧组织树不展示「学院党委」及其下级组织
        setOrgs(excludePartyOrgTree(rows))
        // 首次加载时展开根节点，便于直接看到学院/班级结构
        setExpandedKeys((keys) =>
          keys.length > 0 ? keys : rows.filter((org) => org.parent_id === null).map((org) => org.id),
        )
      })
      .catch(() => {
        if (!cancelled) setError(t('common.loadFailed'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadSeq, t])

  /** 构建树数据：按名称/编码关键词过滤并保留祖先链 */
  const treeData = useMemo(() => buildOrgTreeData(orgs, search), [orgs, search])

  return (
    <div className="admin-org-view">
      <OrganizationTreePanel
        title={t('memberDetail.orgTreeTitle')}
        actions={
          <Tooltip title={t('studentArchiveManage.orgTreeRefreshHint')}>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              loading={loading}
              onClick={() => setReloadSeq((seq) => seq + 1)}
            />
          </Tooltip>
        }
        loading={loading}
        error={error}
        onRetry={() => setReloadSeq((seq) => seq + 1)}
        search={search}
        onSearch={setSearch}
        treeData={treeData}
        expandedKeys={expandedKeys}
        selectedId={selectedOrgId}
        onExpand={(keys: React.Key[]) => setExpandedKeys(keys)}
        onSelect={(keys: React.Key[]) => {
          const id = keys.length > 0 ? Number(keys[0]) : null
          onSelectOrg(id === null ? null : (orgs.find((org) => org.id === id) ?? null))
        }}
        emptyState={
          !loading && orgs.length === 0 ? (
            <Alert type="info" showIcon title={t('studentArchiveManage.orgEmpty')} />
          ) : null
        }
      />
      <section className="panel-card org-members-card">{children}</section>
    </div>
  )
}
