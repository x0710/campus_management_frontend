import { useEffect, useEffectEvent } from 'react'

/** 仅在挂载时绑定浏览器事件或初始化设备资源，卸载时释放同一组资源。 */
export function useMount(setup: () => void | (() => void)) {
  const mount = useEffectEvent(setup)
  useEffect(() => mount(), [])
}
