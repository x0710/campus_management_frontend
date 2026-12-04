/**
 * 请假详情独立页面（学生查看 / 教师审批共用，参照党建审批详情的左右栏布局）。
 *
 * 路由：
 * - 学生端 `<门户路径>/leaves/:leaveId`：GET /api/leaves/{id}；
 * - 教师端 `<门户路径>/leave-approvals/:stepId`：先按审批步骤 ID 找到步骤，
 *   再用 GET /api/leaves/by-approval/{approvalId} 取请假详情。
 *
 * 页面结构：
 * - 左栏：基础信息、审批流转、附件材料；
 * - 右栏：教师审批操作（同意 / 驳回 + 审批意见）或学生操作（撤回 / 删除）。
 * 申请人及流转记录中的操作人统一解析为真实姓名，不再展示用户 ID。
 */
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Descriptions,
  Form,
  Input,
  Popconfirm,
  Skeleton,
  Tag,
  Typography,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { findApprovalStepById, getApprovalRecords, submitApproval } from '../../api/approvals'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import { downloadFile } from '../../api/file'
import { cancelLeave, deleteLeave, getLeave, getLeaveByApproval } from '../../api/leaves'
import type { ApprovalInstanceStep, ApprovalRecordItem } from '../../api/types/approvals'
import type { LeaveDetail } from '../../api/types/leaves'
import ErrorState from '../../components/ErrorState'
import { getPortalPath } from '../../config/routes'
import { isApiUrl, resolveApiUrl } from '../../config/api'
import {
  LEAVE_REQUEST_STATUS_COLOR,
  LEAVE_TYPE_COLOR,
} from '../../config/leave'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useUserNames } from '../../composables/useUserNames'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

const { Link: TypographyLink, Text } = Typography

/** 审批步骤是否可操作（等待中/待审批才允许同意或驳回） */
function isActionable(status: ApprovalInstanceStep['status']): boolean {
  return status === 'waiting' || status === 'pending'
}

/**
 * 请假详情页面组件。
 *
 * @returns 类型：Element；默认值：无；是否必填：无
 */
