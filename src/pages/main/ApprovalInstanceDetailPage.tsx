import { PROJECT_KEY } from '../../projects'
import { PartyScoreApprovalDetail } from '../party/PartyScoreApprovalDetailPage'
import { Button } from 'antd'
import { useNavigate, useSearchParams } from 'react-router'
import ApprovalInstanceRecords from '../../components/ApprovalInstanceRecords'
import ErrorState from '../../components/ErrorState'
import { getPortal } from '../../config/portals'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'

export default function ApprovalInstanceDetailPage() {
  const { instanceId, scoreId, portalKey } = usePortalParams<{ instanceId: string; scoreId: string }>()
  const [params] = useSearchParams()
  const t = useT()
  const navigate = useNavigate()
  const id = Number(instanceId)
  const from = getPortal(portalKey)?.modules.find(module => module.key === params.get('from'))
  const back = getPortalPath(portalKey) + (from ? '/' + from.key : '')
  const recordId = Number(scoreId)
  if (PROJECT_KEY === 'party' && (Number.isSafeInteger(id) && id > 0 || Number.isSafeInteger(recordId) && recordId > 0)) {
    return <PartyScoreApprovalDetail key={scoreId ? `score-${scoreId}` : instanceId} readOnly
      instanceId={Number.isSafeInteger(id) && id > 0 ? id : undefined}
      scoreId={Number.isSafeInteger(recordId) && recordId > 0 ? recordId : undefined} />
  }
  return (
    <section className="panel-card">
      <header className="panel-card-header">
        <h3 className="panel-card-title">{t('approval.flowTitle')} · {instanceId}</h3>
        <Button onClick={() => navigate(back)}>{t('leaveDetail.backToList')}</Button>
      </header>
      <div className="panel-card-body">
        {Number.isSafeInteger(id) && id > 0
          ? <ApprovalInstanceRecords key={id} instanceId={id} force />
          : <ErrorState message={t('leaveDetail.invalidId')} />}
      </div>
    </section>
  )
}
