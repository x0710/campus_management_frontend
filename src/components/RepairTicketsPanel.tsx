/**
 * 宿舍报修工单面板（学生端 / 资料端共用，代码要求 1、2）。
 *
 * 职责：
 * - mode="mine"：分页展示本人提交的报修工单，支持状态筛选、关键词搜索、
 *   新建报修（标题 / 位置 / 描述 / 附件）以及点击行查看详情；
 * - mode="queue"：先展示受理队列的 5 个状态数量卡片，再分页展示授权范围内的工单，
 *   支持状态筛选、关键词搜索与点击行查看详情；
 * - 详情弹窗：展示状态、提交人 / 接单人 / 所属组织 ID、时间、描述、附件与操作历史；
 *   未关闭工单可补充说明；按工单状态与当前视角提供接单、退回、提交处理结果、
 *   确认关闭、重新打开等操作；
 * - 所有写操作成功后立即刷新详情、列表与统计（代码要求 25），
 *   接口 401 交给全局拦截器静默处理，其他错误统一用 extractErrorReason 展示状态码；
 * - 颜色全部来自 config/repairs.ts 或 CSS 变量 / antd Tag，自动适配夜间模式（代码要求 6）。
 */
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Timeline,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { extractErrorReason } from '../api/common'
import {
  addRepairComment,
  changeRepairStatus,
  createRepair,
  getRepair,
  getRepairAttachmentLink,
  getRepairQueueSummary,
  queryRepairQueue,
  queryRepairs,
} from '../api/repairs'
import type {
  RepairAction,
  RepairDetail,
  RepairQuery,
  RepairQueueSummary,
  RepairStatus,
  RepairTicket,
} from '../api/types/repairs'
import AttachmentLinks from './AttachmentLinks'
import AttachmentUploader from './AttachmentUploader'
import ErrorState from './ErrorState'
import { usePaginated } from '../hooks/usePaginated'
import {
  REPAIR_ACTION_BUTTON,
  REPAIR_ACTION_REQUIRES_COMMENT,
  REPAIR_ATTACHMENT_MAX_COUNT,
  REPAIR_COMMENT_MAX_LENGTH,
  REPAIR_DESCRIPTION_MAX_LENGTH,
  REPAIR_LOCATION_MAX_LENGTH,
  REPAIR_STATUS_COLOR,
  REPAIR_STATUS_ORDER,
  REPAIR_STATUS_TIMELINE_COLOR,
  REPAIR_SUMMARY_FIELDS,
  REPAIR_TITLE_MAX_LENGTH,
  getRepairActionLabel,
  getRepairActions,
  getRepairStatusLabel,
  type RepairPanelMode,
} from '../config/repairs'
import { TABLE_PAGE_SIZE_OPTIONS } from '../config/table'
import { useT } from '../i18n'
import { useSettingsStore } from '../store/settings'
import { formatDateTime } from '../utils/datetime'
import { isEntryActionTarget } from '../utils/entryInteraction'
import { formatPaginationTotal } from '../utils/pagination'
import './RepairTicketsPanel.css'

/** 组件属性 */
interface Props {
  /** 面板视角：mine=本人报修；queue=受理队列（必填） */
  mode: RepairPanelMode
}

/** 新建报修表单值 */
interface RepairCreateFormValues {
  title: string
  location: string
  description: string
  attachment_ids?: number[]
}

/** 操作说明表单值 */
interface RepairActionFormValues {
  comment?: string
}

/** 补充说明表单值 */
interface RepairCommentFormValues {
  comment: string
}

