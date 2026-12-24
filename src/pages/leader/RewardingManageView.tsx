/**
 * 领导端 / 资料端：奖学金及补助管理（分页查询 + 新增 + 查看详情 + 编辑 + 删除）。
 * 接口：
 * - GET    /api/rewardings  分页查询（权限 rewarding.read，支持 uids/project/keyword/金额区间/时间区间筛选）
 * - POST   /api/rewardings  创建（权限 rewarding.create）
 * - GET    /api/rewardings/{id}  详情（权限 rewarding.read）
 * - PATCH  /api/rewardings/{id}  更新（权限 rewarding.update）
 * - DELETE /api/rewardings/{id}  删除（权限 rewarding.delete）
 * 列表查询走会话缓存，手动刷新与增删改后使用 force 强制刷新（代码要求 5、13）。
 * 交互：工具栏支持项目名称关键词搜索、输入学号或姓名解析为学生后按用户 ID 筛选、金额区间筛选；
 * 双击表格任意一行或「详情」按钮查看详情，详情弹窗内可切换到编辑模式，
 * 编辑保存后弹窗回到详情态并刷新列表（代码要求 13、14）。
 * 表单弹窗为可复用组件 RewardingFormModal（新增/编辑/详情三模式共用）；
 * 页头「批量导入」打开 RewardingBulkImportModal（模板下载 + xlsx 解析 + 逐条创建），
 * 导入结束后强制刷新列表（force=true）。
 */

import type { ReactNode } from 'react'
import DataTransfer from '../../components/transfer/DataTransfer'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import { rewards } from '../../utils/transfer/academic'
import { allPages } from '../../utils/transfer/exportRows'
import { useRequestSequence } from '../../composables/useRequestSequence'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { DeleteOutlined, EyeOutlined, ImportOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Input,
  InputNumber,
  Popconfirm,
  Table,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteRewarding, queryRewardings } from '../../api/rewardings'
import { queryStudents } from '../../api/students'
import type { RewardingDto } from '../../api/types/rewardings'
import { extractErrorReason } from '../../api/common'
import RewardingFormModal, {
  type RewardingFormMode,
} from '../../components/RewardingFormModal'
import RewardingBulkImportModal from '../../components/RewardingBulkImportModal'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import {
  REWARDING_AMOUNT_MAX_YUAN,
  REWARDING_AMOUNT_MIN_YUAN,
  REWARDING_AMOUNT_STEP_YUAN,
  REWARDING_PAGE_SIZE,
} from '../../config/rewarding'
import { useT } from '../../i18n'
import { formatPaginationTotal } from '../../utils/pagination'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatCentsAsYuan } from '../../utils/money'
import { useUserNames } from '../../composables/useUserNames'

/** 弹窗状态：关闭 / 新增 / 编辑 / 查看详情（后两者携带记录 ID） */
interface ModalState {
  mode: RewardingFormMode
  rewardingId?: number
}

