/**
 * 学生端「选课中心」。
 *
 * 数据来源：
 * - GET /api/course-offerings                     可选教学班列表（含上课时段）
 * - GET /api/course-enrollments/mine              本人全部选课记录
 * - GET /api/course-enrollments/mine/seat-alerts  本人余位提醒
 * - POST /api/course-offerings/{id}/enrollments   选课
 * - DELETE /api/course-offerings/{id}/enrollments/mine 退选
 * - POST /api/course-offerings/{id}/switch        同学期同课程换班
 * - PUT /DELETE /api/course-offerings/{id}/seat-alert 订阅/取消余位提醒
 *
 * 查询统一走会话缓存，写操作后强制刷新教学班、我的选课与余位提醒，避免展示旧数据。
 * 搜索框只在回车或点击查询时提交，避免逐字符触发重渲染。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { unix } from '../../utils/transfer/fields'
import {
  BellOutlined,
  ReloadOutlined,
  SearchOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { extractErrorReason } from '../../api/common'
import {
  dropCourseOffering,
  enrollCourseOffering,
  queryMyEnrollments,
  queryMySeatAlerts,
  switchCourseSection,
} from '../../api/courseEnrollments'
import {
  queryCourseOfferings,
  subscribeCourseOfferingSeatAlert,
  unsubscribeCourseOfferingSeatAlert,
} from '../../api/courseOfferings'
import type {
  CourseOfferingDetail,
  OfferingSession,
} from '../../api/types/courseOfferings'
import type { EnrollmentItem, SeatAlert } from '../../api/types/courseEnrollments'
import {
  COURSE_OFFERING_STATUS_COLOR,
  COURSE_CENTER_PAGE_SIZE,
  ENROLLMENT_STATUS_COLOR,
} from '../../config/courseCenter'
import { TABLE_PAGE_SIZE_OPTIONS } from '../../config/table'
import ErrorState from '../../components/ErrorState'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'
import { getCurrentSemester } from '../../utils/semester'

/** 把 Unix 秒时间戳格式化为本地时间；空值回退占位符 */
function formatUnixSeconds(value: number | null | undefined, locale: 'zh' | 'en'): string {
  if (!value) return '—'
  return formatDateTime(new Date(value * 1000).toISOString(), locale)
}

