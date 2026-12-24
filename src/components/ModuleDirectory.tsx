import { SearchOutlined, StarFilled, StarOutlined } from '@ant-design/icons'
import { Button, Empty, Input, Modal, Tooltip } from 'antd'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getPortal, type PortalDef } from '../config/portals'
import { getPortalPath } from '../config/routes'
import { usePortalParams } from '../hooks/usePortalParams'
import { useT } from '../i18n'
import { useAuthStore } from '../store/auth'
import { useSettingsStore } from '../store/settings'
import './ModuleDirectory.css'

function Directory({ portal, close }: { portal: PortalDef; close?: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const username = useAuthStore(s => s.username)
  const scope = JSON.stringify([import.meta.env.BASE_URL, portal.key, username])
  const favorites = useSettingsStore(s => s.favorites[scope]) ?? []
  const toggle = useSettingsStore(s => s.toggleFavorite)
  const [query, setQuery] = useState('')
  const modules = portal.modules
    .filter(m => !m.hiddenFromMenu && (m.status === 'ready' || m.status === 'preview'))
    .filter(m => close || m.key !== 'workbench')
    .map(m => ({
      ...m, label: t(`portal.${m.key}`), pinned: favorites.includes(m.key),
      path: `${getPortalPath(portal.key)}/${m.key}`,
    }))
    .filter(m => m.label.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))

  return (
    <div className="module-directory">
      <Input
        prefix={<SearchOutlined />} allowClear autoFocus={!!close}
        placeholder={t('portal.findModule')} aria-label={t('portal.findModule')}
        value={query} onChange={e => setQuery(e.target.value)}
        onPressEnter={e => {
          if (e.nativeEvent.isComposing || !modules[0]) return
          close?.()
          navigate(modules[0].path)
        }}
      />
      {modules.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.noData')} />}
      <div className="module-links">
        {modules.map(m => {
          const action = t(m.pinned ? 'portal.unpin' : 'portal.pin')
          return (
            <div key={m.key} className="module-tile">
              <Link to={m.path} onClick={close}>{m.icon}{m.label}</Link>
              <Tooltip title={action}>
                <Button type="text" aria-pressed={m.pinned} aria-label={action + ' ' + m.label}
                  icon={m.pinned ? <StarFilled /> : <StarOutlined />}
                  onClick={() => toggle(scope, m.key)} />
              </Tooltip>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ModuleFinder({ portal }: { portal: PortalDef }) {
  const [open, setOpen] = useState(false)
  const t = useT()
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.defaultPrevented || e.isComposing) return
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable], [role="dialog"]')) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <>
      <Tooltip title={t('portal.findModule') + ' (Ctrl / ⌘ + K)'}>
        <Button type="text" icon={<SearchOutlined />} aria-label={t('portal.findModule')}
          aria-keyshortcuts="Control+k Meta+k" onClick={() => setOpen(true)} />
      </Tooltip>
      <Modal title={t('portal.findModule')} open={open} onCancel={() => setOpen(false)}
        footer={null} destroyOnHidden width={560}>
        <Directory portal={portal} close={() => setOpen(false)} />
      </Modal>
    </>
  )
}

export default function Workbench() {
  const { portalKey } = usePortalParams()
  const portal = getPortal(portalKey)
  const t = useT()
  const locale = useSettingsStore(s => s.locale)
  if (!portal) return null
  return (
    <section className="panel-card module-home">
      <header className="panel-card-header">
        <h2 className="panel-card-title">{t(`portal.${portal.key}_name`)} · {t('portal.workbench')}</h2>
        <span>{new Date().toLocaleDateString(locale, { dateStyle: 'full' })}</span>
      </header>
      <div className="panel-card-body">
        <p>{t('portal.pinHint')}</p>
        <Directory portal={portal} />
      </div>
    </section>
  )
}
