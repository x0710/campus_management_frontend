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
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'

import { findApprovalStepById, submitApproval } from '../../api/approvals'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import { cancelLeave, deleteLeave, getLeave, getLeaveAttachmentLink, getLeaveByApproval } from '../../api/leaves'
import type { ApprovalInstanceStep } from '../../api/types/approvals'
import type { LeaveDetail } from '../../api/types/leaves'
import ApprovalInstanceRecords from '../../components/ApprovalInstanceRecords'
import AttachmentLinks from '../../components/AttachmentLinks'
import ErrorState from '../../components/ErrorState'
import { getPortalPath } from '../../config/routes'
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
import { collectAttachmentFileIds, parseFileUrl } from '../../utils/filePreview'

const { Text } = Typography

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
  const location = useLocation()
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
  const [stepMissing, setStepMissing] = useState(false)
  const [recordsVersion, setRecordsVersion] = useState(0)
  const linkedInstanceId = Number(new URLSearchParams(location.search).get('instance'))
  const [step, setStep] = useState<ApprovalInstanceStep | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [myUid, setMyUid] = useState<number | null>(null)
  const [actionForm] = Form.useForm<{ comment: string }>()
  const [submitting, setSubmitting] = useState<'agree' | 'reject' | null>(null)
  const [acting, setActing] = useState<'withdraw' | 'delete' | null>(null)
  // 附件：后端只返回文件 ID，需先换短时下载链接才能内联展示图片
  const [attachmentUrls, setAttachmentUrls] = useState<string[]>([])
  const [attachmentLoading, setAttachmentLoading] = useState(false)
  const attachmentRequest = useRef(0)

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
      setStepMissing(false)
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
            setStepMissing(true)
            setError(t('leaveDetail.stepNotFound'))
            return
          }
          setStep(foundStep)
          const detail = await getLeaveByApproval(foundStep.instance_id, force)
          setLeave(detail)
        } else {
          const detail = await getLeave(rawId, force)
          setLeave(detail)
        }
        if (force) setRecordsVersion(n => n + 1)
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

  // 附件：后端只返回文件 ID（或可能已过期的文件地址），统一解析出 ID 后重新换取
  // 5 分钟有效的下载链接，再交给 AttachmentLinks（图片直接内联展示，点开才放大）。
  // 重新签发可避免沿用详情里早已过期的令牌，导致图片加载 401、点击后被踢下线。
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  /** 附件重试计数：递增以重新签发短时链接 */
  const [attachmentRetry, setAttachmentRetry] = useState(0)
  /**
   * 重新签发单个附件的短时链接（5 分钟有效）。
   * 渲染缩略图与点击预览前都会调用，避免页面停留过久后令牌过期导致 401。
   * @param fileId 文件 ID（必填）
   * @returns Promise<string> 新的附件地址
   */
  const refreshAttachmentUrl = useCallback(
    async (fileId: number): Promise<string> => {
      if (!leave) throw new Error(t('common.loadFailed'))
      return (await getLeaveAttachmentLink(leave.id, fileId)).trim()
    },
    [leave, t],
  )
  useEffect(() => {
    if (!leave) return
    const raw = leave.attachment_url ?? ''
    const fileIds = collectAttachmentFileIds(raw)
    // 非文件接口的历史直链（外链）保持原样，仅对可识别的文件 ID 重新签发
    const directUrls = raw
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter((item) => item && !/^\d+$/.test(item) && parseFileUrl(item).id === undefined)
    setAttachmentUrls([])
    setAttachmentError(null)
    if (fileIds.length === 0 && directUrls.length === 0) {
      setAttachmentLoading(false)
      return
    }
    const requestId = ++attachmentRequest.current
    setAttachmentLoading(true)
    void (async () => {
      const results = await Promise.allSettled(
        fileIds.map(async (fileId) => (await getLeaveAttachmentLink(leave.id, fileId)).trim()),
      )
      if (requestId !== attachmentRequest.current) return
      setAttachmentUrls([
        ...results
          .filter((result): result is PromiseFulfilledResult<string> =>
            result.status === 'fulfilled',
          )
          .map((result) => result.value)
          .filter(Boolean),
        ...directUrls,
      ])
      const failure = results.find((result) => result.status === 'rejected')
      if (failure && failure.status === 'rejected') {
        setAttachmentError(extractErrorReason(failure.reason, t))
      }
      setAttachmentLoading(false)
    })()
    return () => {
      attachmentRequest.current += 1
    }
  }, [leave, attachmentRetry, t])

  // 申请人 / 流转操作人姓名
  const applicantNames = useUserNames(leave ? [leave.user_id] : [])
  const applicantName = leave ? applicantNames.get(leave.user_id) : undefined

  const status = leave?.status ?? step?.status
  const statusColor = status
    ? LEAVE_REQUEST_STATUS_COLOR[status as keyof typeof LEAVE_REQUEST_STATUS_COLOR] ?? 'default'
    : 'default'
  const actionable = mode === 'teacher' && step !== null && step.approver_id === myUid && isActionable(step.status)

  /**
   * 教师提交审批：同意 / 驳回均需填写审批意见。
   *
   * @param decision 类型：'agree' | 'reject'；默认值：无；是否必填：必填（审批决定）
   * @returns 类型：Promise<void>；默认值：无；是否必填：无
   */
  const submitAction = async (decision: 'agree' | 'reject') => {
    if (!actionable || !step || myUid === null) return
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

  if (stepMissing && Number.isSafeInteger(linkedInstanceId) && linkedInstanceId > 0) {
    const from = backModuleKey
    return <Navigate replace to={`${getPortalPath(portalKey)}/approval-instances/${linkedInstanceId}?from=${encodeURIComponent(from)}`} />
  }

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
                  <Descriptions.Item label={t('approval.colInstanceId')}>
                    {leave.approval_id}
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
                <ApprovalInstanceRecords key={recordsVersion} instanceId={leave.approval_id} force />
              </section>

              <section className="party-approval-section">
                <h4 className="party-approval-section-title">
                  {t('leaveDetail.attachment')}
                </h4>
                {/* 文件 ID 已重新换成本次加载的短时链接，直接复用 AttachmentLinks：图片无需点击即内联展示 */}
                {attachmentError ? (
                  <ErrorState
                    message={attachmentError}
                    onRetry={() => setAttachmentRetry((value) => value + 1)}
                  />
                ) : null}
                {attachmentLoading ? (
                  <Text type="secondary">{t('common.loading')}</Text>
                ) : (
                  <AttachmentLinks
                    urls={attachmentUrls}
                    emptyText={t('leaveDetail.noAttachment')}
                    getFreshUrl={refreshAttachmentUrl}
                  />
                )}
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
