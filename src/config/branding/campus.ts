/** 校园项目展示配置：名称「校园一体化管理系统」、品牌蓝配色、实景照片登录背景。 */

import type { ProjectBranding } from './types'

export const CAMPUS_BRANDING: ProjectBranding = {
  key: 'campus',
  appName: {
    zh: '校园一体化管理系统',
    en: 'Campus Integrated Management System',
  },
  documentTitle: {
    zh: '校园一体化管理系统',
    en: 'Campus Integrated Management System',
  },
  // 实景照片：画面主体在左，登录小窗落在右下角留白区
  loginBackground: 'login-background.jpg',
  loginLayout: 'campus',

  light: {
    /* ===== 品牌基础色（校园蓝；金色沿用公共默认值） ===== */
    '--brand-deep': '#1d39c4',
    '--brand': '#2f54eb',
    '--brand-light': '#597ef7',

    /* ===== 中性色与背景（冷色中性底） ===== */
    '--ink': '#1f2a44',
    '--ink-secondary': '#5b6784',
    '--line': '#dbe4f5',
    '--page-bg': '#f3f6fc',
    '--card-bg': '#ffffff',
    '--header-bg': 'rgba(255, 255, 255, 0.96)',
    '--editor-bg': '#f5f8ff',
    '--editor-line': '#d6e0f5',

    /* ===== 表格辅助色 ===== */
    '--member-hit-bg': '#e8f0ff',
    '--member-hit-ink': '#1d39c4',
    '--row-disabled-bg': '#eef2f8',
    '--row-disabled-ink': '#8a94a6',

    /* ===== 登录页：冷白玻璃 + 品牌蓝描边 ===== */
    '--login-panel-bg': 'linear-gradient(145deg, rgba(250, 252, 255, 0.95), rgba(241, 246, 255, 0.92))',
    '--login-panel-border': 'rgba(47, 84, 235, 0.26)',
    '--login-panel-shadow': '0 18px 48px rgba(30, 58, 138, 0.18), inset 0 0 0 1px rgba(255, 255, 255, 0.78)',
    '--login-bar-bg': 'linear-gradient(90deg, #1d39c4 0%, #2f54eb 58%, #85a5ff 100%)',
    '--login-logo-bg': 'linear-gradient(145deg, #1d39c4, #2f54eb)',
    '--login-logo-ink': '#f3f7ff',
    '--login-logo-border': 'rgba(133, 165, 255, 0.86)',
    '--login-logo-shadow': '0 8px 20px rgba(29, 57, 196, 0.24)',
    '--login-heading-ink': '#1f2f66',
    '--login-input-bg': 'rgba(255, 255, 255, 0.72)',
    '--login-input-border': 'rgba(47, 84, 235, 0.22)',
    '--login-input-hover': '#2f54eb',
    '--login-input-hover-shadow': '0 0 0 2px rgba(47, 84, 235, 0.1)',
    '--login-btn-border': '#2f54eb',
    '--login-btn-bg': 'linear-gradient(90deg, #1d39c4, #2f54eb)',
    '--login-btn-shadow': '0 6px 16px rgba(47, 84, 235, 0.22)',
    '--login-btn-hover-border': '#1d39c4',
    '--login-btn-hover-bg': 'linear-gradient(90deg, #1630a8, #2445c9)',
    '--login-check': '#2f54eb',
    '--login-alt-btn-ink': '#1d39c4',
    '--login-alt-btn-border': 'rgba(47, 84, 235, 0.32)',
    '--login-alt-btn-bg': 'rgba(247, 250, 255, 0.75)',
    '--login-footer-ink': 'rgba(255, 255, 255, 0.82)',
    '--login-app-name-ink': '#1d39c4',
  },

  dark: {
    /* 暗色下必须重新覆盖正文色：亮色块把 --ink 固定为深蓝，否则深色字压深色底 */
    '--ink': '#e6e8f0',
    '--ink-secondary': '#9aa3b5',
    '--line': '#2b3653',
    '--page-bg': '#0f1420',
    '--card-bg': '#171e2e',
    '--header-bg': 'rgba(23, 30, 46, 0.96)',
    '--editor-bg': '#12141d',
    '--editor-line': '#3a3f52',
    '--member-hit-bg': '#1b2b4d',
    '--member-hit-ink': '#9db8ff',
    '--row-disabled-bg': '#151a26',
    '--row-disabled-ink': '#6b7488',

    /* 登录页夜间：深蓝玻璃 */
    '--login-panel-bg': 'linear-gradient(145deg, rgba(23, 30, 50, 0.95), rgba(28, 37, 64, 0.93))',
    '--login-panel-border': 'rgba(89, 126, 247, 0.42)',
    '--login-heading-ink': '#dbe6ff',
    '--login-input-bg': 'rgba(89, 126, 247, 0.08)',
    '--login-input-border': 'rgba(89, 126, 247, 0.28)',
    '--login-alt-btn-bg': 'rgba(89, 126, 247, 0.12)',
    '--login-alt-btn-border': 'rgba(89, 126, 247, 0.35)',
    '--login-alt-btn-ink': '#c9d8ff',
    '--login-app-name-ink': '#9db8ff',
  },
}
