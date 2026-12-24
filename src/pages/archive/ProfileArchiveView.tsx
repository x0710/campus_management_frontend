/**
 * 资料端「个人资料更新」管理页。
 *
 * 左侧组织树选择组织后，右侧按该组织成员的用户 ID 过滤个人档案列表
 * （GET /api/profile-details 支持 uids）；未选择组织时展示全校档案。
 * 顶部「新增个人资料更新」在弹窗内直接输入学号或姓名选学生后填写。
 */
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Space, Spin, Tag, Tooltip } from 'antd'
import { useEffect, useState } from 'react'
import { listOrgMemberUids } from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import ErrorState from '../../components/ErrorState'
import ProfileRecordsPanel from '../../components/studentArchive/ProfileRecordsPanel'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import { useT } from '../../i18n'

/**
 * 个人资料更新管理：组织树 + 个人档案列表。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function ProfileArchiveView() {
  const t = useT()
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  /** 选中组织的成员用户 ID；null 表示未按组织过滤（全校） */
  const [uids, setUids] = useState<number[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  const [operation, setOperation] = useState<StudentArchiveOperationType | null>(null)

  useEffect(() => {
    if (!org) {
      setUids(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    listOrgMemberUids(org.id, reloadSeq > 0)
      .then((ids) => {
        if (!cancelled) setUids(ids)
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
  }, [org, reloadSeq, t])

  return (
    <div className="data-page-view">
      <OrgScopeLayout
        selectedOrgId={org?.id ?? null}
        onSelectOrg={(next) => {
          setOrg(next)
          setReloadSeq((seq) => seq + 1)
        }}
      >
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            {t('studentArchiveManage.profileTitle')}
            {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
          </h3>
          <Space wrap>
            <Tooltip title={t('studentRecords.refreshHint')}>
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => setReloadSeq((seq) => seq + 1)}
              >
                {t('common.refresh')}
              </Button>
            </Tooltip>
            <Tooltip title={t('studentArchiveManage.addProfileHint')}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setOperation('profile')}
              >
                {t('studentArchiveManage.addProfile')}
              </Button>
            </Tooltip>
          </Space>
        </header>
        <div className="panel-card-body">
          {loading && org ? (
            <Spin />
          ) : error ? (
            <ErrorState message={error} onRetry={() => setReloadSeq((seq) => seq + 1)} />
          ) : org && uids && uids.length === 0 ? (
            <Alert type="info" showIcon title={t('studentArchiveManage.orgMembersEmpty')} />
          ) : (
            <ProfileRecordsPanel
              key={`${org?.id ?? 'all'}-${reloadSeq}`}
              scopeUids={uids ?? undefined}
            />
          )}
        </div>
      </OrgScopeLayout>

      {operation && (
        <StudentArchiveOperationModal
          type={operation}
          student={null}
          requireStudent
          onClose={() => setOperation(null)}
          onApplied={() => setReloadSeq((seq) => seq + 1)}
        />
      )}
    </div>
  )
}
