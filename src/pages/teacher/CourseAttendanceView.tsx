/**
 * 老师端：课堂考勤（按授课时段 + 教学周发起点名并登记学生出勤）。
 *
 * 数据来源：
 *   GET   /api/course-offerings/teaching/timetable  按学期 / 教学周获取本人授课时段（取 session_id）
 *   PUT   /api/course-sessions/{session}/weeks/{week}/attendance  发起点名（点名册已存在时后端 204）
 *   GET   /api/course-sessions/{session}/weeks/{week}/attendance  分页查看点名册（学生名单与各状态人数）
 *   PATCH /api/course-sessions/{session}/weeks/{week}/attendance  批量登记出勤（只提交本页被修改的学生）
 *
 * 交互与约束：
 *   - 顶部筛选：学期（文本，默认空）、教学周（1-20）、授课时段（课程名 + 星期 + 时间 + 地点）；
 *   - 选定授课时段与教学周后查询点名册，404 视为「尚未点名」，提示先发起点名；
 *   - 学生名单服务端分页（每页 50 行，上限 100），分页展示总数 / 页码；
 *   - 状态可逐行修改或整页批量标记，保存时仅提交本页被修改的学生（1-200 条）；
 *   - 发起点名 / 保存成功后强制刷新点名册统计与列表，避免读到会话缓存（代码要求 25）；
 *   - 其他错误统一用 extractErrorReason 展示状态码与中文原因（代码要求 9）。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { attendanceTransfer } from '../../utils/transfer/attendance'
import { ReloadOutlined } from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Dropdown,
  Empty,
  Input,
  Select,
  Spin,
  Table,
  Tag,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractErrorReason } from '../../api/common'
import {
  openCourseAttendanceSheet,
  queryCourseAttendanceSheet,
  updateCourseAttendanceMarks,
} from '../../api/courseAttendance'
import { queryTeachingTimetable } from '../../api/courseOfferings'
import type {
  AttendanceMark,
  AttendanceSheet,
  AttendanceStudent,
  AttendanceStudentMark,
} from '../../api/types/courseAttendance'
import type { TimetableEntry } from '../../api/types/courseOfferings'
import ErrorState from '../../components/ErrorState'
import {
  ATTENDANCE_MARK_BATCH_MAX,
  ATTENDANCE_MARK_COLOR,
  ATTENDANCE_MARK_LABEL_PREFIX,
  ATTENDANCE_MARK_OPTIONS,
  COURSE_ATTENDANCE_PAGE_SIZE,
  COURSE_ATTENDANCE_SEMESTER_MAX_LENGTH,
  TEACHING_WEEK_MAX,
  TEACHING_WEEK_MIN,
} from '../../config/courseAttendance'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useRequestSequence } from '../../composables/useRequestSequence'
import { useT, type TranslateFn } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'
import './CourseAttendanceView.css'

/**
 * 把「从当天 00:00 起算的分钟数」格式化为 HH:mm。
 * @param minute 类型：number；默认值：无；是否必填：必填（0-1440，越界值会被截断）
 * @returns 类型：string，例如 480 → "08:00"
 */
function formatMinuteOfDay(minute: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.trunc(Number.isFinite(minute) ? minute : 0)))
  const hour = String(Math.floor(safe / 60)).padStart(2, '0')
  const rest = String(safe % 60).padStart(2, '0')
  return `${hour}:${rest}`
}

/**
 * 星期文案：1=周一 … 7=周日。
 * @param weekday 类型：number；默认值：无；是否必填：必填（越界时回退为周一，避免展示 undefined）
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string，例如 3 → 「周三」
 */
function getWeekdayLabel(weekday: number, t: TranslateFn): string {
  const safe = Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : 1
  return t(`courseAttendance.weekday_${safe}`)
}

/**
 * 授课时段下拉文案：课程名 + 星期 + 时间（授课起止）+ 地点。
 * 后端只提供 start_minute / end_minute（分钟数），没有节次编号，故以时间区间表达「节次」。
 * @param entry 类型：TimetableEntry；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string
 */
