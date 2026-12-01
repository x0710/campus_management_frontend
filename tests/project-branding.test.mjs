import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PROJECT_BRANDINGS, BRANDING, appNameOf } from '../src/config/branding/index.ts'

const keys = Object.keys(PROJECT_BRANDINGS)

test('两个项目各自维护一份展示配置，名称与背景互不相同', () => {
  assert.deepEqual(keys.sort(), ['campus', 'party'])

  const party = PROJECT_BRANDINGS.party
  const campus = PROJECT_BRANDINGS.campus

  assert.equal(party.appName.zh, '先锋指数')
  assert.equal(campus.appName.zh, '校园一体化管理系统')
  assert.notEqual(party.appName.zh, campus.appName.zh)
  assert.notEqual(party.loginBackground, campus.loginBackground)
  assert.notEqual(party.loginLayout, campus.loginLayout)
})

test('每个项目的登录背景图都存在于 public 目录', () => {
  for (const branding of Object.values(PROJECT_BRANDINGS)) {
    assert.equal(existsSync(new URL(`../public/${branding.loginBackground}`, import.meta.url)), true, branding.loginBackground)
  }
})

test('配色变量按项目覆盖，暗色只覆盖亮色已有的变量，避免切换主题后残留旧值', () => {
  for (const branding of Object.values(PROJECT_BRANDINGS)) {
    for (const name of Object.keys(branding.light)) {
      assert.match(name, /^--[a-z0-9-]+$/, name)
    }
    for (const name of Object.keys(branding.dark)) {
      assert.ok(name in branding.light, `${branding.key} 暗色变量 ${name} 缺少亮色初值`)
    }
    // 两个项目的品牌色必须不同，背景风格才能真正区分
    assert.notEqual(branding.light['--brand'], undefined)
  }
  assert.notEqual(PROJECT_BRANDINGS.party.light['--brand'], PROJECT_BRANDINGS.campus.light['--brand'])
})

test('当前构建的项目名称取自对应配置', () => {
  assert.equal(appNameOf('zh'), BRANDING.appName.zh)
  assert.equal(appNameOf('en'), BRANDING.appName.en)
  assert.ok(appNameOf('zh').length > 0)
})

test('index.html 的首屏标题与项目配置保持一致，避免静态标题错位', () => {
  for (const [key, branding] of Object.entries(PROJECT_BRANDINGS)) {
    const env = readFileSync(new URL(`../.env.${key}`, import.meta.url), 'utf8')
    const line = env.split(/\r?\n/).find((row) => row.startsWith('VITE_APP_NAME='))
    assert.ok(line, `.env.${key} 缺少 VITE_APP_NAME`)
    assert.equal(line.slice('VITE_APP_NAME='.length).trim(), branding.documentTitle.zh)
  }

  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.match(html, /<title>%VITE_APP_NAME%<\/title>/)
})
