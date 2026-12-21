import type { DailyQuote } from '../../types/hpw'

const localQuotes = [
  '把今天的一点快乐，留给未来的自己。',
  '不必急着发光，认真生活也很了不起。',
  '给自己一点时间，也给新的可能留一扇门。',
  '愿你今天的努力，也有温柔的回声。',
  '课表之外，也记得留一点时间给喜欢的事。',
  '慢慢走，沿途总有值得停下来的风景。',
  '愿今天的你，比昨天多一点自在。',
  '小小的进步，也值得好好庆祝。',
  '和世界聊一句，也别忘了听听自己。',
  '新的一天，把好奇心装进口袋。',
]
export function localQuote(date: string): DailyQuote {
  const index = Math.abs(Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000)) % localQuotes.length
  return { text: localQuotes[index], source: '校园寄语', author: '', provider: 'local' }
}
const cacheKey = 'campus-wall-daily-quotes-v1'
const requests = new Map<string, Promise<DailyQuote>>()
function validQuote(value: unknown): value is DailyQuote {
  const q = value as DailyQuote | null
  return (
    !!q &&
    q.provider === 'hitokoto' &&
    typeof q.text === 'string' &&
    q.text.length > 0 &&
    q.text.length <= 100 &&
    typeof q.source === 'string' &&
    typeof q.author === 'string' &&
    (q.uuid === undefined || typeof q.uuid === 'string')
  )
}
export function loadDailyQuote(date: string): Promise<DailyQuote> {
  if (requests.has(date)) return requests.get(date)!
  const promise = (async () => {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) || '{}')
      if (validQuote(saved[date])) return saved[date] as DailyQuote
    } catch {
      /* Quote caching is optional. */
    }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 1800)
    try {
      const response = await fetch(
        'https://v1.hitokoto.cn/?c=a&c=d&c=i&encode=json&min_length=8&max_length=40',
        { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' },
      )
      if (!response.ok) throw new Error('quote unavailable')
      const value = await response.json()
      if (typeof value.hitokoto !== 'string' || !value.hitokoto.trim() || value.hitokoto.length > 100)
        throw new Error('invalid quote')
      const quote: DailyQuote = {
        text: value.hitokoto.trim(),
        source: typeof value.from === 'string' ? value.from.slice(0, 80) : '一言',
        author: typeof value.from_who === 'string' ? value.from_who.slice(0, 60) : '',
        provider: 'hitokoto',
        uuid: typeof value.uuid === 'string' ? value.uuid.slice(0, 80) : undefined,
      }
      try {
        const previous = JSON.parse(localStorage.getItem(cacheKey) || '{}')
        const entries = Object.entries({ ...previous, [date]: quote })
          .filter(([key, q]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && validQuote(q))
          .sort(([a], [b]) => b.localeCompare(a))
          .slice(0, 14)
        localStorage.setItem(cacheKey, JSON.stringify(Object.fromEntries(entries)))
      } catch {
        /* A quote must never depend on available browser storage. */
      }
      return quote
    } catch {
      return localQuote(date)
    } finally {
      clearTimeout(timeout)
    }
  })()
  requests.set(date, promise)
  return promise
}
