/** 党建项目展示配置：名称「先锋指数」、红金配色、井冈山主题登录背景。 */

import type { ProjectBranding } from './types'

export const PARTY_BRANDING: ProjectBranding = {
  key: 'party',
  appName: {
    zh: '先锋指数',
    en: 'Pioneer Index',
  },
  documentTitle: {
    zh: '先锋指数',
    en: 'Pioneer Index',
  },
  // 设计图背景：左上红绸、中部纪念碑，登录小窗落在右侧留白区
  loginBackground: 'login-background.png',
  loginLayout: 'party',

  light: {
    /* ===== 品牌基础色（红金） ===== */
    '--brand-deep': '#7f151d',
    '--brand': '#b4232b',
    '--brand-light': '#d24a43',
    '--gold': '#bd8a36',
    '--gold-soft': '#ead9b4',

    /* ===== 中性色与背景 ===== */
    '--ink': '#302a2a',
    '--ink-secondary': '#746b68',
    '--line': '#e9e1db',
    '--page-bg': '#f6f3f0',
    '--card-bg': '#fffdfb',
    '--header-bg': 'rgba(255, 253, 250, 0.96)',
    '--editor-bg': '#f6f8fc',
    '--editor-line': '#d9dfef',

    /* ===== 表格辅助色 ===== */
    '--member-hit-bg': '#fff3cd',
    '--member-hit-ink': '#874d00',
    '--row-disabled-bg': '#f5f2ef',
    '--row-disabled-ink': '#9c938f',

    /* ===== 登录页：暖白宣纸 + 朱红鎏金 ===== */
    '--login-panel-bg': 'linear-gradient(145deg, rgba(255, 253, 248, 0.94), rgba(255, 247, 240, 0.9))',
    '--login-panel-border': 'rgba(190, 128, 43, 0.42)',
    '--login-panel-shadow': '0 18px 48px rgba(98, 34, 28, 0.2), inset 0 0 0 1px rgba(255, 255, 255, 0.72)',
    '--login-bar-bg': 'linear-gradient(90deg, #a91f24 0%, #d94139 58%, #c89b42 100%)',
    '--login-logo-bg': 'linear-gradient(145deg, #b51f27, #d4453d)',
    '--login-logo-ink': '#fff8e8',
    '--login-logo-border': 'rgba(215, 176, 91, 0.86)',
    '--login-logo-shadow': '0 8px 20px rgba(156, 30, 34, 0.25)',
    '--login-heading-ink': '#5b2525',
    '--login-input-bg': 'rgba(255, 255, 255, 0.72)',
    '--login-input-border': 'rgba(151, 111, 80, 0.3)',
    '--login-input-hover': '#b72a2e',
    '--login-input-hover-shadow': '0 0 0 2px rgba(183, 42, 46, 0.09)',
    '--login-btn-border': '#a91f24',
    '--login-btn-bg': 'linear-gradient(90deg, #a91f24, #cc3532)',
    '--login-btn-shadow': '0 6px 16px rgba(169, 31, 36, 0.2)',
    '--login-btn-hover-border': '#8f171c',
    '--login-btn-hover-bg': 'linear-gradient(90deg, #96191f, #bb2929)',
    '--login-check': '#b32329',
    '--login-alt-btn-ink': '#7e292b',
    '--login-alt-btn-border': 'rgba(169, 31, 36, 0.34)',
    '--login-alt-btn-bg': 'rgba(255, 252, 247, 0.7)',
    '--login-footer-ink': 'rgba(255, 255, 255, 0.82)',
    '--login-app-name-ink': '#8a5a1f',
  },

  dark: {
    '--ink': '#e6e8f0',
    '--ink-secondary': '#9aa3b5',
    '--line': '#403535',
    '--page-bg': '#171313',
    '--card-bg': '#231d1d',
    '--header-bg': 'rgba(35, 29, 29, 0.96)',
    '--editor-bg': '#12141d',
    '--editor-line': '#3a3f52',
    '--member-hit-bg': '#3a2f10',
    '--member-hit-ink': '#f2d478',
    '--row-disabled-bg': '#1d1818',
    '--row-disabled-ink': '#6f6a72',

    /* 登录页夜间：深色玻璃，保留鎏金描边 */
    '--login-panel-bg': 'linear-gradient(145deg, rgba(38, 29, 29, 0.94), rgba(47, 31, 28, 0.92))',
    '--login-panel-border': 'rgba(211, 166, 82, 0.45)',
    '--login-heading-ink': '#f3dfc1',
    '--login-alt-btn-ink': '#f3dfc1',
    '--login-alt-btn-border': 'rgba(211, 166, 82, 0.35)',
    '--login-alt-btn-bg': 'rgba(255, 255, 255, 0.08)',
    '--login-app-name-ink': '#d8b877',
  },
}
