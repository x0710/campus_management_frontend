import { useEffect, useRef, useState } from 'react'
import { configure, observable, reaction, toJS, computed } from 'mobx'

// 校园墙的表单和领域对象支持就地更新。仅校园墙入口加载 MobX。
configure({ enforceActions: 'never' })
export { observable }

export function field<T>(): { value: T | undefined }
export function field<T>(value: T): { value: T }
export function field<T>(value?: T) {
  return observable({ value })
}

export function useField<T>(): { value: T | undefined }
export function useField<T>(value: T): { value: T }
export function useField<T>(value?: T) {
  return useState(() => field(value))[0]
}

export function derived<T>(get: () => T) {
  const value = computed(get)
  return {
    get value() {
      return value.get()
    },
  }
}

export function subscribe<T>(
  source: { value: T },
  callback: (value: T) => void,
  options?: { deep: boolean },
): () => void
export function subscribe<T>(source: T, callback: (value: T) => void, options: { deep: boolean }): () => void
export function subscribe<T extends object>(
  source: T,
  callback: (value: unknown) => void,
  options?: { deep: boolean },
) {
  return reaction(() => {
    const data = 'value' in source ? source.value : source
    return options?.deep ? toJS(data) : data
  }, callback)
}

export function useChange<T>(value: T, callback: (current: T) => void, immediate = false) {
  const previous = useRef<T>(value)
  const first = useRef(true)
  useEffect(() => {
    const old = previous.current
    const changed =
      Array.isArray(value) && Array.isArray(old)
        ? value.length !== old.length || value.some((item, i) => !Object.is(item, old[i]))
        : !Object.is(value, old)
    if (first.current ? immediate : changed) callback(value)
    first.current = false
    previous.current = value
  })
}

export function afterPaint(fn?: () => void) {
  return new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      fn?.()
      resolve()
    }),
  )
}
