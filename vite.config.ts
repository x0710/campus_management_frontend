import { portalHtml, projectBases } from './scripts/portal.ts'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { DEFAULT_APP_BASE, adminBaseOf, normalizeAppBase } from './src/config/deployment.ts'

// 双项目开发时先按基路径选择实例，再进入对应项目的 React 路由。
function projectPortal(mode: string, peerPort: string): Plugin {
  const bases = projectBases()
  const peerBase = mode === 'party' ? bases.school : bases.party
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
        if (url.pathname === peerBase || url.pathname.startsWith(peerBase + '/')) {
          const location = new URL(server.config.server.https ? 'https://localhost' : 'http://localhost')
          location.host = req.headers.host ?? 'localhost'
          location.port = peerPort
          location.pathname = url.pathname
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
  const proxyTarget = env.VITE_PROXY_TARGET?.trim() || 'http://localhost:8000'
  // 校园平台与党建项目基路径不同，产物分开输出，避免两者互相覆盖
  const isCampus = env.VITE_PROJECT === 'campus'
  return {
    base: `${appBase}/`,
    cacheDir: `node_modules/.vite/${isCampus ? 'campus' : 'party'}`,
    build: { outDir: isCampus ? 'dist/campus' : 'dist' },
    plugins: [
      process.env.CAMPUS_PEER_PORT ? projectPortal(mode, process.env.CAMPUS_PEER_PORT) : undefined,
      react(), adminBasePlugin(adminBase, appBase),
    ],
    resolve: {
      // react / react-dom 安装在 campus-ts/node_modules，antd 等安装在 frontend/node_modules，
      // 强制统一解析到同一份 React，避免出现两个 React 副本。
      dedupe: ['react', 'react-dom'],
    },
    server: {
      port: 5173,
      proxy: {
        ...(apiBase.startsWith('/') ? { [apiBase]: {
          target: proxyTarget,
          changeOrigin: true,
          rewrite: (path: string) => `/api${path.slice(apiBase.length)}`,
        } } : {}),
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
