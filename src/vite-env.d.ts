/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_BASE?: string
  readonly VITE_API_BASE?: string
  /** 当前项目：party（党建，默认）| campus（校园平台）| hpw（校园墙） */
  readonly VITE_PROJECT?: 'party' | 'campus' | 'hpw'
  /** 浏览器标签标题的首屏静态值，见 index.html 与 .env.party / .env.campus */
  readonly VITE_APP_NAME?: string
}
