import { useMount } from '../../hooks/hpw/useMount'
import { ImagePlus, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { imageDimensions, cropRect } from '../../utils/hpw/avatar'
import { useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { useChange, useField, derived, afterPaint } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  saveAvatar: (value: string) => string | Promise<string>
  onApply?: (value: string) => void
  onPending?: (value: boolean) => void
}
const AvatarCropper = observer(function AvatarCropper(props: Props) {
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const image = useRef<HTMLImageElement | null>(null)
  const token = useRef(0)
  const observer = useRef<ResizeObserver | null>(null)
  const priorFocus = useRef<HTMLElement | null>(null)
  const priorOverflow = useRef<string | null>(null)
  const url = useField(''),
    error = useField(''),
    loading = useField(false)
  const zoom = useField(1),
    x = useField(50),
    y = useField(50),
    width = useField(1),
    height = useField(1),
    stageWidth = useField(360)
  const dialog = useRef<HTMLDialogElement | null>(null),
    stage = useRef<HTMLDivElement | null>(null)
  const errorLine = useRef<HTMLParagraphElement | null>(null)
  const dragging = useField(false)
  const rect = derived(() => cropRect(width.value, height.value, zoom.value, x.value, y.value))
  const cropSize = derived(() => stageWidth.value * 0.72)
  useChange([url.value, loading.value] as const, () => props.onPending?.(!!url.value || loading.value), true)
  useChange(error.value, async (value) => {
    if (value && dialog.current?.open) {
      await afterPaint()
      errorLine.current?.scrollIntoView({ block: 'nearest' })
    }
  })
  const style = derived(() => {
    const scale = cropSize.value / rect.value.side,
      inset = (stageWidth.value - cropSize.value) / 2
    return {
      width: `${width.value * scale}px`,
      height: `${height.value * scale}px`,
      left: `${inset - rect.value.x * scale}px`,
      top: `${inset - rect.value.y * scale}px`,
    }
  })
  function reset() {
    zoom.value = 1
    x.value = 50
    y.value = 50
  }
  function cancel() {
    token.current++
    observer.current?.disconnect()
    observer.current = null
    pointers.current.clear()
    dragging.value = false
    if (dialog.current?.open) dialog.current.close()
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = ''
    image.current = null
    loading.value = false
    error.value = ''
    if (priorOverflow.current !== null) {
      document.body.style.overflow = priorOverflow.current
      priorOverflow.current = null
    }
    const focus = priorFocus.current
    priorFocus.current = null
    if (focus?.isConnected) focus.focus({ preventScroll: true })
  }
  async function choose(event: React.SyntheticEvent) {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0]
    input.value = ''
    if (!file) return
    error.value = ''
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      error.value = '请选择 JPG、PNG 或 WebP 图片'
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      error.value = '图片不能超过 5 MB，请选择较小的图片'
      return
    }
    loading.value = true
    const current = ++token.current
    let nextUrl = ''
    try {
      const dimensions = imageDimensions(new Uint8Array(await file.arrayBuffer()))
      if (!dimensions || dimensions.width < 1 || dimensions.height < 1)
        throw Error('图片无法读取，请换一张图片')
      if (
        dimensions.width > 8192 ||
        dimensions.height > 8192 ||
        dimensions.width * dimensions.height > 16000000
      )
        throw Error('图片分辨率过大，请使用 1600 万像素以内的图片')
      nextUrl = URL.createObjectURL(file)
      const img = new Image()
      img.src = nextUrl
      await img.decode()
      if (current !== token.current) {
        URL.revokeObjectURL(nextUrl)
        return
      }
      if (url.value) URL.revokeObjectURL(url.value)
      width.value = img.naturalWidth
      height.value = img.naturalHeight
      image.current = img
      url.value = nextUrl
      reset()
      await afterPaint()
      if (current !== token.current || !dialog.current || !stage.current) return
      if (!dialog.current.open) {
        priorFocus.current = document.activeElement as HTMLElement
        priorOverflow.current = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        dialog.current.showModal()
      }
      observer.current?.disconnect()
      observer.current = new ResizeObserver(() => {
        if (stage.current) stageWidth.value = stage.current.clientWidth
      })
      observer.current.observe(stage.current)
      stageWidth.value = stage.current.clientWidth
    } catch (e) {
      if (nextUrl && nextUrl !== url.value) URL.revokeObjectURL(nextUrl)
      if (current === token.current) error.value = e instanceof Error ? e.message : '图片无法读取，请重新选择'
    } finally {
      if (current === token.current) loading.value = false
    }
  }
  function place(sx: number, sy: number) {
    const r = rect.value
    x.value = width.value > r.side ? Math.max(0, Math.min(100, (sx / (width.value - r.side)) * 100)) : 50
    y.value = height.value > r.side ? Math.max(0, Math.min(100, (sy / (height.value - r.side)) * 100)) : 50
  }
  function pan(dx: number, dy: number) {
    const r = rect.value,
      scale = cropSize.value / r.side
    place(r.x - dx / scale, r.y - dy / scale)
  }
  function changeZoom(value: number, clientX?: number, clientY?: number) {
    const old = rect.value,
      scale = cropSize.value / old.side,
      box = stage.current?.getBoundingClientRect()
    const localX =
      box && clientX != null
        ? clientX - box.left - (stageWidth.value - cropSize.value) / 2
        : cropSize.value / 2
    const localY =
      box && clientY != null
        ? clientY - box.top - (stageWidth.value - cropSize.value) / 2
        : cropSize.value / 2
    const anchorX = old.x + localX / scale,
      anchorY = old.y + localY / scale
    zoom.value = Math.max(1, Math.min(3, value))
    const nextScale = cropSize.value / rect.value.side
    place(anchorX - localX / nextScale, anchorY - localY / nextScale)
  }
  function down(event: React.PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    dragging.value = true
    stage.current?.setPointerCapture(event.pointerId)
  }
  function move(event: React.PointerEvent) {
    if (!pointers.current.has(event.pointerId)) return
    const before = [...pointers.current.values()]
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const after = [...pointers.current.values()]
    if (before.length >= 2) {
      const distance = (p: typeof before) => Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y)
      const center = (p: typeof before) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 })
      const a = center(before),
        b = center(after),
        oldDistance = distance(before)
      if (oldDistance > 0) changeZoom((zoom.value * distance(after)) / oldDistance, a.x, a.y)
      pan(b.x - a.x, b.y - a.y)
    } else pan(after[0].x - before[0].x, after[0].y - before[0].y)
  }
  function up(event: React.PointerEvent) {
    pointers.current.delete(event.pointerId)
    dragging.value = pointers.current.size > 0
  }
  function wheel(event: React.WheelEvent) {
    changeZoom(zoom.value * Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY)
  }
  function keys(event: React.KeyboardEvent) {
    const directions: Record<string, number[]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    if (directions[event.key]) {
      event.preventDefault()
      const step = event.shiftKey ? 24 : 8
      pan(directions[event.key][0] * step, directions[event.key][1] * step)
    } else if (['+', '=', '-'].includes(event.key)) {
      event.preventDefault()
      changeZoom(zoom.value + (event.key === '-' ? -0.1 : 0.1))
    } else if (event.key === '0') {
      event.preventDefault()
      reset()
    }
  }
  function backdrop(event: React.MouseEvent) {
    if (event.target !== dialog.current) return
    const r = dialog.current.getBoundingClientRect()
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      cancel()
  }
  async function apply() {
    if (!image.current || loading.value) return
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const context = canvas.getContext('2d')
      if (!context) throw Error('浏览器暂不支持裁剪图片')
      const r = rect.value
      context.drawImage(image.current, r.x, r.y, r.side, r.side, 0, 0, 256, 256)
      let value = canvas.toDataURL('image/webp', 0.86)
      if (value.length > 200000) value = canvas.toDataURL('image/jpeg', 0.8)
      if (value.length > 220000) throw Error('头像体积过大，请换一张较简单的图片')
      // 真实模式要把头像写到后端，可能异步失败，必须等结果再决定是否关闭弹窗。
      const failure = await props.saveAvatar(value)
      if (failure) {
        error.value = failure
        return
      }
      props.onApply?.(value)
      cancel()
    } catch (e) {
      error.value = e instanceof Error ? e.message : '裁剪失败，请重新选择图片'
    }
  }
  useMount(() => {
    return cancel
  })

  return (
    <>
      <div className="avatar-upload">
        <label className="button secondary upload-control">
          <ImagePlus size={16} />
          上传头像
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="上传头像图片"
            onChange={choose}
          />
        </label>
        <p className="profile-field-note">选图后拖动裁剪，确认即可更新。JPG、PNG、WebP，最多 5 MB。</p>
        {loading.value && !url.value ? (
          <p role="status" className="profile-field-note">
            正在读取图片…
          </p>
        ) : null}
        {error.value && !url.value ? (
          <p role="alert" className="form-error">
            {error.value}
          </p>
        ) : null}
        {createPortal(
          <>
            <dialog
              ref={dialog}
              aria-labelledby="avatar-crop-title"
              className="avatar-crop-dialog"
              onCancel={(event) => {
                event.preventDefault()
                cancel()
              }}
              onClick={backdrop}
            >
              {url.value ? (
                <Fragment>
                  <header className="crop-dialog-header">
                    <h2 id="avatar-crop-title">裁剪头像</h2>
                    <button
                      type="button"
                      aria-label="取消头像裁剪"
                      className="crop-close"
                      onClick={() => {
                        cancel()
                      }}
                    >
                      <X size={20} />
                    </button>
                  </header>
                  <div className="crop-dialog-body">
                    <p id="avatar-crop-help" className="crop-help">
                      拖动图片调整位置，滚轮或双指缩放。
                    </p>
                    <div
                      ref={stage}
                      role="group"
                      aria-label="头像裁剪区域"
                      aria-describedby="avatar-crop-help avatar-crop-keyboard"
                      tabIndex={0}
                      className={clsx('crop-stage', { dragging: dragging.value })}
                      onPointerDown={down}
                      onPointerMove={move}
                      onPointerUp={up}
                      onPointerCancel={up}
                      onLostPointerCapture={up}
                      onWheel={(event) => {
                        event.preventDefault()
                        wheel(event)
                      }}
                      onKeyDown={keys}
                    >
                      <img
                        src={url.value}
                        style={style.value as React.CSSProperties}
                        alt=""
                        draggable="false"
                      />
                      <div aria-hidden="true" className="crop-aperture">
                        <i />
                        <i />
                        <i />
                        <i />
                      </div>
                    </div>
                    <p id="avatar-crop-keyboard" className="sr-only">
                      方向键移动图片，Shift 加快，减号或加号缩放，0 重置。
                    </p>
                    <div className="crop-zoom-row">
                      <button
                        type="button"
                        aria-label="缩小头像"
                        onClick={() => {
                          changeZoom(zoom.value - 0.1)
                        }}
                      >
                        <Minus size={17} />
                      </button>
                      <label className="crop-zoom-label">
                        <span className="sr-only">头像缩放</span>
                        <input
                          type="range"
                          aria-label="头像缩放"
                          value={zoom.value}
                          min="1"
                          max="3"
                          step="0.01"
                          onInput={(event) => {
                            changeZoom(Number((event.target as HTMLInputElement).value))
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        aria-label="放大头像"
                        onClick={() => {
                          changeZoom(zoom.value + 0.1)
                        }}
                      >
                        <Plus size={17} />
                      </button>
                      <output>{Math.round(zoom.value * 100)}%</output>
                    </div>
                    <div className="crop-minor-actions">
                      <label className="crop-reselect">
                        <ImagePlus size={15} />
                        重新选图
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          aria-label="重新选择头像图片"
                          onChange={choose}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          reset()
                        }}
                      >
                        <RotateCcw size={14} />
                        重置
                      </button>
                    </div>
                    {loading.value ? (
                      <p role="status" className="profile-field-note">
                        正在读取新图片…
                      </p>
                    ) : null}
                    {error.value ? (
                      <p ref={errorLine} role="alert" className="form-error">
                        {error.value}
                      </p>
                    ) : null}
                  </div>
                  <footer className="crop-dialog-footer">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        cancel()
                      }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={loading.value}
                      className="button primary crop-confirm"
                      onClick={() => {
                        apply()
                      }}
                    >
                      使用头像
                    </button>
                  </footer>
                </Fragment>
              ) : null}
            </dialog>
          </>,
          document.body,
        )}
      </div>
    </>
  )
})

export default AvatarCropper
