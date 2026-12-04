/**
 * 项目展示配置入口：按构建期的 VITE_PROJECT 选出当前项目的展示配置，
 * 并在启动时把网页名称、浏览器标题与配色写入页面。
 *
 * 两个项目的具体内容分别维护在 party.ts / campus.ts（代码要求 33：两个项目分别配置），
 * 本文件只负责「选择 + 应用」，不保存任何项目专属的文案或颜色。
 */

import { PROJECT_KEY, type ProjectKey } from '../../projects'
import { CAMPUS_BRANDING } from './campus'
import { PARTY_BRANDING } from './party'
import type { BrandLocale, ProjectBranding } from './types'

export type { BrandLocale, BrandVars, ProjectBranding } from './types'

/** 全部项目的展示配置表 */
export const PROJECT_BRANDINGS: Record<ProjectKey, ProjectBranding> = {
  party: PARTY_BRANDING,
  campus: CAMPUS_BRANDING,
}

/** 当前项目的展示配置 */
export const BRANDING: ProjectBranding = PROJECT_BRANDINGS[PROJECT_KEY]

/**
 * 取当前项目在指定语言下的网页名称。
 * @param locale 类型：BrandLocale；默认值：无；是否必填：必填
 * @returns 类型：string；网页名称（顶栏、登录页、版权行使用）
 */
export function appNameOf(locale: BrandLocale): string {
  return BRANDING.appName[locale]
}

/**
 * 把当前项目的展示配置应用到页面：写入 data-project、主题变量、登录背景与浏览器标题。
 * 每次切换明暗主题或语言时都需要重新调用（暗色变量是覆盖项，需先铺一遍亮色值）。
 * @param locale 类型：BrandLocale；默认值：无；是否必填：必填；决定标题与名称语言
 * @param dark 类型：boolean；默认值：无；是否必填：必填；是否使用暗色变量
 * @returns 类型：void
 */
export function applyProjectBranding(locale: BrandLocale, dark: boolean): void {
  const root = document.documentElement
  // 供 CSS 按项目区分布局（如登录小窗位置）
  root.dataset.project = PROJECT_KEY
  root.dataset.brand = BRANDING.loginLayout

  // 亮色变量是每个主题的基础，暗色只覆盖差异项
  for (const [name, value] of Object.entries(BRANDING.light)) {
    root.style.setProperty(name, value)
  }
  if (dark) {
    for (const [name, value] of Object.entries(BRANDING.dark)) {
      root.style.setProperty(name, value)
    }
  }

  // 登录背景图需要带上站点基路径（/campus/party 或 /campus/school）
  const base = import.meta.env.BASE_URL || '/'
  root.style.setProperty('--login-bg-image', `url("${base}${BRANDING.loginBackground}")`)

  document.title = BRANDING.documentTitle[locale]
}
