// 两个独立的 Vite 进程各自加载对应的 .env 和插件配置。
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const vite = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')))
const servers = new Set()
let stopping = false

function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const server of servers) server.kill()
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

const args = process.argv.slice(2)
const portIndex = args.findIndex(arg => arg === '--port' || arg.startsWith('--port='))
let firstPort = 5173
if (portIndex >= 0) {
  const option = args.splice(portIndex, 1)[0]
  firstPort = Number(option === '--port' ? args.splice(portIndex, 1)[0] : option.slice(7))
}
if (!Number.isInteger(firstPort) || firstPort < 1 || firstPort >= 65535) {
  throw new Error('--port 需要指定 1 至 65534 之间的起始端口')
}
console.log(`校园服务门户  http://localhost:${firstPort}/`)
for (const [mode, port, peer] of [['party', firstPort, firstPort + 1], ['campus', firstPort + 1, firstPort]]) {
  const server = spawn(process.execPath, [vite, '--mode', mode, '--port', String(port), '--strictPort', ...args], {
    env: { ...process.env, CAMPUS_PEER_PORT: String(peer) },
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  servers.add(server)
  server.on('error', error => {
    console.error(error)
    stop(1)
  })
  server.on('exit', (code, signal) => {
    servers.delete(server)
    stop(code ?? (signal === 'SIGINT' ? 0 : 1))
  })
}
