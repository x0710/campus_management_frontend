import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'
import { normalizeAppBase } from '../src/config/deployment.ts'

export function projectBases() {
  const base = (mode: string) => normalizeAppBase(loadEnv(mode, process.cwd(), 'VITE_').VITE_APP_BASE)
  const bases = { party: base('party'), school: base('campus') }
  if (!bases.party || !bases.school || bases.party === bases.school) {
    throw new Error('双系统门户需要为 party 和 campus 配置不同的非根 VITE_APP_BASE')
  }
  return bases
}

export function portalHtml(bases: ReturnType<typeof projectBases>) {
  const template = readFileSync(resolve('portal.html'), 'utf8')
  return template.replace(/\{\{(party|school)\}\}/g, (_, key: keyof typeof bases) =>
    bases[key].split('/').map(encodeURIComponent).join('/'))
}
