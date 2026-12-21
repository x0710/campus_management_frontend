import { field } from '../../store/hpw/state'
import { db, now, chars, STORAGE_KEY, storageStatus } from '../../store/hpw/data'
import { me, requireLogin, apiMode } from './useSession'
import { saveMyAvatar } from '../../store/hpw/profile'
import { setNickname } from '../../api/hpw/wall'
import { saveLocalProfile } from '../../store/hpw/localProfile'
import { token, nickname as nicknameRef } from '../../api/hpw/session'
import { readableError } from '../../store/hpw/wall'
import type { Database, Person } from '../../types/hpw'

export const publicProfileId = field<number | null>(null)
export function visitProfile(id: number) {
  if (!db.people.some((p) => p.id === id && p.enabled)) return
  publicProfileId.value = id
  location.hash = id === me.value?.id ? 'mine' : `profile/${id}`
}
export const followsOf = (id: number) =>
  db.follows.filter(
    (f) => f.follower_id === id && db.people.some((p) => p.id === f.following_id && p.enabled),
  )
export const fansOf = (id: number) =>
  db.follows.filter(
    (f) => f.following_id === id && db.people.some((p) => p.id === f.follower_id && p.enabled),
  )
export const isFollowing = (id: number) =>
  !!me.value && followsOf(me.value.id).some((f) => f.following_id === id)
function commit(change: Partial<Database>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...db, ...change }))
  } catch {
    storageStatus.failed = true
    return '浏览器无法保存，请缩小头像或释放本机存储空间后重试。'
  }
  Object.assign(db, change)
  storageStatus.failed = false
  return ''
}
export function toggleFollow(id: number) {
  if (!requireLogin() || !me.value) return ''
  if (id === me.value.id || !db.people.some((p) => p.id === id && p.enabled)) return '无法关注这个账号'
  const following = isFollowing(id)
  const follows = db.follows.filter((f) => !(f.follower_id === me.value!.id && f.following_id === id))
  if (!following) follows.push({ follower_id: me.value.id, following_id: id, created_at: now() })
  return commit({ follows }) || (following ? '已取消关注' : '已关注')
}
export type PublicProfileDraft = Pick<
  Person,
  'nickname' | 'avatar' | 'college' | 'major' | 'entry_year' | 'bio'
>
export async function savePublicAvatar(avatar: string): Promise<string> {
  if (!me.value) return '登录状态已变化，请重新登录后上传头像'
  if (
    avatar &&
    (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) || avatar.length > 220000)
  )
    return '头像格式无效或体积过大，请重新选择'
  // 真实模式：头像 dataURL 直接写进后端 avatar 字段，失败要把原因带回界面。
  if (apiMode.value) {
    try {
      await saveMyAvatar(avatar)
      return ''
    } catch (error) {
      return readableError(error)
    }
  }
  return commit({ people: db.people.map((p) => (p.id === me.value!.id ? { ...p, avatar } : p)) })
}
export async function savePublicProfile(draft: PublicProfileDraft): Promise<string> {
  if (!requireLogin() || !me.value) return '请先登录'
  if (chars(draft.nickname) < 1 || chars(draft.nickname) > 24) return '昵称需要 1–24 个字'
  if (chars(draft.college || '') > 40 || chars(draft.major || '') > 40)
    return '学院和专业分别最多填写 40 个字'
  if (chars(draft.bio || '') > 200) return '个人简介最多填写 200 个字'
  if (
    draft.entry_year != null &&
    (!Number.isInteger(draft.entry_year) ||
      draft.entry_year < 1990 ||
      draft.entry_year > new Date().getFullYear() + 1)
  )
    return '请填写有效的入学年份'
  if (
    draft.avatar &&
    (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(draft.avatar) ||
      draft.avatar.length > 220000)
  )
    return '头像格式无效或体积过大，请重新裁剪'
  // 真实模式：后端只有昵称档案，学院/专业/简介没有对应字段，只保存昵称。
  if (apiMode.value && token.value) {
    try {
      const saved = await setNickname(token.value, draft.nickname.trim())
      nicknameRef.value = saved.nickname ?? draft.nickname.trim()
      // 学院/专业/入学年份/简介后端没有字段，先落本机
      saveLocalProfile({
        college: draft.college?.trim() || '',
        major: draft.major?.trim() || '',
        entry_year: draft.entry_year ?? null,
        bio: draft.bio?.trim() || '',
      })
      return ''
    } catch (error) {
      return readableError(error)
    }
  }
  const value = {
    ...draft,
    nickname: draft.nickname.trim(),
    college: draft.college?.trim() || '',
    major: draft.major?.trim() || '',
    bio: draft.bio?.trim() || '',
  }
  return commit({ people: db.people.map((p) => (p.id === me.value!.id ? { ...p, ...value } : p)) })
}
