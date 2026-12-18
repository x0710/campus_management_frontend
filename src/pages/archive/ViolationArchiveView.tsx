/**
 * 资料端「学生处分」管理页。
 *
 * 直接展示全校处分记录列表（GET /api/violations 分页查询，不按组织或学生收窄），
 * 顶部保留「新增违纪记录」。
 */
import { PlusOutlined } from '@ant-design/icons'
import { Button, Space, Tooltip } from 'antd'
import { useState } from 'react'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import ViolationRecordsPanel from '../../components/studentArchive/ViolationRecordsPanel'
import { useT } from '../../i18n'

/**
 * 学生处分管理：全校处分记录列表。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function ViolationArchiveView() {
  const t = useT()
  const [reloadSeq, setReloadSeq] = useState(0)
  const [operation, setOperation] = useState<StudentArchiveOperationType | null>(null)

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('studentArchiveManage.violationTitle')}</h3>
          <Space wrap>
            <Tooltip title={t('studentArchiveManage.addViolationHint')}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setOperation('violation')}
              >
                {t('studentArchiveManage.addViolation')}
              </Button>
            </Tooltip>
          </Space>
        </header>
        <div className="panel-card-body">
          <ViolationRecordsPanel key={`violation-${reloadSeq}`} />
        </div>
      </section>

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
