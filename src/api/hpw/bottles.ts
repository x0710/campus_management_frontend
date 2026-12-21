// 漂流瓶服务层
// ------------------------------------------------------------
// 独立的「漂流瓶」模块（河道漂流 / 投掷 / 捞取 / 彩蛋图鉴）只负责界面，
// 数据全部从这里走，方便换成学校内网的真实接口。
//
// 接口约定（和 `漂流瓶/api.js` 预留的一致，后端照这个实现即可）：
//   GET  {BASE}/ping         -> { ok: true }                                 健康检查
//   POST {BASE}/throw        <- { content }                                  投放
//   GET  {BASE}/fetch        -> { bottleId, content, hasEasterEgg, easterEggInfo }
//   GET  {BASE}/album        -> { total, collected, items[{ id, slot, icon, unlocked, name, content }] }
//
// BASE 默认 `${API_BASE_URL}/bottle`，也就是开发期 /api/bottle（走 Vite 代理到校园服务器）。
// 想直连内网另一台机器：在 .env 里设 VITE_BOTTLE_API_BASE=http://x.x.x.x:port/bottle。
//
// 连不上时自动降级为「演示模式」：用本机内存里的瓶子 + 30 条彩蛋跑，
// 界面上会挂一个「演示模式」的角标，不会白屏。
import { field } from '../../store/hpw/state'
import { apiBaseUrl } from './config'
import { token } from './session'
import { EASTER_EGGS } from '../../components/hpw/bottles/easterEggs'

export interface BottleThrown {
  bottleId: string
  content: string
  createdAt: number
}

export interface BottleEgg {
  id: string
  slot: number
  icon: string
  name: string
  content: string
}

export interface BottleFetched {
  bottleId: string
  content: string
  hasEasterEgg: boolean
  easterEggInfo: BottleEgg | null
}

export interface AlbumItem {
  id: string
  slot: number
  icon: string
  unlocked: boolean
  name: string
  content: string
}

export interface BottleAlbum {
  total: number
  collected: number
  items: AlbumItem[]
}

export type BottleMode = 'probing' | 'live' | 'demo'

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
const configured = nodeEnv.VITE_BOTTLE_API_BASE || metaEnv.VITE_BOTTLE_API_BASE

/** 校内自建接口（旧的 /bottle 契约），配置了才用；否则走校园墙后端。 */
export const BOTTLE_API_BASE = (configured || `${apiBaseUrl()}/bottle`).replace(/\/+$/, '')

/** 校园墙后端自带的漂流瓶接口：/api/happywall/bottles */
// 每次调用现取基址：设置页改后端地址、或同一份包被放到本地代理下都能立刻生效
function liveBase(): string {
  return `${apiBaseUrl().replace(/\/+$/, '')}/happywall/bottles`
}
const usesWallBackend = () => !configured

interface LiveBottle {
  id: number
  kind?: string
  content: string
  is_mine?: boolean
  expires_at?: string
  created_at?: string
}

async function liveCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!token.value) throw new Error('登录后才会连校园服务器')
  const response = await fetch(`${liveBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.value}`,
      ...(init.headers || {}),
    },
  })
  if (response.status === 401) throw new Error('登录已过期，请重新登录')
  if (!response.ok) throw new Error(`漂流瓶接口失败（${response.status}）`)
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/** 当前连接状态：界面上的角标直接读它。 */
export const bottleMode = field<BottleMode>('probing')
/** 最近一次失败原因（演示模式时显示在角标提示里）。 */
export const bottleStatusNote = field('')

const EGG_CHANCE = 0.3
const EGG_STORAGE_KEY = 'campus-wall-bottle-eggs'

const SEED_BOTTLES = [
  {
    id: 'seed-01',
    content:
      '图书馆闭馆前最后十分钟，有人把一本《海子的诗》放回了三楼靠窗的位置。如果你看到这句话，希望你也喜欢那句“面朝大海”。',
  },
  { id: 'seed-02', content: '今天在操场看到了很好看的晚霞，想找个人分享，但通讯录翻了一遍，又默默关掉了。' },
  { id: 'seed-03', content: '如果你也正在为考研焦虑，请记得，慢慢来也是一种前进。' },
  { id: 'seed-04', content: '食堂二楼的阿姨今天多给了我一勺土豆，我开心了一整个下午。' },
  { id: 'seed-05', content: '给三年后的自己：不要变成无趣的大人。' },
  { id: 'seed-06', content: '我在教学楼天台藏了一颗糖，可惜不能告诉你具体在哪里。' },
  { id: 'seed-07', content: '下雨了，没带伞。有人从图书馆门口递给我一把伞，没留名字。谢谢你，陌生人。' },
  { id: 'seed-08', content: '想知道，有没有人像我一样，喜欢在晚自习后绕远路回宿舍。' },
  { id: 'seed-09', content: '今天鼓起勇气和暗恋的人打了招呼，虽然只说了一句“早”。' },
  { id: 'seed-10', content: '毕业前想把校园的每一个角落再走一遍。' },
]

const thrown: { id: string; content: string; createdAt: number }[] = []
/** 演示模式下河道里投出去的瓶子，漂流瓶页的「我的瓶子」会读它 */
export const demoThrownBottles = field<{ id: string; content: string; createdAt: number }[]>([])
let serial = 1000
let lastBottleId: string | null = null
let lastEggSlot: number | null = null

