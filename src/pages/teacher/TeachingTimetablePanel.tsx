/**
 * 老师端「授课课表」标签页（TeachingOfferingView 的子组件）。
 * 职责：
 * - 按学期 + 教学周（可选）调用 queryTeachingTimetable 展示本人授课时段（星期 / 节次 / 课程 / 地点）；
 * - 按学期 + 第一教学周星期一（YYYY-MM-DD）调用 exportTeachingTimetableIcs，
 *   用 utils/download.ts 触发 ICS 文件下载；后端返回 204（空内容）时只提示不下载。
 * 查询失败展示带 HTTP 状态码的错误文案；手动刷新传 force=true 绕过会话缓存。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { sessionFields } from '../../utils/transfer/session'
import { DownloadOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Empty,
  Input,
  Select,
  Table,
  Tag,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import type { Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { exportTeachingTimetableIcs, queryTeachingTimetable } from '../../api/courseOfferings'
import type { TimetableEntry } from '../../api/types/courseOfferings'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useRequestSequence } from '../../composables/useRequestSequence'
import {
  ICS_MIME_TYPE,
  TEACHING_OFFERING_PAGE_SIZE,
  TEACHING_WEEK_OPTIONS,
  TERM_START_FORMAT,
  buildIcsFileName,
  currentSemester,
  formatMinuteRange,
} from '../../config/teachingOfferings'
import { useT } from '../../i18n'
import { downloadTextFile } from '../../utils/download'
import { formatPaginationTotal } from '../../utils/pagination'

/** 已生效的课表查询条件（点击「查询」后更新，避免输入过程中反复请求） */
interface AppliedTimetableQuery {
  semester: string
  week?: number
}

/**
 * 授课课表标签页：学期/教学周筛选 + 课表列表 + ICS 导出。
 * @returns 类型：Element
 */
