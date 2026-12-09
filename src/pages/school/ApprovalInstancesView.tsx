import { Button, InputNumber, Space, Table } from 'antd'
import { listInstances, type InstanceRow } from '../../api/approvalInstances'
import { ReloadOutlined } from '@ant-design/icons'
import { useState } from 'react'
import type { PartyScore } from '../../api/types/partyScores'
import { useNavigate } from 'react-router'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import PartyScoreDetailModal from '../../components/PartyScoreDetailModal'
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
  const [score, setScore] = useState<PartyScore | null>(null)
  const names = useUserNames(list.data.flatMap(row => row.score ? [row.score.user_id] : []))
  const validId = inputId !== null && Number.isSafeInteger(inputId) && inputId > 0

  function openInstance(id: number) {
    navigate(`${getPortalPath(portalKey)}/approval-instances/${id}?from=${moduleKey}`)
  }

  function open(row: InstanceRow) {
    if (row.score) setScore(row.score)
    else if (row.instanceId != null) openInstance(row.instanceId)
  }

  return (
    <section className="panel-card">
      <header className="panel-card-header">
        <h3 className="panel-card-title">{t('approval.instances')}</h3>
        <Button icon={<ReloadOutlined />} onClick={list.refresh}>{t('common.refresh')}</Button>
      </header>
      <div className="panel-card-body">
        <Space wrap style={{ marginBottom: 12 }}>
          <CreatedDateFilter value={list.dateQuery} onChange={list.setDateQuery} />
          <Space.Compact>
            <InputNumber min={1} value={inputId} onChange={setInputId}
              style={{ width: 155 }} aria-label={t('approval.colInstanceId')} placeholder={t('approval.colInstanceId')}
              onPressEnter={() => { if (validId) openInstance(inputId) }} />
            <Button disabled={!validId} onClick={() => { if (validId) openInstance(inputId) }}>{t('common.preview')}</Button>
          </Space.Compact>
        </Space>
        {list.error ? <ErrorState message={list.error} onRetry={list.refresh} /> : (
          <Table<InstanceRow> rowKey="id" size="small" loading={list.loading} dataSource={list.data}
            locale={{ emptyText: t(list.total ? 'approval.noInstancesOnPage' : 'common.noData') }}
            scroll={{ x: 610 }}
            columns={[
              { title: t('partyScoreApproval.colAppId'), dataIndex: 'id' },
              { title: t(PROJECT_KEY === 'party' ? 'partyScoreApproval.colApplicant' : 'leaveDetail.leaveType'),
                render: (_, row) => row.score ? names.get(row.score.user_id) ?? row.score.user_id : t(`leave.type_${row.leaveType}`) },
              { title: t('approval.colStatus'), render: (_, row) => row.status ? t(`leaveDetail.status_${row.status}`) : '—' },
              { title: t('leaveDetail.createdAt'), render: (_, row) => formatDateTime(row.createdAt, locale) },
              { title: t('approval.colAction'), render: (_, row) => (
                <Button type="link" onClick={() => open(row)}>{t('leaveDetail.flowTitle')}</Button>
              ) },
            ]}
            pagination={{
              current: list.page, pageSize: list.pageSize, total: list.total, showSizeChanger: false,
              onChange: list.setPage,
            }} />
        )}
      </div>
      {score && <PartyScoreDetailModal record={score} onClose={() => setScore(null)} />}
    </section>
  )
}
