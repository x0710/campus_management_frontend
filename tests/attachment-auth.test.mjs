/**
 * 附件请求的鉴权失败处理：
 * - 附件下载/预览使用短时令牌，401 只表示链接过期，不能把用户踢下线；
 * - 普通业务接口的 401 仍然按登录失效清理登录态。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
}
globalThis.window = { localStorage: globalThis.localStorage }

const { http } = await import('../src/api/http.ts')
const { fetchFileBlob } = await import('../src/api/file.ts')
const { useAuthStore } = await import('../src/store/auth.ts')

/**
 * 构造一个 401 响应错误（带请求配置，供响应拦截器判断登录态）。
 * @param config axios 请求配置
 * @returns Promise.reject 的错误对象
 */
function unauthorized(config) {
  const error = new Error('文件访问链接无效或已过期')
  error.isAxiosError = true
  error.config = config
  error.response = { status: 401, statusText: 'Unauthorized', headers: {}, config, data: error.message }
  return Promise.reject(error)
}

test('附件请求 401 只报错，不清理登录态', async () => {
  const previous = useAuthStore.getState()
  const adapter = http.defaults.adapter
  useAuthStore.getState().setAuth({ token: 'attachment-user', username: 'teacher', lastLoginAt: null })
  http.defaults.adapter = async (config) => unauthorized(config)
  try {
    await assert.rejects(fetchFileBlob(1, 'expired-token'))
    assert.equal(useAuthStore.getState().token, 'attachment-user')
  } finally {
    http.defaults.adapter = adapter
    useAuthStore.setState(previous)
  }
})

test('普通接口 401 仍然清理登录态', async () => {
  const previous = useAuthStore.getState()
  const adapter = http.defaults.adapter
  useAuthStore.getState().setAuth({ token: 'normal-user', username: 'teacher', lastLoginAt: null })
  http.defaults.adapter = async (config) => unauthorized(config)
  try {
    await assert.rejects(http.get('/leaves/1'))
    assert.equal(useAuthStore.getState().token, null)
  } finally {
    http.defaults.adapter = adapter
    useAuthStore.setState(previous)
  }
})
