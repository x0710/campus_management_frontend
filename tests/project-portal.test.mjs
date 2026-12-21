import assert from 'node:assert/strict'
import { test } from 'node:test'
import config from '../vite.config.ts'

function middleware(mode, firstPort = 5173) {
  const previous = process.env.CAMPUS_FIRST_PORT
  process.env.CAMPUS_FIRST_PORT = String(firstPort)
  try {
    const plugin = config({ command: 'serve', mode }).plugins.find(item => item?.name === 'project-portal')
    let handler
    plugin.configureServer({ config: { server: {} }, middlewares: { use(fn) { handler = fn } } })
    return path => {
      const response = {
        setHeader() {},
        end(body) { this.body = body },
        writeHead(status, headers) { this.status = status; this.location = headers.Location },
      }
      handler({ url: path, headers: { host: 'localhost' } }, response, () => { response.next = true })
      return response
    }
  } finally {
    if (previous === undefined) delete process.env.CAMPUS_FIRST_PORT
    else process.env.CAMPUS_FIRST_PORT = previous
  }
}

test('联合开发门户按应用分发深链接，保留查询参数', () => {
  const party = middleware('party')
  const campus = middleware('campus')
  const hpw = middleware('hpw')
  for (const handle of [party, campus, hpw]) {
    for (const path of ['/', '/campus', '/campus/']) {
      assert.match(handle(path).body, /href="\/campus\/school\/"/)
      assert.match(handle(path).body, /href="\/campus\/party\/"/)
      assert.match(handle(path).body, /href="\/campus\/hpw\/"/)
    }
  }
  const path = '/campus/school/student?from=home'
  assert.equal(party(path).location, 'http://localhost:5174' + path)
  assert.equal(campus(path).next, true)
  assert.equal(party('/campus/party/school').next, true)
  assert.equal(campus('/campus/party/school').location, 'http://localhost:5173/campus/party/school')
  assert.equal(party('/campus/schoolhouse').next, true)
})

test('校园墙使用独立端口、基路径和 API 代理', () => {
  const party = middleware('party', 5200)
  const hpw = middleware('hpw', 5200)
  assert.equal(party('/campus/hpw?theme=frog').location, 'http://localhost:5202/campus/hpw/?theme=frog')
  assert.equal(hpw('/campus/hpw/api/login').next, true)
  assert.equal(hpw('/campus/school/student').location, 'http://localhost:5201/campus/school/student')
  assert.equal(hpw('/campus/party/').location, 'http://localhost:5200/campus/party/')
  assert.equal(party('/campus/hpwall').next, true)
  const app = config({ command: 'serve', mode: 'hpw' })
  assert.equal(app.base, '/campus/hpw/')
  assert.equal(app.build.outDir, 'dist/hpw')
  assert.equal(app.server.proxy['/campus/hpw/api'].rewrite('/campus/hpw/api/happywall/posts?page=1'), '/api/happywall/posts?page=1')
})
