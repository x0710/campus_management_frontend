/**
 * 领导端：课程管理（分页查询 + 新增 + 查看详情 + 编辑 + 删除）。
 * 接口：
 * - GET    /api/courses?page&page_size&keyword&course_type  分页查询（权限 course.select）
 * - POST   /api/courses                                     创建（权限 course.create）
 * - GET    /api/courses/{id}                                详情（权限 course.select）
 * - PATCH  /api/courses/{id}                                更新（权限 course.update）
 * - DELETE /api/courses/{id}                                删除（权限 course.delete）
 * 列表查询走会话缓存，手动刷新与增删改后使用 force 强制刷新（代码要求 5、13）。
 * 交互：工具栏可按课程类型筛选；双击表格任意一行或「详情」按钮查看课程详情，
 * 详情弹窗内可切换到编辑模式，编辑保存后弹窗回到详情态并刷新列表（代码要求 13）。
 * 表单弹窗为可复用组件 CourseFormModal（新增/编辑/详情三模式共用）。
 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { courses } from '../../utils/transfer/academic'
import { withDetails } from '../../utils/transfer/exportRows'
import { getCourse } from '../../api/courses'
import { useRequestSequence } from '../../composables/useRequestSequence'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { DeleteOutlined, EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Input, Popconfirm, Select, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteCourse, queryCourses } from '../../api/courses'
import type { CourseInfo, CourseType } from '../../api/types/courses'
import { extractErrorReason } from '../../api/common'
import CourseFormModal, { type CourseFormMode } from '../../components/CourseFormModal'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { COURSE_PAGE_SIZE, COURSE_TYPE_COLOR, COURSE_TYPE_OPTIONS } from '../../config/course'
import { useT } from '../../i18n'
import { fetchAllPages, formatPaginationTotal } from '../../utils/pagination'

/** 弹窗状态：关闭 / 新增 / 编辑 / 查看详情（后两者携带课程 ID） */
interface ModalState {
  mode: CourseFormMode
  courseId?: number
}

/** CourseManageView 组件。
 * @returns 类型：Element
 */
