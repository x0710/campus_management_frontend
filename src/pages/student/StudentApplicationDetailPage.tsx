/**
 * 学生端「我的申请」详情页（申请内容 + 审批流转 + 撤回）。
 *
 * 从「我的申请」列表双击或点击「查看」进入，作为 PortalWorkspace 的子路由渲染
 * （路由：<门户路径>/applications/:applicationId?from=<moduleKey>），
 * 刷新后仍可通过 URL 中的申请 ID 恢复。
 *
 * 页面布局：
 *   - 左栏「申请内容」：申请编号 / 申请类型 / 提交时间 / 申请事由 / 附件；
 *   - 右栏「审批进度」：审批状态（审核中 / 已通过 / 已驳回 / 已撤回）与逐环节流转，
 *     审核中的申请可由申请人本人撤回。
 *
 * 数据源（过渡实现，见 api/studentApplications.ts）：
 *   GET    /api/party-scores/{id}          申请详情（含模板 ID、附件地址、审批实例 ID）
 *   GET    /api/approvals/templates/{id}   申请类型名称
 *   GET    /api/approvals/{id}/steps|records  审批流转（ApprovalInstanceRecords）
 *   DELETE /api/approvals/{id}             撤回申请
 */
import { ArrowLeftOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, App as AntdApp, Button, Descriptions, Skeleton, Spin, Tag } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import ApprovalInstanceRecords from '../../components/ApprovalInstanceRecords'
import AttachmentLinks from '../../components/AttachmentLinks'
import ErrorState from '../../components/ErrorState'
import { extractErrorReason } from '../../api/common'
import {
  cancelStudentApplication,
  getStudentApplication,
  getStudentApplicationTemplate,
} from '../../api/studentApplications'
import type { PartyScoreDetail } from '../../api/types/partyScores'
import { getPortalPath, CAMPUS_PATH } from '../../config/routes'
import {
  STUDENT_APPLICATION_STATUS_ALERT_TYPE,
  STUDENT_APPLICATION_STATUS_COLOR,
  STUDENT_APPLY_TAB_QUERY_KEY,
} from '../../config/studentApplication'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePartyScoreApplicationStatuses } from '../../composables/usePartyScoreApplicationStatuses'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

/**
 * 学生端：申请详情
 * @returns 类型：Element
 */
