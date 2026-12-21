import { field, subscribe } from '../../store/hpw/state'

export const savedIds = field<number[]>([])
try {
  savedIds.value = JSON.parse(localStorage.getItem('campus-wall-saved') || '[]')
} catch {
  /* storage can be unavailable */
}

subscribe(
  savedIds,
  (value) => {
    try {
      localStorage.setItem('campus-wall-saved', JSON.stringify(value))
    } catch {
      /* storage can be unavailable */
    }
  },
  { deep: true },
)

/** Toggles the local bookmark and reports whether the post ended up saved. */
export function toggleSaved(id: number) {
  if (savedIds.value.includes(id)) {
    savedIds.value = savedIds.value.filter((i) => i !== id)
    return false
  }
  savedIds.value.push(id)
  return true
}
