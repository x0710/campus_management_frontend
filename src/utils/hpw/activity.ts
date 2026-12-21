import type { ActivityEvent } from '../../types/hpw'
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export function activityLevel(count: number) {
  return count <= 0 ? 0 : count <= 3 ? 1 : count <= 5 ? 2 : count <= 8 ? 3 : 4
}

export const shiftDay = (value: string, offset: number) =>
  new Date(Date.parse(`${value}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10)
export function activityByDay(events: ActivityEvent[], userId: number) {
  const counts = new Map<string, { posts: number; replies: number }>()
  const seen = new Set<string>()
  for (const event of events) {
    if (event.user_id !== userId || seen.has(event.id) || !Number.isFinite(Date.parse(event.created_at)))
      continue
    seen.add(event.id)
    const date = dateFormat.format(new Date(event.created_at))
    const count = counts.get(date) || { posts: 0, replies: 0 }
    if (event.kind === 'post') count.posts++
    else if (event.kind === 'reply') count.replies++
    counts.set(date, count)
  }
  return counts
}
export function checkInStreak(days: string[], today: string) {
  const signed = new Set(days)
  let cursor = signed.has(today) ? today : shiftDay(today, -1)
  let result = 0
  while (signed.has(cursor)) {
    result++
    cursor = shiftDay(cursor, -1)
  }
  return result
}
export function calendarYear(year: number) {
  const first = `${year}-01-01`
  const offset = new Date(`${first}T00:00:00Z`).getUTCDay()
  const last = `${year}-12-31`
  const count =
    Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000) + 1
  const weeks = Math.ceil((count + offset) / 7)
  return {
    weeks,
    cells: Array.from({ length: weeks * 7 }, (_, index) =>
      index < offset || index >= offset + count ? null : shiftDay(first, index - offset),
    ),
    months: Array.from({ length: 12 }, (_, month) => ({
      name: `${month + 1}月`,
      column:
        Math.floor(
          (offset +
            Math.round(
              (Date.parse(`${year}-${String(month + 1).padStart(2, '0')}-01T00:00:00Z`) -
                Date.parse(`${first}T00:00:00Z`)) /
                86400000,
            )) /
            7,
        ) + 1,
    })),
  }
}
export function calendarRange(first: string, last: string) {
  const offset = new Date(`${first}T00:00:00Z`).getUTCDay()
  const count =
    Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000) + 1
  const weeks = Math.ceil((count + offset) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, index) =>
    index < offset || index >= offset + count ? null : shiftDay(first, index - offset),
  )
  const monthColumns = new Map<number, string>()
  cells.forEach((date, index) => {
    if (date && (date === first || date.endsWith('-01')))
      monthColumns.set(Math.floor(index / 7) + 1, `${Number(date.slice(5, 7))}月`)
  })
  return { weeks, cells, months: [...monthColumns].map(([column, name]) => ({ name, column })) }
}
