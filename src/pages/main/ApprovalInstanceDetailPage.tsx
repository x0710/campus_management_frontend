import { Button } from 'antd'
import { useNavigate, useSearchParams } from 'react-router'
import ApprovalInstanceRecords from '../../components/ApprovalInstanceRecords'
import ErrorState from '../../components/ErrorState'
import { getPortal } from '../../config/portals'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'

export default function ApprovalInstanceDetailPage() {
  const { instanceId, portalKey } = usePortalParams<{ instanceId: string }>()
  const [params] = useSearchParams()
  const t = useT()
  const navigate = useNavigate()
  const id = Number(instanceId)
  const from = getPortal(portalKey)?.modules.find(module => module.key === params.get('from'))
  const back = getPortalPath(portalKey) + (from ? '/' + from.key : '')
  return (
    <section className="panel-card">
      <header className="panel-card-header">
        <h3 className="panel-card-title">{t('leaveDetail.flowTitle')} · {instanceId}</h3>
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
