/**
 * 学生端：意见反馈（提交、查看、编辑、删除本人反馈）。
 *
 * 接口：
 * - GET    /api/feedbacks?user_id=本人   分页查询本人反馈（权限 feedback.read）
 * - POST   /api/feedbacks                提交反馈（权限 feedback.create）
 * - PATCH  /api/feedbacks/{id}           更新本人反馈（权限 feedback.update）
 * - DELETE /api/feedbacks/{id}           删除本人反馈（权限 feedback.delete）
 *
 * 交互：按关键词/分类筛选、服务器分页、手动刷新（force 绕过缓存）、
 * 新增/查看/编辑使用同一表单弹窗，删除前二次确认。
 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { feedback as feedbackImport } from '../../utils/transfer/personal'
import { useRequestSequence } from '../../composables/useRequestSequence'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import {
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { App as AntdApp, Button, Input, Select, Space, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import {
  deleteFeedback,
  queryFeedbacks,
} from '../../api/feedbacks'
import type {
  FeedbackCategory,
  FeedbackDto,
} from '../../api/types/feedbacks'
import ErrorState from '../../components/ErrorState'
import FeedbackFormModal, {
  type FeedbackFormMode,
} from '../../components/FeedbackFormModal'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import {
  FEEDBACK_CATEGORY_COLOR,
  FEEDBACK_CATEGORY_ORDER,
  FEEDBACK_PAGE_SIZE,
  getFeedbackCategoryLabel,
} from '../../config/feedback'
import { useT } from '../../i18n'
import { formatPaginationTotal, fetchAllPages } from '../../utils/pagination'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

interface FeedbackModalState {
  open: boolean
  mode: FeedbackFormMode
  feedbackId?: number
}

/**
 * 反馈搜索框：把输入草稿状态收敛在最小作用域内，
 * 仅在回车或清空时提交关键词，避免每输入一个字符就重渲染整页（代码要求 26）。
 */
function FeedbackSearchBox({
  placeholder,
  onSubmit,
}: {
  placeholder: string
  onSubmit: (value: string) => void
}) {
  const [value, setValue] = useState('')
  return (
    <Input.Search
      allowClear
      className="admin-search"
      style={{ width: 240 }}
      placeholder={placeholder}
      value={value}
      onChange={(e) => {
        const next = e.target.value
        setValue(next)
        if (!next) onSubmit('')
      }}
      onSearch={(v) => onSubmit(v.trim())}
    />
  )
}

/** FeedbackView 组件。
 * @returns 类型：Element
 */
