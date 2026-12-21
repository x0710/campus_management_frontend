import { FlaskConical, RefreshCw } from 'lucide-react'
import standaloneHtml from './standalone.html?raw'
import { bottleHandlers, bottleMode, bottleStatusNote, probeBottleService } from '../../../api/hpw/bottles'
import { useRef, useEffect } from 'react'
import { clsx } from 'clsx'
import { useField } from '../../../store/hpw/state'
import { observer } from 'mobx-react-lite'
import './BottleRoom.css'

const BottleRoom = observer(function BottleRoom() {
  // 漂流瓶子模块是独立的单文件（见 scripts/build-bottle-embed.mjs），
  // 这里用 srcdoc 内嵌，样式与脚本跟主站完全隔离；数据通过 postMessage 桥回主站。
  const frame = useRef<HTMLIFrameElement | null>(null)
  const html = standaloneHtml
  const reconnecting = useField(false)
  type BridgeCall = { __cwBottle: 'call'; id: number; method: keyof typeof bottleHandlers; args?: unknown[] }
  function reply(
    source: MessageEventSource | null,
    id: number,
    payload: { result?: unknown; error?: string },
  ) {
    if (!source) return
    ;(source as Window).postMessage({ __cwBottle: 'reply', id, ...payload }, '*')
  }
  function onMessage(event: MessageEvent) {
    const data = event.data as BridgeCall | undefined
    if (event.source !== frame.current?.contentWindow) return
    if (!data || !Object.hasOwn(bottleHandlers, data.method) || data.__cwBottle !== 'call') return
    const handler = bottleHandlers[data.method]
    if (!handler) {
      reply(event.source, data.id, { error: `未知的漂流瓶方法：${data.method}` })
      return
    }
    void (async () => {
      try {
        const result = await (handler as (args: unknown[]) => Promise<unknown>)(data.args || [])
        reply(event.source, data.id, { result })
      } catch (error) {
        reply(event.source, data.id, { error: (error as Error).message || '漂流瓶服务出错了' })
      }
    })()
  }
  async function reconnect() {
    if (reconnecting.value) return
    reconnecting.value = true
    try {
      await probeBottleService()
    } finally {
      reconnecting.value = false
    }
  }
  useEffect(() => {
    window.addEventListener('message', onMessage)
    void probeBottleService()
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return (
    <>
      <section className="bottle-room">
        <header className="bottle-room__bar">
          <span className="bottle-room__title">
            <FlaskConical size={15} />
            漂流瓶 · 河道
          </span>
          <span title={bottleStatusNote.value} className={clsx('bottle-room__status', bottleMode.value)}>
            <i />{' '}
            {bottleMode.value === 'live'
              ? '已连接校园服务器'
              : bottleMode.value === 'probing'
                ? '正在连接校园服务器…'
                : '演示模式 · 未连接'}
          </span>
          <button
            type="button"
            disabled={reconnecting.value}
            className="bottle-room__retry"
            onClick={() => {
              reconnect()
            }}
          >
            <RefreshCw size={13} className={clsx({ spinning: reconnecting.value })} />
            重连{' '}
          </button>
        </header>
        <iframe
          ref={frame}
          srcDoc={html}
          sandbox="allow-scripts"
          title="漂流瓶"
          loading="eager"
          className="bottle-room__frame"
        />
        {bottleStatusNote.value ? <p className="bottle-room__note">{bottleStatusNote.value}</p> : null}
      </section>
    </>
  )
})

export default BottleRoom