export default function CourseManageView() {
  const t = useT()
  const { message } = AntdApp.useApp()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>({})
  const [allRows, setAllRows] = useState<CourseInfo[]>([])
  const [keyword, setKeyword] = useState('')
  // 课程类型支持多选（代码要求 18）：后端 course_type 仅接受单值，取回全部后在本地筛选
  const [typeFilters, setTypeFilters] = useState<CourseType[]>([])
  // 列表重载令牌：seq 变化触发重新加载，force=true 时绕过会话缓存（手动刷新）
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({
    seq: 0,
    force: false,
  })

  const [modal, setModal] = useState<ModalState | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  /** 统一错误提示：带 HTTP 状态码与中文原因（代码要求 9） */
  const reportError = useErrorFeedback()

  const requests = useRequestSequence()
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      // 类型多选无法用后端单值参数表达：先按关键词/日期取回全部，再在本地按类型筛选
      const all = await fetchAllPages<CourseInfo>(
        (nextPage) =>
          queryCourses(
            {
              page: nextPage,
              ...createdDates,
              page_size: COURSE_PAGE_SIZE,
              ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
            },
            reload.force,
          ),
        COURSE_PAGE_SIZE,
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
  }, [keyword, reload.seq, reload.force, t, createdDates, requests])

  /** 多选类型筛选后的全部结果 */
  const filteredRows = useMemo(
    () => (typeFilters.length === 0 ? allRows : allRows.filter((row) => typeFilters.includes(row.course_type))),
    [allRows, typeFilters],
  )
  /** 当前页数据与总数（本地分页，代码要求 12） */
  const rows = useMemo(
    () => filteredRows.slice((page - 1) * COURSE_PAGE_SIZE, page * COURSE_PAGE_SIZE),
    [filteredRows, page],
  )
  const total = filteredRows.length

  useEffect(() => {
    void load()
  }, [load])

  /** 删除课程：成功后失效课程缓存并强制刷新列表（代码要求 13） */
  const doDelete = useCallback(
    async (id: number) => {
      setDeletingId(id)
      try {
        await deleteCourse(id)
        message.success(t('course.deleteSuccess'))
        setReload((r) => ({ seq: r.seq + 1, force: false }))
      } catch (err) {
        reportError(err)
      } finally {
        setDeletingId(null)
      }
    },
    [message, t, reportError],
  )

  const columns = useMemo<ColumnsType<CourseInfo>>(
    () => [
      {
        title: t('course.colCode'),
        dataIndex: 'course_code',
        key: 'course_code',
        width: 140,
        render: (code: string | null) => code || <span className="cell-sub">—</span>,
      },
      {
        title: t('course.colName'),
        dataIndex: 'course_name',
        key: 'course_name',
      },
      {
        title: t('course.colType'),
        dataIndex: 'course_type',
        key: 'course_type',
        width: 110,
        render: (type: CourseType) => (
          <Tooltip title={t(`course.type_${type}`)}>
            <Tag color={COURSE_TYPE_COLOR[type]}>{t(`course.type_${type}`)}</Tag>
          </Tooltip>
        ),
      },
      {
        title: t('course.colCredit'),
        dataIndex: 'credit',
        key: 'credit',
        width: 100,
      },
      {
        title: t('course.colActions'),
        key: 'action',
        width: 190,
        render: (_, record) => (
          <div className="approval-actions">
            <Tooltip title={t('course.view')}>
              <Button
                type="link"
                size="small"
                icon={<EyeOutlined />}
                onClick={() => setModal({ mode: 'view', courseId: record.id })}
              >
                {t('course.view')}
              </Button>
            </Tooltip>
            <Popconfirm
              title={t('course.deleteConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              okButtonProps={{ danger: true, loading: deletingId === record.id }}
              onConfirm={() => void doDelete(record.id)}
            >
              <Tooltip title={t('course.delete')}>
                <Button
                  type="link"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  loading={deletingId === record.id}
                >
                  {t('course.delete')}
                </Button>
              </Tooltip>
            </Popconfirm>
          </div>
        ),
      },
    ],
    [t, deletingId, doDelete],
  )

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('course.title')}</h3>
          <div className="approval-toolbar">
            <DataTransfer spec={courses} fields={{ id: '课程 ID', ...courses.fields }}
              rows={withDetails(filteredRows, row => getCourse(row.id))} disabled={loading || !!error}
              onImported={() => setReload(r => ({ seq: r.seq + 1, force: true }))} />
            <CreatedDateFilter value={createdDates} onChange={(next) => { setPage(1); setCreatedDates(next) }} />
            <Input.Search
              allowClear
              className="admin-search"
              placeholder={t('course.searchPlaceholder')}
              onSearch={(v: string) => {
                setPage(1)
                setKeyword(v)
              }}
            />
            <Select
              mode="multiple"
              maxTagCount="responsive"
              value={typeFilters}
              style={{ minWidth: 160 }}
              placeholder={t('course.filterAll')}
              options={COURSE_TYPE_OPTIONS.map((type) => ({
                value: type,
                label: t(`course.type_${type}`),
              }))}
              onChange={(values: CourseType[]) => {
                setPage(1)
                setTypeFilters(values)
              }}
            />
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
            >
              {t('common.refresh')}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModal({ mode: 'create' })}
            >
              {t('course.createTitle')}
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
            <Table<CourseInfo>
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{ emptyText: t('common.noData') }}
              onRow={(record: CourseInfo) => ({
                onDoubleClick: (e: React.MouseEvent) => {
                  if (isEntryActionTarget(e.target)) return
                  // 点击按钮/气泡确认框时不触发行点击
                  const target = e.target as HTMLElement
                  if (target.closest('button') || target.closest('.ant-popover')) return
                  setModal({ mode: 'view', courseId: record.id })
                },
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: COURSE_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, COURSE_PAGE_SIZE),
                onChange: (p: number) => setPage(p),
              }}
            />
          )}
        </div>
      </section>

      <CourseFormModal
        open={modal !== null}
        mode={modal?.mode ?? 'create'}
        courseId={modal?.courseId}
        onCancel={() => setModal(null)}
        onEdit={() =>
          setModal((m) =>
            m && m.courseId !== undefined ? { mode: 'edit', courseId: m.courseId } : m,
          )
        }
        onSaved={() => {
          // 由详情进入编辑并保存后，停留在弹窗内回显最新详情；新增则关闭
          setModal((m) =>
            m && m.mode === 'edit' && m.courseId !== undefined
              ? { mode: 'view', courseId: m.courseId }
              : null,
          )
          setReload((r) => ({ seq: r.seq + 1, force: false }))
        }}
      />
    </div>
  )
}