/**
 * 判断是否为 401：登录态由 http 拦截器统一处理，页面不重复提示。
 * @param err 类型：unknown；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
function isUnauthorized(err: unknown): boolean {
  return axios.isAxiosError(err) && err.response?.status === 401
}

/**
 * 宿舍报修工单面板。
 * @param { mode } 类型：Props；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function RepairTicketsPanel({ mode }: Props) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()

  // ---------- 列表筛选与分页 ----------
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<RepairStatus | undefined>(undefined)
  const fetchPage = mode === 'mine' ? queryRepairs : queryRepairQueue
  const {
    data: rows,
    total,
    loading,
    error,
    page,
    setPage,
    pageSize,
    setPageSize,
    refresh,
    reload,
  } = usePaginated<RepairTicket, RepairQuery>(fetchPage, {
    status,
    keyword: keyword || undefined,
  })

  // ---------- 受理队列统计 ----------
  const [summary, setSummary] = useState<RepairQueueSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const summaryRequest = useRef(0)

  /**
   * 加载受理队列统计（仅 queue 模式请求）。
   * @param force 类型：boolean；默认值：false；是否必填：可选
   * @returns 类型：Promise<void>
   */
  const loadSummary = useCallback(
    async (force = false): Promise<void> => {
      if (mode !== 'queue') return
      const requestId = ++summaryRequest.current
      setSummaryLoading(true)
      setSummaryError(null)
      try {
        const data = await getRepairQueueSummary(force)
        if (requestId === summaryRequest.current) setSummary(data)
      } catch (err) {
        if (requestId !== summaryRequest.current) return
        if (!isUnauthorized(err)) setSummaryError(extractErrorReason(err, t))
      } finally {
        if (requestId === summaryRequest.current) setSummaryLoading(false)
      }
    },
    [mode, t],
  )

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  // 筛选后总页数变少时回到最后一页，避免停留在已不存在的页码
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(total / pageSize))
    if (page > lastPage) setPage(lastPage)
  }, [total, page, pageSize, setPage])

  // ---------- 详情弹窗 ----------
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailId, setDetailId] = useState<number | null>(null)
  const [detail, setDetail] = useState<RepairDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const detailRequest = useRef(0)

  // 附件短链（5 分钟有效，不做缓存，每次打开详情重新签发）
  const [attachmentUrls, setAttachmentUrls] = useState<string[]>([])
  const [attachmentLoading, setAttachmentLoading] = useState(false)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const attachmentRequest = useRef(0)

  /**
   * 加载工单详情。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @param force 类型：boolean；默认值：false；是否必填：可选
   * @returns 类型：Promise<void>
   */
  const loadDetail = useCallback(
    async (id: number, force = false): Promise<void> => {
      const requestId = ++detailRequest.current
      setDetailLoading(true)
      setDetailError(null)
      try {
        const data = await getRepair(id, force)
        if (requestId === detailRequest.current) setDetail(data)
      } catch (err) {
        if (requestId !== detailRequest.current) return
        if (!isUnauthorized(err)) setDetailError(extractErrorReason(err, t))
      } finally {
        if (requestId === detailRequest.current) setDetailLoading(false)
      }
    },
    [t],
  )

  // 详情变化后换取附件短链；使用 allSettled，单个附件失败不影响其他附件展示
  useEffect(() => {
    if (!detail) return
    const requestId = ++attachmentRequest.current
    setAttachmentUrls([])
    setAttachmentError(null)
    if (detail.attachment_ids.length === 0) return
    setAttachmentLoading(true)
    void (async () => {
      const results = await Promise.allSettled(
        detail.attachment_ids.map((fileId) =>
          getRepairAttachmentLink(detail.id, fileId),
        ),
      )
      if (requestId !== attachmentRequest.current) return
      const urls = results
        .filter((result): result is PromiseFulfilledResult<string> =>
          result.status === 'fulfilled',
        )
        .map((result) => result.value)
        .filter((url) => url.trim() !== '')
      setAttachmentUrls(urls)
      const failure = results.find((result) => result.status === 'rejected')
      if (failure && failure.status === 'rejected' && !isUnauthorized(failure.reason)) {
        setAttachmentError(extractErrorReason(failure.reason, t))
      }
      setAttachmentLoading(false)
    })()
    return () => {
      attachmentRequest.current += 1
    }
  }, [detail, t])

  /**
   * 打开详情弹窗（代码要求 14：点击表格行查看详情）。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const openDetail = (id: number): void => {
    setDetailId(id)
    setDetailOpen(true)
    setDetail(null)
    setDetailError(null)
    setAttachmentUrls([])
    setAttachmentError(null)
    setAttachmentLoading(false)
    void loadDetail(id)
  }

  /**
   * 关闭详情弹窗并丢弃仍在途的详情请求。
   * @returns 类型：void
   */
  const closeDetail = (): void => {
    detailRequest.current += 1
    attachmentRequest.current += 1
    setDetailOpen(false)
    setDetailId(null)
    setDetail(null)
    setDetailError(null)
    setAttachmentUrls([])
    setAttachmentError(null)
    setAttachmentLoading(false)
  }

  // ---------- 新建报修 ----------
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createForm] = Form.useForm<RepairCreateFormValues>()

  /**
   * 打开新建报修弹窗并清空上一次的表单值。
   * @returns 类型：void
   */
  const openCreate = (): void => {
    createForm.resetFields()
    setCreateOpen(true)
  }

  /**
   * 提交新建报修工单：附件文件 ID 由 AttachmentUploader 先上传后写入表单。
   * @returns 类型：Promise<void>
   */
  const submitCreate = async (): Promise<void> => {
    let values: RepairCreateFormValues
    try {
      values = await createForm.validateFields()
    } catch {
      return
    }
    setCreating(true)
    try {
      await createRepair({
        title: values.title.trim(),
        location: values.location.trim(),
        description: values.description.trim(),
        attachment_ids:
          values.attachment_ids && values.attachment_ids.length > 0
            ? values.attachment_ids
            : undefined,
      })
      message.success(t('repair.createSuccess'))
      setCreateOpen(false)
      createForm.resetFields()
      // 新工单回到第一页并强制刷新，保证无需手动刷新即可看到（代码要求 25）
      setPage(1)
      refresh()
    } catch (err) {
      if (!isUnauthorized(err)) message.error(extractErrorReason(err, t))
    } finally {
      setCreating(false)
    }
  }

  // ---------- 状态操作 ----------
  const [action, setAction] = useState<RepairAction | null>(null)
  const [actionSubmitting, setActionSubmitting] = useState(false)
  const [actionForm] = Form.useForm<RepairActionFormValues>()

  /**
   * 打开状态操作确认弹窗。
   * @param next 类型：RepairAction；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const openAction = (next: RepairAction): void => {
    setAction(next)
  }

  /**
   * 提交状态变更；退回 / 提交处理结果必须填写操作说明。
   * 成功后关闭详情、强制刷新列表与统计（代码要求 25）。
   * @returns 类型：Promise<void>
   */
  const submitAction = async (): Promise<void> => {
    if (!detail || action === null) return
    let actionComment: string | undefined
    if (REPAIR_ACTION_REQUIRES_COMMENT[action]) {
      try {
        const values = await actionForm.validateFields()
        actionComment = values.comment?.trim()
      } catch {
        return
      }
      if (!actionComment) {
        message.error(t('repair.actionCommentRequired'))
        return
      }
    }
    setActionSubmitting(true)
    try {
      await changeRepairStatus(detail.id, {
        action,
        ...(actionComment ? { comment: actionComment } : {}),
      })
      message.success(
        t('repair.actionSuccess', { action: getRepairActionLabel(action, t) }),
      )
      setAction(null)
      closeDetail()
      refresh()
      if (mode === 'queue') void loadSummary(true)
    } catch (err) {
      if (!isUnauthorized(err)) message.error(extractErrorReason(err, t))
    } finally {
      setActionSubmitting(false)
    }
  }

  // ---------- 补充说明 ----------
  const [commentSubmitting, setCommentSubmitting] = useState(false)
  const [commentForm] = Form.useForm<RepairCommentFormValues>()

  /**
   * 在未关闭工单中提交补充说明；成功后刷新详情与列表。
   * @param values 类型：RepairCommentFormValues；默认值：无；是否必填：必填
   * @returns 类型：Promise<void>
   */
  const submitComment = async (values: RepairCommentFormValues): Promise<void> => {
    if (!detail) return
    const comment = values.comment.trim()
    if (!comment) return
    setCommentSubmitting(true)
    try {
      await addRepairComment(detail.id, { comment })
      message.success(t('repair.commentSuccess'))
      commentForm.resetFields()
      await loadDetail(detail.id, true)
      refresh()
    } catch (err) {
      if (!isUnauthorized(err)) message.error(extractErrorReason(err, t))
    } finally {
      setCommentSubmitting(false)
    }
  }

  // ---------- 表格列 ----------
  const columns: ColumnsType<RepairTicket> = [
    {
      title: t('repair.colId'),
      dataIndex: 'id',
      key: 'id',
      width: 84,
    },
    {
      title: t('repair.colTitle'),
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (value: string) => <span title={value}>{value}</span>,
    },
    {
      title: t('repair.colLocation'),
      dataIndex: 'location',
      key: 'location',
      width: 160,
      ellipsis: true,
      render: (value: string) => <span title={value}>{value}</span>,
    },
    {
      title: t('repair.colStatus'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (value: RepairStatus) => (
        <Tag color={REPAIR_STATUS_COLOR[value]}>{getRepairStatusLabel(value, t)}</Tag>
      ),
    },
    {
      title: t('repair.colRequesterId'),
      dataIndex: 'requester_id',
      key: 'requester_id',
      width: 116,
    },
    {
      title: t('repair.colAssigneeId'),
      dataIndex: 'assignee_id',
      key: 'assignee_id',
      width: 116,
      render: (value: number | null) => value ?? t('repair.unassigned'),
    },
    {
      title: t('repair.colCreatedAt'),
      dataIndex: 'created_at',
      key: 'created_at',
      width: 170,
      render: (value: string) => formatDateTime(value, locale),
    },
    {
      title: t('repair.colUpdatedAt'),
      dataIndex: 'updated_at',
      key: 'updated_at',
      width: 170,
      render: (value: string) => formatDateTime(value, locale),
    },
  ]

  const detailActions = detail ? getRepairActions(detail.status, mode) : []

  return (
    <section className="panel-card repair-panel">
      <header className="panel-card-header repair-panel-header">
        <h3 className="panel-card-title">
          {t(mode === 'mine' ? 'repair.minePanelTitle' : 'repair.queuePanelTitle')}
        </h3>
        <div className="student-toolbar repair-toolbar">
          <Input.Search
            allowClear
            className="repair-search"
            placeholder={t('repair.searchPlaceholder')}
            aria-label={t('repair.searchPlaceholder')}
            onSearch={(value: string) => {
              setPage(1)
              setKeyword(value.trim())
              reload()
            }}
          />
          <Select<RepairStatus>
            allowClear
            className="repair-status-filter"
            value={status}
            placeholder={t('repair.allStatuses')}
            aria-label={t('repair.filterStatus')}
            options={REPAIR_STATUS_ORDER.map((value) => ({
              value,
              label: getRepairStatusLabel(value, t),
            }))}
            onChange={(value) => {
              setPage(1)
              setStatus(value)
              reload()
            }}
          />
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => {
              refresh()
              if (mode === 'queue') void loadSummary(true)
            }}
          >
            {t('common.refresh')}
          </Button>
          {mode === 'mine' && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('repair.create')}
            </Button>
          )}
        </div>
      </header>

      <div className="panel-card-body data-page-body repair-panel-body">
        {mode === 'queue' && (
          <section className="repair-summary-section" aria-label={t('repair.summaryTitle')}>
            <h4 className="repair-section-title">{t('repair.summaryTitle')}</h4>
            {summaryError ? (
              <ErrorState
                message={summaryError}
                onRetry={() => void loadSummary(true)}
                style={{ marginBottom: 12 }}
              />
            ) : (
              <div className="repair-summary-grid">
                {REPAIR_SUMMARY_FIELDS.map(({ key, labelKey }) => (
                  <div
                    key={key}
                    className={`repair-summary-card${
                      key === 'my_in_progress' ? ' repair-summary-card-mine' : ''
                    }`}
                  >
                    <Statistic
                      title={t(labelKey)}
                      value={summary?.[key] ?? 0}
                      loading={summaryLoading}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {error ? (
          <ErrorState message={error} onRetry={() => refresh()} />
        ) : (
          <div className="repair-table-area">
            <Table<RepairTicket>
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{
                emptyText:
                  mode === 'mine' ? t('repair.emptyMine') : t('repair.emptyQueue'),
              }}
              scroll={{ x: 1000 }}
              onRow={(record) => ({
                onDoubleClick: (event) => {
                  if (isEntryActionTarget(event.target)) return
                  openDetail(record.id)
                },
                title: t('repair.rowClickHint'),
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                pageSizeOptions: TABLE_PAGE_SIZE_OPTIONS,
                showQuickJumper: true,
                showTotal: (count: number) => formatPaginationTotal(t, count, pageSize),
                onChange: (nextPage: number, nextSize: number) => {
                  if (nextSize !== pageSize) setPageSize(nextSize)
                  else setPage(nextPage)
                },
              }}
            />
          </div>
        )}
      </div>

      {/* 新建报修：附件在提交前已由 AttachmentUploader 上传并取得文件 ID */}
      <Modal
        open={createOpen}
        title={t('repair.createTitle')}
        width={640}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={creating}
        onOk={() => void submitCreate()}
        onCancel={() => {
          setCreateOpen(false)
          createForm.resetFields()
        }}
        forceRender
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            name="title"
            label={t('repair.fieldTitle')}
            rules={[{ required: true, message: t('repair.titleRequired') }]}
          >
            <Input
              maxLength={REPAIR_TITLE_MAX_LENGTH}
              showCount
              placeholder={t('repair.titlePlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="location"
            label={t('repair.fieldLocation')}
            rules={[{ required: true, message: t('repair.locationRequired') }]}
          >
            <Input
              maxLength={REPAIR_LOCATION_MAX_LENGTH}
              showCount
              placeholder={t('repair.locationPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="description"
            label={t('repair.fieldDescription')}
            rules={[{ required: true, message: t('repair.descriptionRequired') }]}
          >
            <Input.TextArea
              rows={4}
              maxLength={REPAIR_DESCRIPTION_MAX_LENGTH}
              showCount
              placeholder={t('repair.descriptionPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="attachment_ids"
            label={t('repair.fieldAttachments')}
            extra={t('repair.attachmentHint')}
          >
            <AttachmentUploader maxCount={REPAIR_ATTACHMENT_MAX_COUNT} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 工单详情：状态 / 人员 ID / 时间 / 描述 / 附件 / 操作历史 / 补充说明 / 状态操作 */}
      <Modal
        open={detailOpen}
        title={
          detailId !== null
            ? `${t('repair.detailTitle')} #${detailId}`
            : t('repair.detailTitle')
        }
        width={760}
        footer={<Button onClick={closeDetail}>{t('common.close')}</Button>}
        onCancel={closeDetail}
        destroyOnHidden
      >
        {detailLoading ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={
              detailId !== null ? () => void loadDetail(detailId, true) : undefined
            }
          />
        ) : detail ? (
          <>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label={t('repair.colStatus')}>
                <Tag color={REPAIR_STATUS_COLOR[detail.status]}>
                  {getRepairStatusLabel(detail.status, t)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.requesterId')}>
                {detail.requester_id}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.assigneeId')}>
                {detail.assignee_id ?? t('repair.unassigned')}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.organizationId')}>
                {detail.organization_id}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.createdAt')}>
                {formatDateTime(detail.created_at, locale)}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.updatedAt')}>
                {formatDateTime(detail.updated_at, locale)}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.fieldTitle')} span={2}>
                {detail.title || '—'}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.fieldLocation')} span={2}>
                {detail.location || '—'}
              </Descriptions.Item>
              <Descriptions.Item label={t('repair.fieldDescription')} span={2}>
                <p className="repair-detail-description">
                  {detail.description || '—'}
                </p>
              </Descriptions.Item>
            </Descriptions>

            <section className="repair-detail-section">
              <h4 className="repair-section-title">{t('repair.attachments')}</h4>
              {attachmentLoading ? (
                <Skeleton active paragraph={{ rows: 2 }} title={false} />
              ) : attachmentError ? (
                <ErrorState
                  message={attachmentError}
                  onRetry={() => {
                    // 重新打开同一详情即可重新签发短时链接
                    if (detailId !== null) void loadDetail(detailId, true)
                  }}
                />
              ) : (
                <AttachmentLinks
                  urls={attachmentUrls}
                  emptyText={t('repair.noAttachments')}
                  getFreshUrl={
                    detail
                      ? (fileId) => getRepairAttachmentLink(detail.id, fileId)
                      : undefined
                  }
                />
              )}
            </section>

            <section className="repair-detail-section">
              <h4 className="repair-section-title">{t('repair.history')}</h4>
              {detail.history.length === 0 ? (
                <span className="repair-muted">{t('repair.noHistory')}</span>
              ) : (
                <Timeline
                  items={detail.history.map((event, index) => ({
                    key: `${event.created_at}-${index}`,
                    color: REPAIR_STATUS_TIMELINE_COLOR[event.status],
                    children: (
                      <div className="repair-history-item">
                        <div className="repair-history-head">
                          <Tag color={REPAIR_STATUS_COLOR[event.status]}>
                            {getRepairStatusLabel(event.status, t)}
                          </Tag>
                          <span className="repair-history-kind">
                            {t(
                              event.kind === 'status'
                                ? 'repair.eventStatus'
                                : 'repair.eventComment',
                            )}
                          </span>
                          <span className="repair-history-time">
                            {formatDateTime(event.created_at, locale)}
                          </span>
                        </div>
                        <div className="repair-history-actor">
                          {t('repair.actorId', { id: event.actor_id })}
                        </div>
                        {event.comment ? (
                          <p className="repair-history-comment">{event.comment}</p>
                        ) : null}
                      </div>
                    ),
                  }))}
                />
              )}
            </section>

            {detailActions.length > 0 && (
              <section className="repair-detail-section">
                <h4 className="repair-section-title">{t('repair.actionsTitle')}</h4>
                <Space wrap>
                  {detailActions.map((nextAction) => {
                    const buttonStyle = REPAIR_ACTION_BUTTON[nextAction]
                    return (
                      <Button
                        key={nextAction}
                        type={buttonStyle.type}
                        danger={buttonStyle.danger}
                        onClick={() => openAction(nextAction)}
                      >
                        {getRepairActionLabel(nextAction, t)}
                      </Button>
                    )
                  })}
                </Space>
              </section>
            )}

            {detail.status !== 'closed' && (
              <section className="repair-detail-section">
                <h4 className="repair-section-title">{t('repair.commentLabel')}</h4>
                <Form
                  form={commentForm}
                  layout="vertical"
                  preserve={false}
                  onFinish={(values) => void submitComment(values)}
                >
                  <Form.Item
                    name="comment"
                    rules={[
                      { required: true, whitespace: true, message: t('repair.commentRequired') },
                    ]}
                  >
                    <Input.TextArea
                      rows={3}
                      maxLength={REPAIR_COMMENT_MAX_LENGTH}
                      showCount
                      placeholder={t('repair.commentPlaceholder')}
                    />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" loading={commentSubmitting}>
                    {t('repair.commentSubmit')}
                  </Button>
                </Form>
              </section>
            )}
          </>
        ) : null}
      </Modal>

      {/* 状态变更确认：退回 / 提交处理结果必须填写说明 */}
      <Modal
        open={action !== null}
        title={
          action !== null ? getRepairActionLabel(action, t) : t('repair.actionsTitle')
        }
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={actionSubmitting}
        onOk={() => void submitAction()}
        onCancel={() => setAction(null)}
      >
        {detail && action !== null && (
          <p className="repair-action-confirm">
            {t('repair.actionConfirm', {
              title: detail.title,
              action: getRepairActionLabel(action, t),
            })}
          </p>
        )}
        {action !== null && REPAIR_ACTION_REQUIRES_COMMENT[action] && (
          <Form form={actionForm} layout="vertical" preserve={false}>
            <Form.Item
              name="comment"
              label={t('repair.actionCommentLabel')}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t('repair.actionCommentRequired'),
                },
              ]}
            >
              <Input.TextArea
                rows={3}
                maxLength={REPAIR_COMMENT_MAX_LENGTH}
                showCount
                placeholder={t('repair.actionCommentPlaceholder')}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </section>
  )
}
