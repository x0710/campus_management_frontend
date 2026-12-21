import { field } from './state'

// 真实后端目前没有「学院 / 专业 / 入学年份 / 简介」字段（校园墙 API 0.1.0），
// 但界面需要它们，所以先存在本机浏览器里：换设备会丢，只能算过渡方案。
// 后端补上字段后，把这里读写换成接口即可（见 README「后端待办」）。
export interface LocalProfileFields {
  college: string
  major: string
  entry_year: number | null
  bio: string
}

const KEY = 'campus-wall-local-profile'

const EMPTY: LocalProfileFields = { college: '', major: '', entry_year: null, bio: '' }

function read(): LocalProfileFields {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...EMPTY }
    const parsed = JSON.parse(raw) as Partial<LocalProfileFields>
    return {
      college: typeof parsed.college === 'string' ? parsed.college : '',
      major: typeof parsed.major === 'string' ? parsed.major : '',
      entry_year: typeof parsed.entry_year === 'number' ? parsed.entry_year : null,
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
    }
  } catch {
    return { ...EMPTY }
  }
}

export const localProfile = field<LocalProfileFields>(read())

export function saveLocalProfile(patch: Partial<LocalProfileFields>) {
  localProfile.value = {
    college: (patch.college ?? localProfile.value.college).trim(),
    major: (patch.major ?? localProfile.value.major).trim(),
    entry_year: patch.entry_year === undefined ? localProfile.value.entry_year : patch.entry_year,
    bio: (patch.bio ?? localProfile.value.bio).trim(),
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(localProfile.value))
  } catch {
    /* 存不下就只保留内存态 */
  }
  return localProfile.value
}
