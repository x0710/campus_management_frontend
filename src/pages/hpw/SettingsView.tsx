import { ChevronRight, FileText, LogOut, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'
import { resetData } from '../../store/hpw/data'
import { me, admin, session, apiMode } from '../../composables/hpw/useSession'
import { savedIds } from '../../composables/hpw/useSaved'
import { askConfirm, openModal } from '../../composables/hpw/useModal'
import {
  themes,
  themeId,
  setTheme,
  orbisVariant,
  setOrbisVariant,
  relicVariant,
  setRelicVariant,
  returnVariant,
  setReturnVariant,
} from '../../config/hpw/themes'
import ProfileEditor from '../../components/hpw/ProfileEditor'
import { Link2, RefreshCw } from 'lucide-react'
import { apiIsAbsolute, apiBaseUrl, setApiBase, apiOrigin } from '../../api/hpw/config'
import { clsx } from 'clsx'
import { useField, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  onLogout?: () => void
  onToast?: (message: string) => void
}
const SettingsView = observer(function SettingsView(props: Props) {
  /* ---------- 后端连接 ---------- */
  const storedBase = (() => {
    try {
      return localStorage.getItem('campus-wall-api-base') || ''
    } catch {
      return ''
    }
  })()
  // 输入框里放「当前生效的基址」：开发是 /api，离线包是绝对地址
  const baseInput = useField(storedBase || apiBaseUrl())
  const baseNow = useField(apiBaseUrl())
  const testing = useField(false)
  const backendStatus = useField('')
  /** 输入框里的地址要不要先信任证书（绝对 https 且不是本机） */
  const trusting = derived(() => {
    const raw = baseInput.value.trim()
    if (!raw || raw.startsWith('/')) return false
    return /^https:/i.test(raw) && !/^https:\/\/(localhost|127\.0\.0\.1)/i.test(raw)
  })
  const trustUrl = derived(() => {
    const raw = baseInput.value.trim().replace(/\/+$/, '')
    const origin = raw && !raw.startsWith('/') ? raw.replace(/\/api$/, '') : apiOrigin()
    return `${origin}/swagger-ui/`
  })
  /** 把输入转成可直接 fetch 的基址 */
  function inputToBase(raw: string): string {
    const value = raw.trim().replace(/\/+$/, '')
    if (!value) return apiBaseUrl()
    if (value.startsWith('/')) return value // 开发代理
    return /\/api$/.test(value) ? value : `${value}/api`
  }
  async function testBackend() {
    testing.value = true
    backendStatus.value = '正在连接…'
    const target = inputToBase(baseInput.value)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 8000)
    try {
      const res = await fetch(`${target}/happywall/posts?page=1&page_size=1`, { signal: controller.signal })
      if (res.ok) {
        try {
          await res.json()
        } catch {
          backendStatus.value = '返回了网页而非接口数据，请检查 API 地址与服务器转发配置'
          return
        }
      }
      backendStatus.value =
        res.status === 401
          ? '后端可达（401：需要登录）'
          : res.ok
            ? '后端可达，可以登录'
            : `后端有响应，但返回 ${res.status}`
    } catch {
      backendStatus.value = trusting.value
        ? '连不上：自签证书未信任，或网络不通。先点下面的链接信任一次证书。'
        : '连不上：请检查地址与网络（开发代理模式下要确认 dev 服务在跑）'
    } finally {
      window.clearTimeout(timer)
      testing.value = false
    }
  }
  function saveBackend() {
    const raw = baseInput.value.trim()
    const next = setApiBase(raw)
    baseNow.value = next
    backendStatus.value = `已保存为 ${next}，正在刷新…`
    window.setTimeout(() => location.reload(), 400)
  }
  function resetBackend() {
    setApiBase('')
    baseInput.value = apiBaseUrl()
    backendStatus.value = '已恢复默认地址，正在刷新…'
    window.setTimeout(() => location.reload(), 400)
  }
  function resetAll() {
    askConfirm(
      '这会清除当前浏览器中的演示内容、个人资料、关注关系、签到和活跃记录，并恢复初始示例。确定继续吗？',
      () => {
        resetData()
        savedIds.value = []
        session.value = 1
        props.onToast?.('已恢复初始演示数据')
      },
    )
  }

  return (
    <>
      <section className="panel settings-panel appearance-panel">
        <div className="section-heading">
          <h2>外观</h2>
          <Sparkles size={18} />
        </div>
        <p>主题是本机偏好，切换后立即生效，不影响账号与内容数据。</p>
        <div className="theme-options">
          {themes.map((item) => (
            <button
              key={item.id}
              aria-pressed={themeId.value === item.id}
              className={clsx('theme-option', { active: themeId.value === item.id })}
              onClick={() => {
                setTheme(item.id)
              }}
            >
              <span
                style={{ background: item.color } as React.CSSProperties}
                aria-hidden="true"
                className="theme-swatch"
              />
              <span className="theme-copy">
                <strong>{item.name}</strong>
                <small>{item.description}</small>
                <em className="theme-styles">含有 {item.styles} 种样式</em>
              </span>
            </button>
          ))}
        </div>
        {themeId.value === 'return' ? (
          <div className="relic-variants">
            <span>重返未来样式</span>
            <button
              type="button"
              aria-pressed={returnVariant.value === 'yuanban'}
              className={clsx({ active: returnVariant.value === 'yuanban' })}
              onClick={() => {
                setReturnVariant('yuanban')
              }}
            >
              重返未来
            </button>
            <button
              type="button"
              aria-pressed={returnVariant.value === '37'}
              className={clsx({ active: returnVariant.value === '37' })}
              onClick={() => {
                setReturnVariant('37')
              }}
            >
              37
            </button>
          </div>
        ) : null}
        {themeId.value === 'orbis' ? (
          <div className="orbis-variants">
            <span>月读样式</span>
            <button
              type="button"
              aria-pressed={orbisVariant.value === 'space'}
              className={clsx({ active: orbisVariant.value === 'space' })}
              onClick={() => {
                setOrbisVariant('space')
              }}
            >
              月读空间
            </button>
            <button
              type="button"
              aria-pressed={orbisVariant.value === 'matsuri'}
              className={clsx({ active: orbisVariant.value === 'matsuri' })}
              onClick={() => {
                setOrbisVariant('matsuri')
              }}
            >
              夜祭
            </button>
            <button
              type="button"
              aria-pressed={orbisVariant.value === 'devil'}
              className={clsx({ active: orbisVariant.value === 'devil' })}
              onClick={() => {
                setOrbisVariant('devil')
              }}
            >
              恶魔
            </button>
            <button
              type="button"
              aria-pressed={orbisVariant.value === 'k168'}
              className={clsx({ active: orbisVariant.value === 'k168' })}
              onClick={() => {
                setOrbisVariant('k168')
              }}
            >
              168
            </button>
          </div>
        ) : null}
        {themeId.value === 'relic' ? (
          <div className="relic-variants">
            <span>缘缘庄样式</span>
            <button
              type="button"
              aria-pressed={relicVariant.value === 'wushi'}
              className={clsx({ active: relicVariant.value === 'wushi' })}
              onClick={() => {
                setRelicVariant('wushi')
              }}
            >
              无事
            </button>
            <button
              type="button"
              aria-pressed={relicVariant.value === 'si'}
              className={clsx({ active: relicVariant.value === 'si' })}
              onClick={() => {
                setRelicVariant('si')
              }}
            >
              祀
            </button>
          </div>
        ) : null}
      </section>
      <ProfileEditor
        onToast={(event) => {
          props.onToast?.(event)
        }}
      />
      <section className="panel settings-panel backend-panel">
        <div className="section-heading">
          <h2>后端连接</h2>
          <Link2 size={18} />
        </div>
        <p>
          当前基址：<code>{baseNow.value}</code>
          {!apiIsAbsolute() ? <span>（同源接口）</span> : null}
        </p>
        <div className="setting-row">
          <span>连接状态</span>
          <strong>{apiMode.value ? '已连接后端' : '本机演示模式'}</strong>
        </div>
        <label className="backend-field">
          <span>后端地址</span>
          <input
            value={baseInput.value}
            onChange={(event) => {
              baseInput.value = event.currentTarget.value
            }}
            type="text"
            placeholder="https://192.168.132.178:1309"
            autoComplete="off"
            spellCheck="false"
          />
        </label>
        <div className="dialog-actions">
          <button
            type="button"
            disabled={testing.value}
            className="button secondary"
            onClick={() => {
              testBackend()
            }}
          >
            <RefreshCw size={15} />
            {testing.value ? '正在测试…' : '测试连接'}
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => {
              saveBackend()
            }}
          >
            保存并刷新
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              resetBackend()
            }}
          >
            恢复默认
          </button>
        </div>
        {backendStatus.value ? <p className="inline-note">{backendStatus.value}</p> : null}
        {trusting.value ? (
          <p className="inline-note">
            {' '}
            自签证书要先信任一次：{' '}
            <a href={trustUrl.value} target="_blank" rel="noreferrer">
              {trustUrl.value}
            </a>{' '}
            （打开后点「继续前往」，再回来刷新）{' '}
          </p>
        ) : null}
      </section>
      <section className="panel settings-panel">
        <div className="section-heading">
          <h2>账号与登录</h2>
          <ShieldCheck size={18} />
        </div>
        <div className="setting-row">
          <span>{apiMode.value ? '当前账号' : '当前演示账号'}</span>
          <strong>{me.value?.username}</strong>
        </div>
        <div className="setting-row">
          <span>账号类型</span>
          <strong>{admin.value ? '管理员' : '普通用户'}</strong>
        </div>
        <div className="setting-row">
          <span>密码</span>
          {apiMode.value ? (
            <strong>后端未提供修改接口</strong>
          ) : (
            <button
              className="text-button"
              onClick={() => {
                openModal('password')
              }}
            >
              演示修改流程 <ChevronRight size={14} />
            </button>
          )}
        </div>
        <button
          className="button secondary"
          onClick={() => {
            props.onLogout?.()
          }}
        >
          <LogOut size={16} />
          {apiMode.value ? '退出登录' : '退出演示账号'}
        </button>
      </section>
      <section className="panel settings-panel">
        <div className="section-heading">
          <h2>本地数据</h2>
          <FileText size={18} />
        </div>
        {apiMode.value ? (
          <p>
            已连接校园服务器：动态、评论、漂流瓶和时间胶囊保存在后端。收藏、草稿、签到只在本机浏览器。昵称会公开展示，请不要填写真实姓名等信息。
          </p>
        ) : (
          <p>当前没有连接后端。动态、评论与胶囊只保存在这个浏览器中，请勿填写真实敏感信息。</p>
        )}
        {!apiMode.value ? (
          <button
            className="text-button danger"
            onClick={() => {
              resetAll()
            }}
          >
            <RotateCcw size={15} />
            重置演示数据
          </button>
        ) : null}
      </section>
    </>
  )
})

export default SettingsView