/** 筛选栏：输入值保存在本组件内，点击「搜索」才回调父组件，避免每次键入触发整张列表重渲染；与页头按钮同排展示 */
function RewardingFilterBar({
  resolving,
  onRefresh,
  onCreate,
  onBulkImport,
  children,
  onApply,
}: {
  /** 学号/姓名解析为学生的请求进行中 */
  resolving: boolean
  /** 刷新列表（绕过会话缓存） */
  onRefresh: () => void
  /** 打开新增弹窗 */
  onCreate: () => void
  /** 打开批量导入弹窗 */
  onBulkImport: () => void
  children: ReactNode
  onApply: (
    studentKeyword: string,
    projectKeyword: string,
    amountMin: number | null,
    amountMax: number | null,
  ) => void
}) {
  const t = useT()
  const [studentKeyword, setStudentKeyword] = useState('')
  const [projectKeyword, setProjectKeyword] = useState('')
  const [amountMin, setAmountMin] = useState<number | null>(null)
  const [amountMax, setAmountMax] = useState<number | null>(null)

  const submit = () => onApply(studentKeyword, projectKeyword, amountMin, amountMax)

  return (
    <div className="approval-toolbar rewarding-filter-bar">
      <Tooltip title={t('rewarding.filterStudentHint')}>
        <Input
          allowClear
          className="rewarding-filter-student"
          maxLength={50}
          value={studentKeyword}
          placeholder={t('rewarding.filterStudentPlaceholder')}
          onChange={(event) => setStudentKeyword(event.target.value)}
          onPressEnter={submit}
        />
      </Tooltip>
      <Tooltip title={t('rewarding.searchPlaceholder')}>
        <Input
          allowClear
          className="rewarding-filter-project"
          maxLength={50}
          value={projectKeyword}
          placeholder={t('rewarding.searchPlaceholder')}
          onChange={(event) => setProjectKeyword(event.target.value)}
          onPressEnter={submit}
        />
      </Tooltip>
      <Tooltip title={t('rewarding.filterAmountMinHint')}>
        <InputNumber
          className="rewarding-filter-amount"
          prefix="¥"
          step={REWARDING_AMOUNT_STEP_YUAN}
          precision={2}
          min={REWARDING_AMOUNT_MIN_YUAN}
          max={REWARDING_AMOUNT_MAX_YUAN}
          value={amountMin}
          placeholder={t('rewarding.filterAmountMin')}
          onChange={(v: number | null) => setAmountMin(v)}
        />
      </Tooltip>
      <Tooltip title={t('rewarding.filterAmountMaxHint')}>
        <InputNumber
          className="rewarding-filter-amount"
          prefix="¥"
          step={REWARDING_AMOUNT_STEP_YUAN}
          precision={2}
          min={REWARDING_AMOUNT_MIN_YUAN}
          max={REWARDING_AMOUNT_MAX_YUAN}
          value={amountMax}
          placeholder={t('rewarding.filterAmountMax')}
          onChange={(v: number | null) => setAmountMax(v)}
        />
      </Tooltip>
      <Tooltip title={t('rewarding.searchHint')}>
        <Button
          type="primary"
          className="rewarding-filter-submit"
          icon={<SearchOutlined />}
          loading={resolving}
          onClick={submit}
        >
          {t('rewarding.search')}
        </Button>
      </Tooltip>
      <Button icon={<ReloadOutlined />} onClick={onRefresh}>
        {t('common.refresh')}
      </Button>
      <Tooltip title={t('rewarding.bulkImportHint')}>
        <Button icon={<ImportOutlined />} onClick={onBulkImport}>
          {t('rewarding.bulkImport')}
        </Button>
      </Tooltip>
      {children}
      <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
        {t('rewarding.createTitle')}
      </Button>
    </div>
  )
}

/** RewardingManageView 组件。
 * @returns 类型：Element
 */
