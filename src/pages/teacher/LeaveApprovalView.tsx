/**
 * 请假审批待办（GET /api/approvals + PUT /api/approvals）。
 * 教师端「请假审批」与支部端 / 学院端 / 学校端的「审批管理」共用本组件。
 *
 * 审批入口有两处：
 *   1. 列表「操作」列：同意 / 驳回（填写意见后提交）；
 *   2. 双击行打开请假详情弹窗后，弹窗底部同样提供同意 / 驳回（仅等待中/待审批的步骤可用）。
 * 提交意见后通过 invalidate('GET /leaves') 失效缓存并刷新列表。
 *
 * 列表只保留请假业务的审批：逐个实例用 GET /api/leaves/by-approval 反查请假单，
 * 反查 404（如 business_type=party 的党建审批）的行直接屏蔽；
 * 同时用请假单的 user_id 解析申请人姓名，列表展示「编号 / 姓名 / 审批环节 / 状态 / 到达时间 / 处理时间 / 操作」。
 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { approvalFields } from '../../utils/transfer/reports'
import { arrayPages } from '../../utils/transfer/exportRows'
import { useRequestSequence } from '../../composables/useRequestSequence'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import { resolveLeaveApplicants } from '../../utils/leaveApplicants'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { ReloadOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Tag,
} from 'antd'
import ResponsiveTable, { type ListColumn } from '../../components/ResponsiveTable'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { queryApprovals, submitApproval } from '../../api/approvals'
import { getLeaveByApproval } from '../../api/leaves'
import type {
  ApprovalDecision,
  ApprovalInstanceStep,
  ApprovalStepStatus,
} from '../../api/types/approvals'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useUserNames } from '../../composables/useUserNames'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { DEFAULT_TABLE_PAGE_SIZE } from '../../config/table'
import { formatPaginationTotal } from '../../utils/pagination'
import { LEAVE_STATUS_COLOR } from '../../config/leave'

/** 审批步骤是否可操作（等待中/待审批才允许同意或驳回） */
function isActionable(status: ApprovalStepStatus): boolean {
  return status === 'waiting' || status === 'pending'
}

/**
 * 请假审批行：审批步骤 + 该实例对应请假单的申请人。
 * applicant_id 为 null 表示请假单读不到（非请假业务的审批实例或暂无权限），列表仍保留但不展示姓名。
 */
type LeaveApprovalRow = ApprovalInstanceStep & { applicant_id: number | null }

/** 接口 404：审批实例不属于请假业务（如 business_type=party），列表需屏蔽 */
function isNotFound(err: unknown): boolean {
  return axios.isAxiosError(err) && err.response?.status === 404
}

/**
 * 教师端：请假审批待办（GET /api/approvals + PUT /api/approvals）
 * @returns 类型：Element
 */
