import { useCallback, useRef, useState } from 'react'
import type { ImportRoleMode } from '../api/partyProfileImports'
import type { BulkImportProfile } from '../config/bulkImportProfile'
import { useT } from '../i18n'
import type { ParsedMember } from '../utils/bulkMemberCheck'
import type { MemberImportOutcome, MemberImportRequestLog } from '../utils/bulkMemberImport'
import { useErrorFeedback } from './useErrorFeedback'

function mergeOutcomes(previous: MemberImportOutcome[], updated: MemberImportOutcome[]) {
  const byRow = new Map(previous.map(item => [item.row, item]))
  for (const item of updated) byRow.set(item.row, item)
  return [...byRow.values()].sort((a, b) => a.row - b.row)
}

export function useMemberImportRun(importRows: BulkImportProfile['importRows']) {
  const t = useT()
  const reportError = useErrorFeedback()
  const controller = useRef<AbortController | null>(null)
  const logs = useRef<MemberImportRequestLog[]>([])
  const retryRoleMode = useRef<ImportRoleMode>('merge')
  const [phase, setPhase] = useState<'import' | 'retry' | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [outcomes, setOutcomes] = useState<MemberImportOutcome[] | null>(null)
  const [retryMembers, setRetryMembers] = useState<ParsedMember[]>([])

  const clearRetry = useCallback(() => setRetryMembers([]), [])

  async function execute(members: ParsedMember[], mode: ImportRoleMode, phase: 'import' | 'retry') {
    if (controller.current || members.length === 0) return
    const request = new AbortController()
    controller.current = request
    if (phase === 'import') {
      logs.current = []
      retryRoleMode.current = mode
    }
    setPhase(phase)
    setProgress({ done: 0, total: 0 })
    try {
      const result = await importRows({
        members, roleMode: mode, t, signal: request.signal,
        onProgress: (done, total) => setProgress({ done, total }),
        onLog: entry => logs.current.push(entry),
      })
      setOutcomes(previous => phase === 'retry' ? mergeOutcomes(previous ?? [], result) : result)
      const failedRows = new Set(result.filter(item => item.status !== 'success').map(item => item.row))
      const remaining = members.filter(member => failedRows.has(member.row))
      setRetryMembers(remaining)
      return remaining.length
    } catch (error) {
      reportError(error)
    } finally {
      controller.current = null
      setCancelling(false)
      setPhase(null)
    }
  }

  function cancel() {
    if (controller.current) {
      setCancelling(true)
      controller.current.abort()
    }
  }

  return {
    importing: phase === 'import', retrying: phase === 'retry', cancelling, progress, logs,
    outcomes, retryCount: retryMembers.length, clearRetry, cancel,
    start: (rows: ParsedMember[], mode: ImportRoleMode) => execute(rows, mode, 'import'),
    retry: () => execute(retryMembers, retryRoleMode.current, 'retry'),
  }
}