/** 把从 00:00 起算的分钟数格式化为 HH:mm */
function formatMinutes(minutes: number): string {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** 教学班时段摘要：星期 + 时间 + 地点，多个时段用分号分隔 */
function describeSessions(
  sessions: OfferingSession[],
  locale: 'zh' | 'en',
  t: ReturnType<typeof useT>,
): string {
  if (sessions.length === 0) return '—'
  return sessions
    .map((session) => {
      const day = t(`schedule.day_${session.weekday}`)
      const time = `${formatMinutes(session.start_minute)}-${formatMinutes(session.end_minute)}`
      return `${day} ${time} ${session.location}`
    })
    .join(locale === 'zh' ? '；' : '; ')
}

/** 搜索条件（回车/点击查询后才提交给接口） */
interface SearchState {
  semester: string
  keyword: string
  onlyAvailable: boolean
}

/** CourseSelectionView 组件。
 * @returns 类型：Element
 */
export default function CourseSelectionView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()

  const [search, setSearch] = useState<SearchState>({
    semester: getCurrentSemester(),
    keyword: '',
    onlyAvailable: false,
  })
  const [semesterDraft, setSemesterDraft] = useState(search.semester)
  const [keywordDraft, setKeywordDraft] = useState('')

  const [offerings, setOfferings] = useState<CourseOfferingDetail[]>([])
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([])
  const [seatAlerts, setSeatAlerts] = useState<SeatAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mineLoading, setMineLoading] = useState(true)
  const [mineError, setMineError] = useState<string | null>(null)
  const [actionId, setActionId] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState('available')
  /** 教学班表分页（代码要求 12：展示总页数、可输入跳页、每页最多 100 行） */
  const [coursePage, setCoursePage] = useState(1)
  const [coursePageSize, setCoursePageSize] = useState(COURSE_CENTER_PAGE_SIZE)

  /** 换班弹窗：来源选课记录与目标教学班 */
  const [switchSource, setSwitchSource] = useState<EnrollmentItem | null>(null)
  const [switchTargetId, setSwitchTargetId] = useState<number | null>(null)
  const [switching, setSwitching] = useState(false)

  /** 加载教学班列表（force=true 绕过会话缓存） */
  const loadOfferings = useCallback(
    async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        const result = await queryCourseOfferings(
          {
            semester: search.semester,
            keyword: search.keyword || undefined,
            only_available: search.onlyAvailable || undefined,
          },
          force,
        )
        setOfferings(result ?? [])
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [search, t],
  )

  /** 加载本人选课、余位提醒（force=true 绕过会话缓存） */
  const loadMine = useCallback(
    async (force = false) => {
      setMineLoading(true)
      setMineError(null)
      try {
        const [mine, alerts] = await Promise.all([
          queryMyEnrollments(force),
          queryMySeatAlerts(force).catch((err: unknown) => {
            // 余位提醒权限未开放时按空列表展示，不影响选课主流程
            if (
              axios.isAxiosError(err) &&
              (err.response?.status === 403 || err.response?.status === 404)
            ) {
              return []
            }
            throw err
          }),
        ])
        setEnrollments(mine)
        setSeatAlerts(alerts)
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setMineError(extractErrorReason(err, t))
      } finally {
        setMineLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void loadOfferings()
  }, [loadOfferings])

  useEffect(() => {
    void loadMine()
  }, [loadMine])

  /** 写操作后强制刷新全部相关数据 */
  const reloadAll = useCallback(async () => {
    await Promise.all([loadOfferings(true), loadMine(true)])
  }, [loadOfferings, loadMine])

  const myEnrollmentByOffering = useMemo(() => {
    const map = new Map<number, EnrollmentItem>()
    for (const item of enrollments) {
      if (!item.dropped_at) map.set(item.offering_id, item)
    }
    return map
  }, [enrollments])

  const seatAlertIds = useMemo(
    () => new Set(seatAlerts.map((alert) => alert.offering_id)),
    [seatAlerts],
  )

  /** 当前学期下本人已选课程 */
  const myEnrollments = useMemo(
    () =>
      enrollments.filter(
        (item) => !item.dropped_at && item.semester === search.semester,
      ),
    [enrollments, search.semester],
  )

  const mySeatAlerts = useMemo(
    () => seatAlerts.filter((alert) => alert.semester === search.semester),
    [seatAlerts, search.semester],
  )

  /** 执行选课 */
  const handleEnroll = async (offeringId: number) => {
    setActionId(offeringId)
    try {
      await enrollCourseOffering(offeringId)
      message.success(t('courseCenter.enrollSuccess'))
      await reloadAll()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setActionId(null)
    }
  }

  /** 退选 */
  const handleDrop = async (offeringId: number) => {
    setActionId(offeringId)
    try {
      await dropCourseOffering(offeringId)
      message.success(t('courseCenter.dropSuccess'))
      await reloadAll()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setActionId(null)
    }
  }

  /** 订阅/取消余位提醒 */
  const toggleSeatAlert = async (offeringId: number) => {
    setActionId(offeringId)
    try {
      if (seatAlertIds.has(offeringId)) {
        await unsubscribeCourseOfferingSeatAlert(offeringId)
        message.success(t('courseCenter.seatAlertCanceled'))
      } else {
        await subscribeCourseOfferingSeatAlert(offeringId)
        message.success(t('courseCenter.seatAlertSubscribed'))
      }
      await loadMine(true)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setActionId(null)
    }
  }

  /** 打开换班弹窗 */
  const openSwitch = (enrollment: EnrollmentItem) => {
    setSwitchSource(enrollment)
    setSwitchTargetId(null)
  }

  /** 提交换班 */
  const confirmSwitch = async () => {
    if (!switchSource || switchTargetId === null) return
    setSwitching(true)
    try {
      await switchCourseSection(switchSource.offering_id, {
        target_offering_id: switchTargetId,
      })
      message.success(t('courseCenter.switchSuccess'))
      setSwitchSource(null)
      setSwitchTargetId(null)
      await reloadAll()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSwitching(false)
    }
  }

  /** 可换班的目标教学班：同学期、同课程、非当前班 */
  const switchOptions = useMemo(() => {
    if (!switchSource) return []
    const source = offerings.find((item) => item.id === switchSource.offering_id)
    return offerings
      .filter(
        (item) =>
          item.id !== switchSource.offering_id &&
          item.semester === switchSource.semester &&
          (source ? item.course_id === source.course_id : true),
      )
      .map((item) => ({
        value: item.id,
        label: `${item.course_name}（${t('courseCenter.teacher')}: ${item.teacher_name ?? '—'}，${item.enrolled_count}/${item.capacity}）`,
      }))
  }, [offerings, switchSource, t])

  /** 查询按钮：只在点击/回车时更新查询条件 */
  const applySearch = () => {
    const semester = semesterDraft.trim() || getCurrentSemester()
    setSearch((current) => ({
      ...current,
      semester,
      keyword: keywordDraft.trim(),
    }))
  }

  const offeringColumns = useMemo<ColumnsType<CourseOfferingDetail>>(
    () => [
      {
        title: t('courseCenter.colCourse'),
        key: 'course',
        width: 220,
        ellipsis: true,
        render: (_, record) => (
          <div className="course-center-course">
            <span className="course-center-course-name">{record.course_name}</span>
            {record.course_code && (
              <span className="course-center-course-code">{record.course_code}</span>
            )}
          </div>
        ),
      },
      {
        title: t('courseCenter.colTeacher'),
        dataIndex: 'teacher_name',
        key: 'teacher_name',
        width: 120,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('courseCenter.colSemester'),
        dataIndex: 'semester',
        key: 'semester',
        width: 130,
      },
      {
        title: t('courseCenter.colSessions'),
        key: 'sessions',
        width: 260,
        render: (_, record) => {
          const text = describeSessions(record.sessions, locale, t)
          return (
            <Tooltip title={text}>
              <span className="course-center-sessions">{text}</span>
            </Tooltip>
          )
        },
      },
      {
        title: t('courseCenter.colCapacity'),
        key: 'capacity',
        width: 130,
        render: (_, record) => {
          const full = record.enrolled_count >= record.capacity
          return (
            <Space size={4} wrap>
              <span>
                {record.enrolled_count}/{record.capacity}
              </span>
              {full && <Tag color="red">{t('courseCenter.full')}</Tag>}
            </Space>
          )
        },
      },
      {
        title: t('courseCenter.colSelectionWindow'),
        key: 'window',
        width: 240,
        render: (_, record) => (
          <span className="course-center-window">
            {formatUnixSeconds(record.selection_start_at, locale)}
            <br />
            {formatUnixSeconds(record.selection_end_at, locale)}
          </span>
        ),
      },
      {
        title: t('courseCenter.colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        render: (status: string) => (
          <Tag color={COURSE_OFFERING_STATUS_COLOR[status] ?? 'default'}>
            {t(`courseCenter.offeringStatus_${status}`)}
          </Tag>
        ),
      },
      {
        title: t('courseCenter.colAction'),
        key: 'action',
        width: 220,
        fixed: 'right',
        render: (_, record) => {
          const mine = myEnrollmentByOffering.get(record.id)
          const isAlert = seatAlertIds.has(record.id)
          const acting = actionId === record.id
          return (
            <Space size={4} wrap>
              {mine ? (
                <>
                  <Popconfirm
                    title={t('courseCenter.dropConfirm')}
                    okText={t('common.confirm')}
                    cancelText={t('common.cancel')}
                    onConfirm={() => void handleDrop(record.id)}
                  >
                    <Button size="small" danger loading={acting}>
                      {t('courseCenter.drop')}
                    </Button>
                  </Popconfirm>
                  <Button
                    size="small"
                    icon={<SwapOutlined />}
                    loading={acting}
                    onClick={() => openSwitch(mine)}
                  >
                    {t('courseCenter.switch')}
                  </Button>
                </>
              ) : (
                <Button
                  size="small"
                  type="primary"
                  loading={acting}
                  onClick={() => void handleEnroll(record.id)}
                >
                  {t('courseCenter.enroll')}
                </Button>
              )}
              <Button
                size="small"
                type={isAlert ? 'default' : 'link'}
                icon={<BellOutlined />}
                loading={acting}
                onClick={() => void toggleSeatAlert(record.id)}
              >
                {isAlert ? t('courseCenter.cancelSeatAlert') : t('courseCenter.seatAlert')}
              </Button>
            </Space>
          )
        },
      },
    ],
    [actionId, locale, myEnrollmentByOffering, seatAlertIds, t],
  )

  const enrollmentColumns = useMemo<ColumnsType<EnrollmentItem>>(
    () => [
      {
        title: t('courseCenter.colCourse'),
        key: 'course',
        width: 220,
        render: (_, record) => (
          <div className="course-center-course">
            <span className="course-center-course-name">{record.course_name}</span>
            {record.course_code && (
              <span className="course-center-course-code">{record.course_code}</span>
            )}
          </div>
        ),
      },
      {
        title: t('courseCenter.colTeacher'),
        dataIndex: 'teacher_name',
        key: 'teacher_name',
        width: 120,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('courseCenter.colSemester'),
        dataIndex: 'semester',
        key: 'semester',
        width: 130,
      },
      {
        title: t('courseCenter.colEnrolledAt'),
        dataIndex: 'enrolled_at',
        key: 'enrolled_at',
        width: 180,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('courseCenter.colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        render: (status: string) => (
          <Tag color={ENROLLMENT_STATUS_COLOR[status] ?? 'default'}>
            {t(`courseCenter.enrollmentStatus_${status}`)}
          </Tag>
        ),
      },
      {
        title: t('courseCenter.colAction'),
        key: 'action',
        width: 180,
        render: (_, record) => (
          <Space size={4}>
            <Popconfirm
              title={t('courseCenter.dropConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              onConfirm={() => void handleDrop(record.offering_id)}
            >
              <Button size="small" danger loading={actionId === record.offering_id}>
                {t('courseCenter.drop')}
              </Button>
            </Popconfirm>
            <Button
              size="small"
              icon={<SwapOutlined />}
              onClick={() => openSwitch(record)}
            >
              {t('courseCenter.switch')}
            </Button>
          </Space>
        ),
      },
    ],
    [actionId, locale, t],
  )

  const alertColumns = useMemo<ColumnsType<SeatAlert>>(
    () => [
      {
        title: t('courseCenter.colCourse'),
        dataIndex: 'course_name',
        key: 'course_name',
        width: 220,
      },
      {
        title: t('courseCenter.colSemester'),
        dataIndex: 'semester',
        key: 'semester',
        width: 140,
      },
      {
        title: t('courseCenter.colSelectionEnd'),
        dataIndex: 'selection_end_at',
        key: 'selection_end_at',
        width: 200,
        render: (value: number) => formatUnixSeconds(value, locale),
      },
      {
        title: t('courseCenter.colSubscribedAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 180,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('courseCenter.colAction'),
        key: 'action',
        width: 130,
        render: (_, record) => (
          <Button
            size="small"
            danger
            loading={actionId === record.offering_id}
            onClick={() => void toggleSeatAlert(record.offering_id)}
          >
            {t('courseCenter.cancelSeatAlert')}
          </Button>
        ),
      },
    ],
    [actionId, locale, t],
  )

  return (
    <div className="data-page-view course-center-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('courseCenter.title')}</h3>
          <div className="course-center-toolbar">
            {activeTab === 'available' ? <DataTransfer name={['可选课程', 'Available courses']} rows={offerings}
              disabled={loading || !!error} fields={{ id: '教学班 ID', course_name: '课程', teacher_name: '教师', semester: '学期',
                capacity: '容量', enrolled_count: '已选人数', status: '状态', selection_end_at: unix(['选课截止', 'Deadline']) }} />
              : activeTab === 'alerts' ? <DataTransfer name={['余位提醒', 'Seat alerts']} rows={mySeatAlerts}
                disabled={mineLoading || !!mineError} fields={{ offering_id: '教学班 ID', course_name: '课程', semester: '学期',
                  selection_end_at: unix(['选课截止', 'Deadline']), created_at: '订阅时间' }} />
              : <DataTransfer name={['已选课程', 'Enrollments']} rows={myEnrollments} disabled={mineLoading || !!mineError}
                fields={{ offering_id: '教学班 ID', course_name: '课程', semester: '学期', teacher_name: '教师', status: '状态', enrolled_at: '选课时间' }} />}
            <Input
              value={semesterDraft}
              onChange={(event) => setSemesterDraft(event.target.value)}
              onPressEnter={applySearch}
              placeholder={t('courseCenter.semesterPlaceholder')}
              style={{ width: 170 }}
              allowClear
            />
            <Input
              value={keywordDraft}
              onChange={(event) => setKeywordDraft(event.target.value)}
              onPressEnter={applySearch}
              placeholder={t('courseCenter.keywordPlaceholder')}
              prefix={<SearchOutlined />}
              style={{ width: 220 }}
              allowClear
            />
            <Checkbox
              checked={search.onlyAvailable}
              onChange={(event) =>
                setSearch((current) => ({
                  ...current,
                  onlyAvailable: event.target.checked,
                }))
              }
            >
              {t('courseCenter.onlyAvailable')}
            </Checkbox>
            <Button type="primary" onClick={applySearch}>
              {t('courseCenter.search')}
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => void reloadAll()}
              loading={loading || mineLoading}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body course-center-body">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'available',
                label: t('courseCenter.tabAvailable'),
                children: error ? (
                  <ErrorState message={error} onRetry={() => void loadOfferings(true)} />
                ) : loading ? (
                  <Skeleton active paragraph={{ rows: 6 }} />
                ) : offerings.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('courseCenter.noOfferings')}
                  />
                ) : (
                  <Table<CourseOfferingDetail>
                    rowKey="id"
                    size="small"
                    columns={offeringColumns}
                    dataSource={offerings}
                    scroll={{ x: 1400 }}
                    pagination={{
                      current: coursePage,
                      pageSize: coursePageSize,
                      total: offerings.length,
                      showSizeChanger: true,
                      pageSizeOptions: TABLE_PAGE_SIZE_OPTIONS,
                      showQuickJumper: true,
                      showTotal: (total: number) =>
                        formatPaginationTotal(t, total, coursePageSize),
                      onChange: (nextPage: number, nextSize: number) => {
                        if (nextSize !== coursePageSize) {
                          setCoursePageSize(nextSize)
                          setCoursePage(1)
                        } else {
                          setCoursePage(nextPage)
                        }
                      },
                    }}
                  />
                ),
              },
              {
                key: 'mine',
                label: t('courseCenter.tabMine'),
                children: mineError ? (
                  <ErrorState message={mineError} onRetry={() => void loadMine(true)} />
                ) : mineLoading ? (
                  <Skeleton active paragraph={{ rows: 5 }} />
                ) : myEnrollments.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('courseCenter.noEnrollments')}
                  />
                ) : (
                  <Table<EnrollmentItem>
                    rowKey="id"
                    size="small"
                    columns={enrollmentColumns}
                    dataSource={myEnrollments}
                    pagination={{
                      defaultPageSize: COURSE_CENTER_PAGE_SIZE,
                      showSizeChanger: false,
                      showQuickJumper: true,
                      showTotal: (total: number) =>
                        formatPaginationTotal(t, total, COURSE_CENTER_PAGE_SIZE),
                    }}
                  />
                ),
              },
              {
                key: 'alerts',
                label: t('courseCenter.tabAlerts'),
                children: mineLoading ? (
                  <Skeleton active paragraph={{ rows: 4 }} />
                ) : mySeatAlerts.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('courseCenter.noAlerts')}
                  />
                ) : (
                  <Table<SeatAlert>
                    rowKey={(record) => String(record.offering_id)}
                    size="small"
                    columns={alertColumns}
                    dataSource={mySeatAlerts}
                    pagination={{
                      defaultPageSize: COURSE_CENTER_PAGE_SIZE,
                      showSizeChanger: false,
                      showQuickJumper: true,
                      showTotal: (total: number) =>
                        formatPaginationTotal(t, total, COURSE_CENTER_PAGE_SIZE),
                    }}
                  />
                ),
              },
            ]}
          />
        </div>
      </section>

      <Modal
        title={t('courseCenter.switchTitle')}
        open={switchSource !== null}
        onCancel={() => setSwitchSource(null)}
        onOk={() => void confirmSwitch()}
        confirmLoading={switching}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        okButtonProps={{ disabled: switchTargetId === null }}
      >
        <p className="course-center-switch-hint">{t('courseCenter.switchHint')}</p>
        <Select
          style={{ width: '100%' }}
          value={switchTargetId ?? undefined}
          placeholder={t('courseCenter.switchPlaceholder')}
          options={switchOptions}
          onChange={setSwitchTargetId}
          notFoundContent={t('courseCenter.noSwitchTarget')}
        />
      </Modal>
    </div>
  )
}
