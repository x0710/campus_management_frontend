import { fetchAllPages, PageLimitError } from '../pagination'
import { mapInBatches } from '../mapInBatches'
import type { PageQuery, PaginatedResponse } from '../../api/types/common'

export type Current = () => boolean
export type ExportRows<T extends object = object> = readonly T[] | ((current: Current) => Promise<readonly T[]>)

/** 复用列表已提交的过滤条件，导出时独立翻页，不影响页面当前页码。 */
export function allPages<T>(load: (page: Required<PageQuery>) => Promise<Pick<PaginatedResponse<T>, 'data' | 'total'> & Partial<PaginatedResponse<T>>>) {
  return (current: Current) => fetchAllPages(async page => {
    const result = await load({ page, page_size: 100 })
    return { page, page_size: 100, total_pages: Math.ceil(result.total / 100), ...result }
  }, 100, 100, current)
}

export function withDetails<T extends object, D extends object>(rows: ExportRows<T>, load: (item: T) => Promise<D>) {
  return async (current: Current) => {
    const items = typeof rows === 'function' ? await rows(current) : rows
    return mapInBatches(items, async item => {
      if (!current()) throw new Error('Cancelled')
      return { ...item, ...await load(item) }
    }, 6)
  }
}

/** 无总条数的接口按原始响应判断末页，关联和过滤后可能整页为空。 */
export function arrayPages<T, R>(page_size: number, load: (p: Required<PageQuery>) => Promise<T[]>,
  project: (items: T[], current: Current) => Promise<R[]>) {
  return async (current: Current) => {
    const result: R[] = []
    for (let page = 1; page <= 100; page++) {
      if (!current()) return []
      const items = await load({ page, page_size })
      if (!current()) return []
      result.push(...await project(items, current))
      if (items.length < page_size) return result
    }
    throw new PageLimitError(100 * page_size)
  }
}
