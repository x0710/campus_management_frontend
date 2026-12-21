import { createRef } from 'react'
import { field, afterPaint, derived } from '../../store/hpw/state'

export type Modal =
  | 'login'
  | 'compose'
  | 'post'
  | 'throw'
  | 'bottle'
  | 'capsule'
  | 'capsule-detail'
  | 'confirm'
  | 'help'
  | 'user-edit'
  | 'profile-edit'
  | 'topic-create'
  | 'password'

export const modal = field<Modal | null>(null)
export const modalError = field('')
export const dialog = createRef<HTMLDialogElement>()
const titleOverride = field('')
let priorFocus: HTMLElement | null = null

const titles: Record<Modal, string> = {
  login: '登录校园墙',
  compose: '发布动态',
  post: '帖子详情',
  throw: '投放漂流瓶',
  bottle: '瓶子里的回声',
  capsule: '写给未来的自己',
  'capsule-detail': '时间胶囊',
  confirm: '确认操作',
  help: '关于校园墙',
  'user-edit': '用户',
  'profile-edit': '学籍档案',
  'topic-create': '安排每日话题',
  password: '修改演示密码',
}

export const modalTitle = derived(
  () => titleOverride.value || (modal.value ? titles[modal.value] : titles.help),
)

export async function openModal(kind: Modal, title?: string) {
  if (!dialog.current?.open) priorFocus = document.activeElement as HTMLElement
  modalError.value = ''
  titleOverride.value = title || ''
  modal.value = kind
  closeUserMenu()
  await afterPaint()
  if (!dialog.current?.open) dialog.current?.showModal()
}

// The header account menu lives in the shell; it closes whenever any dialog opens.
let closeUserMenu: () => void = () => {}
export function registerUserMenuCloser(fn: () => void) {
  closeUserMenu = fn
}

export async function closeModal() {
  const focusTarget = priorFocus
  priorFocus = null
  if (dialog.current?.open) dialog.current.close()
  modal.value = null
  modalError.value = ''
  // Restore focus after React has replaced guest/account controls, never to removed dialog content.
  await afterPaint()
  if (modal.value) return
  const target =
    focusTarget?.isConnected && !dialog.current?.contains(focusTarget)
      ? focusTarget
      : document.querySelector<HTMLElement>('.account-button') ||
        document.querySelector<HTMLElement>('.login-button') ||
        document.querySelector<HTMLElement>('.brand')
  target?.focus({ preventScroll: true })
}

export const confirmText = field('')
let confirmAction: (() => void) | null = null

export function askConfirm(text: string, action: () => void) {
  confirmText.value = text
  confirmAction = action
  void openModal('confirm')
}

export function runConfirm() {
  const action = confirmAction
  confirmAction = null
  action?.()
  if (modal.value === 'confirm') void closeModal()
}
