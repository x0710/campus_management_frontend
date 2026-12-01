/** 项目展示配置的类型定义：两个项目各自维护一份配置（见 party.ts / campus.ts）。 */

import type { ProjectKey } from '../../projects'

/** 界面语言；与 store/settings 中的 Locale 保持一致 */
export type BrandLocale = 'zh' | 'en'

/** 一组 CSS 自定义属性，形如 { '--brand': '#b4232b' } */
export type BrandVars = Readonly<Record<string, string>>

/**
 * 一个项目的对外展示配置。
 * 这里只放「显示层」的差异：网页名称、浏览器标题、登录页背景与配色，
 * 门户清单、主色等部署差异仍在 src/projects/index.ts 与各自的 .env.* 中。
 */
export interface ProjectBranding {
  /** 项目标识，同时写入 <html data-project> 供 CSS 选择器使用 */
  key: ProjectKey
  /** 网页上显示的系统名称（顶栏品牌、登录页、版权行） */
  appName: Readonly<Record<BrandLocale, string>>
  /** 浏览器标签页标题 */
  documentTitle: Readonly<Record<BrandLocale, string>>
  /** 登录页整屏背景图（public 下的文件名，运行时拼上站点基路径） */
  loginBackground: string
  /** 登录页小窗位置版式，对应 CSS 类 .login-page--<loginLayout> */
  loginLayout: 'party' | 'campus'
  /** 亮色主题的完整变量表 */
  light: BrandVars
  /** 暗色主题相对亮色的覆盖项（未列出的沿用亮色值） */
  dark: BrandVars
}
