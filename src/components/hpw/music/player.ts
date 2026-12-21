// 播放器状态（单例）：一个 <audio> + 一组响应式状态，所有界面共用。
import { derived, field, subscribe } from '../../../store/hpw/state'
import {
  clearPlaylistCache,
  currentPlaylistId,
  loadLyric,
  loadPlaylist,
  resolveSong,
  savePlaylistCache,
  themeStartId,
  type Track,
} from './service'
import { themeId, orbisVariant } from '../../../config/hpw/themes'

/* 初始音量：10（10%）。用户拖过音量条后以本机存的为准 */
const DEFAULT_VOLUME = 0.1

const audio = typeof Audio !== 'undefined' ? new Audio() : null
if (audio && (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
  ;(window as unknown as { __playerAudio?: HTMLAudioElement }).__playerAudio = audio
}
if (audio) {
  audio.preload = 'metadata'
  audio.volume = DEFAULT_VOLUME
}

export const tracks = field<Track[]>([])
export const index = field(-1)
export const playing = field(false)
export const currentTime = field(0)
export const duration = field(0)
export const volume = field(DEFAULT_VOLUME)

/**
 * 悬浮播放器是否显示。
 * 规则：**第一次进站默认显示**；用户手动隐藏过就记住（本机 localStorage）。
 */
const VISIBLE_KEY = 'campus-wall-player-visible'
function readVisible(): boolean {
  try {
    return localStorage.getItem(VISIBLE_KEY) !== '0'
  } catch {
    return true
  }
}
export const playerVisible = field(readVisible())
export function togglePlayerVisible() {
  playerVisible.value = !playerVisible.value
  if (!playerVisible.value) playerPanelOpen.value = false
  try {
    localStorage.setItem(VISIBLE_KEY, playerVisible.value ? '1' : '0')
  } catch {
    /* ignore */
  }
}

/** 播放器面板是否展开（点唱片才展开，顶栏图标只管显隐） */
export const playerPanelOpen = field(false)
export function openPlayerPanel() {
  playerPanelOpen.value = true
  void ensurePlaylist()
}
export function closePlayerPanel() {
  playerPanelOpen.value = false
}
export function togglePlayerPanel() {
  if (playerPanelOpen.value) closePlayerPanel()
  else openPlayerPanel()
}
const MUTED_KEY = 'campus-wall-player-muted'
function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}
export const muted = field(readMuted())
export const loading = field(false)
export const error = field('')
/** 歌单加载失败（和单曲播放失败区分开）：disc 态也要能把它显示出来 */
export const playlistError = field('')
export const lyric = field('')
export const sourceLabel = field('')

/** 版权原因播不了（url 404 / 试听片段）的曲目，跳过时用 */
const failed = new Set<string>()
/** 已经为这首歌重新解析过一次直链 */
const recovered = new Set<string>()

export const track = derived<Track | null>(() => tracks.value[index.value] || null)
export const ready = derived(() => tracks.value.length > 0)
export const progress = derived(() => (duration.value > 0 ? currentTime.value / duration.value : 0))

function readVolume() {
  try {
    const raw = localStorage.getItem('campus-wall-player-volume')
    if (raw !== null && !Number.isNaN(Number(raw))) volume.value = Math.min(1, Math.max(0, Number(raw)))
  } catch {
    /* ignore */
  }
}
readVolume()

if (audio) {
  audio.volume = volume.value
  audio.muted = muted.value
  audio.addEventListener('timeupdate', () => {
    currentTime.value = audio.currentTime || 0
  })
  audio.addEventListener('durationchange', () => {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
  })
  audio.addEventListener('loadedmetadata', () => {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
  })
  audio.addEventListener('play', () => {
    playing.value = true
  })
  audio.addEventListener('pause', () => {
    playing.value = false
  })
  audio.addEventListener('ended', () => {
    next(true)
  })
  audio.addEventListener('error', () => {
    const current = track.value
    if (!current) return

    const giveUp = () => {
      failed.add(current.id)
      error.value = `「${current.name}」暂时播不了（多半是版权限制）`
      if (failed.size < tracks.value.length) next(true)
      else {
        playing.value = false
        error.value = '歌单里这些歌都播不了，换个歌单试试'
      }
    }

    // 第一次失败先别急着跳过：缓存的播放地址可能过期了（中转被限流/换域名），
    // 按歌曲 id 重新解析一次新的直链再试
    if (!recovered.has(current.id)) {
      recovered.add(current.id)
      void (async () => {
        const fresh = await resolveSong(current.id)
        if (fresh?.url && fresh.url !== current.url) {
          const i = tracks.value.findIndex((item) => item.id === current.id)
          if (i >= 0)
            tracks.value[i] = { ...tracks.value[i], url: fresh.url, lrc: fresh.lrc || tracks.value[i].lrc }
          savePlaylistCache(currentPlaylistId(), tracks.value)
          if (audio) {
            error.value = ''
            audio.src = fresh.url
            void audio.play().catch(() => {
              playing.value = false
            })
          }
          return
        }
        giveUp()
      })()
      return
    }
    giveUp()
  })
}

