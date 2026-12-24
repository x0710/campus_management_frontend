/**
 * 老师端：教学班管理（教学班 / 授课课表 / 课程作业 三个标签页）。
 * 职责：
 * - 教学班：queryCourseOfferings 按学期、关键词、余量筛选，前端分页展示（接口返回完整数组）；
 *   行点击查看全部上课时段；新建草稿、编辑草稿（仅草稿可整体替换）、发布/关闭选课、
 *   调整容量、查看时段冲突、查看学生名单；写操作成功后强制刷新列表（详情由列表派生，随之刷新）。
 * - 授课课表：见 TeachingTimetablePanel（queryTeachingTimetable + ICS 导出）。
 * - 课程作业：见 OfferingAssignmentPanel（作业发布/延期/提交名单/批阅）。
 * 约束：页面固定布局（表头与筛选固定、表格区域滚动）；错误提示含 HTTP 状态码；
 *      行内按钮不触发行点击；所有文案走 useT() 的 teachingOffering.* 命名空间。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { offerings } from '../../utils/transfer/academic'
import { EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Descriptions,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Table,
  Tabs,
  Tag,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import {
  changeCourseOfferingStatus,
  queryCourseOfferingConflicts,
  queryCourseOfferingRoster,
  queryCourseOfferings,
  setCourseOfferingCapacity,
} from '../../api/courseOfferings'
import type {
  CourseOfferingDetail,
  CourseOfferingQuery,
  CourseOfferingStatusAction,
  OfferingSession,
} from '../../api/types/courseOfferings'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useRequestSequence } from '../../composables/useRequestSequence'
import {
  OFFERING_STATUS_COLOR,
  OFFERING_STATUS_I18N_KEY,
  TEACHING_CAPACITY_MAX,
  TEACHING_CAPACITY_MIN,
  TEACHING_OFFERING_PAGE_SIZE,
  formatMinuteRange,
  formatTeachingTimestamp,
  isDraftOffering,
  normalizeOfferingStatus,
} from '../../config/teachingOfferings'
import { useT } from '../../i18n'
import { formatPaginationTotal } from '../../utils/pagination'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import OfferingAssignmentPanel from './OfferingAssignmentPanel'
import TeachingOfferingFormModal, {
  type TeachingOfferingFormMode,
} from './TeachingOfferingFormModal'
import TeachingTimetablePanel from './TeachingTimetablePanel'
import './TeachingOfferingView.css'

/** 教学班表单弹窗状态：关闭 / 新建 / 编辑（编辑携带详情） */
interface OfferingFormState {
  mode: TeachingOfferingFormMode
  offering?: CourseOfferingDetail
}

/** 未知结构列表弹窗：时段冲突 / 学生名单（后端 data 为 unknown） */
type UnknownListMode = 'conflicts' | 'roster'

interface UnknownListState {
  mode: UnknownListMode
  offering: CourseOfferingDetail
}

/** 余量筛选项 */
type AvailabilityFilter = 'all' | 'available'

/**
 * 把 unknown 安全序列化为可读 JSON（循环引用等异常回退为 String）。
 * @param value 类型：unknown；默认值：无；是否必填：必填
 * @returns 类型：string
 */