function loadUnlocked(): Set<string> {
  try {
    const raw = localStorage.getItem(EGG_STORAGE_KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

const unlocked = loadUnlocked()

function saveUnlocked() {
  try {
    localStorage.setItem(EGG_STORAGE_KEY, JSON.stringify([...unlocked]))
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 演示模式里清空图鉴（调试用）。 */
export function resetDemoAlbum() {
  unlocked.clear()
  lastEggSlot = null
  saveUnlocked()
}

function toEgg(slot: number): BottleEgg {
  const egg = EASTER_EGGS[slot]
  return {
    id: egg.id,
    slot: slot + 1,
    icon: egg.icon || 'spark',
    name: egg.name || `彩蛋 ${slot + 1}`,
    content: egg.content || '',
  }
}

function pickDemoBottle() {
  const pool = SEED_BOTTLES.concat(thrown.map((b) => ({ id: b.id, content: b.content })))
  const fresh = pool.filter((b) => b.id !== lastBottleId)
  const source = fresh.length ? fresh : pool
  return source[Math.floor(Math.random() * source.length)]
}

function rollDemoEgg(): BottleEgg | null {
  const locked = EASTER_EGGS.map((egg, index) => ({ egg, index })).filter(
    ({ index }) => !unlocked.has(`egg-${String(index + 1).padStart(2, '0')}`) && index !== lastEggSlot,
  )
  if (!locked.length || Math.random() >= EGG_CHANCE) return null
  const picked = locked[Math.floor(Math.random() * locked.length)]
  unlocked.add(picked.egg.id)
  lastEggSlot = picked.index
  saveUnlocked()
  return toEgg(picked.index)
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** 接口调用：带超时，失败统一抛错。 */
function describeError(error: unknown): string {
  const err = error as { name?: string; message?: string }
  if (err?.name === 'AbortError') return '连接超时'
  if (err instanceof TypeError) return '连不上服务器'
  return err?.message || '接口不可用'
}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${BOTTLE_API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`漂流瓶接口失败（${response.status}）`)
    return (await response.json()) as T
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * 探测内网接口是否可用。
 * 连不上就停在演示模式，界面照常可用。
 */
export async function probeBottleService(): Promise<BottleMode> {
  bottleMode.value = 'probing'
  try {
    if (usesWallBackend()) {
      // 校园墙后端：用「我的瓶子」当健康检查，顺便验证 JWT
      await liveCall('/mine?page=1&page_size=1', { method: 'GET' })
    } else {
      const result = await call<{ ok?: boolean }>('/ping', { method: 'GET' }, 3500)
      if (!result || !result.ok) throw new Error('ping 返回异常')
    }
    bottleMode.value = 'live'
    bottleStatusNote.value = ''
    return 'live'
  } catch (error) {
    bottleMode.value = 'demo'
    bottleStatusNote.value = `${describeError(error)}，先用本机演示数据`
    return 'demo'
  }
}

/** 真实接口失败时自动降级，保证界面不空转。 */
function degrade(error: unknown) {
  bottleMode.value = 'demo'
  bottleStatusNote.value = `${describeError(error)}，已切到演示数据`
}

export async function throwBottle(content: string): Promise<BottleThrown> {
  const text = String(content ?? '').trim()
  if (!text) throw new Error('写点什么再投进河里吧')

  if (bottleMode.value === 'live') {
    try {
      if (usesWallBackend()) {
        const created = await liveCall<number>('', {
          method: 'POST',
          body: JSON.stringify({ kind: 'normal', content: text }),
        })
        return { bottleId: String(created), content: text, createdAt: Date.now() }
      }
      return await call<BottleThrown>('/throw', { method: 'POST', body: JSON.stringify({ content: text }) })
    } catch (error) {
      degrade(error)
    }
  }

  await wait(420 + Math.random() * 300)
  serial += 1
  const bottle = { id: `bottle-${serial}`, content: text, createdAt: Date.now() }
  thrown.push(bottle)
  demoThrownBottles.value.push(bottle)
  lastBottleId = bottle.id
  return { bottleId: bottle.id, content: bottle.content, createdAt: bottle.createdAt }
}

export async function fetchBottle(): Promise<BottleFetched> {
  if (bottleMode.value === 'live') {
    try {
      if (usesWallBackend()) {
        const bottle = await liveCall<LiveBottle>('/catch', { method: 'POST' })
        return {
          bottleId: String(bottle.id),
          content: bottle.content,
          hasEasterEgg: false,
          easterEggInfo: null,
        }
      }
      return await call<BottleFetched>('/fetch', { method: 'GET' })
    } catch (error) {
      degrade(error)
    }
  }

  await wait(560 + Math.random() * 340)
  const bottle = pickDemoBottle()
  lastBottleId = bottle.id
  const egg = rollDemoEgg()
  return { bottleId: bottle.id, content: bottle.content, hasEasterEgg: Boolean(egg), easterEggInfo: egg }
}

export async function fetchEasterEggAlbum(): Promise<BottleAlbum> {
  // 彩蛋图鉴是本机的收集品，后端没有对应接口，live 模式也读本地
  await wait(160 + Math.random() * 180)
  const items: AlbumItem[] = EASTER_EGGS.map((egg, index) => {
    const got = unlocked.has(egg.id)
    return {
      id: egg.id,
      slot: index + 1,
      icon: egg.icon || 'spark',
      unlocked: got,
      name: got ? egg.name : '',
      content: got ? egg.content : '',
    }
  })
  return { total: items.length, collected: items.filter((item) => item.unlocked).length, items }
}

/** 给父窗口的消息桥用：按方法名分发。 */
export const bottleHandlers = {
  throwBottle: (args: unknown[]) => throwBottle(String(args?.[0] ?? '')),
  fetchBottle: () => fetchBottle(),
  fetchEasterEggAlbum: () => fetchEasterEggAlbum(),
}