export default function TeachingTimetablePanel() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const requests = useRequestSequence()

  const [semester, setSemester] = useState(currentSemester)
  const [week, setWeek] = useState<number | undefined>(undefined)
  const [applied, setApplied] = useState<AppliedTimetableQuery>({
    semester: currentSemester(),
  })
  const [termStart, setTermStart] = useState<Dayjs | null>(null)

  const [rows, setRows] = useState<TimetableEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  const [exporting, setExporting] = useState(false)
  // 手动刷新标记：置位后由下一次加载消费并传 force=true
  const forceRef = useRef(false)

  useEffect(() => {
    const isCurrent = requests.begin()
    const force = forceRef.current
    forceRef.current = false
    setLoading(true)
    setError(null)
    void queryTeachingTimetable(
      { semester: applied.semester, week: applied.week ?? null },
      force,
    )
      .then((list) => {
        if (!isCurrent()) return
        // 按星期、开始时间排序，课表阅读顺序稳定
        const sorted = [...list].sort(
          (a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute,
        )
        setRows(sorted)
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
  }, [applied, reloadSeq, t, requests])

  /** 应用筛选条件（学期必填；教学周留空表示全学期） */
  const applyQuery = useCallback(() => {
    if (!semester.trim()) {
      message.warning(t('teachingOffering.semesterRequired'))
      return
    }
    setApplied({
      semester: semester.trim(),
      ...(week === undefined ? {} : { week }),
    })
  }, [semester, week, message, t])

  /** 强制刷新当前条件（绕过会话缓存） */
  const refresh = useCallback(() => {
    forceRef.current = true
    setReloadSeq((seq) => seq + 1)
  }, [])

  /** 导出 ICS：term_start 取日期选择器的 YYYY-MM-DD；空内容（204）不触发下载 */
  const doExport = useCallback(async () => {
    const semesterValue = semester.trim()
    if (!semesterValue) {
      message.warning(t('teachingOffering.semesterRequired'))
      return
    }
    if (!termStart) {
      message.warning(t('teachingOffering.termStartRequired'))
      return
    }
    setExporting(true)
    try {
      const content = await exportTeachingTimetableIcs({
        semester: semesterValue,
        term_start: termStart.format(TERM_START_FORMAT),
      })
      if (!content.trim()) {
        message.warning(t('teachingOffering.icsEmpty'))
        return
      }
      downloadTextFile(buildIcsFileName(semesterValue), content, ICS_MIME_TYPE)
      message.success(t('teachingOffering.icsSuccess'))
    } catch (err) {
      reportError(err)
    } finally {
      setExporting(false)
    }
  }, [semester, termStart, message, t, reportError])

  const columns = useMemo<ColumnsType<TimetableEntry>>(
    () => [
      {
        title: t('teachingOffering.colWeekday'),
        dataIndex: 'weekday',
        key: 'weekday',
        width: 96,
        render: (value: number) => (
          <Tag color="blue">{t(`teachingOffering.weekday_${value}`)}</Tag>
        ),
      },
      {
        title: t('teachingOffering.colPeriod'),
        key: 'period',
        width: 150,
        render: (_, record) => formatMinuteRange(record.start_minute, record.end_minute),
      },
      {
        title: t('teachingOffering.colWeeks'),
        key: 'weeks',
        width: 130,
        render: (_, record) =>
          t('teachingOffering.weeksRange', {
            start: record.start_week,
            end: record.end_week,
          }),
      },
      {
        title: t('teachingOffering.colCourseName'),
        key: 'course',
        render: (_, record) =>
          record.course_code
            ? `${record.course_code} ${record.course_name}`
            : record.course_name,
      },
      {
        title: t('teachingOffering.colLocation'),
        dataIndex: 'location',
        key: 'location',
        width: 180,
        render: (value: string) => value || '—',
      },
    ],
    [t],
  )

  return (
    <div className="teaching-offering-tabpane">
      <div className="approval-toolbar page-fixed-toolbar teaching-offering-toolbar">
        <Input
          className="teaching-offering-semester-input"
          value={semester}
          maxLength={32}
          placeholder={t('teachingOffering.semesterPlaceholder')}
          onChange={(event) => setSemester(event.target.value)}
          onPressEnter={applyQuery}
          aria-label={t('teachingOffering.timetableSemester')}
        />
        <Select<number>
          allowClear
          className="teaching-offering-week-select"
          value={week}
          placeholder={t('teachingOffering.timetableWeekPlaceholder')}
          options={TEACHING_WEEK_OPTIONS.map((value) => ({
            value,
            label: t('teachingOffering.weekValue', { week: value }),
          }))}
          onChange={(value) => setWeek(value ?? undefined)}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={applyQuery}>
          {t('teachingOffering.query')}
        </Button>
        <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
          {t('common.refresh')}
        </Button>
        <DataTransfer name={['授课课表', 'Teaching timetable']} rows={rows} disabled={loading || !!error}
          fields={{ offering_id: '教学班 ID', course_code: '课程代码', course_name: '课程名称', teacher_name: '教师', ...sessionFields }} />
        <span className="teaching-offering-toolbar-divider" />
        <DatePicker
          value={termStart}
          format={TERM_START_FORMAT}
          placeholder={t('teachingOffering.termStart')}
          onChange={(value) => setTermStart(value)}
          aria-label={t('teachingOffering.termStart')}
        />
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          disabled={!semester.trim() || !termStart}
          onClick={() => void doExport()}
        >
          {t('teachingOffering.exportIcs')}
        </Button>
      </div>

      <div className="data-scroll">
        {error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : rows.length === 0 && !loading ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t('teachingOffering.timetableEmpty')}
          />
        ) : (
          <Table<TimetableEntry>
            rowKey="session_id"
            size="small"
            loading={loading}
            columns={columns}
            dataSource={rows}
            locale={{ emptyText: t('common.noData') }}
            scroll={{ x: 760 }}
            pagination={{
              pageSize: TEACHING_OFFERING_PAGE_SIZE,
              showSizeChanger: false,
              showQuickJumper: true,
              showTotal: (total: number) =>
                formatPaginationTotal(t, total, TEACHING_OFFERING_PAGE_SIZE),
            }}
          />
        )}
      </div>
      <div className="teaching-offering-term-hint">
        {t('teachingOffering.termStartHint')}
      </div>
    </div>
  )
}
