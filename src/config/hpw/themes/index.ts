import { field } from '../../../store/hpw/state'
import type { ThemeMeta } from './types'

export type { ThemeMeta } from './types'

export const themes: ThemeMeta[] = [
  { id: 'silver', name: '银白', description: '墨蓝与淡金', styles: 1, color: '#e2d79b', dark: false },
  {
    id: 'return',
    name: '重返未来',
    description: '炭灰、米白与焦橙',
    styles: 2,
    color: '#b84f25',
    dark: true,
  },
  {
    id: 'relic',
    name: '缘缘庄',
    description: '青绿、朱砂与器物新生',
    styles: 2,
    color: '#8fb9a8',
    dark: false,
  },
  {
    id: 'orbis',
    name: '月读',
    description: '水青、月白与自由频率',
    styles: 4,
    color: '#49cad4',
    dark: false,
  },
  {
    id: 'frog',
    name: '奶娃广场',
    description: '奶黄、蛙绿与贴纸梗',
    styles: 1,
    color: '#7cc242',
    dark: false,
  },
]

const STORAGE_KEY = 'campus-wall-theme'
const THEME_RE = /[?&]theme=(silver|return|relic|orbis|frog)\b/
const ids = themes.map((t) => t.id)

function readTheme(): ThemeMeta['id'] {
  try {
    const fromUrl = location.search.match(THEME_RE)
    if (fromUrl) {
      localStorage.setItem(STORAGE_KEY, fromUrl[1])
      return fromUrl[1] as ThemeMeta['id']
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw && ids.includes(raw as ThemeMeta['id']) ? (raw as ThemeMeta['id']) : 'silver'
  } catch {
    return 'silver'
  }
}

export const themeId = field<ThemeMeta['id']>(readTheme())

export function setTheme(id: ThemeMeta['id']) {
  themeId.value = id
  document.documentElement.dataset.theme = id
  applyRelicVariant(relicVariant.value)
  applyReturnVariant(returnVariant.value)
  applyVariant(orbisVariant.value)
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* storage can be unavailable */
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  const theme = themes.find((t) => t.id === id)
  if (!meta || !theme) return
  // 地址栏颜色取当前主题的 --ground，避免每个主题在两处各写一遍色值。
  const ground = getComputedStyle(document.documentElement).getPropertyValue('--ground').trim()
  meta.setAttribute('content', ground || (theme.dark ? '#141414' : '#edf1f6'))
}

// 月读主题有两个衍生样式：月读空间（原版）与夜祭（顶部图带 + 立绘卡）。
export type OrbisVariant = 'space' | 'matsuri' | 'devil' | 'k168'
const VARIANT_KEY = 'campus-wall-orbis-variant'
const VARIANT_RE = /[?&]variant=(space|matsuri|devil|168|k168)\b/

function readVariant(): OrbisVariant {
  try {
    const fromUrl = location.search.match(VARIANT_RE)
    if (fromUrl) {
      const value = fromUrl[1] === '168' ? 'k168' : fromUrl[1]
      localStorage.setItem(VARIANT_KEY, value)
      return value as OrbisVariant
    }
    const raw = localStorage.getItem(VARIANT_KEY)
    // 旧版本存的是 yachiyo，这里迁移到 matsuri，避免用户偏好丢失
    if (raw === 'yachiyo') return 'matsuri'
    if (raw === 'matsuri' || raw === 'devil' || raw === 'k168') return raw
    return 'space'
  } catch {
    return 'space'
  }
}

export const orbisVariant = field<OrbisVariant>(readVariant())

function applyVariant(value: OrbisVariant) {
  document.documentElement.dataset.orbisVariant = value
}

export function setOrbisVariant(value: OrbisVariant) {
  orbisVariant.value = value
  applyVariant(value)
  try {
    localStorage.setItem(VARIANT_KEY, value)
  } catch {
    /* storage can be unavailable */
  }
}

// 缘缘庄（原物华弥新）有两个样式：无事（原版）与祀（泼彩图带 + 立绘卡）。
export type RelicVariant = 'wushi' | 'si'
const RELIC_KEY = 'campus-wall-relic-variant'
const RELIC_RE = /[?&]relicVariant=(wushi|si)\b/

function readRelicVariant(): RelicVariant {
  try {
    const fromUrl = location.search.match(RELIC_RE)
    if (fromUrl) {
      localStorage.setItem(RELIC_KEY, fromUrl[1])
      return fromUrl[1] as RelicVariant
    }
    const raw = localStorage.getItem(RELIC_KEY)
    return raw === 'si' ? 'si' : 'wushi'
  } catch {
    return 'wushi'
  }
}

export const relicVariant = field<RelicVariant>(readRelicVariant())

function applyRelicVariant(value: RelicVariant) {
  document.documentElement.dataset.relicVariant = value
}

export function setRelicVariant(value: RelicVariant) {
  relicVariant.value = value
  applyRelicVariant(value)
  try {
    localStorage.setItem(RELIC_KEY, value)
  } catch {
    /* storage can be unavailable */
  }
}

// 37和重返未来有两个样式：重返未来（原版）与 37（冰青色系 + 夜景图带）。
export type ReturnVariant = 'yuanban' | '37'
const RETURN_KEY = 'campus-wall-return-variant'
const RETURN_RE = /[?&]returnVariant=(yuanban|37)\b/

function readReturnVariant(): ReturnVariant {
  try {
    const fromUrl = location.search.match(RETURN_RE)
    if (fromUrl) {
      localStorage.setItem(RETURN_KEY, fromUrl[1])
      return fromUrl[1] as ReturnVariant
    }
    return localStorage.getItem(RETURN_KEY) === '37' ? '37' : 'yuanban'
  } catch {
    return 'yuanban'
  }
}

export const returnVariant = field<ReturnVariant>(readReturnVariant())

function applyReturnVariant(value: ReturnVariant) {
  document.documentElement.dataset.returnVariant = value
}

export function setReturnVariant(value: ReturnVariant) {
  returnVariant.value = value
  applyReturnVariant(value)
  try {
    localStorage.setItem(RETURN_KEY, value)
  } catch {
    /* storage can be unavailable */
  }
}

// 开发期调试钩子（生产构建里 import.meta.env.DEV 为 false，不会打包进去）
if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __setTheme?: (id: string) => void }).__setTheme = (id) =>
    setTheme(id as ThemeMeta['id'])
  ;(window as unknown as { __setOrbisVariant?: (v: string) => void }).__setOrbisVariant = (v) =>
    setOrbisVariant(v as OrbisVariant)
}
