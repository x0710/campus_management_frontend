import { derived, field } from '../../store/hpw/state'
import { db, day, now, time } from '../../store/hpw/data'
import { me, requireLogin } from './useSession'
import { checkInStreak } from '../../utils/hpw/activity'
import { loadDailyQuote, localQuote } from '../../api/hpw/dailyQuote'

export const today = derived(() => day(new Date(time.value)))
export const myCheckIns = derived(() => db.checkins.filter((item) => item.user_id === me.value?.id))
export const todayCheckIn = derived(() => myCheckIns.value.find((item) => item.day === today.value))
export const checkInDays = derived(() => new Set(myCheckIns.value.map((item) => item.day)).size)
export const streak = derived(() =>
  checkInStreak(
    myCheckIns.value.map((item) => item.day),
    today.value,
  ),
)
export const quotePendingDay = field('')

export function checkIn() {
  if (!requireLogin() || !me.value) return false
  time.value = Date.now()
  const date = today.value
  const userId = me.value.id
  if (db.checkins.some((item) => item.user_id === userId && item.day === date)) return false
  const createdAt = now()
  // Save first. A slow or unavailable sentence service never delays check-in.
  db.checkins.push({ user_id: userId, day: date, created_at: createdAt, quote: localQuote(date) })
  quotePendingDay.value = date
  void loadDailyQuote(date)
    .then((quote) => {
      const record = db.checkins.find(
        (item) => item.user_id === userId && item.day === date && item.created_at === createdAt,
      )
      if (record) record.quote = quote
    })
    .finally(() => {
      if (quotePendingDay.value === date) quotePendingDay.value = ''
    })
  return true
}