/** 首次打开面板时加载歌单。 */
const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const env = (key: string) => nodeEnv[key] || metaEnv[key]

/** 进入页面默认选中哪首：?track= 、VITE_MUSIC_START、上次播放，最后才是第一首。支持歌曲 id / 歌名 / 序号(从 1 开始)。 */
function preferredIndex(list: Track[]): number {
  let wanted = ''
  try {
    wanted = new URLSearchParams(location.search).get('track') || ''
  } catch {
    /* ignore */
  }
  if (!wanted) wanted = env('VITE_MUSIC_START') || ''
  if (wanted) {
    const byId = list.findIndex((item) => item.id === wanted || item.name === wanted)
    if (byId >= 0) return byId
    const asIndex = Number(wanted)
    if (Number.isInteger(asIndex) && asIndex >= 1 && asIndex <= list.length) return asIndex - 1
  }
  // 主题自带的「入场曲」优先于「上次播放」
  const themed = themeStartId(themeId.value, orbisVariant.value)
  const themedIndex = themed ? list.findIndex((item) => item.id === themed) : -1
  if (themedIndex >= 0) return themedIndex
  try {
    const last = localStorage.getItem('campus-wall-player-track') || ''
    if (last) {
      const lastIndex = list.findIndex((item) => item.id === last || item.name === last)
      if (lastIndex >= 0) return lastIndex
    }
  } catch {
    /* ignore */
  }
  return 0
}

function rememberTrack(id: string) {
  try {
    localStorage.setItem('campus-wall-player-track', id)
  } catch {
    /* ignore */
  }
}

export async function ensurePlaylist(force = false): Promise<void> {
  if (loading.value) return
  if (tracks.value.length && !force) return
  loading.value = true
  try {
    const result = await loadPlaylist()
    let list = result.tracks
    // 主题入场曲不在歌单里时，单独取一首插到最前面
    const themed = themeStartId(themeId.value, orbisVariant.value)
    if (themed && !list.some((item) => item.id === themed)) {
      const extra = await resolveSong(themed)
      if (extra) list = [extra, ...list]
    }
    tracks.value = list
    sourceLabel.value = result.source
    if (index.value < 0) index.value = preferredIndex(list)
    playlistError.value = ''
  } catch (err) {
    // 不写进 error：error 是「这首播不了」，歌单失败要能在收起态单独展示
    playlistError.value = (err as Error).message || '拿不到歌单'
  } finally {
    loading.value = false
  }
}

/**
 * 首次用户手势后自动播放。
 * 浏览器不允许无交互自动出声（Chrome/Safari 都会拦），所以做成「页面第一次点击/按键时开始播」。
 * 默认开启，VITE_MUSIC_AUTOPLAY=0 或 ?autoplay=0 关掉。
 */
let autoArmed = false
export function autoplayEnabled(): boolean {
  // 离线单文件（file:// 打开）不自动播放：连不上网络，只会白等
  if (typeof location !== 'undefined' && location.protocol === 'file:') return false
  try {
    const fromUrl = new URLSearchParams(location.search).get('autoplay')
    if (fromUrl === '0' || fromUrl === 'false') return false
  } catch {
    /* ignore */
  }
  const flag = env('VITE_MUSIC_AUTOPLAY')
  return !(flag === '0' || flag === 'false')
}

/**
 * 换主题时立刻切到该主题的入场曲（正在播就接着播，暂停就只切选中）。
 */
async function switchToThemeStart(theme: string): Promise<void> {
  const wanted = themeStartId(theme, orbisVariant.value)
  if (!wanted) return
  if (!tracks.value.length) await ensurePlaylist()
  if (!tracks.value.length) return
  let at = tracks.value.findIndex((item) => item.id === wanted)
  if (at < 0) {
    const extra = await resolveSong(wanted)
    if (!extra) return
    tracks.value = [extra, ...tracks.value]
    at = 0
  }
  if (at === index.value && audio?.src && playing.value) return
  // 换主题就自动放这个主题的入场曲（不管之前是暂停还是播放）
  markAutoplayed()
  playIndex(at, true)
}

// 主题切换（个人设置里点一下）就换歌
subscribe(themeId, (id) => {
  void switchToThemeStart(id)
})
// 月读的四套样式各有入场曲：换样式也要立刻播
subscribe(orbisVariant, () => {
  void switchToThemeStart(themeId.value)
})

const AUTOPLAY_FLAG = 'campus-wall-autoplay-done'

/** 本次会话是否已经自动播放过（刷新/切页不重复触发出声） */
function alreadyAutoplayed(): boolean {
  try {
    return sessionStorage.getItem(AUTOPLAY_FLAG) === '1'
  } catch {
    return false
  }
}
function markAutoplayed() {
  try {
    sessionStorage.setItem(AUTOPLAY_FLAG, '1')
  } catch {
    /* ignore */
  }
}