export default function FeedbackView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { moduleKey } = useParams<{ moduleKey?: string }>()
  const { message, modal } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const showContactCard = moduleKey === undefined

  const [allRows, setAllRows] = useState<FeedbackDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>({})
  const [appliedKeyword, setAppliedKeyword] = useState('')
  // 类别支持多选（代码要求 18）：后端 category 仅接受单值，故一次取回后在本地筛选
  const [categories, setCategories] = useState<FeedbackCategory[]>([])
  const [modalState, setModalState] = useState<FeedbackModalState>({
    open: false,
    mode: 'create',
  })
  // 列表重载令牌：seq 变化触发重新加载；force=true 时绕过会话缓存（手动刷新/写操作后）
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({
    seq: 0,
    force: false,
  })

  /** 重新加载本人反馈（force=true 绕过会话缓存，代码要求 5） */
  const requests = useRequestSequence()
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      // 只用登录态 uid 查询，学生无法指定他人
      const me = await getCurrentUser()
      // 后端 category 为单值，多选筛选改在取回全部本人反馈后于本地完成
      const all = await fetchAllPages<FeedbackDto>(
        (nextPage) =>
          queryFeedbacks(
            {
              user_id: me.uid,
              ...createdDates,
              page: nextPage,
              page_size: FEEDBACK_PAGE_SIZE,
              keyword: appliedKeyword.trim() || undefined,
            },
            reload.force,
          ),
        FEEDBACK_PAGE_SIZE,
      )
      if (!isCurrent()) return
      setAllRows(all)
    } catch (err) {
      if (!isCurrent()) return
      // 401 由 http 拦截器统一处理登录态，此处不重复提示
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
        setError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [appliedKeyword, reload.seq, reload.force, t, createdDates, requests])

  /** 多选类别筛选后的全部结果 */
  const filteredRows = useMemo(
    () => (categories.length === 0 ? allRows : allRows.filter((row) => categories.includes(row.category))),
    [allRows, categories],
  )
  /** 当前页数据与总数（本地分页，代码要求 12） */
  const rows = useMemo(
    () => filteredRows.slice((page - 1) * FEEDBACK_PAGE_SIZE, page * FEEDBACK_PAGE_SIZE),
    [filteredRows, page],
  )
  const total = filteredRows.length

  useEffect(() => {
    void load()
  }, [load])

  const categoryOptions = useMemo(
    () =>
      FEEDBACK_CATEGORY_ORDER.map((value) => ({
        value,
        label: getFeedbackCategoryLabel(value, t),
      })),
    [t],
  )

  const openModal = (mode: FeedbackFormMode, feedbackId?: number) => {
    setModalState({ open: true, mode, feedbackId })
  }

  const closeModal = () => {
    setModalState((prev) => ({ ...prev, open: false }))
  }

  const handleSaved = () => {
    closeModal()
    setReload((r) => ({ seq: r.seq + 1, force: true }))
  }

  const handleDelete = (row: FeedbackDto) => {
    modal.confirm({
      title: t('feedback.deleteConfirm'),
      content: row.title,
      okText: t('feedback.delete'),
      okType: 'danger',
      onOk: async () => {
        try {
          await deleteFeedback(row.id)
          message.success(t('feedback.deleteSuccess'))
          setReload((r) => ({ seq: r.seq + 1, force: true }))
        } catch (err) {
          reportError(err)
        }
      },
    })
  }

  const columns = useMemo<ColumnsType<FeedbackDto>>(
    () => [
      {
        title: t('common.id'),
        dataIndex: 'id',
        key: 'id',
        width: 72,
      },
      {
        title: t('feedback.fieldCategory'),
        dataIndex: 'category',
        key: 'category',
        width: 120,
        render: (value: FeedbackCategory) => (
          <Tag color={FEEDBACK_CATEGORY_COLOR[value]}>
            {getFeedbackCategoryLabel(value, t)}
          </Tag>
        ),
      },
      {
        title: t('feedback.fieldTitle'),
        dataIndex: 'title',
        key: 'title',
        ellipsis: true,
      },
      {
        title: t('feedback.fieldContent'),
        dataIndex: 'content',
        key: 'content',
        ellipsis: true,
      },
      {
        title: t('feedback.fieldContact'),
        dataIndex: 'contact',
        key: 'contact',
        width: 170,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('feedback.createdAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 170,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('feedback.colActions'),
        key: 'actions',
        width: 168,
        fixed: 'right',
        render: (_, row) => (
          <Space size={0}>
            <Button type="link" size="small" onClick={() => openModal('view', row.id)}>
              {t('feedback.view')}
            </Button>
            <Button type="link" size="small" onClick={() => openModal('edit', row.id)}>
              {t('feedback.edit')}
            </Button>
            <Button type="link" size="small" danger onClick={() => handleDelete(row)}>
              {t('feedback.delete')}
            </Button>
          </Space>
        ),
      },
    ],
    [t, locale], // eslint-disable-line react-hooks/exhaustive-deps
  )

  return (
    <div className={showContactCard ? 'data-page-view feedback-layout' : 'data-page-view'}>
      <section className={`panel-card${showContactCard ? ' feedback-main-card' : ''}`}>
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('feedback.title')}</h3>
          <div className="student-toolbar" style={{ flexWrap: 'wrap' }}>
            <DataTransfer spec={feedbackImport} rows={filteredRows} onImported={handleSaved}
              fields={{ id: '编号', ...feedbackImport.fields, created_at: '创建时间' }} />
            <CreatedDateFilter value={createdDates} onChange={(next) => { setPage(1); setCreatedDates(next) }} />
            <FeedbackSearchBox
              placeholder={t('feedback.searchPlaceholder')}
              onSubmit={(value) => {
                setPage(1)
                setAppliedKeyword(value)
              }}
            />
            <Tooltip title={t('feedback.filterCategoryHint')}>
              <Select
                allowClear
                mode="multiple"
                maxTagCount="responsive"
                size="middle"
                style={{ minWidth: 180 }}
                value={categories}
                placeholder={t('feedback.filterCategoryPlaceholder')}
                options={categoryOptions}
                onChange={(value: FeedbackCategory[]) => {
                  setPage(1)
                  setCategories(value)
                }}
              />
            </Tooltip>
            <Tooltip title={t('feedback.refreshHint')}>
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
              >
                {t('common.refresh')}
              </Button>
            </Tooltip>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openModal('create')}
            >
              {t('feedback.createTitle')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
            />
          ) : (
            <Table<FeedbackDto>
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{ emptyText: t('common.noData') }}
              scroll={{ x: 920 }}
              // 整行双击进入详情（代码要求 14）
              onRow={(row) => ({
                onDoubleClick: () => openModal('view', row.id),
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: FEEDBACK_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, FEEDBACK_PAGE_SIZE),
                onChange: (p: number) => setPage(p),
              }}
            />
          )}
        </div>
      </section>

      {showContactCard ? (
        <aside className="panel-card feedback-contact-card" aria-label={t('feedback.contactImageAlt')}>
          <div className="panel-card-body feedback-contact-body">
            <img
              className="feedback-contact-image"
              src={`${import.meta.env.BASE_URL}mmexport1793304431141.avif`}
              alt={t('feedback.contactImageAlt')}
              loading="lazy"
            />
            <p className="feedback-contact-hint">{t('feedback.contactPersonHint')}</p>
          </div>
        </aside>
      ) : null}

      <FeedbackFormModal
        open={modalState.open}
        mode={modalState.mode}
        feedbackId={modalState.feedbackId}
        onCancel={closeModal}
        onSaved={handleSaved}
        onEdit={modalState.feedbackId === undefined ? undefined : () => openModal('edit', modalState.feedbackId)}
      />
    </div>
  )
}
