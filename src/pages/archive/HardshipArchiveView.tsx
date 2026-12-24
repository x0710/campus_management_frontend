/**
 * 资料端「困难认定」管理页。
 *
 * 左侧组织树选择组织后，右侧困难认定列表按组织筛选
 * （GET /api/hardships 支持 organization_id，包含所有下级组织）；
 * 顶部保留「新增困难认定」。
 */
import { PlusOutlined } from '@ant-design/icons'
import { Button, Space, Tag, Tooltip } from 'antd'
import { useState } from 'react'
import type { OrganizationInfo } from '../../api/types/organizations'
import HardshipRecordsPanel from '../../components/studentArchive/HardshipRecordsPanel'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import { useT } from '../../i18n'

/**
 * 困难认定：组织树 + 困难认定记录列表。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function HardshipArchiveView() {
  const t = useT()
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  const [operation, setOperation] = useState<StudentArchiveOperationType | null>(null)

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
            {t('studentArchiveManage.hardshipTitle')}
            {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
          </h3>
          <Space wrap>
            <Tooltip title={t('studentArchiveManage.addHardshipHint')}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setOperation('hardship')}
              >
                {t('studentArchiveManage.addHardship')}
              </Button>
            </Tooltip>
          </Space>
        </header>
        <div className="panel-card-body">
          <HardshipRecordsPanel
            key={`${org?.id ?? 'all'}-${reloadSeq}`}
            organizationId={org?.id}
          />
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
