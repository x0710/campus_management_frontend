/**
 * 按实例读取各业务的审批意见流转（复用组件）。
 *
 * 通过 /steps 读取全部实际节点，通过 /records 读取意见并按节点 ID 关联。
 * 包括待激活、待处理及无意见的自动通过节点；两个查询独立展示失败原因。
 * 加分、请假和学校端只读详情共用。
 */
import { Spin, Tag } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { getApprovalInstanceSteps, getApprovalRecords } from '../api/approvals'
import { extractErrorReason } from '../api/common'
import type { ApprovalInstanceStep, ApprovalRecordItem } from '../api/types/approvals'
import { useUserNames } from '../composables/useUserNames'
import { useT } from '../i18n'
import { useSettingsStore } from '../store/settings'
import { formatDateTime } from '../utils/datetime'
import ErrorState from './ErrorState'
import { PARTY_SCORE_APPROVAL_STATUS_COLOR } from '../config/partyScoreApproval'
import { groupApprovalFlow } from '../utils/approvalFlow'

interface ApprovalInstanceRecordsProps {
  /** 审批实例 ID（必填） */
  instanceId: number | null
  /** 强制绕过缓存重新请求（打开详情时传 true，保证展示最新意见） */
  force?: boolean
  /**
   * 审批记录加载完成回调（可选）。
   * 成功时传记录数组，失败时传空数组；供父组件推导申报审核状态（通过 / 驳回 / 审核中）。
   */
  onRecordsLoaded?: (records: ApprovalRecordItem[]) => void
}

/** 审批决定 → 标签文案 key（agree/reject/transfer） */
const DECISION_TEXT_KEY: Record<ApprovalRecordItem['decision'], string> = {
  agree: 'partyDeclaration.decision_agree',
  reject: 'partyDeclaration.decision_reject',
  transfer: 'partyDeclaration.decision_transfer',
}

/** 审批决定 → Tag 配色 */
const DECISION_TAG_COLOR: Record<ApprovalRecordItem['decision'], string> = {
  agree: 'success',
  reject: 'error',
  transfer: 'processing',
}

/**
 * 审批意见流转列表。
 * @param props instanceId 为审批实例 ID；force 为是否强制刷新（默认 false）
 * @returns 类型：Element
 */
export default function ApprovalInstanceRecords({
  instanceId,
  force = false,
  onRecordsLoaded,
}: ApprovalInstanceRecordsProps) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const [steps, setSteps] = useState<ApprovalInstanceStep[]>([])
  const [stepsError, setStepsError] = useState<string | null>(null)
  const [records, setRecords] = useState<ApprovalRecordItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** 重试计数：递增以触发 effect 重新拉取 */
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setStepsError(null)
    setSteps([])
    setRecords([])
    if (instanceId == null) {
      setLoading(false)
      onRecordsLoaded?.([])
      return
    }
    Promise.allSettled([
      getApprovalInstanceSteps(instanceId, force || retryKey > 0),
      getApprovalRecords(instanceId, force || retryKey > 0),
    ]).then(([nodes, opinions]) => {
      if (cancelled) return
      if (nodes.status === 'fulfilled') setSteps(nodes.value)
      else setStepsError(extractErrorReason(nodes.reason, t))
      if (opinions.status === 'fulfilled') {
        setRecords(opinions.value)
        onRecordsLoaded?.(opinions.value)
      } else {
        setError(extractErrorReason(opinions.reason, t))
        onRecordsLoaded?.([])
      }
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [instanceId, force, retryKey, t, onRecordsLoaded])

  /** 记录涉及的操作人与转交对象，批量解析姓名 */
  const recordUserIds = useMemo(
    () =>
      [...steps.map(step => step.approver_id), ...records.flatMap((record) => [
        record.operator_id,
        ...(record.transfer_to === null ? [] : [record.transfer_to]),
      ])],
    [records, steps],
  )
  const recordUserNames = useUserNames(recordUserIds)

  if (loading) {
    return (
      <div className="party-approval-flow-empty">
        <Spin size="small" />
      </div>
    )
  }

  const renderRecord = (record: ApprovalRecordItem) => {
        const operatorName = recordUserNames.get(record.operator_id)
        const transferName =
          record.transfer_to === null ? null : recordUserNames.get(record.transfer_to)
        return (
          <div
            key={record.id}
            className={`party-approval-flow-item party-approval-flow-item--${record.decision}`}
          >
            <div className="party-approval-flow-head">
              <span className={`party-approval-flow-dot party-approval-flow-dot--${record.decision}`} />
              <span className="party-approval-flow-step">
                {t('partyDeclaration.flowStep', { n: String(record.step_order) })}
              </span>
              <Tag color={DECISION_TAG_COLOR[record.decision]} className="party-approval-flow-decision-tag">
                {t(DECISION_TEXT_KEY[record.decision])}
              </Tag>
              <span className="party-approval-flow-time">
                {formatDateTime(record.created_at, locale)}
              </span>
            </div>
            <div className="party-approval-flow-meta">
              <span>
                <span className="party-approval-flow-meta-label">
                  {t('partyDeclaration.flowOperator')}
                </span>
                {operatorName === undefined
                  ? t('common.loading')
                  : (operatorName ?? record.operator_id)}
              </span>
              {record.transfer_to !== null && (
                <span>
                  <span className="party-approval-flow-meta-label">
                    {t('partyDeclaration.flowTransferTo')}
                  </span>
                  {transferName === undefined
                    ? t('common.loading')
                    : (transferName ?? record.transfer_to)}
                </span>
              )}
            </div>
            <div className="party-approval-flow-comment">
              <span className="party-approval-flow-comment-label">
                {t('partyDeclaration.flowComment')}
              </span>
              <span className="party-approval-flow-comment-text">{record.comment || '—'}</span>
            </div>
          </div>
        )
  }

  const flow = groupApprovalFlow(steps, records)
  const retry = () => setRetryKey(n => n + 1)
  return (
    <div className="party-approval-flow-list">
      {stepsError && <ErrorState message={`${t('approval.nodesLoadFailed')}：${stepsError}`} onRetry={retry} />}
      {error && <ErrorState message={`${t('approval.recordsLoadFailed')}：${error}`} onRetry={retry} />}
      {!stepsError && !error && !steps.length && !records.length && (
        <div className="party-approval-flow-empty">{t('partyDeclaration.flowEmpty')}</div>
      )}
      {flow.nodes.map(({ step, records: opinions }) => (
        <section key={step.id} className="party-approval-flow-item">
          <div className="party-approval-flow-head">
            <span className="party-approval-flow-step">{t('approval.stepOrderValue', { n: String(step.step_order) })}</span>
            <Tag color={PARTY_SCORE_APPROVAL_STATUS_COLOR[step.status]}>{t(`approval.status_${step.status}`)}</Tag>
          </div>
          <div className="party-approval-flow-meta">
            <span>{t('approval.nodeApprover')}：{recordUserNames.get(step.approver_id) || step.approver_id}</span>
            <span>{t('approval.colStepId')}：{step.id}</span>
            <span>{t('approval.colStartedAt')}：{formatDateTime(step.started_at, locale)}</span>
            <span>{t('approval.colFinishedAt')}：{formatDateTime(step.finished_at, locale)}</span>
          </div>
          {opinions.map(renderRecord)}
        </section>
      ))}
      {flow.unmatchedRecords.map(renderRecord)}
    </div>
  )
}
