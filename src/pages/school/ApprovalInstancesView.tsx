import DataTransfer from '../../components/transfer/DataTransfer'
import { Button, InputNumber, Space, Table } from 'antd'
import { listInstances, type InstanceRow } from '../../api/approvalInstances'
import { ReloadOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import ErrorState from '../../components/ErrorState'
import { useUserNames } from '../../composables/useUserNames'
import { usePaginated } from '../../hooks/usePaginated'
import { useT } from '../../i18n'
import { PROJECT_KEY } from '../../projects'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

export default function ApprovalInstancesView() {
  const t = useT()
  const locale = useSettingsStore(state => state.locale)
  const list = usePaginated((query, force) => listInstances(PROJECT_KEY, query, force))
  const [inputId, setInputId] = useState<number | null>(null)
  const navigate = useNavigate()
  const { portalKey, moduleKey } = usePortalParams<{ moduleKey: string }>()
  const names = useUserNames(list.data.flatMap(row => row.score ? [row.score.user_id] : []))
  const validId = inputId !== null && Number.isSafeInteger(inputId) && inputId > 0

  function openInstance(id: number) {
    navigate(`${getPortalPath(portalKey)}/approval-instances/${id}?from=${moduleKey}`)
  }

  function open(row: InstanceRow) {
    if (row.score) navigate(`${getPortalPath(portalKey)}/approval-instances/score/${row.score.id}?from=${encodeURIComponent(moduleKey ?? '')}`)
    else if (row.instanceId != null) openInstance(row.instanceId)
  }

  return (
    <section className="panel-card">
      <header className="panel-card-header">
        <h3 className="panel-card-title">{t('approval.instances')}</h3>
        <DataTransfer name={['审批实例', 'Approvals']} rows={list.exportRows}
          fields={{ id: '业务 ID', instanceId: '流程 ID', createdAt: '创建时间', status: '审批状态', leaveType: '请假类型' }} />
        <Button icon={<ReloadOutlined />} onClick={list.refresh}>{t('common.refresh')}</Button>
      </header>
      <div className="panel-card-body">
        <Space wrap style={{ marginBottom: 12 }}>
          <CreatedDateFilter value={list.dateQuery} onChange={list.setDateQuery} />
          <Space.Compact>
            <InputNumber min={1} value={inputId} onChange={setInputId}
              style={{ width: 155 }} aria-label={t('approval.colInstanceId')} placeholder={t('approval.colInstanceId')}
              onPressEnter={() => { if (validId) openInstance(inputId) }} />
            <Button disabled={!validId} onClick={() => { if (validId) openInstance(inputId) }}>{t('approval.viewFlow')}</Button>
          </Space.Compact>
        </Space>
        {list.error ? <ErrorState message={list.error} onRetry={list.refresh} /> : (
          <Table<InstanceRow> rowKey="id" size="small" loading={list.loading} dataSource={list.data}
            locale={{ emptyText: t(list.total ? 'approval.noInstancesOnPage' : 'common.noData') }}
            scroll={{ x: 610 }}
            columns={[
              { title: t('partyScoreApproval.colAppId'), dataIndex: 'id' },
              { title: t(PROJECT_KEY === 'party' ? 'partyScoreApproval.colApplicant' : 'leaveDetail.leaveType'),
                render: (_, row) => row.score ? (
                  <Link className="applicant-profile-link" to={`${getPortalPath(portalKey)}/organization-members/${row.score.user_id}?from=${encodeURIComponent(moduleKey ?? '')}`}>
                    {names.get(row.score.user_id) || row.score.user_id}
                  </Link>
                ) : t(`leave.type_${row.leaveType}`) },
              { title: t('approval.colStatus'), render: (_, row) => row.status ? t(`leaveDetail.status_${row.status}`) : '—' },
              { title: t('leaveDetail.createdAt'), render: (_, row) => formatDateTime(row.createdAt, locale) },
              { title: t('approval.colAction'), render: (_, row) => (
                <Button type="link" onClick={() => open(row)}>{t('approval.viewFlow')}</Button>
              ) },
            ]}
            pagination={{
              current: list.page, pageSize: list.pageSize, total: list.total, showSizeChanger: false,
              onChange: list.setPage,
            }} />
        )}
      </div>
    </section>
  )
}