function toJsonText(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

/**
 * 教学班管理页面。
 * @returns 类型：Element
 */
export default function TeachingOfferingView() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()

  // 列表筛选条件：semester 稍作防抖，keyword 由搜索框提交，only_available 为开关式下拉
  const [semesterInput, setSemesterInput] = useState('')
  const [semester, setSemester] = useState('')
  const [keyword, setKeyword] = useState('')
  const [availability, setAvailability] = useState<AvailabilityFilter>('all')
  const [page, setPage] = useState(1)

  // 列表数据（queryCourseOfferings 返回完整数组，分页在前端完成）
  const [rows, setRows] = useState<CourseOfferingDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  const forceRef = useRef(false)
  const listRequests = useRequestSequence()

  // 新建 / 编辑弹窗
  const [formState, setFormState] = useState<OfferingFormState | null>(null)
  const [currentUid, setCurrentUid] = useState<number | null>(null)

  // 详情弹窗：优先取刷新后的列表行，列表行不在当前页时回退到打开时的快照
  const [detailId, setDetailId] = useState<number | null>(null)
  const [detailSnapshot, setDetailSnapshot] = useState<CourseOfferingDetail | null>(null)

  // 容量调整弹窗
  const [capacityTarget, setCapacityTarget] = useState<CourseOfferingDetail | null>(null)
  const [capacityValue, setCapacityValue] = useState<number>(TEACHING_CAPACITY_MIN)
  const [capacitySaving, setCapacitySaving] = useState(false)

  // 状态变更中的行 ID（按钮 loading）
  const [actingId, setActingId] = useState<number | null>(null)

  // 冲突 / 名单弹窗（分页，data 为 unknown）
  const [unknownState, setUnknownState] = useState<UnknownListState | null>(null)
  const [unknownPage, setUnknownPage] = useState(1)
  const [unknownRows, setUnknownRows] = useState<unknown[]>([])
  const [unknownTotal, setUnknownTotal] = useState(0)
  const [unknownLoading, setUnknownLoading] = useState(false)
  const [unknownError, setUnknownError] = useState<string | null>(null)
  const [unknownReload, setUnknownReload] = useState(0)
  const unknownForceRef = useRef(false)
  const unknownRequests = useRequestSequence()

  // 当前登录用户：新建草稿时作为 teacher_id 默认值（仍可手工修改）
  useEffect(() => {
    let cancelled = false
    void getCurrentUser()
      .then((me) => {
        if (!cancelled) setCurrentUid(me.uid)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // 学期输入防抖 300ms，避免每敲一个字符就发一次请求
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSemester(semesterInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [semesterInput])

  const listQuery = useMemo<CourseOfferingQuery>(
    () => ({
      ...(semester ? { semester } : {}),
      ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
      ...(availability === 'available' ? { only_available: true } : {}),
    }),
    [semester, keyword, availability],
  )

  // 加载教学班列表：手动刷新与写操作后传 force=true 绕过会话缓存
  useEffect(() => {
    const isCurrent = listRequests.begin()
    const force = forceRef.current
    forceRef.current = false
    setLoading(true)
    setError(null)
    void queryCourseOfferings(listQuery, force)
      .then((list) => {
        if (!isCurrent()) return
        setRows(list)
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return
        // 401 由 http 拦截器统一处理登录态，此处不重复提示
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (isCurrent()) setLoading(false)
      })
  }, [listQuery, reloadSeq, t, listRequests])

  // 筛选/刷新后总页数可能变小：当前页超出范围时回到最后一页
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(rows.length / TEACHING_OFFERING_PAGE_SIZE))
    if (page > maxPage) setPage(maxPage)
  }, [rows.length, page])

  /** 强制刷新列表（写操作成功后调用；详情由 rows 派生，会一并刷新） */
  const refreshList = useCallback(() => {
    forceRef.current = true
    setReloadSeq((seq) => seq + 1)
  }, [])

  /** 加载冲突 / 名单（data 为 unknown，按分页展示通用 JSON 行） */
  useEffect(() => {
    if (!unknownState) {
      setUnknownRows([])
      setUnknownTotal(0)
      setUnknownError(null)
      setUnknownLoading(false)
      return
    }
    const isCurrent = unknownRequests.begin()
    const force = unknownForceRef.current
    unknownForceRef.current = false
    const loader =
      unknownState.mode === 'conflicts'
        ? queryCourseOfferingConflicts
        : queryCourseOfferingRoster
    setUnknownLoading(true)
    setUnknownError(null)
    void loader(
      unknownState.offering.id,
      { page: unknownPage, page_size: TEACHING_OFFERING_PAGE_SIZE },
      force,
    )
      .then((res) => {
        if (!isCurrent()) return
        setUnknownRows(res.data)
        setUnknownTotal(res.total)
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setUnknownError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (isCurrent()) setUnknownLoading(false)
      })
  }, [unknownState, unknownPage, unknownReload, t, unknownRequests])

  /** 打开冲突 / 名单弹窗并回到第一页 */
  const openUnknown = useCallback((mode: UnknownListMode, offering: CourseOfferingDetail) => {
    setUnknownPage(1)
    setUnknownState({ mode, offering })
  }, [])

  /** 发布 / 关闭选课：成功后强制刷新列表（详情随列表更新） */
  const changeStatus = useCallback(
    async (record: CourseOfferingDetail, action: CourseOfferingStatusAction) => {
      setActingId(record.id)
      try {
        await changeCourseOfferingStatus(record.id, { action })
        message.success(
          action === 'publish'
            ? t('teachingOffering.publishSuccess')
            : t('teachingOffering.closeSuccess'),
        )
        refreshList()
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        reportError(err)
      } finally {
        setActingId(null)
      }
    },
    [message, t, refreshList, reportError],
  )

  /** 打开容量调整弹窗：以当前容量为初始值 */
  const openCapacity = useCallback((record: CourseOfferingDetail) => {
    setCapacityTarget(record)
    setCapacityValue(record.capacity)
  }, [])

  /** 提交容量调整：不得低于已选人数，成功后刷新列表 */
  const submitCapacity = useCallback(async () => {
    if (!capacityTarget) return
    if (capacityValue < capacityTarget.enrolled_count) {
      message.error(t('teachingOffering.capacityBelowEnrolled'))
      return
    }
    setCapacitySaving(true)
    try {
      await setCourseOfferingCapacity(capacityTarget.id, { capacity: capacityValue })
      message.success(t('teachingOffering.capacityUpdated'))
      setCapacityTarget(null)
      refreshList()
    } catch (err) {
      reportError(err)
    } finally {
      setCapacitySaving(false)
    }
  }, [capacityTarget, capacityValue, message, t, refreshList, reportError])

  const columns = useMemo<ColumnsType<CourseOfferingDetail>>(
    () => [
      {
        title: t('teachingOffering.colId'),
        dataIndex: 'id',
        key: 'id',
        width: 72,
      },
      {
        title: t('teachingOffering.colCourse'),
        key: 'course',
        render: (_, record) => (
          <div>
            <div>{record.course_name}</div>
            <span className="cell-sub">{record.course_code || '—'}</span>
          </div>
        ),
      },
      {
        title: t('teachingOffering.colTeacher'),
        key: 'teacher',
        width: 130,
        render: (_, record) => (
          <div>
            <div>{record.teacher_name || '—'}</div>
            <span className="cell-sub">#{record.teacher_id}</span>
          </div>
        ),
      },
      {
        title: t('teachingOffering.colSemester'),
        dataIndex: 'semester',
        key: 'semester',
        width: 140,
      },
      {
        title: t('teachingOffering.colCapacity'),
        key: 'capacity',
        width: 110,
        align: 'center',
        render: (_, record) => (
          <span>
            {record.enrolled_count} / {record.capacity}
          </span>
        ),
      },
      {
        title: t('teachingOffering.colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 96,
        render: (value: string) => {
          const statusKey = normalizeOfferingStatus(value)
          return (
            <Tag color={statusKey ? OFFERING_STATUS_COLOR[statusKey] : 'default'}>
              {statusKey ? t(OFFERING_STATUS_I18N_KEY[statusKey]) : value}
            </Tag>
          )
        },
      },
      {
        title: t('teachingOffering.colSelectionWindow'),
        key: 'selection',
        width: 210,
        render: (_, record) => (
          <div className="teaching-offering-window">
            <div>{formatTeachingTimestamp(record.selection_start_at)}</div>
            <div>{formatTeachingTimestamp(record.selection_end_at)}</div>
          </div>
        ),
      },
      {
        title: t('teachingOffering.colActions'),
        key: 'actions',
        width: 380,
        render: (_, record) => {
          const statusKey = normalizeOfferingStatus(record.status)
          return (
            <div className="teaching-offering-actions">
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                disabled={!isDraftOffering(record.status)}
                title={
                  isDraftOffering(record.status)
                    ? t('teachingOffering.edit')
                    : t('teachingOffering.editDraftOnly')
                }
                onClick={() => setFormState({ mode: 'edit', offering: record })}
              >
                {t('teachingOffering.edit')}
              </Button>
              {statusKey === 'draft' && (
                <Popconfirm
                  title={t('teachingOffering.publishConfirm')}
                  okText={t('common.confirm')}
                  cancelText={t('common.cancel')}
                  okButtonProps={{ loading: actingId === record.id }}
                  onConfirm={() => void changeStatus(record, 'publish')}
                >
                  <Button type="link" size="small">
                    {t('teachingOffering.publish')}
                  </Button>
                </Popconfirm>
              )}
              {statusKey === 'published' && (
                <Popconfirm
                  title={t('teachingOffering.closeConfirm')}
                  okText={t('common.confirm')}
                  cancelText={t('common.cancel')}
                  okButtonProps={{ loading: actingId === record.id }}
                  onConfirm={() => void changeStatus(record, 'close')}
                >
                  <Button type="link" size="small" danger>
                    {t('teachingOffering.close')}
                  </Button>
                </Popconfirm>
              )}
              <Button type="link" size="small" onClick={() => openCapacity(record)}>
                {t('teachingOffering.capacityAction')}
              </Button>
              <Button
                type="link"
                size="small"
                onClick={() => openUnknown('conflicts', record)}
              >
                {t('teachingOffering.conflicts')}
              </Button>
              <Button
                type="link"
                size="small"
                onClick={() => openUnknown('roster', record)}
              >
                {t('teachingOffering.roster')}
              </Button>
            </div>
          )
        },
      },
    ],
    [t, actingId, changeStatus, openCapacity, openUnknown],
  )

  const sessionColumns = useMemo<ColumnsType<OfferingSession>>(
    () => [
      {
        title: t('teachingOffering.colWeekday'),
        dataIndex: 'weekday',
        key: 'weekday',
        width: 100,
        render: (value: number) => (
          <Tag color="blue">{t(`teachingOffering.weekday_${value}`)}</Tag>
        ),
      },
      {
        title: t('teachingOffering.colWeeks'),
        key: 'weeks',
        width: 140,
        render: (_, record) =>
          t('teachingOffering.weeksRange', {
            start: record.start_week,
            end: record.end_week,
          }),
      },
      {
        title: t('teachingOffering.colPeriod'),
        key: 'period',
        width: 160,
        render: (_, record) => formatMinuteRange(record.start_minute, record.end_minute),
      },
      {
        title: t('teachingOffering.colLocation'),
        dataIndex: 'location',
        key: 'location',
        render: (value: string) => value || '—',
      },
    ],
    [t],
  )

  const unknownColumns = useMemo<ColumnsType<unknown>>(
    () => [
      {
        title: t('teachingOffering.unknownColIndex'),
        key: 'index',
        width: 72,
        render: (_, __, index) => index + 1,
      },
      {
        title: t('teachingOffering.unknownColContent'),
        key: 'content',
        render: (_, record) => (
          <pre className="teaching-offering-json">{toJsonText(record)}</pre>
        ),
      },
    ],
    [t],
  )

  const visibleRows = useMemo(
    () =>
      rows.slice(
        (page - 1) * TEACHING_OFFERING_PAGE_SIZE,
        page * TEACHING_OFFERING_PAGE_SIZE,
      ),
    [rows, page],
  )

  // 详情优先取刷新后的列表行；列表刷新后详情字段自动更新，保证写后列表与详情一致
  const detail = useMemo(
    () =>
      rows.find((row) => row.id === detailId) ??
      (detailSnapshot?.id === detailId ? detailSnapshot : null),
    [rows, detailId, detailSnapshot],
  )

  /**
   * 表格行点击查看详情（全部上课时段）；按钮、下拉、气泡确认框等交互控件不触发行点击。
   */
  const openDetail = useCallback((record: CourseOfferingDetail) => {
    setDetailSnapshot(record)
    setDetailId(record.id)
  }, [])

  const offeringTab = (
    <div className="teaching-offering-tabpane">
      <div className="approval-toolbar page-fixed-toolbar teaching-offering-toolbar">
        <Input
          className="teaching-offering-semester-input"
          value={semesterInput}
          maxLength={32}
          placeholder={t('teachingOffering.semesterPlaceholder')}
          onChange={(event) => setSemesterInput(event.target.value)}
          aria-label={t('teachingOffering.filterSemester')}
        />
        <Input.Search
          allowClear
          className="admin-search"
          placeholder={t('teachingOffering.keywordPlaceholder')}
          onSearch={(value: string) => {
            setPage(1)
            setKeyword(value)
          }}
        />
        <Select<AvailabilityFilter>
          value={availability}
          className="teaching-offering-availability-select"
          options={[
            { value: 'all', label: t('teachingOffering.filterAll') },
            { value: 'available', label: t('teachingOffering.filterAvailable') },
          ]}
          onChange={(value) => {
            setPage(1)
            setAvailability(value)
          }}
        />
        <DataTransfer spec={offerings} onImported={refreshList} disabled={loading || !!error}
          fields={{ id: '教学班 ID', course_name: '课程', teacher_name: '教师', status: '状态', enrolled_count: '已选人数', ...offerings.fields }}
          rows={rows.flatMap(row => row.sessions.length ? row.sessions.map(session => ({ ...row, ...session })) : [row])} />
        <Button icon={<ReloadOutlined />} onClick={refreshList} loading={loading}>
          {t('common.refresh')}
        </Button>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setFormState({ mode: 'create' })}
        >
          {t('teachingOffering.create')}
        </Button>
      </div>
      <div className="data-scroll">
        {error ? (
          <ErrorState message={error} onRetry={refreshList} />
        ) : (
          <Table<CourseOfferingDetail>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={visibleRows}
            locale={{ emptyText: t('common.noData') }}
            scroll={{ x: 1120 }}
            onRow={(record) => ({
              onDoubleClick: (event) => {
                if (isEntryActionTarget(event.target)) return
                openDetail(record)
              },
              style: { cursor: 'pointer' },
              title: t('teachingOffering.rowClickHint'),
            })}
            pagination={{
              current: page,
              pageSize: TEACHING_OFFERING_PAGE_SIZE,
              total: rows.length,
              showSizeChanger: false,
              showQuickJumper: true,
              showTotal: (total: number) =>
                formatPaginationTotal(t, total, TEACHING_OFFERING_PAGE_SIZE),
              onChange: (nextPage: number) => setPage(nextPage),
            }}
          />
        )}
      </div>
    </div>
  )

  return (
    <div className="data-page-view teaching-offering-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('teachingOffering.title')}</h3>
        </header>
        <div className="panel-card-body data-page-body">
          <Tabs
            className="fill-tabs"
            defaultActiveKey="offerings"
            items={[
              {
                key: 'offerings',
                label: t('teachingOffering.tabOfferings'),
                children: offeringTab,
              },
              {
                key: 'timetable',
                label: t('teachingOffering.tabTimetable'),
                children: <TeachingTimetablePanel />,
              },
              {
                key: 'assignments',
                label: t('teachingOffering.tabAssignments'),
                children: (
                  <OfferingAssignmentPanel
                    offerings={rows}
                    offeringsLoading={loading}
                    offeringsError={error}
                  />
                ),
              },
            ]}
          />
        </div>
      </section>

      <TeachingOfferingFormModal
        open={formState !== null}
        mode={formState?.mode ?? 'create'}
        offering={formState?.offering ?? null}
        defaultTeacherId={currentUid}
        onCancel={() => setFormState(null)}
        onSaved={() => {
          setFormState(null)
          refreshList()
        }}
      />

      {/* 教学班详情：展示全部字段与上课时段 */}
      <Modal
        open={detail !== null}
        title={
          detail
            ? t('teachingOffering.detailTitle', { id: detail.id })
            : t('teachingOffering.detailTitle', { id: '' })
        }
        width={920}
        footer={<Button onClick={() => setDetailId(null)}>{t('common.close')}</Button>}
        onCancel={() => setDetailId(null)}
      >
        {detail && (
          <>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t('teachingOffering.colId')}>
                {detail.id}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.colSemester')}>
                {detail.semester}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.colCourse')}>
                {detail.course_code
                  ? `${detail.course_code} ${detail.course_name}`
                  : detail.course_name}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.colTeacher')}>
                {detail.teacher_name || '—'}（#{detail.teacher_id}）
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.colCapacity')}>
                {detail.enrolled_count} / {detail.capacity}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.colStatus')}>
                {(() => {
                  const statusKey = normalizeOfferingStatus(detail.status)
                  return (
                    <Tag color={statusKey ? OFFERING_STATUS_COLOR[statusKey] : 'default'}>
                      {statusKey ? t(OFFERING_STATUS_I18N_KEY[statusKey]) : detail.status}
                    </Tag>
                  )
                })()}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.detailSelectionStart')}>
                {formatTeachingTimestamp(detail.selection_start_at)}
              </Descriptions.Item>
              <Descriptions.Item label={t('teachingOffering.detailSelectionEnd')}>
                {formatTeachingTimestamp(detail.selection_end_at)}
              </Descriptions.Item>
            </Descriptions>
            <h4 className="teaching-offering-detail-subtitle">
              {t('teachingOffering.detailSessions')}
            </h4>
            <Table<OfferingSession>
              rowKey={(_, index) => String(index)}
              size="small"
              columns={sessionColumns}
              dataSource={detail.sessions}
              pagination={false}
              locale={{ emptyText: t('teachingOffering.detailNoSessions') }}
            />
          </>
        )}
      </Modal>

      {/* 容量调整 */}
      <Modal
        open={capacityTarget !== null}
        title={t('teachingOffering.capacityTitle')}
        width={420}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={capacitySaving}
        onOk={() => void submitCapacity()}
        onCancel={() => setCapacityTarget(null)}
      >
        <div className="teaching-offering-capacity-field">
          <label htmlFor="teaching-offering-capacity">
            {t('teachingOffering.capacityLabel')}
          </label>
          <InputNumber
            id="teaching-offering-capacity"
            style={{ width: '100%' }}
            min={TEACHING_CAPACITY_MIN}
            max={TEACHING_CAPACITY_MAX}
            precision={0}
            value={capacityValue}
            onChange={(value) =>
              setCapacityValue(typeof value === 'number' ? value : TEACHING_CAPACITY_MIN)
            }
          />
          {capacityTarget && (
            <span className="cell-sub">
              {t('teachingOffering.capacityEnrolledHint', {
                count: capacityTarget.enrolled_count,
              })}
            </span>
          )}
        </div>
      </Modal>

      {/* 时段冲突 / 学生名单：接口 data 为 unknown，按 JSON 行展示；无数据时为空态 */}
      <Modal
        open={unknownState !== null}
        title={
          unknownState?.mode === 'conflicts'
            ? t('teachingOffering.conflictsTitle', {
                id: unknownState.offering.id,
              })
            : t('teachingOffering.rosterTitle', {
                id: unknownState?.offering.id ?? '',
              })
        }
        width={880}
        onCancel={() => setUnknownState(null)}
        footer={[
          <Button
            key="refresh"
            icon={<ReloadOutlined />}
            loading={unknownLoading}
            onClick={() => {
              unknownForceRef.current = true
              setUnknownReload((seq) => seq + 1)
            }}
          >
            {t('common.refresh')}
          </Button>,
          <Button key="close" onClick={() => setUnknownState(null)}>
            {t('common.close')}
          </Button>,
        ]}
      >
        {unknownError ? (
          <ErrorState
            message={unknownError}
            onRetry={() => {
              unknownForceRef.current = true
              setUnknownReload((seq) => seq + 1)
            }}
          />
        ) : unknownLoading && unknownRows.length === 0 ? (
          <div className="teaching-offering-empty">{t('common.loading')}</div>
        ) : unknownRows.length === 0 ? (
          <div className="teaching-offering-empty">
            {unknownState?.mode === 'conflicts'
              ? t('teachingOffering.conflictsEmpty')
              : t('teachingOffering.rosterEmpty')}
          </div>
        ) : (
          <Table<unknown>
            rowKey={(_, index) => String(index)}
            size="small"
            loading={unknownLoading}
            columns={unknownColumns}
            dataSource={unknownRows}
            pagination={{
              current: unknownPage,
              pageSize: TEACHING_OFFERING_PAGE_SIZE,
              total: unknownTotal,
              showSizeChanger: false,
              showQuickJumper: true,
              showTotal: (total: number) =>
                formatPaginationTotal(t, total, TEACHING_OFFERING_PAGE_SIZE),
              onChange: (nextPage: number) => setUnknownPage(nextPage),
            }}
          />
        )}
      </Modal>
    </div>
  )
}