export function retryPlaylist(): void {
  clearPlaylistCache(currentPlaylistId())
  tracks.value = []
  index.value = -1
  failed.clear()
  recovered.clear()
  void ensurePlaylist(true).then(() => {
    if (tracks.value.length) playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, true)
  })
}

export function armAutoPlay(): void {
  // 用户把播放器隐藏了（且已记住），就别在后台擅自出声
  if (!playerVisible.value) return
  if (autoArmed || typeof document === 'undefined') return
  autoArmed = true

  const armGesture = () => {
    const start = () => {
      document.removeEventListener('pointerdown', start, true)
      document.removeEventListener('keydown', start, true)
      void (async () => {
        await ensurePlaylist()
        if (!tracks.value.length || playing.value) return
        playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, true)
      })()
    }
    document.addEventListener('pointerdown', start, true)
    document.addEventListener('keydown', start, true)
  }

  void (async () => {
    // 先把歌单准备好（有本地缓存就走缓存），刷新时至少能看到当前曲目
    await ensurePlaylist()
    if (!tracks.value.length) {
      armGesture()
      return
    }
    // 不允许出声（离线单文件 / 刷新过）时：只把歌准备好，点一下就能播
    if (!autoplayEnabled() || alreadyAutoplayed()) {
      if (!playing.value) playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, false)
      return
    }
    markAutoplayed()
    playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, true)
    await new Promise((resolve) => window.setTimeout(resolve, 800))
    if (audio && !audio.paused) return
    armGesture()
  })()
}

export function playIndex(i: number, autoplay = true): void {
  if (!audio || !tracks.value[i]) return
  const same = i === index.value && audio.src
  index.value = i
  const current = tracks.value[i]
  if (!same) {
    error.value = ''
    rememberTrack(current.id)
    audio.src = current.url
    duration.value = 0
    currentTime.value = 0
    lyric.value = '' // 先清空，别让上一首的歌词挂在新歌上
    void loadLyric(current).then((text) => {
      if (track.value?.id === current.id) lyric.value = text
    })
    setMediaSession(current)
  }
  if (autoplay)
    void audio.play().catch(() => {
      playing.value = false
    })
}

export function toggle(): void {
  if (!audio) return
  if (!tracks.value.length) {
    // 歌单还没拿到（离线包 / 中转失败）：先拉，成功了再播，别让按钮点了没反应
    void ensurePlaylist().then(() => {
      if (tracks.value.length) playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, true)
    })
    return
  }
  if (!audio.src) {
    playIndex(index.value < 0 ? preferredIndex(tracks.value) : index.value, true)
    return
  }
  if (audio.paused)
    void audio.play().catch(() => {
      playing.value = false
    })
  else audio.pause()
}

export function next(auto = false): void {
  if (!tracks.value.length) return
  const start = index.value < 0 ? 0 : index.value
  for (let step = 1; step <= tracks.value.length; step += 1) {
    const candidate = (start + step) % tracks.value.length
    if (auto && failed.has(tracks.value[candidate].id)) continue
    playIndex(candidate)
    return
  }
}

export function prev(): void {
  if (!tracks.value.length) return
  const start = index.value < 0 ? 0 : index.value
  playIndex((start - 1 + tracks.value.length) % tracks.value.length)
}

export function seek(ratio: number): void {
  if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return
  const clamped = Math.min(1, Math.max(0, ratio))
  audio.currentTime = clamped * audio.duration
  currentTime.value = audio.currentTime
}

export function setVolume(value: number): void {
  const clamped = Math.min(1, Math.max(0, value))
  volume.value = clamped
  if (audio) audio.volume = clamped
  if (audio && clamped > 0 && audio.muted) {
    audio.muted = false
    muted.value = false
  }
  try {
    localStorage.setItem('campus-wall-player-volume', String(clamped))
  } catch {
    /* ignore */
  }
}

export function toggleMute(): void {
  if (!audio) return
  // 静音中，或音量被拖到 0：点一下就恢复声音
  if (audio.muted || volume.value === 0) {
    audio.muted = false
    muted.value = false
    if (volume.value === 0) setVolume(0.4)
    return
  }
  audio.muted = true
  muted.value = true
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function setMediaSession(current: Track) {
  if (!('mediaSession' in navigator) || !current) return
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.name,
      artist: current.artist,
      album: '校园墙 · 网易云歌单',
      artwork: current.cover ? [{ src: current.cover, sizes: '512x512', type: 'image/jpeg' }] : [],
    })
    navigator.mediaSession.setActionHandler('play', () => toggle())
    navigator.mediaSession.setActionHandler('pause', () => toggle())
    navigator.mediaSession.setActionHandler('nexttrack', () => next())
    navigator.mediaSession.setActionHandler('previoustrack', () => prev())
  } catch {
    /* 浏览器不支持就算了 */
  }
}

subscribe(muted, (value) => {
  if (audio) audio.muted = value
  try {
    localStorage.setItem(MUTED_KEY, value ? '1' : '0')
  } catch {
    /* ignore */
  }
})
