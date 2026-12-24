import { ReloadOutlined } from '@ant-design/icons'
import { Button, Empty, Spin, Tag } from 'antd'
import { useEffect, useState } from 'react'
import { extractErrorReason } from '../../api/common'
import { queryNotices } from '../../api/notices'
import type { Notice } from '../../api/types/notices'
import ErrorState from '../../components/ErrorState'
import { Directory } from '../../components/ModuleDirectory'
import { NOTICE_CATEGORY_LABEL_KEYS } from '../../config/notices'
import { getPortal } from '../../config/portals'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

/** 只读摘要，浏览工作台不改变通知已读状态。 */
function RecentNotices() {
  const t = useT()
  const locale = useSettingsStore(s => s.locale)
  const [items, setItems] = useState<Notice[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const reload = () => {
    setError(null)
    setItems(null)
    setRevision(n => n + 1)
  }
  useEffect(() => {
    let active = true
    queryNotices({ page: 1, page_size: 5 }, true).then(result => {
      if (active) setItems(result.data)
    }).catch(reason => {
      if (active) setError(extractErrorReason(reason, t))
    })
    return () => { active = false }
  }, [revision, t])

  return (
    <section className="panel-card">
      <header className="panel-card-header">
        <h2 className="panel-card-title">{t('notice.title')}</h2>
        <Button icon={<ReloadOutlined />} onClick={reload} loading={!items && !error}>{t('common.refresh')}</Button>
      </header>
      <div className="panel-card-body">
        {error ? <ErrorState message={error} onRetry={reload} /> : !items ? <Spin /> :
          !items.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('notice.empty')} /> :
          items.map(item => (
            <article key={item.id} className="workbench-notice">
              <Tag>{t(NOTICE_CATEGORY_LABEL_KEYS[item.category])}</Tag>
              <span>{item.content}</span>
              <time dateTime={item.created_at}>{formatDateTime(item.created_at, locale)}</time>
            </article>
          ))}
      </div>
    </section>
  )
}

export default function Workbench() {
  const { portalKey } = usePortalParams()
  const portal = getPortal(portalKey)
  const t = useT()
  const locale = useSettingsStore(s => s.locale)
  if (!portal) return null
  return (
    <div className="module-home">
      <section className="panel-card">
        <header className="panel-card-header">
          <h2 className="panel-card-title">{t(`portal.${portal.key}_name`)} · {t('portal.workbench')}</h2>
          <span>{new Date().toLocaleDateString(locale, { dateStyle: 'full' })}</span>
        </header>
        <div className="panel-card-body">
          <p>{t('portal.pinHint')}</p>
          <Directory portal={portal} />
        </div>
      </section>
      <RecentNotices />
    </div>
  )
}
