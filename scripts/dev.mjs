// 每个应用在独立的 Vite 进程内加载自己的环境配置。
import { APPLICATIONS } from '../src/projects/applications.ts'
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
const lastStartPort = 65536 - APPLICATIONS.length
if (!Number.isInteger(firstPort) || firstPort < 1 || firstPort > lastStartPort) {
  throw new Error(`--port 需要指定 1 至 ${lastStartPort} 之间的起始端口`)
}
console.log(`校园服务门户  http://localhost:${firstPort}/`)
for (const [offset, mode] of APPLICATIONS.entries()) {
  const port = firstPort + offset
  const server = spawn(process.execPath, [vite, '--mode', mode, '--port', String(port), '--strictPort', ...args], {
    env: { ...process.env, CAMPUS_FIRST_PORT: String(firstPort) },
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
