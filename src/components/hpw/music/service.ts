// 音乐数据层：网易云歌单（经 Meting 接口），没有后端、不需要登录。
// ------------------------------------------------------------
// Meting 是个把各家音乐平台的歌单转成统一 JSON 的小服务：
//   GET {BASE}?server=netease&type=playlist&id=<歌单ID>
//     -> [{ name, artist, url, pic, lrc }]
//   url  是可直接塞进 <audio> 的地址（会 302 到 music.126.net 的 mp3）
//   lrc  是 LRC 文本（纯文本，按行 [mm:ss.xx]）
//
// 所以前端就能接歌单：拿列表 → 逐首播 → 需要时再拉歌词。
// 注意：网易云有版权/VIP 限制的歌，url 会返回 404 或极短的试听文件，
// 播放器里会把这类歌标成「不可播放」并自动跳到下一首。
//
// 换歌单：.env 里设 VITE_MUSIC_PLAYLIST=<歌单ID>，或地址栏加 ?playlist=<歌单ID> 临时试听。
// 换中转：.env 里设 VITE_MUSIC_API=<Meting 地址>。

export interface Track {
  id: string
  name: string
  artist: string
  url: string
  cover: string
  lrc: string
}

export interface MusicSource {
  tracks: Track[]
  /** 歌单来源标识，界面上标注用 */
  source: string
}

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const env = (key: string) => nodeEnv[key] || metaEnv[key]

/** Meting 中转地址列表：第一个失败会依次往后试。 */
const ENDPOINTS = [
  env('VITE_MUSIC_API'),
  'https://api.injahow.cn/meting/',
  // 公共实例会限流（返回「请求次数已达上限」），多备一个能接上的
  'https://api.qijieya.cn/meting/',
  'https://api.i-meto.com/meting/',
].filter((item): item is string => Boolean(item && item.trim()))

/** 默认歌单：用户指定的网易云歌单 808288807，可在 .env 覆盖 */
export const DEFAULT_PLAYLIST = env('VITE_MUSIC_PLAYLIST') || '808288807'

export function currentPlaylistId(): string {
  try {
    const fromUrl = new URLSearchParams(location.search).get('playlist')
    if (fromUrl && /^\d+$/.test(fromUrl)) return fromUrl
  } catch {
    /* ignore */
  }
  return DEFAULT_PLAYLIST
}

interface MetingRow {
  name?: string
  title?: string
  artist?: string
  author?: string
  url?: string
  pic?: string
  lrc?: string
  id?: string | number
}

function base(endpoint: string) {
  return endpoint.replace(/\?+$/, '')
}

function withQuery(endpoint: string, params: Record<string, string>) {
  const query = new URLSearchParams(params).toString()
  return base(endpoint).includes('?') ? `${base(endpoint)}&${query}` : `${base(endpoint)}?${query}`
}

function trackId(row: MetingRow, index: number) {
  const fromUrl = String(row.url || '').match(/[?&]id=(\d+)/)
  if (fromUrl) return fromUrl[1]
  if (row.id !== undefined) return String(row.id)
  return `track-${index}`
}

/** 拉歌单，按 ENDPOINTS 顺序回退。 */
/* ---------- 本地缓存：Meting 公共实例会限流（"请求次数已达上限"），断网也会失败 ---------- */
const PLAYLIST_CACHE_PREFIX = 'campus-wall-playlist-cache:'
const LYRIC_CACHE_PREFIX = 'campus-wall-lyric-cache:'
const CACHE_MAX_AGE_MS = 7 * 24 * 3600 * 1000

interface PlaylistCache {
  savedAt: number
  tracks: Track[]
}

function readPlaylistCache(id: string): PlaylistCache | null {
  try {
    const raw = localStorage.getItem(PLAYLIST_CACHE_PREFIX + id)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlaylistCache
    if (!Array.isArray(parsed?.tracks) || !parsed.tracks.length) return null
    return parsed
  } catch {
    return null
  }
}

export function savePlaylistCache(id: string, tracks: Track[]) {
  try {
    localStorage.setItem(PLAYLIST_CACHE_PREFIX + id, JSON.stringify({ savedAt: Date.now(), tracks }))
  } catch {
    /* 配额满了就算了 */
  }
}