export default function LeaveDetailPage() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { portalKey, leaveId, stepId } = usePortalParams<{
    portalKey: string
    leaveId?: string
    stepId?: string
  }>()

  // leaveId → 学生查看；stepId → 教师审批
  const mode: 'student' | 'teacher' = stepId !== undefined ? 'teacher' : 'student'
  const rawId = Number(mode === 'teacher' ? stepId : leaveId)
  const validId = Number.isInteger(rawId) && rawId > 0
  const basePath = getPortalPath(portalKey)
  const backModuleKey = mode === 'teacher' ? 'teacher_m2' : 'student_m2'

  const [leave, setLeave] = useState<LeaveDetail | null>(null)
  const [step, setStep] = useState<ApprovalInstanceStep | null>(null)
  const [records, setRecords] = useState<ApprovalRecordItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [myUid, setMyUid] = useState<number | null>(null)
  const [actionForm] = Form.useForm<{ comment: string }>()
  const [submitting, setSubmitting] = useState<'agree' | 'reject' | null>(null)
  const [acting, setActing] = useState<'withdraw' | 'delete' | null>(null)

  /** 返回来源列表 */
  const backToList = useCallback(() => {
    navigate(`${basePath}/${backModuleKey}`)
  }, [backModuleKey, basePath, navigate])

  /** 加载请假详情、审批步骤与流转记录 */
  const load = useCallback(
    async (force = false) => {
      if (!validId) {
        setError(t('leaveDetail.invalidId'))
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        if (mode === 'teacher') {
          const me = await getCurrentUser()
          setMyUid(me.uid)
          const foundStep = await findApprovalStepById(rawId, me.uid, force)
          if (!foundStep) {
            setLeave(null)
            setStep(null)
            setError(t('leaveDetail.stepNotFound'))
            return
          }
          setStep(foundStep)
          const detail = await getLeaveByApproval(foundStep.instance_id, force)
          setLeave(detail)
          try {
            setRecords(await getApprovalRecords(foundStep.instance_id, force))
          } catch {
            setRecords([])
          }
        } else {
          const detail = await getLeave(rawId, force)
          setLeave(detail)
          try {
            setRecords(await getApprovalRecords(detail.approval_id, force))
          } catch {
            setRecords([])
          }
        }
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [mode, rawId, t, validId],
  )

  useEffect(() => {
    void load()
  }, [load])

  // 申请人 / 流转操作人姓名
  const applicantNames = useUserNames(leave ? [leave.user_id] : [])
  const applicantName = leave ? applicantNames.get(leave.user_id) : undefined
  const recordUserIds = useMemo(
    () =>
      records.flatMap((record) => [
        record.operator_id,
        ...(record.transfer_to === null ? [] : [record.transfer_to]),
      ]),
    [records],
  )
  const recordUserNames = useUserNames(recordUserIds)

  const status = leave?.status ?? step?.status
  const statusColor = status
    ? LEAVE_REQUEST_STATUS_COLOR[status as keyof typeof LEAVE_REQUEST_STATUS_COLOR] ?? 'default'
    : 'default'
  const actionable = mode === 'teacher' && step !== null && isActionable(step.status)

  /**
   * 教师提交审批：同意 / 驳回均需填写审批意见。
   *
   * @param decision 类型：'agree' | 'reject'；默认值：无；是否必填：必填（审批决定）
   * @returns 类型：Promise<void>；默认值：无；是否必填：无
   */
  const submitAction = async (decision: 'agree' | 'reject') => {
    if (!step || myUid === null) return
    let values: { comment: string }
    try {
      values = await actionForm.validateFields()
    } catch {
      return
    }
    setSubmitting(decision)
    try {
      await submitApproval({
        approval_instance_step_id: step.id,
        user_id: myUid,
        instance_id: step.instance_id,
        step_order: step.step_order,
        decision,
        transfer_to: null,
        comment: values.comment.trim(),
      })
      message.success(
        t(decision === 'agree' ? 'approval.agreeSuccess' : 'approval.rejectSuccess'),
      )
      actionForm.resetFields()
      await load(true)
    } catch (err) {
      reportError(err)
    } finally {
      setSubmitting(null)
    }
  }

  /** 学生撤回请假申请 */
  const withdrawLeave = async () => {
    if (!leave) return
    setActing('withdraw')
    try {
      await cancelLeave(leave.id)
      message.success(t('leaveApply.withdrawSuccess'))
      backToList()
    } catch (err) {
      reportError(err)
    } finally {
      setActing(null)
    }
  }

  /** 学生删除请假记录 */
  const removeLeave = async () => {
    if (!leave) return
    setActing('delete')
    try {
      await deleteLeave(leave.id)
      message.success(t('leaveApply.deleteSuccess'))
      backToList()
    } catch (err) {
      reportError(err)
    } finally {
      setActing(null)
    }
  }

  /** 下载附件：兼容签名 URL 与逗号分隔的文件 ID */
  const handleDownloadAttachment = async (fileId: number) => {
    try {
      await downloadFile(fileId)
    } catch (err) {
      reportError(err)
    }
  }

  /** 附件展示 */
  const renderAttachment = (raw: string) => {
    const value = raw.trim()
    if (!value) return <Text type="secondary">{t('leaveDetail.noAttachment')}</Text>
    if (isApiUrl(value) || /^https?:\/\//i.test(value)) {
      return (
        <TypographyLink
          href={isApiUrl(value) ? resolveApiUrl(value) : value}
          target="_blank"
          rel="noreferrer"
        >
          {t('leaveDetail.viewAttachment')}
        </TypographyLink>
      )
    }
    const fileIds = value
      .split(',')
      .map((item) => Number(item.trim()))
      .filter((id) => Number.isInteger(id) && id > 0)
    if (fileIds.length === 0) return <Text type="secondary">{value}</Text>
    return (
      <span className="leave-detail-attachment-list">
        {fileIds.map((fileId, index) => (
          <Button
            key={fileId}
            type="link"
            size="small"
            onClick={() => void handleDownloadAttachment(fileId)}
          >
            {t('leaveDetail.downloadAttachment', { n: index + 1 })}
          </Button>
        ))}
      </span>
    )
  }

  const flowList =
    records.length === 0 ? (
      <div className="party-approval-flow-empty">{t('leaveDetail.flowEmpty')}</div>
    ) : (
      <div className="party-approval-flow-list">
        {records.map((record) => {
          const operatorName = recordUserNames.get(record.operator_id)
          const transferName =
            record.transfer_to === null ? null : recordUserNames.get(record.transfer_to)
          return (
            <div
              key={record.id}
              className={`party-approval-flow-item party-approval-flow-item--${record.decision}`}
            >
              <div className="party-approval-flow-head">
                <span
                  className={`party-approval-flow-dot party-approval-flow-dot--${record.decision}`}
                />
                <span className="party-approval-flow-step">
                  {t('leaveDetail.flowStep', { n: String(record.step_order) })}
                </span>
                <Tag
                  color={
                    record.decision === 'agree'
                      ? 'success'
                      : record.decision === 'reject'
                        ? 'error'
                        : 'processing'
                  }
                  className="party-approval-flow-decision-tag"
                >
                  {t(`leaveDetail.decision_${record.decision}`)}
                </Tag>
                <span className="party-approval-flow-time">
                  {formatDateTime(record.created_at, locale)}
                </span>
              </div>
              <div className="party-approval-flow-meta">
                <span>
                  <span className="party-approval-flow-meta-label">
                    {t('leaveDetail.flowOperator')}
                  </span>
                  {operatorName === undefined
                    ? t('common.loading')
                    : operatorName ?? t('common.unknown')}
                </span>
                {record.transfer_to !== null && (
                  <span>
                    <span className="party-approval-flow-meta-label">
                      {t('leaveDetail.flowTransferTo')}
                    </span>
                    {transferName === undefined
                      ? t('common.loading')
                      : transferName ?? t('common.unknown')}
                  </span>
                )}
              </div>
              <div className="party-approval-flow-comment">
                <span className="party-approval-flow-comment-label">
                  {t('leaveDetail.flowComment')}
                </span>
                <span className="party-approval-flow-comment-text">
                  {record.comment || '—'}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    )

  return (
    <div className="party-approval-detail">
      <div className="party-approval-detail-header">
        <Button type="primary" icon={<ArrowLeftOutlined />} onClick={backToList}>
          {t('leaveDetail.backToList')}
        </Button>
        <div className="party-approval-detail-title">
          <h3>{t(mode === 'teacher' ? 'leaveDetail.approvalTitle' : 'leaveDetail.title')}</h3>
          {status ? <Tag color={statusColor}>{t(`leaveDetail.status_${status}`)}</Tag> : null}
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load(true)}>
          {t('common.refresh')}
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load(true)} />
      ) : loading && !leave ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : leave ? (
        <div className="party-approval-detail-layout">
          <section className="panel-card">
            <div className="panel-card-body">
              <section className="party-approval-section">
                <h4 className="party-approval-section-title">
                  {t('leaveDetail.basicInfoTitle')}
                </h4>
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label={t('leaveDetail.applicantName')}>
                    {applicantName === undefined
                      ? t('common.loading')
                      : applicantName ?? t('common.unknown')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.leaveType')}>
                    <Tag color={LEAVE_TYPE_COLOR[leave.leave_type]}>
                      {t(`leaveDetail.type_${leave.leave_type}`)}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.startTime')}>
                    {formatDateTime(leave.start_time, locale)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.endTime')}>
                    {formatDateTime(leave.end_time, locale)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.destination')} span={2}>
                    {leave.destination}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.parentConfirm')}>
                    {leave.parent_confirm ? (
                      <Text type="success">{t('leaveDetail.confirmed')}</Text>
                    ) : (
                      <Text type="secondary">{t('leaveDetail.notConfirmed')}</Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('leaveDetail.createdAt')}>
                    {formatDateTime(leave.created_at, locale)}
                  </Descriptions.Item>
                </Descriptions>
                <div className="party-approval-reason-block">
                  <div className="party-approval-reason-label">
                    {t('leaveDetail.reason')}
                  </div>
                  <div className="party-approval-reason-content">
                    {leave.reason?.trim() ? leave.reason : '—'}
                  </div>
                </div>
              </section>

              <section className="party-approval-section">
                <h4 className="party-approval-section-title">{t('leaveDetail.flowTitle')}</h4>
                {flowList}
              </section>

              <section className="party-approval-section">
                <h4 className="party-approval-section-title">
                  {t('leaveDetail.attachment')}
                </h4>
                {renderAttachment(leave.attachment_url ?? '')}
              </section>
            </div>
          </section>

          <section className="panel-card">
            <header className="panel-card-header">
              <h3 className="panel-card-title">
                {t(
                  mode === 'teacher'
                    ? 'leaveDetail.actionTitle'
                    : 'leaveDetail.studentActionsTitle',
                )}
              </h3>
            </header>
            <div className="panel-card-body">
              {mode === 'teacher' ? (
                actionable ? (
                  <Form form={actionForm} layout="vertical">
                    <Form.Item
                      name="comment"
                      label={t('approval.commentLabel')}
                      rules={[
                        { required: true, message: t('approval.commentRequired') },
                      ]}
                    >
                      <Input.TextArea rows={6} />
                    </Form.Item>
                    <div className="party-approval-form-actions">
                      <Button onClick={backToList} disabled={submitting !== null}>
                        {t('common.cancel')}
                      </Button>
                      <Button
                        danger
                        loading={submitting === 'reject'}
                        disabled={submitting !== null && submitting !== 'reject'}
                        onClick={() => void submitAction('reject')}
                      >
                        {t('approval.reject')}
                      </Button>
                      <Button
                        type="primary"
                        loading={submitting === 'agree'}
                        disabled={submitting !== null && submitting !== 'agree'}
                        onClick={() => void submitAction('agree')}
                      >
                        {t('approval.agree')}
                      </Button>
                    </div>
                  </Form>
                ) : (
                  <Alert
                    type="info"
                    showIcon
                    title={t('partyScoreApproval.processedHint')}
                  />
                )
              ) : (
                <div className="leave-detail-footer">
                  <Popconfirm
                    title={t('leaveApply.withdrawConfirm')}
                    okText={t('common.confirm')}
                    cancelText={t('common.cancel')}
                    okButtonProps={{ loading: acting === 'withdraw' }}
                    onConfirm={() => void withdrawLeave()}
                  >
                    <Button disabled={acting === 'delete'}>
                      {t('leaveApply.withdraw')}
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title={t('leaveApply.deleteConfirm')}
                    okText={t('common.confirm')}
                    cancelText={t('common.cancel')}
                    okButtonProps={{ danger: true, loading: acting === 'delete' }}
                    onConfirm={() => void removeLeave()}
                  >
                    <Button danger disabled={acting === 'withdraw'} icon={<DeleteOutlined />}>
                      {t('leaveApply.delete')}
                    </Button>
                  </Popconfirm>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
