import type { queryOrganizationMemberCounts } from '../api/organizations'
import type { getPartyScoreOrganizationAverage } from '../api/partyScores'
import type { OrganizationMemberCountItem, OrganizationMemberCountRequest } from '../api/types/organizations'
import { countEthnicMinority } from './ethnic'

export interface OrgChildStats {
  memberCount: number | null
  reserveMemberCount: number | null
  minorityCount: number | null
  averageScore: string | null
}

export function createOrganizationOverviewStats(
  queryCounts: typeof queryOrganizationMemberCounts,
  queryAverage: typeof getPartyScoreOrganizationAverage,
) {
  // 平均分由其 GET 接口缓存。人数为批量 POST，单独复用成功结果和在途请求。
  const countsCache = new Map<string, Promise<OrganizationMemberCountItem[]>>()

  function getCounts(orgId: number, reserveCodes: string[] | null) {
    const codes = reserveCodes === null ? null : [...new Set(reserveCodes)].sort()
    const key = JSON.stringify([orgId, codes])
    const cached = countsCache.get(key)
    if (cached) return cached

    const requests: OrganizationMemberCountRequest[] = [{ org_id: orgId, recursive: true }]
    for (const position of codes ?? []) requests.push({ org_id: orgId, position, recursive: true })
    const pending = queryCounts(requests, ['ethnic'])
    countsCache.set(key, pending)
    pending.catch(() => {
      if (countsCache.get(key) === pending) countsCache.delete(key)
    })
    return pending
  }

  async function load(orgId: number, reserveCodes: string[] | null, force?: boolean): Promise<OrgChildStats> {
    const [average, counts] = await Promise.allSettled([
      queryAverage({ organization_id: orgId, recursive: true }, force),
      getCounts(orgId, reserveCodes),
    ])
    if (average.status === 'rejected' && counts.status === 'rejected') throw average.reason
    const items = counts.status === 'fulfilled' ? counts.value : null
    return {
      memberCount: items ? items[0]?.member_count ?? 0 : null,
      reserveMemberCount: items && reserveCodes !== null
        ? items.slice(1).reduce((sum, item) => sum + item.member_count, 0) : null,
      minorityCount: items ? countEthnicMinority(items[0]?.ethnic_counts) : null,
      averageScore: average.status === 'fulfilled' ? average.value.average_score : null,
    }
  }

  return { load, clear: () => countsCache.clear() }
}