export function clearPlaylistCache(id: string) {
  try {
    localStorage.removeItem(PLAYLIST_CACHE_PREFIX + id)
  } catch {
    /* ignore */
  }
}

function readLyricCache(id: string): string | null {
  try {
    return localStorage.getItem(LYRIC_CACHE_PREFIX + id)
  } catch {
    return null
  }
}

function writeLyricCache(id: string, text: string) {
  try {
    if (text.length < 4000) localStorage.setItem(LYRIC_CACHE_PREFIX + id, text)
  } catch {
    /* ignore */
  }
}

export async function loadPlaylist(id = currentPlaylistId(), signal?: AbortSignal): Promise<MusicSource> {
  let lastError: unknown = null
  for (const endpoint of ENDPOINTS) {
    const url = withQuery(endpoint, { server: 'netease', type: 'playlist', id })
    try {
      const response = await fetch(url, { signal })
      if (!response.ok) throw new Error(`歌单请求失败（${response.status}）`)
      const rows = (await response.json()) as MetingRow[]
      if (!Array.isArray(rows) || !rows.length) throw new Error('歌单是空的')
      const tracks: Track[] = rows
        .filter((row) => row.url)
        .map((row, index) => ({
          id: trackId(row, index),
          name: row.name || row.title || '未知曲目',
          artist: row.artist || row.author || '未知歌手',
          url: String(row.url),
          cover: row.pic || '',
          lrc: row.lrc || '',
        }))
      if (!tracks.length) throw new Error('歌单里没有可播放的曲目')
      savePlaylistCache(id, tracks)
      return { tracks, source: new URL(endpoint).host }
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error
      lastError = error
    }
  }
  // 全部中转都失败（限流 / 断网）：有本地缓存就先放缓存，别让播放器空着
  const cached = readPlaylistCache(id)
  if (cached && Date.now() - cached.savedAt < CACHE_MAX_AGE_MS) {
    return { tracks: cached.tracks, source: '本地缓存' }
  }
  throw new Error(`拿不到歌单：${(lastError as Error)?.message || '所有中转都不可用'}`)
}

/* 每个主题进入时先放的那首（用户指定，网易云歌曲 id） */
const THEME_START: Record<string, string> = {
  silver: '1921984875',
  return: '2117884990',
  relic: '3438048323',
  orbis: '3340112782',
  frog: '3442747167',
}

/* 月读的四套样式各有一首入场曲 */
const ORBIS_START: Record<string, string> = {
  space: '3340112782',
  matsuri: '3340107499',
  devil: '3340114785',
  k168: '3340112781',
}

export function themeStartId(theme: string, orbisStyle = 'space'): string {
  if (theme === 'orbis') return ORBIS_START[orbisStyle] || ORBIS_START.space
  return THEME_START[theme] || ''
}

/** 按歌曲 id 取单曲信息（主题首曲不在歌单里时用）；失败返回 null，不抛错。 */
export async function resolveSong(id: string): Promise<Track | null> {
  for (const endpoint of ENDPOINTS) {
    try {
      const response = await fetch(withQuery(endpoint, { server: 'netease', type: 'song', id }))
      if (!response.ok) continue
      const rows = (await response.json()) as MetingRow[] | MetingRow
      const row = Array.isArray(rows) ? rows[0] : rows
      if (!row || !row.url) continue
      return {
        id,
        name: row.name || row.title || '未知曲目',
        artist: row.artist || row.author || '未知歌手',
        url: String(row.url),
        cover: row.pic || '',
        lrc: row.lrc || '',
      }
    } catch {
      /* 换下一个中转 */
    }
  }
  return null
}

const lyricCache = new Map<string, string>()

/** 歌词按曲目懒加载 + 缓存；没有歌词返回空串。 */
export async function loadLyric(track: Track): Promise<string> {
  if (!track.lrc) return ''
  const cached = lyricCache.get(track.id)
  if (cached !== undefined) return cached
  const disk = readLyricCache(track.id)
  if (disk !== null) {
    lyricCache.set(track.id, disk)
    return disk
  }
  try {
    const response = await fetch(track.lrc)
    if (!response.ok) return ''
    const text = await response.text()
    lyricCache.set(track.id, text)
    writeLyricCache(track.id, text)
    return text
  } catch {
    return ''
  }
}
