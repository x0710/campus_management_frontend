import type { View } from '../../../types/hpw'

/** 装饰用的英文副标。全部由 CSS 的 ::before/::after 以 attr(data-en) 显示，不改动 DOM 文字。 */
export const labelNav: Record<string, string> = {
  wall: 'PLAZA',
  topics: 'TOPIC',
  bottles: 'BOTTLE',
  capsules: 'CAPSULE',
  mine: 'MINE',
  settings: 'THEME',
}

export const labelCategory: Record<string, string> = {
  all: 'ALL',
  daily: 'DAILY',
  question: 'QUESTION',
  confession: 'CONFESSION',
  study: 'STUDY',
  rant: 'RANT',
  lost_found: 'LOST & FOUND',
  sentence: 'SENTENCE',
}

export const labelSide: Record<string, string> = {
  mine: 'MINE',
  settings: 'SETTINGS',
}

export const labelView: Record<View, string> = {
  wall: 'PLAZA',
  topics: 'DAILY TOPIC',
  bottles: 'DRIFT BOTTLE',
  capsules: 'TIME CAPSULE',
  mine: 'MY CAMPUS',
  settings: 'SETTINGS',
  profile: 'PROFILE',
}

export const labelRail = {
  topic: "TODAY'S TOPIC",
  encounter: 'ENCOUNTER',
  notice: 'NOTICE',
} as const

export const labelModal: Record<string, string> = {
  login: 'SIGN IN',
  compose: 'NEW POST',
  post: 'POST',
  throw: 'BOTTLE',
  bottle: 'ECHO',
  capsule: 'CAPSULE',
  'capsule-detail': 'CAPSULE',
  confirm: 'CONFIRM',
  help: 'ABOUT',
  'user-edit': 'USER',
  'profile-edit': 'PROFILE',
  'topic-create': 'TOPIC',
  password: 'PASSWORD',
}
