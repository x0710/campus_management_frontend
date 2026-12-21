import { useMount } from '../../hooks/hpw/useMount'
import { Activity } from 'lucide-react'
import { db } from '../../store/hpw/data'
import { apiMode } from '../../composables/hpw/useSession'
import { wall, loadMyPosts } from '../../store/hpw/wall'
import { me } from '../../composables/hpw/useSession'
import { today } from '../../composables/hpw/useCheckIn'
import { activityByDay, activityLevel, calendarRange, shiftDay } from '../../utils/hpw/activity'
import type { ActivityEvent } from '../../types/hpw'
import { useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { useChange, useField, derived, afterPaint } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

const ActivityHeatmap = observer(function ActivityHeatmap() {
  const period = useField(180)
  const mode = useField<'all' | 'posts' | 'replies'>('all')
  const selectedDate = useField(today.value)
  const scroller = useRef<HTMLDivElement | null>(null)
  const grid = useRef<HTMLDivElement | null>(null)
  // API 模式：后端没有「我的回复」接口，只能从我的帖子推算发帖活动。
  const events = derived<ActivityEvent[]>(() =>
    apiMode.value
      ? wall.myPosts.map((p) => ({
          id: `post:${p.id}`,
          user_id: me.value?.id ?? 0,
          kind: 'post' as const,
          created_at: p.created_at,
        }))
      : db.activity,
  )
  const counts = derived(() => activityByDay(events.value, me.value?.id || -1))
  const modes = derived(() =>
    apiMode.value
      ? [
          { key: 'all', name: '全部' },
          { key: 'posts', name: '发帖' },
        ]
      : [
          { key: 'all', name: '全部' },
          { key: 'posts', name: '发帖' },
          { key: 'replies', name: '回复' },
        ],
  )
  const firstDate = derived(() => shiftDay(today.value, 1 - period.value))
  const calendar = derived(() => calendarRange(firstDate.value, today.value))
  const totals = derived(() =>
    [...counts.value]
      .filter(([date]) => date >= firstDate.value && date <= today.value)
      .reduce(
        (sum, [, count]) => ({
          posts: sum.posts + count.posts,
          replies: sum.replies + count.replies,
          activeDays: sum.activeDays + (count.posts + count.replies > 0 ? 1 : 0),
        }),
        { posts: 0, replies: 0, activeDays: 0 },
      ),
  )
  const selected = derived(() => counts.value.get(selectedDate.value) || { posts: 0, replies: 0 })
  const tooltip = useField<{ date: string; x: number; y: number; below: boolean } | null>(null)
  function value(date: string) {
    const count = counts.value.get(date)
    return !count
      ? 0
      : mode.value === 'posts'
        ? count.posts
        : mode.value === 'replies'
          ? count.replies
          : count.posts + count.replies
  }
  function level(date: string) {
    return activityLevel(value(date))
  }
  function label(date: string) {
    const count = counts.value.get(date) || { posts: 0, replies: 0 }
    return `${date}，${count.posts} 条帖子，${count.replies} 次回复`
  }
  function scrollToSelection() {
    const cell = grid.current?.querySelector<HTMLElement>(`[data-date="${selectedDate.value}"]`)
    if (cell && scroller.current)
      scroller.current.scrollLeft = Math.max(0, cell.offsetLeft - scroller.current.clientWidth + 40)
  }
  useChange(period.value, () => {
    if (selectedDate.value < firstDate.value) selectedDate.value = today.value
    tooltip.value = null
    void afterPaint(scrollToSelection)
  })
  useChange(me.value?.id, () => {
    selectedDate.value = today.value
    tooltip.value = null
    void afterPaint(scrollToSelection)
  })
  function selectDate(event: React.SyntheticEvent) {
    const date = (event.target as HTMLInputElement).value
    if (date >= firstDate.value && date <= today.value) {
      selectedDate.value = date
      void afterPaint(scrollToSelection)
    }
  }
  function showTooltip(event: React.MouseEvent | React.FocusEvent, date: string) {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    tooltip.value = {
      date,
      x: Math.min(innerWidth - 118, Math.max(118, rect.left + rect.width / 2)),
      y: rect.top < 105 ? rect.bottom + 10 : rect.top - 10,
      below: rect.top < 105,
    }
  }
  function navigate(event: React.KeyboardEvent, date: string) {
    const offsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }
    if (!(event.key in offsets) && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const target =
      event.key === 'Home'
        ? firstDate.value
        : event.key === 'End'
          ? today.value
          : shiftDay(date, offsets[event.key])
    selectedDate.value =
      target < firstDate.value ? firstDate.value : target > today.value ? today.value : target
    void afterPaint(() => {
      grid.current
        ?.querySelector<HTMLElement>(`[data-date="${selectedDate.value}"]`)
        ?.focus({ preventScroll: true })
      scrollToSelection()
    })
  }
  useMount(() => {
    if (apiMode.value && !wall.myPosts.length) void loadMyPosts()
    void afterPaint(scrollToSelection)
  })

  return (
    <>
      <section aria-label="我的活跃热力图" className="activity-panel">
        <div className="activity-heading">
          <h2>
            <Activity size={18} />
            活跃趋势热力图
          </h2>
          <span className="activity-update">即时统计</span>
        </div>
        <p className="activity-summary">
          <strong>{totals.value.posts}</strong> 条帖子 {!apiMode.value ? <span>·</span> : null}{' '}
          {!apiMode.value ? <strong>{totals.value.replies}</strong> : null}{' '}
          {!apiMode.value ? <span>次回复 ·</span> : null} <strong>{totals.value.activeDays}</strong> 个活跃日
        </p>
        <div className="activity-tools">
          <div aria-label="热力图统计内容" className="activity-modes">
            {modes.value.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={mode.value === item.key}
                className={clsx({ active: mode.value === item.key })}
                onClick={() => {
                  mode.value = item.key as typeof mode.value
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          <label className="activity-period">
            <span className="sr-only">统计时间范围</span>
            <select
              value={period.value}
              onChange={(event) => {
                period.value = Number(event.currentTarget.value)
              }}
              aria-label="统计时间范围"
            >
              <option value={180}>近 180 天</option>
              <option value={365}>近 365 天</option>
            </select>
          </label>
        </div>
        <div className="activity-calendar-wrap">
          <div aria-hidden="true" className="activity-weekdays">
            <span>日</span>
            <span>一</span>
            <span>二</span>
            <span>三</span>
            <span>四</span>
            <span>五</span>
            <span>六</span>
          </div>
          <div
            ref={scroller}
            tabIndex={0}
            aria-label={`近 ${period.value} 天活跃记录，可横向滚动；方向键切换日期`}
            className="activity-scroll"
            onScroll={() => {
              tooltip.value = null
            }}
          >
            <div
              style={{ '--weeks': calendar.value.weeks } as React.CSSProperties}
              className="activity-calendar"
            >
              <div ref={grid} className="activity-grid">
                {calendar.value.cells.map((date, index) => (
                  <Fragment key={date || `empty-${index}`}>
                    {date && date <= today.value ? (
                      <button
                        type="button"
                        data-date={date}
                        data-level={level(date)}
                        aria-label={label(date)}
                        aria-describedby={tooltip.value?.date === date ? 'activity-cell-tip' : undefined}
                        aria-pressed={selectedDate.value === date}
                        aria-current={date === today.value ? 'date' : undefined}
                        tabIndex={selectedDate.value === date ? 0 : -1}
                        className="activity-cell"
                        onClick={() => {
                          selectedDate.value = date
                        }}
                        onFocus={(event) => {
                          selectedDate.value = date
                          showTooltip(event, date)
                        }}
                        onBlur={() => {
                          tooltip.value = null
                        }}
                        onMouseEnter={(event) => {
                          showTooltip(event, date)
                        }}
                        onMouseLeave={() => {
                          tooltip.value = null
                        }}
                        onKeyDown={(event) => {
                          navigate(event, date)
                        }}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={clsx('activity-cell activity-unused', { 'activity-future': date })}
                      />
                    )}
                  </Fragment>
                ))}
              </div>
              <div aria-hidden="true" className="activity-months">
                {calendar.value.months.map((month) => (
                  <span
                    key={`${month.column}-${month.name}`}
                    style={{ gridColumn: `${month.column} / span 2` } as React.CSSProperties}
                  >
                    {month.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div aria-label="颜色从少到多表示 0、1至3、4至5、6至8、9次以上活动" className="activity-legend">
            {['= 0', '≤ 3', '≤ 5', '≤ 8', '> 8'].map((name, index) => (
              <span key={name}>
                <i data-level={index} aria-hidden="true" className="activity-cell" />
                {name}
              </span>
            ))}
          </div>
        </div>
        <div className="activity-day-detail">
          <label>
            <span className="sr-only">查看某天的活跃记录</span>
            <input
              type="date"
              aria-label="查看某天的活跃记录"
              value={selectedDate.value}
              min={firstDate.value}
              max={today.value}
              onChange={selectDate}
            />
          </label>
          <p aria-live="polite">
            {selected.value.posts} 条帖子<span>·</span>
            {selected.value.replies} 次回复
          </p>
        </div>
        <p className="activity-note">
          <span className="activity-gesture-hint">可横向滑动查看全部日期，点击方格查看明细。</span>
          {apiMode.value
            ? '只统计你在后端发布的帖子；后端没有「我的回复」接口，回复数不统计。'
            : '统计发帖与帖子回复；签到单独记录。内容删除后保留活动次数。'}
        </p>
      </section>
      {createPortal(
        <>
          {tooltip.value ? (
            <div
              id="activity-cell-tip"
              role="tooltip"
              style={{ left: `${tooltip.value.x}px`, top: `${tooltip.value.y}px` } as React.CSSProperties}
              className={clsx('activity-tooltip', { 'activity-tooltip-below': tooltip.value.below })}
            >
              <strong>{tooltip.value.date}</strong>
              <span>
                {counts.value.get(tooltip.value.date)?.posts || 0} 条帖子 ·{' '}
                {counts.value.get(tooltip.value.date)?.replies || 0} 次回复
              </span>
            </div>
          ) : null}
        </>,
        document.body,
      )}
    </>
  )
})

export default ActivityHeatmap