function getSessionLabel(entry: TimetableEntry, t: TranslateFn): string {
  const time = `${formatMinuteOfDay(entry.start_minute)}-${formatMinuteOfDay(entry.end_minute)}`
  return t('courseAttendance.sessionMeta', {
    course: entry.course_name,
    weekday: getWeekdayLabel(entry.weekday, t),
    time,
    location: entry.location || t('courseAttendance.locationUnknown'),
  })
}

/**
 * 老师端课堂考勤视图：筛选授课时段 → 发起点名 → 分页登记出勤。
 * @returns 类型：Element
 */
export default function CourseAttendanceView() {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const requests = useRequestSequence()

  /** 学期输入框（文本，默认空；防抖后写入 appliedSemester 触发查询） */
  const [semester, setSemester] = useState('')
  /** 已生效的学期：避免每敲一个字符都请求授课时段 */
  const [appliedSemester, setAppliedSemester] = useState('')
  /** 教学周（1-20，默认第 1 周） */
  const [week, setWeek] = useState(TEACHING_WEEK_MIN)
  /** 本周授课时段（来自 queryTeachingTimetable） */
  const [sessions, setSessions] = useState<TimetableEntry[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  /** 当前选中的授课时段 ID（即点名接口的 session） */
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null)
  /** 点名册（404 时为 null） */
  const [sheet, setSheet] = useState<AttendanceSheet | null>(null)
  const [sheetLoading, setSheetLoading] = useState(false)
  const [sheetError, setSheetError] = useState<string | null>(null)
  /** 尚未发起点名（后端 404），不是错误 */
  const [sheetNotFound, setSheetNotFound] = useState(false)
  /** 学生名单服务端分页页码 */
  const [page, setPage] = useState(1)
  /** 本页未保存的状态修改：student_id → 新状态 */
  const [draftMarks, setDraftMarks] = useState<Record<number, AttendanceMark>>({})
  const [saving, setSaving] = useState(false)
  const [opening, setOpening] = useState(false)
  /** 手动刷新令牌：同时重新拉取授课时段与点名册 */
  const [refreshNonce, setRefreshNonce] = useState(0)
  /** 下一次点名册请求是否绕过会话缓存（写操作后刷新，代码要求 25） */
  const forceSheetRef = useRef(false)

  /** 学期输入防抖：停止输入 400ms 后再查询授课时段（清空学期时由 changeSemester 立即复位） */
  useEffect(() => {
    const value = semester.trim()
    if (!value) return
    const timer = window.setTimeout(() => setAppliedSemester(value), 400)
    return () => window.clearTimeout(timer)
  }, [semester])

  // 加载本学期、本教学周的授课时段
  useEffect(() => {
    if (!appliedSemester) return
    let cancelled = false
    setSessionsLoading(true)
    setSessionsError(null)
    queryTeachingTimetable({ semester: appliedSemester, week })
      .then((list) => {
        if (cancelled) return
        // 按星期、上课时间排序，便于老师快速定位时段
        const sorted = [...list].sort(
          (a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute,
        )
        setSessions(sorted)
        // 刷新后原选中时段已不存在时清空选择，避免用旧 session 查询点名册
        setSelectedSessionId((current) =>
          current !== null && sorted.some((item) => item.session_id === current) ? current : null,
        )
      })
      .catch((err) => {
        if (cancelled) return
        setSessions([])
        // 401 由 http 拦截器统一处理登录态，此处不重复提示
        if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
          setSessionsError(extractErrorReason(err, t))
        }
      })
      .finally(() => {
        if (!cancelled) setSessionsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [appliedSemester, week, refreshNonce, t])

  /**
   * 拉取点名册（服务端分页）。
   * @param targetPage 类型：number；默认值：无；是否必填：必填（要展示的页码，从 1 起）
   * @param force 类型：boolean；默认值：false；是否必填：可选（true 绕过会话缓存）
   * @returns 类型：Promise<void>
   */
  const loadSheet = useCallback(
    async (targetPage: number, force: boolean): Promise<void> => {
      if (selectedSessionId === null) return
      const isCurrent = requests.begin()
      setSheetLoading(true)
      setSheetError(null)
      setSheetNotFound(false)
      try {
        const result = await queryCourseAttendanceSheet(
          selectedSessionId,
          week,
          { page: targetPage, page_size: COURSE_ATTENDANCE_PAGE_SIZE },
          force || undefined,
        )
        if (!isCurrent()) return
        setSheet(result)
        // 点名册整体刷新后清空未保存的修改，避免把上一页的草稿带到新数据
        setDraftMarks({})
        // 页码越界时以后端纠正后的页码为准
        if (result.students.page !== targetPage) setPage(result.students.page)
      } catch (err) {
        if (!isCurrent()) return
        setSheet(null)
        if (axios.isAxiosError(err) && err.response?.status === 404) {
          // 404 = 尚未发起点名，由页面提示「先发起点名」，不作为错误展示
          setSheetNotFound(true)
        } else if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
          setSheetError(extractErrorReason(err, t))
        }
      } finally {
        if (isCurrent()) setSheetLoading(false)
      }
    },
    [selectedSessionId, week, t, requests],
  )

  // 选定授课时段 / 教学周 / 页码 / 手动刷新后拉取点名册
  useEffect(() => {
    if (selectedSessionId === null) return
    const force = forceSheetRef.current
    forceSheetRef.current = false
    void loadSheet(page, force)
  }, [loadSheet, page, selectedSessionId, refreshNonce])

  /**
   * 强制刷新点名册：回到第 1 页并绕过会话缓存（写操作成功后使用）。
   * @returns 类型：void
   */
  const reloadSheet = useCallback((): void => {
    forceSheetRef.current = true
    setPage(1)
    setRefreshNonce((nonce) => nonce + 1)
  }, [])

  /** 手动刷新：授课时段与点名册一起重新拉取 */
  const refreshAll = useCallback((): void => {
    setSessionsError(null)
    reloadSheet()
  }, [reloadSheet])

  /**
   * 切换学期：清空已选时段与点名册，等防抖结束后重新查询授课时段。
   * @param value 类型：string；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const changeSemester = useCallback((value: string): void => {
    setSemester(value)
    if (!value.trim()) {
      // 清空学期时立即复位，避免保留上一个学期的授课时段
      setAppliedSemester('')
      setSessions([])
      setSessionsLoading(false)
      setSessionsError(null)
    }
    setSelectedSessionId(null)
    setSheet(null)
    setSheetError(null)
    setSheetNotFound(false)
    setDraftMarks({})
  }, [])

  /**
   * 切换教学周：清空已选时段与点名册并回到第 1 页。
   * @param value 类型：number；默认值：无；是否必填：必填（1-20）
   * @returns 类型：void
   */
  const changeWeek = useCallback((value: number): void => {
    setWeek(value)
    setPage(1)
    setSelectedSessionId(null)
    setSheet(null)
    setSheetError(null)
    setSheetNotFound(false)
    setDraftMarks({})
  }, [])

  /**
   * 选择授课时段：回到第 1 页并清空旧点名册。
   * @param value 类型：number；默认值：无；是否必填：必填（授课表时段 ID）
   * @returns 类型：void
   */
  const changeSession = useCallback((value: number): void => {
    setPage(1)
    setSelectedSessionId(value)
    setSheet(null)
    setSheetError(null)
    setSheetNotFound(false)
    setDraftMarks({})
  }, [])

  /**
   * 发起点名；后端返回 204 表示点名册已存在，同样按成功处理并刷新点名册。
   * @returns 类型：Promise<void>
   */
  const openSheet = useCallback(async (): Promise<void> => {
    if (selectedSessionId === null || opening) return
    setOpening(true)
    try {
      await openCourseAttendanceSheet(selectedSessionId, week)
      message.success(t('courseAttendance.openSuccess'))
      reloadSheet()
    } catch (err) {
      reportError(err)
    } finally {
      setOpening(false)
    }
  }, [selectedSessionId, week, opening, message, t, reloadSheet, reportError])

  /**
   * 修改单个学生的状态（只写入草稿，点击保存后才提交）。
   * @param student 类型：AttendanceStudent；默认值：无；是否必填：必填
   * @param next 类型：AttendanceMark；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const changeMark = useCallback((student: AttendanceStudent, next: AttendanceMark): void => {
    setDraftMarks((previous) => {
      const draft = { ...previous }
      // 改回原状态时从草稿中移除，避免提交无实际变化的记录
      if (next === student.mark) delete draft[student.student_id]
      else draft[student.student_id] = next
      return draft
    })
  }, [])

  /**
   * 整页批量标记：把当前页所有学生设为同一状态（仅草稿，仍需保存）。
   * @param mark 类型：AttendanceMark；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applyBulkMark = useCallback(
    (mark: AttendanceMark): void => {
      setDraftMarks(() => {
        const draft: Record<number, AttendanceMark> = {}
        for (const student of sheet?.students.data ?? []) {
          if (student.mark !== mark) draft[student.student_id] = mark
        }
        return draft
      })
    },
    [sheet],
  )

  /**
   * 保存本页修改：只提交本页状态确有变化的学生（1-200 条），成功后刷新统计与列表。
   * @returns 类型：Promise<void>
   */
  const saveMarks = useCallback(async (): Promise<void> => {
    if (selectedSessionId === null || !sheet || saving) return
    const changed: AttendanceStudentMark[] = []
    for (const student of sheet.students.data) {
      const next = draftMarks[student.student_id]
      if (next !== undefined && next !== student.mark) {
        changed.push({ student_id: student.student_id, mark: next })
      }
    }
    if (changed.length === 0) return
    if (changed.length > ATTENDANCE_MARK_BATCH_MAX) {
      message.error(
        t('courseAttendance.batchTooLarge', { max: ATTENDANCE_MARK_BATCH_MAX }),
      )
      return
    }
    setSaving(true)
    try {
      await updateCourseAttendanceMarks(selectedSessionId, week, { students: changed })
      message.success(t('courseAttendance.saveSuccess'))
      setDraftMarks({})
      reloadSheet()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }, [selectedSessionId, sheet, saving, draftMarks, message, t, week, reloadSheet, reportError])

  /** 教学周下拉项：1-20 */
  const weekOptions = useMemo(
    () =>
      Array.from({ length: TEACHING_WEEK_MAX - TEACHING_WEEK_MIN + 1 }, (_, index) => {
        const value = TEACHING_WEEK_MIN + index
        return { value, label: t('courseAttendance.weekValue', { n: value }) }
      }),
    [t],
  )

  /** 授课时段下拉项：课程名 + 星期 + 时间 + 地点 */
  const sessionOptions = useMemo(
    () =>
      sessions.map((entry) => ({
        value: entry.session_id,
        label: getSessionLabel(entry, t),
      })),
    [sessions, t],
  )

  /** 出勤状态文案（统一走 courseAttendance.mark_*） */
  const markLabel = useCallback(
    (mark: AttendanceMark): string => t(`${ATTENDANCE_MARK_LABEL_PREFIX}${mark}`),
    [t],
  )

  /** 出勤状态下拉项（顺序由 config 固定） */
  const markOptions = useMemo(
    () => ATTENDANCE_MARK_OPTIONS.map((mark) => ({ value: mark, label: markLabel(mark) })),
    [markLabel],
  )

  /** 本页已修改且仍需提交的学生（仅用于计数与保存按钮禁用态） */
  const changedMarks = useMemo<AttendanceStudentMark[]>(() => {
    if (!sheet) return []
    const changed: AttendanceStudentMark[] = []
    for (const student of sheet.students.data) {
      const next = draftMarks[student.student_id]
      if (next !== undefined && next !== student.mark) {
        changed.push({ student_id: student.student_id, mark: next })
      }
    }
    return changed
  }, [sheet, draftMarks])

  /** 批量标记菜单：整页设置为某一出勤状态 */
  const bulkMenu = useMemo(
    () => ({
      items: ATTENDANCE_MARK_OPTIONS.map((mark) => ({
        key: mark,
        label: t('courseAttendance.bulkSet', { mark: markLabel(mark) }),
      })),
      onClick: ({ key }: { key: string }) => applyBulkMark(key as AttendanceMark),
    }),
    [t, markLabel, applyBulkMark],
  )

  const columns = useMemo<ColumnsType<AttendanceStudent>>(
    () => [
      {
        title: t('courseAttendance.colStudentNo'),
        dataIndex: 'student_no',
        key: 'student_no',
        width: 160,
        render: (value: string | null) => value || t('common.unknown'),
      },
      {
        title: t('courseAttendance.colName'),
        dataIndex: 'name',
        key: 'name',
        width: 160,
        ellipsis: true,
        render: (value: string | null) => value || t('common.unknown'),
      },
      {
        title: t('courseAttendance.colMark'),
        dataIndex: 'mark',
        key: 'mark',
        width: 150,
        render: (_, record) => (
          <Select<AttendanceMark>
            size="small"
            style={{ width: 120 }}
            value={draftMarks[record.student_id] ?? record.mark}
            options={markOptions}
            onChange={(next) => changeMark(record, next)}
            aria-label={t('courseAttendance.colMark')}
          />
        ),
      },
      {
        title: t('courseAttendance.colUpdatedAt'),
        dataIndex: 'updated_at',
        key: 'updated_at',
        width: 180,
        render: (value: string | null | undefined) =>
          value ? formatDateTime(value, locale) : t('common.unknown'),
      },
    ],
    [t, locale, draftMarks, markOptions, changeMark],
  )

  /** 尚未选择授课时段时给出发起点名按钮的提示 */
  const openButtonTitle =
    selectedSessionId === null ? t('courseAttendance.selectSessionFirst') : undefined
  /** 学期输入已修改但防抖尚未生效：禁用时段选择，避免选到上一个学期的时段 */
  const semesterPending = semester.trim() !== appliedSemester

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('courseAttendance.title')}</h3>
          <div className="attendance-toolbar">
            <Input
              value={semester}
              allowClear
              maxLength={COURSE_ATTENDANCE_SEMESTER_MAX_LENGTH}
              placeholder={t('courseAttendance.semesterPlaceholder')}
              aria-label={t('courseAttendance.semester')}
              style={{ width: 170 }}
              onChange={(event) => changeSemester(event.target.value)}
              onPressEnter={() => setAppliedSemester(semester.trim())}
              disabled={saving || opening}
            />
            <Select<number>
              value={week}
              options={weekOptions}
              style={{ width: 116 }}
              aria-label={t('courseAttendance.week')}
              onChange={changeWeek}
              disabled={saving || opening}
            />
            <Select<number>
              showSearch
              optionFilterProp="label"
              loading={sessionsLoading}
              value={selectedSessionId ?? undefined}
              options={sessionOptions}
              placeholder={t('courseAttendance.sessionPlaceholder')}
              aria-label={t('courseAttendance.session')}
              className="attendance-session-select"
              style={{ width: 320 }}
              onChange={changeSession}
              disabled={saving || opening || semesterPending || sessionsLoading || !appliedSemester}
            />
            <Button
              type="primary"
              title={openButtonTitle}
              loading={opening}
              disabled={selectedSessionId === null || saving || semesterPending || sessionsLoading}
              onClick={() => void openSheet()}
            >
              {t('courseAttendance.openSheet')}
            </Button>
            <Button
              icon={<ReloadOutlined />}
              loading={sessionsLoading || sheetLoading}
              onClick={refreshAll}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </header>

        <div className="panel-card-body">
          {sessionsError && (
            <ErrorState
              message={sessionsError}
              onRetry={refreshAll}
              style={{ marginBottom: 16 }}
            />
          )}

          {selectedSessionId === null ? (
            sessionsLoading ? (
              <div className="attendance-loading">
                <Spin />
              </div>
            ) : (
              <div className="attendance-empty">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    !appliedSemester || semesterPending
                      ? t('courseAttendance.selectHint')
                      : sessions.length === 0
                        ? t('courseAttendance.noSessions', { week })
                        : t('courseAttendance.sessionPlaceholder')
                  }
                />
              </div>
            )
          ) : sheetError ? (
            <ErrorState message={sheetError} onRetry={reloadSheet} />
          ) : sheetNotFound ? (
            <Alert
              type="info"
              showIcon
              title={t('courseAttendance.sheetNotFound')}
              description={t('courseAttendance.sheetNotFoundHint')}
              action={
                <Button
                  type="primary"
                  size="small"
                  loading={opening}
                  onClick={() => void openSheet()}
                >
                  {t('courseAttendance.openSheet')}
                </Button>
              }
            />
          ) : sheet === null ? (
            <div className="attendance-loading">
              <Spin />
            </div>
          ) : (
            <>
              <div className="attendance-summary">
                <div className="attendance-summary-meta">
                  <strong>{t('courseAttendance.sheetTitle')}</strong>
                  <span className="cell-sub">
                    {t('courseAttendance.openedAtValue', {
                      time: formatDateTime(sheet.opened_at, locale),
                    })}
                  </span>
                  <span className="cell-sub">
                    {t('courseAttendance.rosterTotal', { total: sheet.students.total })}
                  </span>
                </div>
                <div className="attendance-counts" aria-label={t('courseAttendance.counts')}>
                  <span className="attendance-counts-label">
                    {t('courseAttendance.counts')}
                  </span>
                  {ATTENDANCE_MARK_OPTIONS.map((mark) => (
                    <span key={mark} className="attendance-count">
                      <Tag color={ATTENDANCE_MARK_COLOR[mark]}>{markLabel(mark)}</Tag>
                      <strong className="attendance-count-value">{sheet.counts[mark]}</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="attendance-actions">
                <DataTransfer key={`${selectedSessionId}-${week}`} {...attendanceTransfer(selectedSessionId, week)}
                  disabled={sheetLoading || saving || !!changedMarks.length} onImported={reloadSheet} />
                <span className="attendance-dirty-hint">
                  {t('courseAttendance.dirtyCount', { n: changedMarks.length })}
                </span>
                <div className="attendance-actions-buttons">
                  <Dropdown
                    menu={bulkMenu}
                    trigger={['click']}
                    disabled={saving || sheet.students.data.length === 0}
                  >
                    <Button disabled={saving || sheet.students.data.length === 0}>
                      {t('courseAttendance.bulkMark')}
                    </Button>
                  </Dropdown>
                  <Button
                    disabled={saving || changedMarks.length === 0}
                    onClick={() => setDraftMarks({})}
                  >
                    {t('courseAttendance.resetChanges')}
                  </Button>
                  <Button
                    type="primary"
                    loading={saving}
                    disabled={changedMarks.length === 0}
                    onClick={() => void saveMarks()}
                  >
                    {t('courseAttendance.saveMarks')}
                  </Button>
                </div>
              </div>

              <Table<AttendanceStudent>
                rowKey="student_id"
                loading={sheetLoading}
                columns={columns}
                dataSource={sheet.students.data}
                locale={{ emptyText: t('courseAttendance.noStudents') }}
                scroll={{ x: 720 }}
                rowClassName={(record) =>
                  draftMarks[record.student_id] !== undefined &&
                  draftMarks[record.student_id] !== record.mark
                    ? 'attendance-row-dirty'
                    : ''
                }
                pagination={{
                  current: page,
                  pageSize: COURSE_ATTENDANCE_PAGE_SIZE,
                  total: sheet.students.total,
                  showSizeChanger: false,
                  showQuickJumper: true,
                  showTotal: (total: number) =>
                    formatPaginationTotal(t, total, COURSE_ATTENDANCE_PAGE_SIZE),
                  onChange: (nextPage: number) => {
                    setDraftMarks({})
                    setPage(nextPage)
                  },
                }}
              />
            </>
          )}
        </div>
      </section>
    </div>
  )
}
