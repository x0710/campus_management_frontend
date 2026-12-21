import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'
import { normalizeAppBase } from '../src/config/deployment.ts'
import { APPLICATIONS, type Application } from '../src/projects/applications.ts'

export function projectBases() {
  const bases = {} as Record<Application, string>
  for (const mode of APPLICATIONS) {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    bases[mode] = normalizeAppBase(env.VITE_APP_BASE)
  }
  const paths = Object.values(bases)
  if (paths.includes('') || new Set(paths).size !== paths.length) {
    throw new Error('联合门户中的应用需要配置不同的非根 VITE_APP_BASE')
  }
  return bases
}

export function portalHtml(bases: ReturnType<typeof projectBases>) {
  const template = readFileSync(resolve('portal.html'), 'utf8')
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: Application) =>
    bases[key].split('/').map(encodeURIComponent).join('/'))
}
