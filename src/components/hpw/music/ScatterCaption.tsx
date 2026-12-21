import { useMount } from '../../../hooks/hpw/useMount'
import { splitLine } from './lyric'
import { useRef } from 'react'
import { clsx } from 'clsx'
import { useChange, useField, derived } from '../../../store/hpw/state'
import { observer } from 'mobx-react-lite'
import './ScatterCaption.css'

interface Props {
  text: string
  start: number
  end: number
  now: number
}
const ScatterCaption = observer(function ScatterCaption(props: Props) {
  const shakeTimer = useRef(0)
  const jitter = useRef(new WeakMap<HTMLElement, { x: number; y: number }>())
  const FONT_BASE = 36
  // 1080p 基准字号
  const TILT_MAX = 10
  // ±10°
  const CHAR_INTERVAL = 0.1
  // 逐字间隔上限（秒）
  const SHAKE_AMP = 2
  // 抖动幅度 px
  const SHAKE_MS = 143
  // 抖动重定向间隔
  const SHAKE_FOLLOW = 0.3
  // 抖动跟随系数
  const FADE_MS = 350
  const root = useRef<HTMLDivElement | null>(null)
  const laying = useField({ x: 50, y: 42, tilt: 0 })
  const fontSize = useField(FONT_BASE)
  const letterGap = useField(5)
  const exiting = useField(false)
  const parts = derived(() => splitLine(props.text))
  const glyphs = derived(() => Array.from(parts.value.orig))
  /** 译文在原文逐字出完之后再淡入 */
  const transDelay = derived(() => glyphs.value.length * stepMs.value + 160)
  /** 逐字间隔：默认 0.1s，句子太短时按这一行时长压缩，保证整句在进下一句前出完 */
  const stepMs = derived(() => {
    const span = Math.max(0.4, props.end - props.start)
    const count = Math.max(1, glyphs.value.length)
    return Math.round(Math.min(CHAR_INTERVAL, (span * 0.55) / count) * 1000)
  })
  /** 字之间的随机起点偏移，蹦出来更自然；用下标做种子，同一句每次一致 */
  function seeded(index: number, salt: number) {
    const v = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  interface CharStyle {
    char: string
    index: number
    dx: number
    dy: number
    delay: number
  }
  const charStyles = derived<CharStyle[]>(() =>
    glyphs.value.map((char, index) => ({
      char,
      index,
      dx: (seeded(index, 1) - 0.5) * 18,
      dy: (seeded(index, 2) - 0.5) * 14 + 6,
      delay: index * stepMs.value,
    })),
  )
  /** 随机位置：避开右下角的播放器区域和屏幕边缘 */
  function pickPlacement() {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const busy =
      '.post-card, .panel, .composer, .site-header, .sidebar, .fp, .fp-float, button, a, input, textarea, select'
    let x = 50
    let y = 42
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const px = 14 + Math.random() * 72
      const py = 18 + Math.random() * 50
      x = px
      y = py
      // 落点压在卡片/按钮上就重抽，尽量留在页面空白处
      const el = document.elementFromPoint((px / 100) * vw, (py / 100) * vh)
      if (!el || !el.closest(busy)) break
    }
    const tilt = (Math.random() * 2 - 1) * TILT_MAX
    laying.value = { x, y, tilt }
  }
  /** 落位后按实际尺寸夹回屏幕内，避免长句被左右切掉 */
  function clampPlacement() {
    const el = root.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const margin = 24
    const cx = Math.min(
      Math.max(rect.left + rect.width / 2, rect.width / 2 + margin),
      vw - rect.width / 2 - margin,
    )
    const cy = Math.min(
      Math.max(rect.top + rect.height / 2, rect.height / 2 + margin),
      vh - rect.height / 2 - margin,
    )
    laying.value = { ...laying.value, x: (cx / vw) * 100, y: (cy / vh) * 100 }
  }
  function updateScale() {
    const scale = Math.min(1.35, Math.max(0.62, window.innerHeight / 1080))
    fontSize.value = Math.round(FONT_BASE * scale)
    letterGap.value = Math.max(2, Math.round(5 * scale))
  }
  function shakeOnce() {
    const layer = root.current
    if (!layer) return
    layer.querySelectorAll<HTMLElement>('.sc-char-in').forEach((el) => {
      const current = jitter.current.get(el) || { x: 0, y: 0 }
      const targetX = (Math.random() * 2 - 1) * SHAKE_AMP
      const targetY = (Math.random() * 2 - 1) * SHAKE_AMP
      current.x += (targetX - current.x) * SHAKE_FOLLOW
      current.y += (targetY - current.y) * SHAKE_FOLLOW
      jitter.current.set(el, current)
      el.style.transform = `translate3d(${current.x.toFixed(2)}px, ${current.y.toFixed(2)}px, 0)`
    })
  }
  function startShake() {
    stopShake()
    shaking.value = true
    shakeTimer.current = window.setInterval(shakeOnce, SHAKE_MS)
  }
  function stopShake() {
    shaking.value = false
    if (shakeTimer.current) {
      window.clearInterval(shakeTimer.current)
      shakeTimer.current = 0
    }
  }
  const shaking = useField(false)
  useChange(props.now, (now) => {
    if (now >= props.end - FADE_MS / 1000) exiting.value = true
  })
  useMount(() => {
    pickPlacement()
    updateScale()
    requestAnimationFrame(() => requestAnimationFrame(clampPlacement))
    startShake()
    window.addEventListener('resize', updateScale)
    window.addEventListener('resize', clampPlacement)
    return () => {
      stopShake()
      window.removeEventListener('resize', updateScale)
      window.removeEventListener('resize', clampPlacement)
    }
  })

  return (
    <>
      <div
        ref={root}
        style={
          {
            left: `${laying.value.x}%`,
            top: `${laying.value.y}%`,
            transform: `translate(-50%, -50%) rotate(${laying.value.tilt.toFixed(2)}deg)`,
            fontSize: `${fontSize.value}px`,
            letterSpacing: `${letterGap.value}px`,
            '--fade': `${FADE_MS}ms`,
          } as React.CSSProperties
        }
        aria-live="polite"
        className={clsx('fp-scatter', { 'is-exit': exiting.value })}
      >
        <span className="sc-orig">
          {charStyles.value.map((item) => (
            <span
              key={`${item.index}-${item.char}`}
              style={
                {
                  animationDelay: `${item.delay}ms`,
                  '--dx': `${item.dx.toFixed(1)}px`,
                  '--dy': `${item.dy.toFixed(1)}px`,
                } as React.CSSProperties
              }
              className="sc-char"
            >
              <span className="sc-char-in">{item.char}</span>
            </span>
          ))}
        </span>
        {parts.value.trans ? (
          <span
            style={{ animationDelay: `${transDelay.value}ms` } as React.CSSProperties}
            className="sc-trans"
          >
            {parts.value.trans}
          </span>
        ) : null}
      </div>
    </>
  )
})

export default ScatterCaption
