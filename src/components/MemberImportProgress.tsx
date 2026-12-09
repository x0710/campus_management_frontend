import { Button, Progress, Space } from 'antd'
import type { ReactNode } from 'react'
import { useT } from '../i18n'

interface Props {
  progress: { done: number; total: number }
  cancelling: boolean
  onCancel: () => void
  compact?: boolean
  children?: ReactNode
}

export default function MemberImportProgress({ progress, cancelling, onCancel, compact, children }: Props) {
  const t = useT()
  const label = t('bulkMembers.importRunning', progress)
  return (
    <div className="bulk-import-progress">
      <Progress
        size={compact ? 'small' : undefined}
        percent={progress.total ? Math.round(progress.done / progress.total * 100) : 0}
        status={compact ? undefined : 'active'}
        format={compact ? () => label : undefined}
      />
      {!compact && <p className="bulk-import-note">{label}</p>}
      <Space style={{ marginTop: compact ? 8 : 16 }}>
        <Button danger size={compact ? 'small' : undefined} onClick={onCancel} loading={cancelling} disabled={cancelling}>
          {t(cancelling ? 'bulkMembers.cancelling' : 'bulkMembers.cancelImport')}
        </Button>
        {children}
      </Space>
    </div>
  )
}
