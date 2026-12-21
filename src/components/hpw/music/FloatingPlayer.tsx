import { useMount } from '../../../hooks/hpw/useMount'
import {
  Captions,
  GripHorizontal,
  ListMusic,
  MessageSquareText,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import ScatterCaption from './ScatterCaption'
import { themeId } from '../../../config/hpw/themes'
import {
  armAutoPlay,
  currentTime,
  duration,
  ensurePlaylist,
  error,
  formatTime,
  index,
  loading,
  lyric,
  muted,
  playerPanelOpen,
  playerVisible,
  playlistError,
  next,
  playing,
  playIndex,
  prev,
  progress,
  ready,
  retryPlaylist,
  seek,
  setVolume,
  sourceLabel,
  toggle,
  toggleMute,
  track,
  tracks,
  volume,
} from './player'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { useChange, useField, derived, afterPaint } from '../../../store/hpw/state'
import { observer } from 'mobx-react-lite'

const FloatingPlayer = observer(function FloatingPlayer() {
  const dragStart = useRef({
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    moved: false,
    rect: null as { left: number; top: number; right: number; bottom: number } | null,
  })
  const winDrag = useRef({ x: 0, y: 0, ox: 0, oy: 0 })
  const seeking = useRef(false)
  const resizeTimer = useRef(0)
  /* ---------- 主播放器：disc / pill / bar ---------- */
  const root = useRef<HTMLElement | null>(null)
  const pinned = playerPanelOpen
  const lyricsPill = useField(false)
  /* 悬停不再展开：之前一移进来就变成完整面板，唱片立刻被工具栏接管，
   导致收起态根本拖不动。现在只有点击才展开，拖动时保持小唱片。 */
  const state = derived(() => {
    if (!ready.value) return 'disc'
    if (pinned.value) return 'bar'
    return playing.value && lyricsPill.value ? 'pill' : 'disc'
  })
  function onDiscClick() {
    if (dragStart.current.moved) return
    pinned.value = !pinned.value
    if (pinned.value) void ensurePlaylist()
  }
  /* 点空白处收起 */
  function onDocPointerDown(event: PointerEvent) {
    if (!pinned.value) return
    const target = event.target as HTMLElement | null
    if (!target) return
    if (root.current?.contains(target) || target.closest('.fp-float')) return
    pinned.value = false
  }
  /* ---------- 本体的拖动（收起态） ---------- */
  interface WinPos {
    x: number
    y: number
  }
  function readStored<T extends WinPos>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return fallback
      const parsed = JSON.parse(raw) as Partial<WinPos>
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') return { ...fallback, ...parsed } as T
      return fallback
    } catch {
      return fallback
    }
  }
  function store(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* ignore */
    }
  }
  const pos = useField<WinPos>(readStored('campus-wall-player-pos', { x: 0, y: 0 }))
  const dragging = useField(false)
  /** 播放器与视口边缘至少留这么多，保证永远抓得到 */
  const EDGE = 8
  /** 把矩形限制在视口内，返回需要补的偏移量 */
  function nudgeIntoView(rect: { left: number; top: number; right: number; bottom: number }) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    let dx = 0
    let dy = 0
    if (rect.left < EDGE) dx = EDGE - rect.left
    else if (rect.right > vw - EDGE) dx = vw - EDGE - rect.right
    if (rect.top < EDGE) dy = EDGE - rect.top
    else if (rect.bottom > vh - EDGE) dy = vh - EDGE - rect.bottom
    return { dx, dy }
  }
  /** 位置校正：窗口变小、换设备、状态切换后都调用一次 */
  function clampPos() {
    const el = root.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const { dx, dy } = nudgeIntoView(rect)
    if (!dx && !dy) return
    pos.value = { x: pos.value.x + dx, y: pos.value.y + dy }
    store('campus-wall-player-pos', pos.value)
  }
  /** 双击唱片 / 面板标题：位置复位，拖飞了也能找回来 */
  function resetPos() {
    pos.value = { x: 0, y: 0 }
    store('campus-wall-player-pos', pos.value)
    clampPos()
  }
  function beginDrag(element: HTMLElement, event: React.PointerEvent) {
    element.setPointerCapture(event.pointerId)
    dragging.value = true
    const rect = root.current?.getBoundingClientRect()
    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      px: pos.value.x,
      py: pos.value.y,
      moved: false,
      rect: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null,
    }
  }
  /* 唱片：收起态和展开态都能从这里拖 */
  function onDragStart(event: React.PointerEvent) {
    beginDrag(event.currentTarget as HTMLElement, event)
  }
  /* 展开态：整块面板都可以拖（按钮、进度条、音量这些交互区除外） */
  function onShellDown(event: React.PointerEvent) {
    if (state.value !== 'bar') return
    const target = event.target as HTMLElement | null
    if (!target) return
    if (target.closest('button, input, .fp-progress, .fp-volume, .fp-disc, .fp-lyric-capsule')) return
    beginDrag(event.currentTarget as HTMLElement, event)
  }
  function onShellDblClick(event: React.MouseEvent) {
    // 只有拖空白处双击才复位，别把按钮点击吃掉
    const target = event.target as HTMLElement | null
    if (target?.closest('button, input, .fp-progress, .fp-volume, .fp-disc')) return
    resetPos()
  }
  function onDragMove(event: React.PointerEvent) {
    if (!dragging.value) return
    const dx = event.clientX - dragStart.current.x
    const dy = event.clientY - dragStart.current.y
    if (Math.abs(dx) + Math.abs(dy) > 4) dragStart.current.moved = true
    let nextX = dragStart.current.px + dx
    let nextY = dragStart.current.py + dy
    // 用起始矩形 + 位移算出「将要到达的矩形」，超界就夹住，永远不离开屏幕
    const start = dragStart.current.rect
    if (start) {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const width = start.right - start.left
      const height = start.bottom - start.top
      const minDx = EDGE - start.left
      const maxDx = vw - EDGE - start.right
      const minDy = EDGE - start.top
      const maxDy = vh - EDGE - start.bottom
      // 元素比视口还大时优先保证左上角可见
      nextX =
        dragStart.current.px +
        (width > vw - EDGE * 2 ? minDx : Math.min(Math.max(dx, minDx), Math.max(minDx, maxDx)))
      nextY =
        dragStart.current.py +
        (height > vh - EDGE * 2 ? minDy : Math.min(Math.max(dy, minDy), Math.max(minDy, maxDy)))
    }
    pos.value = { x: nextX, y: nextY }
  }
  function onDragEnd(event: React.PointerEvent) {
    if (!dragging.value) return
    dragging.value = false
    try {
      ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
    store('campus-wall-player-pos', pos.value)
  }
  /* ---------- 两个独立浮窗：播放列表 / 歌词 ---------- */
  const listOpen = useField(false)
  const lyricOpen = useField(false)
  const listPos = useField<WinPos>(readStored('campus-wall-player-list-pos', { x: -1, y: -1 }))
  const lyricPos = useField<WinPos>(readStored('campus-wall-player-lyric-pos', { x: -1, y: -1 }))
  /* 默认位置：列表放播放器正上方，歌词放播放器左边，互不遮挡 */
  function defaultPos(kind: 'list' | 'lyric'): WinPos {
    const gap = 12
    const rect = root.current?.getBoundingClientRect()
    if (kind === 'list') {
      const width = 306
      const height = Math.min(440, window.innerHeight - 120)
      if (rect) {
        return {
          x: Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12),
          y: Math.max(12, rect.top - height - gap),
        }
      }
      return { x: Math.max(12, window.innerWidth - width - 26), y: 120 }
    }
    const width = 360
    const height = 340
    if (rect) {
      return {
        x: Math.max(12, Math.min(rect.left - width - gap, window.innerWidth - width - 12)),
        y: Math.max(12, Math.min(rect.bottom - height, window.innerHeight - height - 12)),
      }
    }
    return { x: 320, y: 220 }
  }
  function openList() {
    listOpen.value = !listOpen.value
    if (!listOpen.value) return
    if (listPos.value.x < 0) listPos.value = defaultPos('list')
    void afterPaint(() => {
      listPos.value = clampWin(listPos.value, listEl.current, 306)
    })
    void ensurePlaylist()
  }
  function openLyric() {
    lyricOpen.value = !lyricOpen.value
    if (!lyricOpen.value) return
    if (lyricPos.value.x < 0) lyricPos.value = defaultPos('lyric')
    void afterPaint(() => {
      lyricPos.value = clampWin(lyricPos.value, lyricEl.current, 360)
    })
    void ensurePlaylist()
    void afterPaint(scrollLyricToActive)
  }
  const listEl = useRef<HTMLElement | null>(null)
  const lyricEl = useRef<HTMLElement | null>(null)
  /** 列表 / 歌词浮窗的位置夹取：整块留在视口里 */
  function clampWin(p: WinPos, el: HTMLElement | null, fallbackWidth: number): WinPos {
    const w = el?.offsetWidth || fallbackWidth
    const h = el?.offsetHeight || 320
    const maxX = Math.max(EDGE, window.innerWidth - w - EDGE)
    const maxY = Math.max(EDGE, window.innerHeight - h - EDGE)
    return { x: Math.min(Math.max(p.x, EDGE), maxX), y: Math.min(Math.max(p.y, EDGE), maxY) }
  }
  const winDragging = useField<'list' | 'lyric' | null>(null)
  function startWinDrag(kind: 'list' | 'lyric', event: React.PointerEvent) {
    // 点在标题栏的按钮上不要开始拖动，否则 setPointerCapture 会把 click 吞掉，X 就关不掉
    if ((event.target as HTMLElement).closest('button')) return
    winDragging.value = kind
    const target = kind === 'list' ? listPos.value : lyricPos.value
    winDrag.current = { x: event.clientX, y: event.clientY, ox: target.x, oy: target.y }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
  function moveWinDrag(kind: 'list' | 'lyric', event: React.PointerEvent) {
    if (winDragging.value !== kind) return
    const raw = {
      x: winDrag.current.ox + event.clientX - winDrag.current.x,
      y: winDrag.current.oy + event.clientY - winDrag.current.y,
    }
    if (kind === 'list') listPos.value = clampWin(raw, listEl.current, 306)
    else lyricPos.value = clampWin(raw, lyricEl.current, 360)
  }
  function endWinDrag(kind: 'list' | 'lyric') {
    if (winDragging.value !== kind) return
    winDragging.value = null
    store(
      kind === 'list' ? 'campus-wall-player-list-pos' : 'campus-wall-player-lyric-pos',
      kind === 'list' ? listPos.value : lyricPos.value,
    )
  }
  /* ---------- 进度条：拖动只写 DOM ---------- */
  const trackEl = useRef<HTMLDivElement | null>(null)
  const fillEl = useRef<HTMLElement | null>(null)
  const timeEl = useRef<HTMLSpanElement | null>(null)
  function ratioFrom(event: React.PointerEvent) {
    const el = trackEl.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  }
  function paint(ratio: number) {
    if (fillEl.current) fillEl.current.style.width = `${ratio * 100}%`
    if (timeEl.current) timeEl.current.textContent = formatTime(ratio * duration.value)
  }
  function onSeekDown(event: React.PointerEvent) {
    if (!duration.value) return
    seeking.current = true
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    paint(ratioFrom(event))
  }
  function onSeekMove(event: React.PointerEvent) {
    if (!seeking.current) return
    paint(ratioFrom(event))
  }
  function onSeekUp(event: React.PointerEvent) {
    if (!seeking.current) return
    seeking.current = false
    seek(ratioFrom(event))
  }
  /* ---------- 音量 ---------- */
  const volumeOpen = useField(false)
  const volumeDragging = useField(false)
  const shownVolume = derived(() => (muted.value ? 0 : volume.value))
  function onVolumeLeave() {
    if (!volumeDragging.value) volumeOpen.value = false
  }
  function onVolumeDragEnd() {
    volumeDragging.value = false
  }
  function onVolumeInput(event: React.SyntheticEvent) {
    setVolume(Number((event.target as HTMLInputElement).value))
  }
  /* ---------- 歌词 ---------- */
  interface LyricLine {
    time: number
    text: string
  }
  const lyricLines = derived<LyricLine[]>(() =>
    lyric.value
      .split(/\r?\n/)
      .map((line) => {
        const match = line.match(/^\[(\d+):(\d+)(?:[.:](\d+))?\]\s*(.*)$/)
        if (!match) return null
        const ms = match[3] ? Number(`0.${match[3]}`) : 0
        return { time: Number(match[1]) * 60 + Number(match[2]) + ms, text: match[4].trim() }
      })
      .filter((line): line is LyricLine => Boolean(line && line.text))
      // 过滤「作词 : xx / 作曲 : xx」这类制作信息，别当成歌词显示
      .filter(
        (line) =>
          !/^(作词|作曲|编曲|制作人?|混音|母带|原唱|音乐|监制|出品|录音|Lyricist|Composer|Arranger|Producer)\s*[:：]/.test(
            line.text,
          ),
      ),
  )
  const activeLyric = derived(() => {
    const lines = lyricLines.value
    if (!lines.length) return ''
    if (currentTime.value + 0.15 < lines[0].time) return ''
    let current = lines[0]
    for (const line of lines) {
      if (line.time <= currentTime.value + 0.15) current = line
      else break
    }
    return current.text
  })
  /* 字幕条：屏幕底部的散落逐字 */
  // 字幕：第一次进站默认开；用户手动关过就记住（本机 localStorage）
  const CAPTION_KEY = 'campus-wall-player-caption'
  const captionOn = useField(
    (() => {
      try {
        return localStorage.getItem(CAPTION_KEY) !== '0'
      } catch {
        return true
      }
    })(),
  )
  useChange(captionOn.value, (on) => {
    try {
      localStorage.setItem(CAPTION_KEY, on ? '1' : '0')
    } catch {
      /* ignore */
    }
  })
  const activeLine = derived<{ text: string; start: number; end: number; index: number } | null>(() => {
    const lines = lyricLines.value
    if (!lines.length) return null
    // 整首歌还没唱到第一句（前奏）时先不显示，避免静音段就冒出字幕
    if (currentTime.value + 0.15 < lines[0].time) return null
    let at = 0
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].time <= currentTime.value + 0.15) at = i
      else break
    }
    const next = lines[at + 1]
    return {
      text: lines[at].text,
      start: lines[at].time,
      end: next ? next.time : lines[at].time + 6,
      index: at,
    }
  })
  const lyricBox = useRef<HTMLDivElement | null>(null)
  function scrollLyricToActive() {
    const box = lyricBox.current
    if (!box) return
    const active = box.querySelector('.fp-lyric-line.active') as HTMLElement | null
    if (active) box.scrollTop = Math.max(0, active.offsetTop - box.clientHeight / 2 + active.offsetHeight / 2)
  }
  useChange(activeLyric.value, () => {
    void afterPaint(scrollLyricToActive)
  })
  const coverFailed = useField(false)
  useChange(track.value?.id, () => {
    coverFailed.value = false
  })
  const coverArt = derived(() => track.value?.cover || '')
  /* 每张唱片写死路径：离线单文件包靠字符串匹配把这些图片内联进去，
   拼字符串的话打包脚本认不出来（会直接报 Unembedded local asset reference） */
  const VINYL: Record<string, string> = {
    silver: `${import.meta.env.BASE_URL}themes/player/silver.avif`,
    return: `${import.meta.env.BASE_URL}themes/player/return.avif`,
    relic: `${import.meta.env.BASE_URL}themes/player/relic.avif`,
    orbis: `${import.meta.env.BASE_URL}themes/player/orbis.avif`,
    frog: `${import.meta.env.BASE_URL}themes/player/frog.avif`,
  }
  const vinylArt = derived(() => VINYL[themeId.value] || VINYL.silver)
  function onResize() {
    window.clearTimeout(resizeTimer.current)
    resizeTimer.current = window.setTimeout(() => {
      clampPos()
      // 列表 / 歌词窗口一起拉回来
      listPos.value = clampWin(listPos.value, listEl.current, 306)
      lyricPos.value = clampWin(lyricPos.value, lyricEl.current, 360)
    }, 120)
  }
  useChange(state.value, () => {
    void afterPaint(clampPos)
  })
  useChange(playlistError.value, () => {
    void afterPaint(clampPos)
  })
  useChange(lyricsPill.value, (on) => {
    if (on && !playing.value) lyricsPill.value = false
  })
  useMount(() => {
    pos.value = readStored('campus-wall-player-pos', pos.value)
    document.addEventListener('pointerdown', onDocPointerDown, true)
    window.addEventListener('pointerup', onVolumeDragEnd)
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    // 换设备 / 窗口比上次小：把存下来的位置拉回可见区域
    void afterPaint(clampPos)
    armAutoPlay()
    return () => {
      document.removeEventListener('pointerdown', onDocPointerDown, true)
      window.removeEventListener('pointerup', onVolumeDragEnd)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
      window.clearTimeout(resizeTimer.current)
    }
  })

  return (
    <>
      {playerVisible.value ? (
        <aside
          data-state={state.value}
          data-playing={playing.value ? 'true' : 'false'}
          ref={root}
          style={{ '--fp-x': `${pos.value.x}px`, '--fp-y': `${pos.value.y}px` } as React.CSSProperties}
          className={clsx('fp', { 'fp--dragging': dragging.value })}
          onPointerDown={onShellDown}
          onDoubleClick={onShellDblClick}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <section className="fp-info">
            <strong>{track.value?.name || '还没有选歌'}</strong>
            <small>{track.value?.artist || '点唱片打开播放器'}</small>
            <div
              ref={trackEl}
              role="slider"
              aria-valuenow={Math.round(progress.value * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="播放进度"
              className="fp-progress"
              onPointerDown={onSeekDown}
              onPointerMove={onSeekMove}
              onPointerUp={onSeekUp}
              onPointerCancel={onSeekUp}
            >
              <i ref={fillEl} style={{ width: `${progress.value * 100}%` } as React.CSSProperties}>
                <b />
              </i>
            </div>
            <div className="fp-time">
              <span ref={timeEl}>{formatTime(currentTime.value)}</span>
              <span>{formatTime(duration.value)}</span>
            </div>
            {error.value ? (
              <p role="alert" className="fp-error">
                <span className="fp-error-text">{error.value}</span>
                <button
                  type="button"
                  className="fp-error-retry"
                  onClick={(event) => {
                    event.stopPropagation()
                    retryPlaylist()
                  }}
                >
                  <RefreshCw size={12} />
                  重试
                </button>
              </p>
            ) : null}
          </section>
          <div className="fp-bar">
            <button
              type="button"
              aria-label="播放列表"
              title="播放列表"
              className={clsx('fp-icon', { active: listOpen.value })}
              onClick={() => {
                openList()
              }}
            >
              <ListMusic size={17} />
            </button>
            <button
              type="button"
              aria-label="上一首"
              className="fp-icon"
              onClick={() => {
                prev()
              }}
            >
              <SkipBack size={17} />
            </button>
            <button
              type="button"
              aria-label={playing.value ? '暂停' : '播放'}
              className="fp-play"
              onClick={() => {
                toggle()
              }}
            >
              {playing.value ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <button
              type="button"
              aria-label="下一首"
              className="fp-icon"
              onClick={() => {
                next()
              }}
            >
              <SkipForward size={17} />
            </button>
            <button
              type="button"
              aria-label="歌词"
              title="歌词"
              className={clsx('fp-icon', { active: lyricOpen.value })}
              onClick={() => {
                openLyric()
              }}
            >
              <MessageSquareText size={17} />
            </button>
            <button
              type="button"
              aria-label="字幕"
              title="字幕（散落逐字）"
              className={clsx('fp-icon', { active: captionOn.value })}
              onClick={() => {
                captionOn.value = !captionOn.value
              }}
            >
              <Captions size={17} />
            </button>
            <div
              className="fp-volume"
              onPointerEnter={() => {
                volumeOpen.value = true
              }}
              onPointerLeave={() => {
                onVolumeLeave()
              }}
            >
              <button
                type="button"
                aria-label={muted.value ? '取消静音' : '静音'}
                aria-expanded={volumeOpen.value}
                className="fp-icon"
                onClick={() => {
                  toggleMute()
                }}
              >
                {muted.value || volume.value === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>
              {volumeOpen.value ? (
                <div className="fp-volume-pop">
                  <div
                    className="fp-vol"
                    onPointerDown={() => {
                      volumeDragging.value = true
                    }}
                    onPointerUp={() => {
                      onVolumeDragEnd()
                    }}
                    onPointerCancel={() => {
                      onVolumeDragEnd()
                    }}
                  >
                    <span className="fp-vol-track">
                      <i
                        style={{ width: `calc((100% - 14px) * ${shownVolume.value})` } as React.CSSProperties}
                      />
                    </span>
                    <span
                      style={
                        { left: `calc(7px + (100% - 14px) * ${shownVolume.value})` } as React.CSSProperties
                      }
                      className="fp-vol-knob"
                    />
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={shownVolume.value}
                      aria-valuetext={muted.value ? '静音' : `${Math.round(volume.value * 100)}%`}
                      aria-label="音量"
                      className="fp-vol-input"
                      onInput={onVolumeInput}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-label={state.value === 'bar' ? '收起播放器' : '展开播放器'}
            className="fp-disc"
            onPointerDown={onDragStart}
            onDoubleClick={(event) => {
              event.stopPropagation()
              resetPos()
            }}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onClick={() => {
              onDiscClick()
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              onDiscClick()
            }}
          >
            <img src={vinylArt.value} alt="" draggable="false" className="fp-vinyl" />
            {coverArt.value && !coverFailed.value ? (
              <img
                src={coverArt.value}
                alt=""
                draggable="false"
                className="fp-cover"
                onError={() => {
                  coverFailed.value = true
                }}
              />
            ) : null}
            <span className="fp-hole" />
            <span aria-hidden="true" className="fp-disc-play">
              {playing.value ? <Pause size={16} strokeWidth={2.4} /> : <Play size={16} strokeWidth={2.4} />}
            </span>
          </div>
          {state.value === 'pill' ? <p className="fp-lyric-capsule">{activeLyric.value || '♪'}</p> : null}
          {state.value === 'disc' && playlistError.value && !tracks.value.length ? (
            <button
              type="button"
              disabled={loading.value}
              aria-label={`歌单加载失败：${playlistError.value}，点击重试`}
              className="fp-error-chip"
              onPointerDown={(event) => {
                event.stopPropagation()
              }}
              onClick={(event) => {
                event.stopPropagation()
                retryPlaylist()
              }}
            >
              <span className="fp-error-chip__text">
                {loading.value ? '正在重试歌单…' : playlistError.value}
              </span>
              <span className="fp-error-chip__action">{loading.value ? '…' : '重试'}</span>
            </button>
          ) : null}
        </aside>
      ) : null}
      {createPortal(
        <>
          {listOpen.value ? (
            <section
              ref={listEl}
              style={{ left: `${listPos.value.x}px`, top: `${listPos.value.y}px` } as React.CSSProperties}
              aria-label="播放列表"
              className="fp-float fp-float--list"
            >
              <header
                className="fp-float-head"
                onPointerDown={(event) => {
                  startWinDrag('list', event)
                }}
                onPointerMove={(event) => {
                  moveWinDrag('list', event)
                }}
                onPointerUp={() => {
                  endWinDrag('list')
                }}
                onPointerCancel={() => {
                  endWinDrag('list')
                }}
              >
                <GripHorizontal size={14} />
                <span>播放列表</span>
                <small>{tracks.value.length} 首</small>
                <button
                  type="button"
                  aria-label="关闭列表"
                  className="fp-icon"
                  onPointerDown={(event) => {
                    event.stopPropagation()
                  }}
                  onClick={(event) => {
                    event.stopPropagation()
                    listOpen.value = false
                  }}
                >
                  <X size={15} />
                </button>
              </header>
              <div className="fp-float-body">
                {loading.value ? (
                  <p className="fp-list-tip">正在读取歌单…</p>
                ) : (playlistError.value || error.value) && !tracks.value.length ? (
                  <p className="fp-list-tip">{playlistError.value || error.value}</p>
                ) : (
                  <ol className="fp-list">
                    {tracks.value.map((item, i) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={clsx({ active: i === index.value })}
                          onClick={() => {
                            playIndex(i)
                          }}
                        >
                          <span className="fp-list-name">{item.name}</span>
                          <span className="fp-list-artist">{item.artist}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <footer className="fp-float-foot">
                {sourceLabel.value ? `网易云 · ${sourceLabel.value}` : '网易云歌单'}{' '}
                {error.value || playlistError.value ? (
                  <button
                    type="button"
                    className="fp-retry"
                    onClick={() => {
                      retryPlaylist()
                    }}
                  >
                    <RefreshCw size={12} />
                    重试
                  </button>
                ) : null}
              </footer>
            </section>
          ) : null}
          {captionOn.value && activeLine.value ? (
            <ScatterCaption
              key={activeLine.value.index}
              text={activeLine.value.text}
              start={activeLine.value.start}
              end={activeLine.value.end}
              now={currentTime.value}
            />
          ) : null}
          {lyricOpen.value ? (
            <section
              ref={lyricEl}
              style={{ left: `${lyricPos.value.x}px`, top: `${lyricPos.value.y}px` } as React.CSSProperties}
              aria-label="歌词"
              className="fp-float fp-float--lyric"
            >
              <header
                className="fp-float-head"
                onPointerDown={(event) => {
                  startWinDrag('lyric', event)
                }}
                onPointerMove={(event) => {
                  moveWinDrag('lyric', event)
                }}
                onPointerUp={() => {
                  endWinDrag('lyric')
                }}
                onPointerCancel={() => {
                  endWinDrag('lyric')
                }}
              >
                <GripHorizontal size={14} />
                <span>歌词</span>
                <button
                  type="button"
                  title="收起时在唱片旁显示一行歌词"
                  className={clsx('fp-pill-toggle', { active: lyricsPill.value })}
                  onPointerDown={(event) => {
                    event.stopPropagation()
                  }}
                  onClick={(event) => {
                    event.stopPropagation()
                    lyricsPill.value = !lyricsPill.value
                  }}
                >
                  <Subtitles size={12} />
                  胶囊{' '}
                </button>
                <button
                  type="button"
                  aria-label="关闭歌词"
                  className="fp-icon"
                  onPointerDown={(event) => {
                    event.stopPropagation()
                  }}
                  onClick={(event) => {
                    event.stopPropagation()
                    lyricOpen.value = false
                  }}
                >
                  <X size={15} />
                </button>
              </header>
              <div ref={lyricBox} className="fp-float-body fp-lyric-scroll">
                {!lyricLines.value.length ? (
                  <p className="fp-list-tip">{loading.value ? '正在读取…' : '这首歌暂时没有歌词'}</p>
                ) : null}
                {lyricLines.value.map((line) => (
                  <p
                    key={line.time}
                    className={clsx('fp-lyric-line', { active: line.text === activeLyric.value })}
                  >
                    {line.text}
                  </p>
                ))}
              </div>
              <footer className="fp-float-foot">
                {track.value?.name || '—'} · {track.value?.artist || ''}
              </footer>
            </section>
          ) : null}
        </>,
        document.body,
      )}
    </>
  )
})

export default FloatingPlayer
