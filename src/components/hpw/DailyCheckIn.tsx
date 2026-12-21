import { ArrowUpRight, CalendarCheck2, Check } from 'lucide-react'
import { me, apiMode } from '../../composables/hpw/useSession'
import {
  checkIn,
  today,
  todayCheckIn,
  checkInDays,
  streak,
  quotePendingDay,
} from '../../composables/hpw/useCheckIn'
import { localQuote } from '../../api/hpw/dailyQuote'
import { clsx } from 'clsx'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  compact?: boolean
  showActivityLink?: boolean
  className?: string
  onActivity?: () => void
}
const DailyCheckIn = observer(function DailyCheckIn(props: Props) {
  const showActivityLink = props.showActivityLink ?? true
  const quote = derived(() => todayCheckIn.value?.quote || localQuote(today.value))
  const quoteUrl = derived(() =>
    quote.value.uuid
      ? `https://hitokoto.cn/?uuid=${encodeURIComponent(quote.value.uuid)}`
      : 'https://hitokoto.cn/',
  )

  return (
    <>
      <section
        aria-label="每日签到"
        className={clsx(
          'checkin-panel',
          { 'checkin-compact': props.compact, 'checkin-done': todayCheckIn.value },
          props.className,
        )}
      >
        <div className="checkin-heading">
          <h2>
            <CalendarCheck2 size={17} />
            每日签到
          </h2>
          <span>{today.value.slice(5).replace('-', ' / ')}</span>
        </div>
        <div className="checkin-main">
          <div role="status" className="checkin-status">
            <strong>{todayCheckIn.value ? '今天已签到' : '今天，也来打个招呼。'}</strong>
            {me.value ? (
              <p>
                连续 <b>{streak.value}</b> 天<span>·</span>累计 <b>{checkInDays.value}</b> 天
              </p>
            ) : (
              <p>登录后，记录每一次到访。</p>
            )}
          </div>
          <button
            type="button"
            disabled={!!todayCheckIn.value}
            className="button primary checkin-button"
            onClick={() => {
              checkIn()
            }}
          >
            {todayCheckIn.value ? <Check size={16} /> : null}
            {todayCheckIn.value ? '已签到' : me.value ? '签到' : '登录签到'}
          </button>
        </div>
        {apiMode.value ? <p className="checkin-local-note">签到只记在本机浏览器，不会同步到后端。</p> : null}
        {!props.compact || todayCheckIn.value ? (
          <blockquote aria-busy={quotePendingDay.value === today.value} className="checkin-quote">
            <p>{quote.value.text}</p>
            <footer>
              {quote.value.provider === 'hitokoto' ? (
                <a href={quoteUrl.value} target="_blank" rel="noopener noreferrer">
                  {quote.value.author ? `${quote.value.author} · ` : ''}
                  {quote.value.source} <span>／ 一言</span>
                </a>
              ) : (
                <span>校园寄语</span>
              )}
              {quotePendingDay.value === today.value ? <small>一言加载中…</small> : null}
            </footer>
          </blockquote>
        ) : null}
        {showActivityLink ? (
          <button
            type="button"
            className="checkin-activity"
            onClick={() => {
              props.onActivity?.()
            }}
          >
            {me.value ? '查看我的活跃记录' : '开启我的校园记录'}
            <ArrowUpRight size={15} />
          </button>
        ) : null}
      </section>
    </>
  )
})

export default DailyCheckIn
