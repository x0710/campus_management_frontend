import assert from 'node:assert/strict'
import { test } from 'node:test'
import config from '../vite.config.ts'

function middleware(mode, peer) {
  const previous = process.env.CAMPUS_PEER_PORT
  process.env.CAMPUS_PEER_PORT = String(peer)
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
    if (previous === undefined) delete process.env.CAMPUS_PEER_PORT
    else process.env.CAMPUS_PEER_PORT = previous
  }
}

test('双端开发入口展示门户，并将校园深链接交给校园实例', () => {
  const party = middleware('party', 5174)
  const campus = middleware('campus', 5173)
  for (const handle of [party, campus]) {
    for (const path of ['/', '/campus', '/campus/']) {
      assert.match(handle(path).body, /href="\/campus\/school\/"/)
      assert.match(handle(path).body, /href="\/campus\/party\/"/)
    }
  }
  const path = '/campus/school/student?from=home'
  assert.equal(party(path).location, 'http://localhost:5174' + path)
  assert.equal(campus(path).next, true)
  assert.equal(party('/campus/party/school').next, true)
  assert.equal(campus('/campus/party/school').location, 'http://localhost:5173/campus/party/school')
  assert.equal(party('/campus/schoolhouse').next, true)
})
