/** 分页加载状态管理, 提供通用的分页加载状态管理逻辑 */

import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { extractErrorReason } from '../api/common'
import type { CreatedDateQuery, PaginatedResponse, PageQuery } from '../api/types/common'
import { toCreatedDateAliases } from '../utils/dateQuery'
import { allPages } from '../utils/transfer/exportRows'
import { DEFAULT_TABLE_PAGE_SIZE } from '../config/table'
import { useT } from '../i18n'

interface PaginatedState<T> {
  data: T[]
  total: number
  loading: boolean
  error: string | null
}

/**
 * 通用服务端分页加载：
 * page 从 1 开始（与后端分页接口约定一致），pageSize 变化时回到第 1 页。
 * fetcher 第二参 force=true 表示用户手动刷新，应绕过本地缓存请求最新数据。
 * @param fetcher 类型：(query: Q, force?: boolean) => Promise<PaginatedResponse<T>>；默认值：无；是否必填：必填
 * @param initialQuery 类型：Omit<Q, 'page' | 'page_size'>；默认值：无；是否必填：可选
 * @returns 类型：{ data: T[]; total: number; loading: boolean; error: string | null; page: number; setPage: Dispatch<SetStateAction<number>>; pageSize: number; setPageSize: (size: number) => void; refresh: () => void; reload: () => void; }
 */
export function usePaginated<T, Q extends PageQuery = PageQuery>(
  fetcher: (query: Q, force?: boolean) => Promise<PaginatedResponse<T>>,
  initialQuery?: Omit<Q, 'page' | 'page_size'>,
  createdDateFields: 'standard' | 'aliased' = 'standard',
) {
  const t = useT()
  const [page, setPage] = useState(1)
  const [dateQuery, setDateQueryState] = useState<CreatedDateQuery>({})
  const setDateQuery = useCallback((value: CreatedDateQuery) => {
    setPage(1)
    setDateQueryState(value)
  }, [])
  // 默认每页 100 行（代码要求 12：表格每页最多 100 行）
  const [pageSize, setPageSizeState] = useState(DEFAULT_TABLE_PAGE_SIZE)
  const [state, setState] = useState<PaginatedState<T>>({
    data: [],
    total: 0,
    loading: true,
    error: null,
  })
  const [reloadKey, setReloadKey] = useState(0)
  // 页面查询与导出沿用同一份日期别名和业务筛选。
  const dates = createdDateFields === 'aliased' ? toCreatedDateAliases(dateQuery) : dateQuery
  const loadPage = (pagination: Required<PageQuery>, force: boolean) =>
    fetcher({ ...(initialQuery as Q), ...dates, ...pagination }, force)
  // 手动刷新标记：refresh() 置位，effect 消费后立即复位
  const forceRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    const force = forceRef.current
    forceRef.current = false
    setState((s) => ({ ...s, loading: true, error: null }))
    loadPage({ page, page_size: pageSize }, force)
      .then((res) => {
        if (!cancelled) setState({ data: res.data, total: res.total, loading: false, error: null })
      })
      .catch((err: unknown) => {
        if (cancelled || (axios.isAxiosError(err) && err.response?.status === 401)) return
        if (!cancelled) {
          // 记录「状态码 + 中文原因」的完整文案，消费端直接展示即可
          setState((s) => ({ ...s, loading: false, error: extractErrorReason(err, t) }))
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, reloadKey, dateQuery, createdDateFields])

  const setPageSize = useCallback((size: number) => {
    setPage(1)
    setPageSizeState(size)
  }, [])

  const refresh = useCallback(() => {
    forceRef.current = true
    setReloadKey((k) => k + 1)
  }, [])

  /** 重新加载当前查询（走会话缓存，不强制绕过）：用于筛选条件变化、依赖就绪等场景 */
  const reload = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  const exportRows = allPages<T>(pagination => loadPage(pagination, true))

  return { exportRows, page, setPage, pageSize, setPageSize, refresh, reload, dateQuery, setDateQuery, ...state }
}
