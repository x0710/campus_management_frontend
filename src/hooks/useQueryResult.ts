import { useCallback, useEffect, useRef, useState } from 'react'
import { extractErrorReason } from '../api/common'
import { useRequestSequence } from '../composables/useRequestSequence'
import { useT } from '../i18n'

type Query<T> = (force: boolean, isCurrent: () => boolean) => Promise<T>

/** 传入稳定查询函数，参数变化时通过 useCallback 更换函数。手动刷新才绕过缓存。 */
export function useQueryResult<T>(query: Query<T>) {
  const t = useT()
  const requests = useRequestSequence()
  const [revision, setRevision] = useState(0)
  const force = useRef(false)
  const [result, setResult] = useState<{
    query: Query<T>
    revision: number
    data?: T
    failure?: unknown
  }>()

  const refresh = useCallback(() => {
    requests.invalidate()
    force.current = true
    setRevision(n => n + 1)
  }, [requests])

  useEffect(() => {
    const isCurrent = requests.begin()
    const reload = force.current
    force.current = false
    query(reload, isCurrent).then(
      data => { if (isCurrent()) setResult({ query, revision, data }) },
      failure => { if (isCurrent()) setResult({ query, revision, failure }) },
    )
    return requests.invalidate
  }, [query, revision, requests])

  const sameQuery = result?.query === query
  const loading = !sameQuery || result.revision !== revision
  return {
    data: sameQuery ? result.data : undefined,
    loading,
    error: !loading && 'failure' in result ? extractErrorReason(result.failure, t) : null,
    refresh,
  }
}