export default function StudentApplicationDetailPage() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message, modal } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const navigate = useNavigate()
  const location = useLocation()
  const { portalKey, applicationId } = usePortalParams<{
    portalKey: string
    applicationId: string
  }>()

  /** 来源模块：用于返回列表与父布局侧栏高亮 */
  const fromModuleKey = new URLSearchParams(location.search).get('from')

  const [detail, setDetail] = useState<PartyScoreDetail | null>(null)
  /** 申请类型名称（取不到时回退模板 ID） */
  const [templateName, setTemplateName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** 撤回请求是否进行中 */
  const [cancelling, setCancelling] = useState(false)
  /** 手动刷新计数：递增以强制重新挂载审批流转组件并绕过缓存 */
  const [refreshSeq, setRefreshSeq] = useState(0)

  /**
   * 加载申请详情：ID 非法时直接给出错误，避免请求 /api/party-scores/NaN。
   * @param force 是否绕过会话缓存重新请求（可选，默认 false；刷新与撤回后传 true）
   */
  const load = useCallback(
    async (force = false) => {
      const numId = Number(applicationId)
      if (!Number.isFinite(numId) || numId <= 0) {
        setError(t('common.loadFailed'))
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        setDetail(await getStudentApplication(numId, force))
      } catch (err) {
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [applicationId, t],
  )

  useEffect(() => {
    void load()
  }, [load])

  /** 申请类型名称：按详情中的模板 ID 查询，失败时保留 null 由页面回退模板 ID */
  useEffect(() => {
    let cancelled = false
    const templateId = Number(detail?.template_id)
    if (!Number.isFinite(templateId) || templateId <= 0) {
      setTemplateName(null)
      return () => {
        cancelled = true
      }
    }
    getStudentApplicationTemplate(templateId)
      .then((template) => {
        if (!cancelled) setTemplateName(template.name)
      })
      .catch(() => {
        /* 名称取不到时由页面回退展示模板 ID */
      })
    return () => {
      cancelled = true
    }
  }, [detail])

  /** 审核状态：优先取接口返回的 approval_status，缺失时按审批记录与模板步骤推导 */
  // 数组引用必须稳定：状态 Hook 以记录数组为 effect 依赖，内联数组会导致重复请求
  const applicationRecords = useMemo(() => (detail ? [detail] : []), [detail])
  const { statuses } = usePartyScoreApplicationStatuses(applicationRecords)
  const applicationStatus = useMemo(() => {
    if (!detail) return null
    return detail.approval_status ?? statuses.get(detail.id) ?? null
  }, [detail, statuses])

  /** 手动刷新：同时重新请求详情与审批流转 */
  const refreshPage = useCallback(() => {
    setRefreshSeq((seq) => seq + 1)
    void load(true)
  }, [load])

  /**
   * 返回「申请中心」列表：优先回到来源模块与来源页签（其他申请详情回到「其他申请」页签）；
   * 无来源模块时回退到申请中心默认页签。
   */
  const backToList = useCallback(() => {
    const tab = new URLSearchParams(location.search).get(STUDENT_APPLY_TAB_QUERY_KEY)
    const targetModule = fromModuleKey ?? 'student_m2'
    const suffix = tab ? `?${STUDENT_APPLY_TAB_QUERY_KEY}=${tab}` : ''
    if (portalKey) {
      navigate(`${getPortalPath(portalKey)}/${targetModule}${suffix}`)
    } else if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate(CAMPUS_PATH)
    }
  }, [fromModuleKey, location.search, navigate, portalKey])

  /** 撤回申请：二次确认后按审批实例 ID 撤销，成功后刷新详情与列表缓存 */
  const withdraw = useCallback(() => {
    const instanceId = Number(detail?.approval_instance_id)
    if (!Number.isFinite(instanceId) || instanceId <= 0) {
      message.error(t('studentApplication.cancelUnavailable'))
      return
    }
    modal.confirm({
      title: t('studentApplication.cancelTitle'),
      content: t('studentApplication.cancelHint'),
      okText: t('common.confirm'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        setCancelling(true)
        try {
          await cancelStudentApplication(instanceId)
          message.success(t('studentApplication.cancelSuccess'))
          void load(true)
        } catch (err) {
          reportError(err)
        } finally {
          setCancelling(false)
        }
      },
    })
  }, [detail, load, message, modal, reportError, t])

  /** 是否可撤回：仅审核中且存在审批实例的申请 */
  const canWithdraw = applicationStatus === 'pending' && !!detail?.approval_instance_id

  /** 申请类型展示文案：优先模板名称，取不到时回退模板 ID */
  const templateLabel =
    templateName ?? (detail?.template_id != null ? detail.template_id : t('common.unknown'))

  return (
    <div className="party-approval-detail">
      <div className="party-approval-detail-header">
        <Button type="primary" icon={<ArrowLeftOutlined />} onClick={backToList}>
          {t('studentApplication.backToList')}
        </Button>
        <div className="party-approval-detail-title">
          <h3>{t('studentApplication.detailTitle')}</h3>
          {applicationStatus ? (
            <Tag color={STUDENT_APPLICATION_STATUS_COLOR[applicationStatus]}>
              {t(`studentApplication.status_${applicationStatus}`)}
            </Tag>
          ) : detail ? (
            <Spin size="small" />
          ) : null}
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={refreshPage}>
          {t('common.refresh')}
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load(true)} />
      ) : loading && !detail ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : detail ? (
        <div className="party-approval-detail-layout">
          {/* 左栏：申请内容 */}
          <section className="panel-card">
            <header className="panel-card-header">
              <h3 className="panel-card-title">{t('studentApplication.applicationSectionTitle')}</h3>
            </header>
            <div className="panel-card-body">
              <section className="party-approval-section">
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label={t('studentApplication.colId')}>
                    {detail.id}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('studentApplication.colType')}>
                    {templateLabel}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('studentApplication.colCreatedAt')}>
                    {formatDateTime(detail.created_at, locale)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('studentApplication.colUpdatedAt')}>
                    {formatDateTime(detail.updated_at, locale)}
                  </Descriptions.Item>
                </Descriptions>
                <div className="party-approval-reason-block">
                  <div className="party-approval-reason-label">
                    {t('studentApplication.fieldReason')}
                  </div>
                  <div className="party-approval-reason-content">
                    {detail.reason?.trim() ? detail.reason : '—'}
                  </div>
                </div>
              </section>

              <section className="party-approval-section">
                <h4 className="party-approval-section-title">
                  {t('studentApplication.fieldFiles')}
                </h4>
                <AttachmentLinks urls={detail.file_urls} emptyText={t('leaveDetail.noAttachment')} />
              </section>
            </div>
          </section>

          {/* 右栏：审批进度 */}
          <section className="panel-card">
            <header className="panel-card-header">
              <h3 className="panel-card-title">{t('studentApplication.reviewSectionTitle')}</h3>
            </header>
            <div className="panel-card-body">
              <section className="party-approval-section">
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label={t('studentApplication.fieldStatus')}>
                    {applicationStatus ? (
                      <Tag color={STUDENT_APPLICATION_STATUS_COLOR[applicationStatus]}>
                        {t(`studentApplication.status_${applicationStatus}`)}
                      </Tag>
                    ) : (
                      <Spin size="small" />
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('studentApplication.detailInstance')}>
                    {detail.approval_instance_id ?? '—'}
                  </Descriptions.Item>
                </Descriptions>
                {applicationStatus ? (
                  <Alert
                    type={STUDENT_APPLICATION_STATUS_ALERT_TYPE[applicationStatus]}
                    showIcon
                    className="party-score-status-alert"
                    title={t(`studentApplication.reviewHint_${applicationStatus}`)}
                  />
                ) : null}
                {canWithdraw ? (
                  <Button danger loading={cancelling} onClick={withdraw}>
                    {t('studentApplication.cancelAction')}
                  </Button>
                ) : null}
              </section>

              <section className="party-approval-section">
                <h4 className="party-approval-section-title">
                  {t('studentApplication.flowSectionTitle')}
                </h4>
                <ApprovalInstanceRecords
                  key={refreshSeq}
                  instanceId={detail.approval_instance_id}
                  force
                />
              </section>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
