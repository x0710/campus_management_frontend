import { field } from './state'
import { api } from '../../api/hpw/http'
import { token, currentUser } from '../../api/hpw/session'

// 真实模式下「我的账号资料」。
// 后端 /api/users/{id} 返回 id/name/email/phone/avatar/birthday/gender 等字段，
// 头像直接以 dataURL 存在 avatar 字符串里（实测 20 万字符可完整保存），
// 不需要单独的文件上传接口。

export interface AccountDto {
  id: number
  name: string | null
  email: string | null
  phone: string | null
  avatar: string | null
  birthday: string | null
  gender: string | null
  created_at: string
  updated_at: string
}

export const myAvatar = field('')
export const accountLoaded = field(false)

export async function loadMyAccount() {
  if (!token.value || !currentUser.value) return
  try {
    const account = await api.get<AccountDto>(`/users/${currentUser.value.uid}`, token.value)
    myAvatar.value = account.avatar || ''
    accountLoaded.value = true
  } catch {
    /* 读不到就保持默认头像，不影响其他功能 */
  }
}

async function patchAccount(patch: Record<string, unknown>) {
  if (!token.value || !currentUser.value) throw new Error('登录状态已变化，请重新登录')
  await api.patch<void>(`/users/${currentUser.value.uid}`, patch, token.value)
}

/** 保存头像。传空字符串表示移除。 */
export async function saveMyAvatar(avatar: string) {
  await patchAccount({ avatar })
  myAvatar.value = avatar
}

/** 当前账号头像（给 UserAvatar 用）。 */
export const myAvatarSource = () => myAvatar.value
