/** 认证模块, 提供登录、凭据查询/管理与当前登录用户信息查询 API */
import { cachedGet, invalidate } from './cache'
import { http } from './http'
import { listUserOrganizations } from './organizations'
import { CanceledError } from 'axios'
import { useAuthStore } from '../store/auth'
import type { PaginatedResponse } from './types/common'
import type { UserRoleInfo } from './types/rbac'
import type {
  AccountStatus,
  AdminUpdateStatusRequest,
  CredentialQuery,
  ImpersonateResponse,
  LoginRequest,
  LoginResponse,
  UpdateCredentialRequest,
  UserInfo,
} from './types/auth'

/**
 * 用户名密码登录，成功后返回 JWT 与用户信息（POST /api/login）
 * @param data 类型：LoginRequest；默认值：无；是否必填：必填
 * @returns 类型：Promise<LoginResponse>
 */
export function login(data: LoginRequest) {
  return http.post<LoginResponse>('/login', data).then((res) => res.data)
}

/**
 * POST /api/credentials/{uid}/impersonate 超级管理员签发目标用户令牌（切换账号）。
 * 不更新目标账户登录时间；线上 OpenAPI 未收录该接口，响应按登录响应同构处理。
 * @param uid 类型：number；默认值：无；是否必填：必填（目标用户 ID）
 * @param administratorToken 类型：string；默认值：无；是否必填：可选
 *   （切换账号后当前令牌已换成目标用户，需显式传管理员原令牌）
 * @returns 类型：Promise<ImpersonateResponse>（目标用户的新令牌与其登录信息）
 */
export function impersonateUser(
  uid: number,
  administratorToken?: string,
): Promise<ImpersonateResponse> {
  return http.post<ImpersonateResponse>(`/credentials/${uid}/impersonate`, undefined,
    administratorToken ? { headers: { Authorization: `Bearer ${administratorToken}` } } : undefined,
  ).then((res) => res.data)
}

/**
 * GET /api/credentials 分页查询账户认证信息（权限 credential.read，会话内缓存）。
 * @param params 分页与用户名/状态筛选参数
 * @param force 是否绕过会话缓存（手动刷新）
 * @returns 类型：Promise<PaginatedResponse<UserInfo>>
 */
export function queryCredentials(
  params: CredentialQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<UserInfo>> {
  return cachedGet<PaginatedResponse<UserInfo>>(
    '/credentials',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * 拉取当前登录用户信息（会话内缓存一次）
 * @returns 类型：Promise<UserInfo>
 */
export function getCurrentUser() {
  return cachedGet<UserInfo>('/credentials/me')
}

/**
 * 查询指定用户的账户认证信息（含用户名）。
 * GET /api/credentials/{uid}：本人或具备 credential.read 权限（并在数据范围内）时可查；走会话内缓存。
 * @param uid 目标用户 ID（必填，正整数）
 * @returns Promise<UserInfo> 含 uid/username/status/last_login_at（必返回）
 */
export function getCredential(uid: number): Promise<UserInfo> {
  return cachedGet<UserInfo>(`/credentials/${uid}`)
}

/**
 * 获取当前登录用户的所有角色。
 * @param force 是否跳过已解析缓存强制刷新，默认 false
 * @returns 当前用户角色列表
 */
export async function getMyRoles(force?: boolean): Promise<UserRoleInfo[]> {
  const token = useAuthStore.getState().token
  const me = await getCurrentUser()
  if (token !== useAuthStore.getState().token) throw new CanceledError('Session changed')
  const roles = await cachedGet<UserRoleInfo[]>('/rbac/users/roles', { uids: String(me.uid) }, { force, preview: false })
  return roles.filter((role) => role.uid === me.uid)
}

/** 本人组织任职中的职位编码，供党委门户判断使用，不要求查询他人的权限。 */
export async function getMyPortalPositions(force?: boolean): Promise<{ code: string }[]> {
  const token = useAuthStore.getState().token
  const assertCurrent = () => {
    if (token !== useAuthStore.getState().token) throw new CanceledError('Session changed')
  }
  const me = await getCurrentUser()
  assertCurrent()
  const memberships = await listUserOrganizations(me.uid, force, true)
  assertCurrent()
  return [...new Set(memberships.map((item) => item.position))].map((code) => ({ code }))
}

/**
 * 修改当前登录用户自己的密码（PATCH /api/credentials）。
 * 本人修改时需提供旧密码供后端校验（错误返回 403），首次登录使用暂存的登录密码。
 * @param uid 当前登录用户 ID（必填，取自 getCurrentUser().uid）
 * @param oldPassword 旧密码（必填）
 * @param newPassword 新密码（必填）
 * @returns 类型：Promise<void>
 */
export async function changeMyPassword(
  uid: number,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  const body: UpdateCredentialRequest = {
    uid,
    old_password: oldPassword,
    new_password: newPassword,
  }
  await http.patch('/credentials', body)
  invalidate('GET /credentials')
}

/**
 * PATCH /api/credentials/{uid}/status 管理员启用/禁用指定账户（权限 credential.modify）。
 * 不允许禁用自己（后端返回 400）。
 * @param uid 目标用户 ID（必填）
 * @param status 目标账户状态（必填）
 * @returns Promise<void>
 */
export async function updateCredentialStatus(
  uid: number,
  status: AccountStatus,
): Promise<void> {
  const body: AdminUpdateStatusRequest = { status }
  await http.patch(`/credentials/${uid}/status`, body)
  invalidate('GET /credentials')
}

/**
 * DELETE /api/credentials/{id} 删除指定用户的认证信息（权限 credential.delete，成功 204）。
 * 仅删除登录凭据，不删除用户本身；不能删除自己的账户。
 * @param uid 目标用户 ID（必填）
 * @returns Promise<void>
 */
export async function deleteCredential(uid: number): Promise<void> {
  await http.delete(`/credentials/${uid}`)
  invalidate('GET /credentials')
}
