/**
 * 学生端 - 审批指南。
 *
 * 菜单入口固定展示已启用的审批模板及其流程，效果与党员端「我的-审批指南」一致，
 * 直接复用 ApprovalGuidePanel（包含模板列表、审批说明、步骤与模拟审批人解析）。
 * 校园侧的「审批说明」措辞由 i18n/terminology/campus.ts 覆盖，不展示党建的「加分细则」。
 * 手动刷新时重新挂载面板并绕过会话缓存，确保看到最新的模板与流程。
 */
import { AuditOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, Empty, Skeleton } from 'antd'
import { useState } from 'react'

import ApprovalGuidePanel from '../../components/ApprovalGuidePanel'
import { APPROVAL_READ_PERMISSION } from '../../config/approvalTemplate'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { useT } from '../../i18n'

/**
 * StudentApprovalGuideView 组件。
 *
 * @returns 类型：Element；默认值：无；是否必填：无
 */
export default function StudentApprovalGuideView() {
  const t = useT()
  // 审批模板接口要求 approval.read 权限；无权限时给出明确提示，避免直接展示接口 403
  const { can, loading: permissionLoading } = useUserPermissions()
  const canRead = can(APPROVAL_READ_PERMISSION)
  // 每次刷新自增：作为面板 key 触发重新挂载，并让面板绕过缓存拉取最新数据
  const [reloadSeq, setReloadSeq] = useState(0)

  return (
    <div className="student-view student-guide-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <AuditOutlined />
            {t('portal.student_guide')}
          </h3>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => setReloadSeq((value) => value + 1)}
            disabled={!canRead}
          >
            {t('common.refresh')}
          </Button>
        </header>
        <div className="panel-card-body">
          {permissionLoading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : canRead ? (
            <ApprovalGuidePanel key={reloadSeq} force={reloadSeq > 0} />
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentGuide.noPermission')}
            />
          )}
        </div>
      </section>
    </div>
  )
}
