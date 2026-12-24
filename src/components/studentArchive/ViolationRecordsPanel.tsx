/**
 * 全校学生处分记录查询列表（可复用）。
 *
 * 用途：资料端「学生处分」独立管理页在未选择学生时直接展示全校处分记录，
 * 提供关键词、处分类别、严重程度、发生时间范围筛选与手动刷新，
 * 满足「接口支持查询就展示对应数据」的要求（对应 GET /api/violations）。
 * 接口限制：后端 severity / category 仅支持单值筛选，无法承载多选（代码要求 18），
 * 因此一次性分页拉取（每页 100 条，上限 100 页）后在前端完成多选筛选与分页。
 * 双击任意一行按 ID 拉取详情（代码要求 14），附件按文件 ID 展示/下载（代码要求 35）。
 */
import { ReloadOutlined } from '@ant-design/icons'
import {
  Button,
  DatePicker,
  Descriptions,
  Input,
  Modal,
  Select,
  Spin,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { Dayjs } from 'dayjs'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { extractErrorReason } from '../../api/common'
import { getViolation, queryViolations } from '../../api/violations'
import type { ViolationDto, ViolationSeverity } from '../../api/types/violations'
import {
  VIOLATION_FETCH_SIZE,
  VIOLATION_SEVERITY_COLOR,
  VIOLATION_SEVERITY_ORDER,
  getViolationSeverityLabel,
} from '../../config/violation'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { useRequestSequence } from '../../composables/useRequestSequence'
import { useUserNames } from '../../composables/useUserNames'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { fetchAllPages, formatPaginationTotal } from '../../utils/pagination'
import ErrorState from '../ErrorState'
import FileAttachment from '../FileAttachment'

/**
 * 全校处分记录面板：筛选 + 分页表格 + 详情弹窗。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function ViolationRecordsPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const reportErrorText = (err: unknown) => extractErrorReason(err, t)

  const [rows, setRows] = useState<ViolationDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(STUDENT_RECORDS_PAGE_SIZE_OPTIONS[2])
  const [keyword, setKeyword] = useState('')
  const [severityFilter, setSeverityFilter] = useState<ViolationSeverity[]>([])
  const [categoryFilter, setCategoryFilter] = useState<string[]>([])
  const [occurredRange, setOccurredRange] = useState<[Dayjs, Dayjs] | null>(null)
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({ seq: 0, force: false })

  // 详情弹窗
  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState<ViolationDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const requests = useRequestSequence()
  const names = useUserNames(
    useMemo(() => rows.map((row) => row.student_id), [rows]),
  )

  /** 加载全校处分记录：分页拉取全部数据后在前端筛选（force=true 绕过会话缓存） */
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      const all = await fetchAllPages(
        (next) =>
          queryViolations(
            {
              page: next,
              page_size: VIOLATION_FETCH_SIZE,
            },
            reload.force,
          ),
        VIOLATION_FETCH_SIZE,
        100,
        isCurrent,
      )
      if (isCurrent()) setRows(all)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      if (isCurrent()) setError(reportErrorText(err))
    } finally {
      if (isCurrent()) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload.seq, reload.force, t, requests])

  useEffect(() => {
    void load()
  }, [load])

  /** 处分类别多选选项：来自当前数据中实际出现的类别（不硬编码，代码要求 8） */
  const categoryOptions = useMemo(() => {
    const values = [...new Set(rows.map((row) => row.category).filter(Boolean))].sort()
    return values.map((value) => ({
      value,
      label: value || t('studentViolation.uncategorized'),
    }))
  }, [rows, t])

  /** 严重程度多选选项 */
  const severityOptions = useMemo(
    () =>
      VIOLATION_SEVERITY_ORDER.map((value) => ({
        value,
        label: getViolationSeverityLabel(value, t),
      })),
    [t],
  )

  /** 前端筛选：关键词 + 严重程度多选 + 类别多选 + 发生时间范围（代码要求 18） */
  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const from = occurredRange?.[0].startOf('day').valueOf()
    const to = occurredRange?.[1].endOf('day').valueOf()
    return rows.filter((row) => {
      if (
        kw &&
        !row.title.toLowerCase().includes(kw) &&
        !(row.description ?? '').toLowerCase().includes(kw) &&
        !row.category.toLowerCase().includes(kw)
      ) {
        return false
      }
      if (severityFilter.length > 0 && !severityFilter.includes(row.severity)) return false
      if (categoryFilter.length > 0 && !categoryFilter.includes(row.category)) return false
      if (from !== undefined && to !== undefined) {
        const occurred = new Date(row.occurred_at).valueOf()
        if (!Number.isFinite(occurred) || occurred < from || occurred > to) return false
      }
      return true
    })
  }, [rows, keyword, severityFilter, categoryFilter, occurredRange])

  /** 当前页数据（每页最多 100 行，代码要求 12） */
  const paged = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize],
  )

  /** 双击行拉取单条违规详情 */
  const openDetail = useCallback(
    async (id: number) => {
      setDetailOpen(true)
      setDetail(null)
      setDetailLoading(true)
      try {
        setDetail(await getViolation(id, true))
      } catch (err) {
        if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
          setError(reportErrorText(err))
          setDetailOpen(false)
        }
      } finally {
        setDetailLoading(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  )

  const columns = useMemo<ColumnsType<ViolationDto>>(
    () => [
      {
        title: t('studentRecords.name'),
        dataIndex: 'student_id',
        key: 'student_id',
        width: 130,
        render: (uid: number) => names.get(uid) ?? uid,
      },
      {
        title: t('studentRecords.userId'),
        dataIndex: 'student_id',
        key: 'student_uid',
        width: 120,
      },
      {
        title: t('studentRecords.category'),
        dataIndex: 'category',
        key: 'category',
        width: 130,
        render: (value: string) => value || t('studentViolation.uncategorized'),
      },
      {
        title: t('studentRecords.recordTitle'),
        dataIndex: 'title',
        key: 'title',
        ellipsis: true,
        render: (value: string) => <span title={value}>{value}</span>,
      },
      {
        title: t('studentRecords.severity'),
        dataIndex: 'severity',
        key: 'severity',
        width: 120,
        render: (value: ViolationSeverity) => (
          <Tag color={VIOLATION_SEVERITY_COLOR[value] ?? 'default'}>
            {getViolationSeverityLabel(value, t)}
          </Tag>
        ),
      },
      {
        title: t('studentRecords.occurredAt'),
        dataIndex: 'occurred_at',
        key: 'occurred_at',
        width: 180,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('studentRecords.location'),
        dataIndex: 'location',
        key: 'location',
        width: 160,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentRecords.attachment'),
        dataIndex: 'attachment',
        key: 'attachment',
        width: 110,
        render: (fileId: number | null) =>
          fileId === null ? t('studentRecords.noAttachment') : t('studentRecords.hasAttachment'),
      },
    ],
    [t, names, locale],
  )

  return (
    <>
      <div className="approval-toolbar student-records-toolbar">
        <Input.Search
          allowClear
          enterButton={t('common.search')}
          placeholder={t('studentViolation.searchPlaceholder')}
          maxLength={100}
          onSearch={(value: string) => {
            setPage(1)
            setKeyword(value.trim())
          }}
          style={{ width: 260 }}
        />
        <Tooltip title={t('studentViolation.filterSeverityHint')}>
          <Select<ViolationSeverity[]>
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            style={{ width: 190 }}
            value={severityFilter}
            placeholder={t('studentViolation.filterSeverityPlaceholder')}
            options={severityOptions}
            onChange={(value: ViolationSeverity[]) => {
              setPage(1)
              setSeverityFilter(value)
            }}
          />
        </Tooltip>
        <Tooltip title={t('studentViolation.filterCategoryHint')}>
          <Select<string[]>
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            style={{ width: 190 }}
            value={categoryFilter}
            placeholder={t('studentViolation.filterCategoryPlaceholder')}
            options={categoryOptions}
            onChange={(value: string[]) => {
              setPage(1)
              setCategoryFilter(value)
            }}
          />
        </Tooltip>
        <Tooltip title={t('studentArchiveManage.occurredRangeHint')}>
          <DatePicker.RangePicker
            value={occurredRange}
            placeholder={[
              t('studentArchiveManage.occurredRangeStart'),
              t('studentArchiveManage.occurredRangeEnd'),
            ]}
            onChange={(value) => {
              setPage(1)
              setOccurredRange(value as [Dayjs, Dayjs] | null)
            }}
          />
        </Tooltip>
        <Tooltip title={t('studentViolation.refreshHint')}>
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => setReload((state) => ({ seq: state.seq + 1, force: true }))}
          >
            {t('common.refresh')}
          </Button>
        </Tooltip>
      </div>
      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReload((state) => ({ seq: state.seq + 1, force: true }))}
        />
      ) : (
        <Table<ViolationDto>
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={paged}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 1100 }}
          onRow={(record) => ({
            onDoubleClick: (event) => {
              if (isEntryActionTarget(event.target)) return
              void openDetail(record.id)
            },
            title: t('studentViolation.rowClickHint'),
            style: { cursor: 'pointer' },
          })}
          pagination={{
            current: page,
            pageSize,
            total: filtered.length,
            showSizeChanger: true,
            pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
            showQuickJumper: true,
            showTotal: (total: number) => formatPaginationTotal(t, total, pageSize),
            onChange: (nextPage: number, nextPageSize: number) => {
              if (nextPageSize !== pageSize) {
                setPageSize(nextPageSize)
                setPage(1)
              } else {
                setPage(nextPage)
              }
            },
          }}
        />
      )}

      <Modal
        open={detailOpen}
        title={t('studentViolation.detailTitle')}
        width={640}
        footer={<Button onClick={() => setDetailOpen(false)}>{t('common.close')}</Button>}
        onCancel={() => setDetailOpen(false)}
        destroyOnHidden
      >
        <Spin spinning={detailLoading}>
          <Descriptions
            bordered
            column={1}
            size="small"
            items={[
              { key: 'id', label: t('common.id'), children: detail?.id ?? '—' },
              {
                key: 'student',
                label: t('studentRecords.name'),
                children: detail ? names.get(detail.student_id) ?? detail.student_id : '—',
              },
              {
                key: 'student_uid',
                label: t('studentRecords.userId'),
                children: detail?.student_id ?? '—',
              },
              {
                key: 'category',
                label: t('studentRecords.category'),
                children: detail?.category || '—',
              },
              {
                key: 'title',
                label: t('studentRecords.recordTitle'),
                children: detail?.title || '—',
              },
              {
                key: 'severity',
                label: t('studentRecords.severity'),
                children: detail ? (
                  <Tag color={VIOLATION_SEVERITY_COLOR[detail.severity] ?? 'default'}>
                    {getViolationSeverityLabel(detail.severity, t)}
                  </Tag>
                ) : (
                  '—'
                ),
              },
              {
                key: 'occurred_at',
                label: t('studentRecords.occurredAt'),
                children: detail ? formatDateTime(detail.occurred_at, locale) : '—',
              },
              {
                key: 'location',
                label: t('studentRecords.location'),
                children: detail?.location || '—',
              },
              {
                key: 'description',
                label: t('studentRecords.description'),
                children: detail?.description || '—',
              },
              {
                key: 'recorder',
                label: t('studentRecords.recorderId'),
                children: detail?.recorder_id ?? '—',
              },
              {
                key: 'attachment',
                label: t('studentRecords.attachment'),
                children: <FileAttachment fileId={detail?.attachment ?? null} />,
              },
              {
                key: 'created_at',
                label: t('studentRecords.createdAt'),
                children: detail ? formatDateTime(detail.created_at, locale) : '—',
              },
            ]}
          />
        </Spin>
      </Modal>
    </>
  )
}
