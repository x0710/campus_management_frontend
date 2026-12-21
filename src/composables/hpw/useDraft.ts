import { derived } from '../../store/hpw/state'
import { me } from './useSession'

export const draftKey = derived(() => `campus-wall-draft-${me.value?.id || 'guest'}`)

export function readDraft<T>(fallback: T): T {
  try {
    const saved = localStorage.getItem(draftKey.value)
    return saved ? (JSON.parse(saved) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeDraft(value: unknown) {
  try {
    localStorage.setItem(draftKey.value, JSON.stringify(value))
  } catch {
    /* storage can be unavailable */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(draftKey.value)
  } catch {
    /* storage can be unavailable */
  }
}
