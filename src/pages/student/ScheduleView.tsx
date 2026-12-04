/**
 * 学生端「我的课表」。
 *
 * 数据来源：
 * - GET /api/course-enrollments/mine/timetable       按学期/教学周查询本人已选课程
 * - GET /api/course-enrollments/mine/timetable.ics   导出本人已选课程的 iCalendar 文件
 * - GET /api/course-enrollments/mine                 已选课程摘要
 *
 * 课表网格的行由后端返回的上课开始分钟数动态生成，不写死具体节次时间，
 * 以避免学校的作息调整导致课表错位；同一门课按课程 ID 稳定取色。
 */
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Empty,
  Input,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
} from 'antd'
import axios from 'axios'
import type { Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { extractErrorReason } from '../../api/common'
import {
  exportMyTimetableIcs,
  queryMyEnrollments,
  queryMyTimetable,
} from '../../api/courseEnrollments'
import type { TimetableEntry } from '../../api/types/courseOfferings'
import ErrorState from '../../components/ErrorState'
import {
  TIMETABLE_COLORS,
  TIMETABLE_WEEK_MAX,
} from '../../config/courseCenter'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { downloadTextFile } from '../../utils/download'
import { getCurrentSemester } from '../../utils/semester'

const DAY_COUNT = 7
const ROW_HEIGHT = 62
const HEADER_HEIGHT = 40

/** 把从 00:00 起算的分钟数格式化为 HH:mm */
function formatMinutes(minutes: number): string {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** 按课程 ID 取稳定配色 */
function colorOf(courseId: number): string {
  return TIMETABLE_COLORS[Math.abs(courseId) % TIMETABLE_COLORS.length]!
}

/** ScheduleView 组件。
 * @returns 类型：Element
 */
export default function ScheduleView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()

  const [semesterDraft, setSemesterDraft] = useState(getCurrentSemester())
  const [semester, setSemester] = useState(getCurrentSemester())
  // 0 表示整个学期（不按教学周过滤）
  const [week, setWeek] = useState(1)
  const [entries, setEntries] = useState<TimetableEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)
  const [courseNames, setCourseNames] = useState<string[]>([])
  const [termStart, setTermStart] = useState<Dayjs | null>(null)
  const [exporting, setExporting] = useState(false)

  /** 加载课表 */
  const load = useCallback(
    async (bypass = false) => {
      setLoading(true)
      setError(null)
      try {
        const [timetable, enrollments] = await Promise.all([
          queryMyTimetable(
            { semester, ...(week === 0 ? {} : { week }) },
            bypass,
          ),
          queryMyEnrollments(bypass).catch(() => []),
        ])
        setEntries(timetable)
        setCourseNames(
          enrollments
            .filter((item) => !item.dropped_at && item.semester === semester)
            .map((item) => item.course_name),
        )
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setEntries([])
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [semester, week, t],
  )

  useEffect(() => {
    const bypass = forceRef.current
    forceRef.current = false
    void load(bypass)
  }, [load, reloadKey])

  /** 手动刷新：绕过会话缓存 */
  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  /** 切换学期/周次：恢复加载态并由 effect 重新请求 */
  const applySemester = () => {
    const next = semesterDraft.trim() || getCurrentSemester()
    setSemester(next)
    setWeek(1)
  }

  /** 导出 iCalendar 文件 */
  const exportIcs = async () => {
    if (!termStart) {
      message.warning(t('schedule.termStartRequired'))
      return
    }
    setExporting(true)
    try {
      const content = await exportMyTimetableIcs({
        semester,
        term_start: termStart.format('YYYY-MM-DD'),
      })
      if (!content.trim()) {
        message.info(t('schedule.exportEmpty'))
        return
      }
      downloadTextFile(`${semester}.ics`, content, 'text/calendar;charset=utf-8')
      message.success(t('schedule.exportSuccess'))
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setExporting(false)
    }
  }

  const days = useMemo(
    () => Array.from({ length: DAY_COUNT }, (_, index) => t(`schedule.day_${index + 1}`)),
    [t],
  )

  const weekOptions = useMemo(
    () => [
      { value: 0, label: t('schedule.allWeeks') },
      ...Array.from({ length: TIMETABLE_WEEK_MAX }, (_, index) => ({
        value: index + 1,
        label: t('schedule.weekValue', { n: index + 1 }),
      })),
    ],
    [t],
  )

  /** 动态行：所有课程开始分钟数去重排序 */
  const slotMinutes = useMemo(
    () => [...new Set(entries.map((entry) => entry.start_minute))].sort((a, b) => a - b),
    [entries],
  )

  /**
   * 课程块跨行数：从本课开始分钟起，覆盖到结束分钟前的所有时间点。
   * 最小为 1，避免没有中间时间点时块高度为 0。
   */
  const spanOf = (entry: TimetableEntry): number => {
    const count = slotMinutes.filter(
      (minute) => minute >= entry.start_minute && minute < entry.end_minute,
    ).length
    return Math.max(1, count)
  }

  const hasEntries = entries.length > 0

  return (
    <section className="panel-card schedule-card">
      <header className="panel-card-header schedule-header">
        <h3 className="panel-card-title">{t('schedule.title')}</h3>
        <Space wrap className="schedule-toolbar">
          <Input
            value={semesterDraft}
            onChange={(event) => setSemesterDraft(event.target.value)}
            onPressEnter={applySemester}
            placeholder={t('schedule.semesterPlaceholder')}
            style={{ width: 170 }}
            allowClear
          />
          <Button type="primary" onClick={applySemester}>
            {t('schedule.applySemester')}
          </Button>
          <Select
            value={week}
            onChange={setWeek}
            style={{ width: 120 }}
            options={weekOptions}
          />
          <DatePicker
            value={termStart}
            onChange={setTermStart}
            placeholder={t('schedule.termStart')}
            style={{ width: 160 }}
          />
          <Tooltip title={t('schedule.exportHint')}>
            <Button icon={<DownloadOutlined />} loading={exporting} onClick={() => void exportIcs()}>
              {t('schedule.exportIcs')}
            </Button>
          </Tooltip>
          <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
            {t('common.refresh')}
          </Button>
        </Space>
      </header>
      <div className="panel-card-body">
        {error ? (
          <ErrorState
            message={error}
            onRetry={() => {
              forceRef.current = true
              setReloadKey((key) => key + 1)
            }}
          />
        ) : loading ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : !hasEntries ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t('schedule.empty')}
          />
        ) : (
          <Space orientation="vertical" size={14} style={{ width: '100%' }}>
            <div className="schedule-summary">
              <span>{t('schedule.selectedCourses', { count: courseNames.length })}</span>
              <div className="schedule-summary-tags">
                {courseNames.slice(0, 12).map((name) => (
                  <Tag key={name}>{name}</Tag>
                ))}
              </div>
            </div>
            <div className="schedule-grid-wrap">
              <div
                className="schedule-grid"
                style={{
                  gridTemplateRows: `${HEADER_HEIGHT}px repeat(${slotMinutes.length}, ${ROW_HEIGHT}px)`,
                }}
              >
                <div className="schedule-grid-corner" style={{ gridColumn: 1, gridRow: 1 }}>
                  {t('schedule.week')}
                </div>
                {days.map((day, dayIndex) => (
                  <div
                    key={day}
                    className="schedule-grid-head"
                    style={{ gridColumn: dayIndex + 2, gridRow: 1 }}
                  >
                    {day}
                  </div>
                ))}
                {slotMinutes.map((minute, slotIndex) => (
                  <div
                    key={`slot-${minute}`}
                    className="schedule-grid-slot"
                    style={{ gridColumn: 1, gridRow: slotIndex + 2 }}
                  >
                    {formatMinutes(minute)}
                  </div>
                ))}
                {slotMinutes.map((minute, slotIndex) =>
                  Array.from({ length: DAY_COUNT }, (_, dayIndex) => (
                    <div
                      key={`cell-${minute}-${dayIndex}`}
                      className="schedule-cell"
                      style={{ gridColumn: dayIndex + 2, gridRow: slotIndex + 2 }}
                    />
                  )),
                )}
                {entries.map((entry) => {
                  const row = slotMinutes.indexOf(entry.start_minute) + 2
                  const color = colorOf(entry.course_id)
                  return (
                    <div
                      key={`${entry.session_id}-${entry.weekday}-${entry.start_minute}`}
                      className="schedule-course"
                      style={{
                        gridColumn: entry.weekday + 1,
                        gridRow: `${row} / span ${spanOf(entry)}`,
                        borderColor: color,
                        background: `${color}1A`,
                        color,
                      }}
                      title={`${entry.course_name} ${formatMinutes(entry.start_minute)}-${formatMinutes(entry.end_minute)} ${entry.location}`}
                    >
                      <div className="schedule-course-name">{entry.course_name}</div>
                      <div className="schedule-course-meta">
                        {formatMinutes(entry.start_minute)}-{formatMinutes(entry.end_minute)}
                      </div>
                      {entry.teacher_name && (
                        <div className="schedule-course-meta">{entry.teacher_name}</div>
                      )}
                      <div className="schedule-course-meta">{entry.location}</div>
                    </div>
                  )
                })}
              </div>
            </div>
            <span className="schedule-updated-at">
              {t('schedule.semesterLabel', { semester })}
              {week > 0 ? ` · ${t('schedule.weekValue', { n: week })}` : ''}
              {' · '}
              {t('schedule.localeLabel', { locale: locale === 'zh' ? '中文' : 'EN' })}
            </span>
          </Space>
        )}
      </div>
    </section>
  )
}
