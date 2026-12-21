import { APPLICATIONS } from './src/projects/applications.ts'
import { portalHtml, projectBases } from './scripts/portal.ts'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { DEFAULT_APP_BASE, adminBaseOf, normalizeAppBase } from './src/config/deployment.ts'

// 联合开发时先按基路径选择实例，再进入对应项目的 React 路由。
function projectPortal(mode: string, firstPort: number): Plugin {
  const bases = projectBases()
  const peers = APPLICATIONS.map((key, offset) => ({ key, base: bases[key], port: firstPort + offset }))
    .filter(peer => peer.key !== mode)
  return {
    name: 'project-portal',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (['/', '/campus', '/campus/'].includes(url.pathname)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(portalHtml(bases))
          return
        }
        const peer = peers.find(({ base }) => url.pathname === base || url.pathname.startsWith(base + '/'))
        if (peer) {
          const location = new URL(server.config.server.https ? 'https://localhost' : 'http://localhost')
          location.host = req.headers.host ?? 'localhost'
          location.port = String(peer.port)
          location.pathname = url.pathname === peer.base ? peer.base + '/' : url.pathname
          location.search = url.search
          res.writeHead(307, { Location: location.href })
          res.end()
          return
        }
        next()
      })
    },
  }
}

/**
 * 管理端不使用 Vite base 前缀（/campus/party/admin -> /campus/admin），
 * 开发与预览服务器需把该前缀的页面请求重写到 base 下的 index.html，
 * 浏览器地址保持不变。生产环境由 Nginx 做同样的回退。
 */
function adminBasePlugin(adminBase: string, appBase: string): Plugin {
  const rewrite = (url = '') => {
    const [pathname = '', query] = url.split('?')
    if (pathname !== adminBase && !pathname.startsWith(`${adminBase}/`)) return url
    return `${appBase}/index.html${query ? `?${query}` : ''}`
  }
  const middleware = (req: { url?: string }, _res: unknown, next: () => void) => {
    req.url = rewrite(req.url)
    next()
  }
  return {
    name: 'campus-admin-base',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

// 后端（campus-server）未配置 CORS，开发环境把 API 前缀转发到后端 /api，保持同源访问。
// 后端地址只写在本机 .env.local 的 VITE_PROXY_TARGET，不进版本库；缺省指向本地 8000 端口。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const appBase = normalizeAppBase(env.VITE_APP_BASE || DEFAULT_APP_BASE)
  const adminBase = adminBaseOf(appBase)
  const apiBase = (env.VITE_API_BASE?.trim() || `${appBase}/api`).replace(/\/+$/, '')
  const isHpw = env.VITE_PROJECT === 'hpw'
  const proxyTarget = (isHpw ? env.VITE_API_ORIGIN : env.VITE_PROXY_TARGET)?.trim() || 'http://localhost:8000'
  const apiProxy = {
    target: proxyTarget,
    changeOrigin: true,
    // 仅校园墙的内网开发服务使用自签名证书。
    secure: !isHpw,
    rewrite: (path: string) => `/api${path.slice(apiBase.length)}`,
  }
  // 每个应用单独缓存和打包。
  const app = APPLICATIONS.find(key => key === env.VITE_PROJECT) ?? 'party'
  return {
    base: `${appBase}/`,
    publicDir: isHpw ? 'public-hpw' : 'public',
    cacheDir: `node_modules/.vite/${app}`,
    preview: isHpw ? { proxy: { [apiBase]: apiProxy } } : undefined,
    build: { outDir: app === 'party' ? 'dist' : `dist/${app}` },
    plugins: [
      process.env.CAMPUS_FIRST_PORT ? projectPortal(mode, Number(process.env.CAMPUS_FIRST_PORT)) : undefined,
      react(),
      isHpw ? {
        name: 'hpw-entry',
        transformIndexHtml: {
          order: 'pre',
          handler: (html: string) => html
            .replace('/src/main.tsx', '/src/main.hpw.tsx')
            .replace('lang="en"', 'lang="zh-CN"')
            .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:," /><meta name="theme-color" content="#edf1f6" />'),
        },
      } : adminBasePlugin(adminBase, appBase),
    ],
    resolve: {
      // react / react-dom 安装在 campus-ts/node_modules，antd 等安装在 frontend/node_modules，
      // 强制统一解析到同一份 React，避免出现两个 React 副本。
      dedupe: ['react', 'react-dom'],
    },
    server: {
      port: 5173,
      proxy: {
        ...(apiBase.startsWith('/') ? { [apiBase]: apiProxy } : {}),
        ...(!isHpw ? { '/api': { target: proxyTarget, changeOrigin: true } } : {}),
      },
    },
  }
})