export default function LeaveApprovalView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const basePath = getPortalPath(portalKey)

  const [uid, setUid] = useState<number | null>(null)
  const [rows, setRows] = useState<LeaveApprovalRow[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>({})
  const [status, setStatus] = useState<ApprovalStepStatus | 'all'>('all')
  const [submitting, setSubmitting] = useState(false)
  const [action, setAction] = useState<{
    step: LeaveApprovalRow
    decision: ApprovalDecision
  } | null>(null)
  const [commentForm] = Form.useForm<{ comment: string }>()

  const requests = useRequestSequence()
  const filters = useMemo(() => ({ ...createdDates, ...(status === 'all' ? {} : { status }) }), [createdDates, status])
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      const [me, list] = await Promise.all([
        getCurrentUser(),
        queryApprovals({
          ...filters, page, page_size: DEFAULT_TABLE_PAGE_SIZE,
        }),
      ])
      if (!isCurrent()) return
      setUid(me.uid)
      // 满页说明后端可能还有下一页（按过滤前的原始条数判断，避免被屏蔽的 party 审批影响翻页）
      setHasMore(list.length === DEFAULT_TABLE_PAGE_SIZE)
      // 逐个审批实例取对应请假单：既拿到申请人（姓名列），也据此屏蔽非请假业务的审批
      // （如 business_type=party 的党建审批，后端按实例查请假单返回 404）。
      const nextRows = await resolveLeaveApplicants(list, getLeaveByApproval, isNotFound, isCurrent)
      if (isCurrent()) setRows(nextRows)
    } catch (err) {
      if (!isCurrent()) return
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        // 401 由全局拦截器处理，这里不重复提示
      } else {
        setError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [page, filters, t, requests])

  useEffect(() => {
    void load()
  }, [load])

  const statusOptions = useMemo(
    () =>
      (
        [
          'all',
          'waiting',
          'pending',
          'approved',
          'rejected',
          'skipped',
        ] as const
      ).map((v) => ({ value: v, label: v === 'all' ? t('approval.filterAll') : t(`approval.status_${v}`) })),
    [t],
  )

  const doSubmit = async () => {
    if (!action || uid === null) return
    const { comment } = await commentForm.validateFields()
    const { step, decision } = action
    setSubmitting(true)
    try {
      await submitApproval({
        approval_instance_step_id: step.id,
        user_id: uid,
        instance_id: step.instance_id,
        step_order: step.step_order,
        decision,
        transfer_to: null,
        comment: comment.trim(),
      })
      message.success(t(decision === 'agree' ? 'approval.agreeSuccess' : 'approval.rejectSuccess'))
      setAction(null)
      commentForm.resetFields()
      void load()
    } catch (err) {
      reportError(err)
    } finally {
      setSubmitting(false)
    }
  }

  // 申请人姓名：审批步骤本身不含申请人，按各实例对应请假单的 user_id 批量解析
  const applicantIds = useMemo(
    () => rows.flatMap((row) => (row.applicant_id === null ? [] : [row.applicant_id])),
    [rows],
  )
  const applicantNames = useUserNames(applicantIds)

  const columns = useMemo<ListColumn<LeaveApprovalRow>[]>(
    () => [
      { title: t('approval.colNo'), dataIndex: 'id', key: 'id', width: 78 },
      {
        title: t('approval.colApplicant'),
        key: 'applicant',
        width: 120,
        render: (_, row) => {
          if (row.applicant_id === null) return '—'
          if (!applicantNames.has(row.applicant_id)) {
            return <span className="cell-sub">{t('common.loading')}</span>
          }
          return applicantNames.get(row.applicant_id) ?? '—'
        },
      },
      {
        title: t('approval.colStepOrder'),
        dataIndex: 'step_order',
        key: 'step_order',
        width: 72,
        render: (n: number) => t('approval.stepOrderValue', { n: String(n) }),
      },
      {
        title: t('approval.colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 92,
        render: (s: ApprovalStepStatus) => (
          <Tag color={LEAVE_STATUS_COLOR[s]}>{t(`approval.status_${s}`)}</Tag>
        ),
      },
      {
        title: t('approval.colStartedAt'),
        dataIndex: 'started_at',
        key: 'started_at',
        width: 150,
        render: (v: string) => formatDateTime(v, locale),
      },
      {
        title: t('approval.colFinishedAt'),
        dataIndex: 'finished_at',
        key: 'finished_at',
        width: 150,
        render: (v: string | null) => (v ? formatDateTime(v, locale) : '—'),
      },
      {
        title: t('approval.colAction'),
        key: 'action',
        fixed: 'right',
        width: 132,
        render: (_, record) => {
          if (!isActionable(record.status)) return <span className="cell-sub">—</span>
          return (
            <div className="approval-actions">
              <Button
                type="link"
                size="small"
                onClick={(e) => {
                  // 阻止冒泡，避免触发行点击打开详情弹窗
                  e.stopPropagation()
                  setAction({ step: record, decision: 'agree' })
                }}
              >
                {t('approval.agree')}
              </Button>
              <Button
                type="link"
                size="small"
                danger
                onClick={(e) => {
                  e.stopPropagation()
                  setAction({ step: record, decision: 'reject' })
                }}
              >
                {t('approval.reject')}
              </Button>
            </div>
          )
        },
      },
    ],
    [t, locale, applicantNames],
  )

  // 裸数组无 total：满页时假定可能还有下一页
  const total = (page - 1) * DEFAULT_TABLE_PAGE_SIZE + rows.length + (hasMore ? 1 : 0)

  return (
    <div className="data-page-view">
      

      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('approval.title')}</h3>
          <div className="approval-toolbar">
            <DataTransfer name={['请假审批', 'Leave approvals']} disabled={loading || !!error}
              fields={{ ...approvalFields, applicant_id: '申请人 ID' }}
              rows={arrayPages(DEFAULT_TABLE_PAGE_SIZE, p => queryApprovals({ ...filters, ...p }),
                (list, current) => resolveLeaveApplicants(list, getLeaveByApproval, isNotFound, current))} />
            <CreatedDateFilter label={t('common.approvalCreatedDateRange')} value={createdDates} onChange={(next) => { setPage(1); setCreatedDates(next) }} />
            <Select
              value={status}
              options={statusOptions}
              style={{ width: 150 }}
              onChange={(v: ApprovalStepStatus | 'all') => {
                setPage(1)
                setStatus(v)
              }}
            />
            <Button icon={<ReloadOutlined />} onClick={() => void load()}>
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => void load()}
            />
          ) : (
            <ResponsiveTable<LeaveApprovalRow>
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 800 }}
              onDetail={record => navigate(`${basePath}/leave-approvals/${record.id}?instance=${record.instance_id}`)}
              locale={{ emptyText: t('common.noData') }}
              onRow={(record) => ({
                onDoubleClick: (event) => {
                  if (isEntryActionTarget(event.target)) return
                  navigate(`${basePath}/leave-approvals/${record.id}?instance=${record.instance_id}`)
                },
                title: t('approval.rowClickHint'),
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: DEFAULT_TABLE_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showTotal: (n: number) => formatPaginationTotal(t, n, DEFAULT_TABLE_PAGE_SIZE),
                onChange: (nextPage: number) => setPage(nextPage),
              }}
            />
          )}
        </div>
      </section>

      <Modal
        open={action !== null}
        title={
          action?.decision === 'agree' ? t('approval.agreeTitle') : t('approval.rejectTitle')
        }
        okText={action?.decision === 'agree' ? t('approval.confirmAgree') : t('approval.confirmReject')}
        okButtonProps={{
          danger: action?.decision === 'reject',
          type: action?.decision === 'agree' ? 'primary' : 'default',
          loading: submitting,
        }}
        cancelText={t('approval.cancel')}
        onCancel={() => setAction(null)}
        onOk={() => void doSubmit()}
        destroyOnHidden
      >
        {action && (
          <div className="approval-modal-meta">
            {t('approval.modalInstance')}：{action.step.instance_id} ·{' '}
            {t('approval.modalStep', { n: String(action.step.step_order) })}
          </div>
        )}
        <Form form={commentForm} layout="vertical">
          <Form.Item
            name="comment"
            label={t('approval.commentLabel')}
            rules={[{ required: true, message: t('approval.commentRequired') }]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
