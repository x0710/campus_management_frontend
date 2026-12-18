/**
 * 资料端「学生资助工作」管理页。
 *
 * 左侧组织树选择组织后，右侧资助记录列表按组织筛选
 * （GET /api/financial-aids 支持 organization_id，包含所有下级组织）；
 * 顶部保留「新增资助发放」。
 */
import { PlusOutlined } from '@ant-design/icons'
import { Button, Space, Tag, Tooltip } from 'antd'
import { useState } from 'react'
import type { OrganizationInfo } from '../../api/types/organizations'
import FinancialAidRecordsPanel from '../../components/studentArchive/FinancialAidRecordsPanel'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import { useT } from '../../i18n'

/**
 * 学生资助工作：组织树 + 资助记录列表。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function AidArchiveView() {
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
            {t('studentArchiveManage.aidTitle')}
            {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
          </h3>
          <Space wrap>
            <Tooltip title={t('studentArchiveManage.addAidHint')}>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setOperation('aid')}>
                {t('studentArchiveManage.addAid')}
              </Button>
            </Tooltip>
          </Space>
        </header>
        <div className="panel-card-body">
          <FinancialAidRecordsPanel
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