export default function RewardingManageView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()

  const [rows, setRows] = useState<RewardingDto[]>([])
  const pageUid = useMemo(() => rows.map((r) => r.uid), [rows])
  const userNames = useUserNames(pageUid)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  // 已应用的筛选条件（点击「搜索」后才提交，避免输入过程中频繁触发请求）
  // studentUids 为 null 表示不按学生筛选；为空数组表示没有匹配学生（直接展示空列表）
  const [applied, setApplied] = useState<{
    studentUids: number[] | null
    project: string
    amountMin: number | null
    amountMax: number | null
  }>({ studentUids: null, project: '', amountMin: null, amountMax: null })
  /** 学号/姓名解析学生请求进行中 */
  const [resolving, setResolving] = useState(false)
  // 列表重载令牌：seq 变化触发重新加载，force=true 时绕过会话缓存（手动刷新）
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({
    seq: 0,
    force: false,
  })

  const [modal, setModal] = useState<ModalState | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  /** 批量导入弹窗开关 */
  const [bulkOpen, setBulkOpen] = useState(false)

  /** 统一错误提示：带 HTTP 状态码与中文原因（代码要求 9） */
  const reportError = useErrorFeedback()

  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>({})
  const filters = useMemo(() => ({
    ...createdDates,
    ...(applied.studentUids ? { uids: applied.studentUids.join(',') } : {}),
    ...(applied.project ? { project: applied.project } : {}),
    ...(applied.amountMin !== null ? { amount_min: Math.round(applied.amountMin * 100) } : {}),
    ...(applied.amountMax !== null ? { amount_max: Math.round(applied.amountMax * 100) } : {}),
  }), [applied, createdDates])
  const noMatches = applied.studentUids?.length === 0
  const requests = useRequestSequence()
  const load = useCallback(async () => {
    // 学号/姓名没有匹配到学生时直接展示空列表，不请求记录接口
    if (noMatches) {
      requests.invalidate()
      setRows([])
      setTotal(0)
      setLoading(false)
      setError(null)
      return
    }
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      const res = await queryRewardings(
        {
          page,
          page_size: REWARDING_PAGE_SIZE,
          ...filters,
        },
        reload.force,
      )
      if (!isCurrent()) return
      setRows(res.data)
      setTotal(res.total)
    } catch (err) {
      if (!isCurrent()) return
      // 401 由 http 拦截器统一处理登录态，此处不重复提示
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
        setError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [page, filters, noMatches, reload.seq, reload.force, t, requests])

  useEffect(() => {
    void load()
  }, [load])

  /** 点击「搜索」：把学号/姓名解析为学生用户 ID，再连同项目名称与金额区间回到第一页 */
  const searches = useRequestSequence()
  const applyFilters = useCallback(
    async (
      studentKeyword: string,
      projectKeyword: string,
      amountMin: number | null,
      amountMax: number | null,
    ) => {
      const isCurrent = searches.begin()
      const kw = studentKeyword.trim()
      let studentUids: number[] | null = null
      setResolving(!!kw)
      if (kw) {
        try {
          const students = await allPages(p => queryStudents({ ...p, keyword: kw }))(isCurrent)
          if (!isCurrent()) return
          studentUids = students.map(student => student.user_id)
        } catch (err) {
          if (isCurrent()) reportError(err)
          return
        } finally {
          if (isCurrent()) setResolving(false)
        }
      }
      setApplied({ studentUids, project: projectKeyword.trim(), amountMin, amountMax })
      setPage(1)
    },
    [reportError, searches],
  )

  /** 删除记录：成功后失效列表缓存并强制刷新列表（代码要求 13） */
  const doDelete = useCallback(
    async (id: number) => {
      setDeletingId(id)
      try {
        await deleteRewarding(id)
        message.success(t('rewarding.deleteSuccess'))
        setReload((r) => ({ seq: r.seq + 1, force: false }))
      } catch (err) {
        reportError(err)
      } finally {
        setDeletingId(null)
      }
    },
    [message, t, reportError],
  )

  const columns = useMemo<ColumnsType<RewardingDto>>(
    () => [
      {
        title: t('common.id'),
        dataIndex: 'id',
        key: 'id',
        width: 90,
      },
      {
        title: t('rewarding.colUid'),
        dataIndex: 'uid',
        key: 'uid',
        width: 130,
      },
      {
        title: t('rewarding.colName'),
        key: 'name',
        width: 120,
        render: (_,record) => {
          const name = userNames.get(record.uid)
          if (name === undefined) return <span className="cell-sub">...</span>
          return name ?? <span className="cell-sub">-</span>
        }
      },
      {
        title: t('rewarding.colProject'),
        dataIndex: 'project',
        key: 'project',
        render: (project: string) => project || <span className="cell-sub">—</span>,
      },
      {
        title: t('rewarding.colAmount'),
        dataIndex: 'amount_cents',
        key: 'amount_cents',
        width: 150,
        align: 'right',
        render: (cents: number) => formatCentsAsYuan(cents, locale),
      },
      {
        title: t('rewarding.colCreatedAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 190,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('rewarding.colActions'),
        key: 'action',
        width: 190,
        render: (_, record) => (
          <div className="approval-actions">
            <Tooltip title={t('rewarding.view')}>
              <Button
                type="link"
                size="small"
                icon={<EyeOutlined />}
                onClick={() => setModal({ mode: 'view', rewardingId: record.id })}
              >
                {t('rewarding.view')}
              </Button>
            </Tooltip>
            <Tooltip title={t('rewarding.edit')}>
              <Button
                type="link"
                size="small"
                onClick={() => setModal({ mode: 'edit', rewardingId: record.id })}
              >
                {t('rewarding.edit')}
              </Button>
            </Tooltip>
            <Popconfirm
              title={t('rewarding.deleteConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              okButtonProps={{ danger: true, loading: deletingId === record.id }}
              onConfirm={() => void doDelete(record.id)}
            >
              <Tooltip title={t('rewarding.delete')}>
                <Button
                  type="link"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  loading={deletingId === record.id}
                >
                  {t('rewarding.delete')}
                </Button>
              </Tooltip>
            </Popconfirm>
          </div>
        ),
      },
    ],
    [t, locale, deletingId, doDelete, userNames],
  )

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header rewarding-page-header">
          <h3 className="panel-card-title">{t('rewarding.title')}</h3>
          <RewardingFilterBar
            resolving={resolving}
            onRefresh={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
            onCreate={() => setModal({ mode: 'create' })}
            onBulkImport={() => setBulkOpen(true)}
            onApply={applyFilters}
          >
            <DataTransfer spec={rewards} fields={{ id: '记录 ID', ...rewards.fields, created_at: '创建时间' }}
              disabled={loading || resolving || !!error}
              rows={noMatches ? [] : allPages(p => queryRewardings({ ...filters, ...p }, true))} />
            <CreatedDateFilter value={createdDates} onChange={dates => { setPage(1); setCreatedDates(dates) }} />
          </RewardingFilterBar>
        </header>
        {/* 表格区域独立滚动（代码要求 23） */}
        <div className="panel-card-body data-page-body">
          <div className="data-scroll">
            {error ? (
              <ErrorState
                message={error}
                onRetry={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
              />
            ) : (
            <Table<RewardingDto>
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{ emptyText: t('common.noData') }}
              onRow={(record: RewardingDto) => ({
                onDoubleClick: (e: React.MouseEvent) => {
                  if (isEntryActionTarget(e.target)) return
                  // 点击按钮/气泡确认框时不触发行点击
                  const target = e.target as HTMLElement
                  if (target.closest('button') || target.closest('.ant-popover')) return
                  setModal({ mode: 'view', rewardingId: record.id })
                },
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: REWARDING_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, REWARDING_PAGE_SIZE),
                onChange: (p: number) => setPage(p),
              }}
              />
            )}
          </div>
        </div>
      </section>

      <RewardingFormModal
        open={modal !== null}
        mode={modal?.mode ?? 'create'}
        rewardingId={modal?.rewardingId}
        onCancel={() => setModal(null)}
        onEdit={() =>
          setModal((m) =>
            m && m.rewardingId !== undefined
              ? { mode: 'edit', rewardingId: m.rewardingId }
              : m,
          )
        }
        onSaved={() => {
          // 由详情进入编辑并保存后，停留在弹窗内回显最新详情；新增则关闭
          setModal((m) =>
            m && m.mode === 'edit' && m.rewardingId !== undefined
              ? { mode: 'view', rewardingId: m.rewardingId }
              : null,
          )
          setReload((r) => ({ seq: r.seq + 1, force: false }))
        }}
      />

      <RewardingBulkImportModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onImported={() => {
          // 批量创建已逐条失效列表缓存，这里强制刷新确保看到最新数据
          setReload((r) => ({ seq: r.seq + 1, force: true }))
          setBulkOpen(false)
        }}
      />
    </div>
  )
}
