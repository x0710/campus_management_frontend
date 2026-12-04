/** CAS 前端回调接口：用 ticket / state 换取登录态，票据与 token 不入会话缓存。 */

import { http } from './http'
import type { LoginResponse } from './types/auth'
import { readLoginResponse } from '../utils/loginSession'

export class InvalidCasCallbackError extends Error {
  constructor() { super('Invalid CAS callback parameters') }
}

const pending = new Map<string, Promise<LoginResponse>>()

export function exchangeCasTicket(search: string): Promise<LoginResponse> {
  const query = new URLSearchParams(search)
  const ticket = query.get('ticket')
  const state = query.get('state')
  // 后端回调接口要求 ticket 与 state 均必填且各出现一次
  if (
    !ticket?.trim() ||
    !state?.trim() ||
    query.getAll('ticket').length !== 1 ||
    query.getAll('state').length !== 1
  ) {
    return Promise.reject(new InvalidCasCallbackError())
  }
  const params = { ticket, state }
  const key = JSON.stringify(params)
  const previous = pending.get(key)
  if (previous) return previous
  const request = http.get<unknown>('/auth/cas/callback', { params })
    .then((response) => readLoginResponse(response.data))
    .finally(() => { pending.delete(key) })
  pending.set(key, request)
  return request
}
