/**
 * 组织先锋指数概览统计（学校党委端「组织成员管理」成员表上方的概览使用）。
 *
 * 后端没有「按组织聚合」的概览接口，因此这里用现有接口在前端汇总（口径与二级党委端工作台一致）：
 *   1. 总人数与少数民族人数：POST /api/organizations/member-counts（include=ethnic）；
 *   2. 党员 / 预备党员人数及男女分布：按职位名称（身份）解析编码后统计（include=gender）；
 *   3. 平均分：GET /api/party/scores/organization-average；
 *   4. 各先锋等级人数：见 utils/partyGradeDistribution（拉取成员 uid 后批量取分数分档）。
 *
 * recursive 控制是否统计全部下级组织：由页面上的「统计下级组织」开关决定，
 * 关掉后四条统计都只算当前组织本身。
 *
 * 缓存：统计结果按「组织 ID + 是否含下级」缓存在会话内（代码要求 5），
 * 已完成的结果在渲染时同步读取（peekOrgPioneerOverview），切换「统计下级组织」开关时
 * 已统计过的范围直接出数、不再发请求，也不会先闪一次占位符；
 * 只有某个范围第一次统计时才真正请求。任何缓存失效事件（成员增删、手动刷新、退出登录等）
 * 都会清空缓存，保证下次读取拿到最新数据。
 */
import { useEffect, useRef, useState } from 'react'
import { subscribeCacheInvalidation } from '../api/cache'
import { queryOrganizationMemberCounts } from '../api/organizations'
import { getPartyScoreOrganizationAverage } from '../api/partyScores'
import type { PartyOverviewStats } from '../components/PartyPioneerOverview'
import {
  PARTY_FULL_MEMBER_STATUS_NAME,
  PARTY_PROBATIONARY_STATUS_NAME,
} from '../config/partyProfile'
import { countOrgMembersByPositionNamesWithGender } from './useOrgPositionMemberCounts'
import { countEthnicMinority } from '../utils/ethnic'
import { countPartyGrades } from '../utils/partyGradeDistribution'

/** 会话内统计缓存项：同一「组织 ID + 是否含下级」只统计一次 */
interface OverviewCacheEntry {
  /** 统计请求（并发切换范围时合并为同一次请求） */
  promise: Promise<PartyOverviewStats>
  /** 已完成的统计结果：渲染时可直接同步读取，切换范围不再闪占位符 */
  value?: PartyOverviewStats
}

/** 会话内统计结果缓存：key 为「组织 ID:是否含下级」 */
const overviewStatsCache = new Map<string, OverviewCacheEntry>()

subscribeCacheInvalidation(() => {
  overviewStatsCache.clear()
})

/**
 * 拼装缓存 key。
 * @param orgId 组织 ID（必填）
 * @param recursive 是否包含全部下级组织（必填）
 * @returns 类型：string
 */
function overviewCacheKey(orgId: number, recursive: boolean): string {
  return `${orgId}:${recursive ? 1 : 0}`
}

/**
 * 同步读取已完成的统计结果（渲染阶段直接命中缓存，避免先闪一次占位符）。
 * @param orgId 组织 ID（必填）
 * @param recursive 是否包含全部下级组织（必填）
 * @returns 已完成的统计数据；未统计过时返回 null
 */
export function peekOrgPioneerOverview(
  orgId: number,
  recursive: boolean,
): PartyOverviewStats | null {
  return overviewStatsCache.get(overviewCacheKey(orgId, recursive))?.value ?? null
}

/**
 * 拉取某组织的先锋指数概览统计（不走缓存，供 {@link loadOrgPioneerOverview} 调用）。
 * @param orgId 组织 ID（必填）
 * @param recursive 是否包含全部下级组织（必填；false 时只统计该组织本身）
 * @returns Promise<PartyOverviewStats> 统计数据
 */
async function fetchOrgPioneerOverview(
  orgId: number,
  recursive: boolean,
): Promise<PartyOverviewStats> {
  const [memberCounts, average, partyCounts, gradeCounts] = await Promise.all([
    // 总人数与少数民族人数同一次统计：include=ethnic 返回 ethnic_counts
    queryOrganizationMemberCounts([{ org_id: orgId, recursive }], ['ethnic']),
    getPartyScoreOrganizationAverage({ organization_id: orgId, recursive }),
    // 党员 / 预备党员人数及男女分布：按职位名称（身份）解析编码后统计
    countOrgMembersByPositionNamesWithGender(
      orgId,
      [PARTY_FULL_MEMBER_STATUS_NAME, PARTY_PROBATIONARY_STATUS_NAME],
      recursive,
    ),
    countPartyGrades(orgId, recursive),
  ])

  return {
    members: memberCounts[0]?.member_count ?? 0,
    minorityMembers: countEthnicMinority(memberCounts[0]?.ethnic_counts),
    partyMembers: partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.total ?? null,
    malePartyMembers: partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.male ?? null,
    femalePartyMembers: partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.female ?? null,
    probationaryMembers: partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.total ?? null,
    maleProbationaryMembers: partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.male ?? null,
    femaleProbationaryMembers: partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.female ?? null,
    averageScore: average.average_score,
    gradeCounts,
  }
}

/**
 * 读取概览统计：命中会话内缓存直接复用，失败时清掉该条缓存以便下次重新请求。
 * @param orgId 组织 ID（必填）
 * @param recursive 是否包含全部下级组织（必填）
 * @param force 是否绕过缓存强制重新统计（可选，默认 false；手动刷新时传 true）
 * @returns Promise<PartyOverviewStats> 统计数据
 */
function loadOrgPioneerOverview(
  orgId: number,
  recursive: boolean,
  force = false,
): Promise<PartyOverviewStats> {
  const key = overviewCacheKey(orgId, recursive)
  const cached = overviewStatsCache.get(key)
  if (cached && !force) return cached.promise
  const entry: OverviewCacheEntry = { promise: fetchOrgPioneerOverview(orgId, recursive) }
  entry.promise
    .then((value) => {
      entry.value = value
    })
    .catch(() => {
      // 统计失败不保留缓存，下次切换范围时重新统计
      if (overviewStatsCache.get(key) === entry) overviewStatsCache.delete(key)
    })
  overviewStatsCache.set(key, entry)
  return entry.promise
}

/** useOrgPioneerOverview 的参数 */
export interface UseOrgPioneerOverviewOptions {
  /** 组织 ID；null 表示未选中组织，不发起统计 */
  orgId: number | null
  /** 是否包含全部下级组织；默认 true */
  recursive?: boolean
  /** 是否启用统计；默认 true（传 false 时不发请求，也清空已有结果） */
  enabled?: boolean
  /** 强制刷新标记：值变化时绕过会话缓存重新统计（成员增删 / 手动刷新后递增） */
  refreshKey?: number
}

/** useOrgPioneerOverview 的返回值 */
export interface UseOrgPioneerOverviewResult {
  /** 统计数据；null 表示未启用、加载中或请求失败 */
  stats: PartyOverviewStats | null
  /** 是否正在统计 */
  loading: boolean
}

/**
 * 组织先锋指数概览统计 hook。
 * @param options 参数对象（必填）：orgId / recursive / enabled / refreshKey
 * @returns { stats, loading } 统计结果与加载态
 */
export function useOrgPioneerOverview({
  orgId,
  recursive = true,
  enabled = true,
  refreshKey = 0,
}: UseOrgPioneerOverviewOptions): UseOrgPioneerOverviewResult {
  const active = enabled && orgId !== null
  const key = orgId === null ? null : overviewCacheKey(orgId, recursive)
  /** 异步取回的结果（带 key：范围切换后旧结果不再参与展示） */
  const [remote, setRemote] = useState<{ key: string; stats: PartyOverviewStats } | null>(null)
  /** 上一次生效的刷新标记：只有标记变化（手动刷新 / 成员增删）才绕过缓存 */
  const lastRefreshKeyRef = useRef(refreshKey)

  useEffect(() => {
    const force = refreshKey !== lastRefreshKeyRef.current
    lastRefreshKeyRef.current = refreshKey
    if (!active || orgId === null) return
    // 已统计过的范围直接复用缓存：渲染时 peek 已同步命中，这里不再发请求，也不触发额外渲染
    const cached = force ? null : peekOrgPioneerOverview(orgId, recursive)
    if (cached) return
    // 组织 / 范围变化后丢弃上一次请求的结果，避免旧组织的统计覆盖新选择
    const alive = { current: true }
    void loadOrgPioneerOverview(orgId, recursive, force)
      .then((next) => {
        if (alive.current) setRemote({ key: overviewCacheKey(orgId, recursive), stats: next })
      })
      .catch(() => {
        // 统计失败时回到占位符，由页面其余数据照常展示
        if (alive.current) setRemote(null)
      })
    return () => {
      alive.current = false
    }
  }, [active, orgId, recursive, refreshKey])

  // 渲染时优先同步读缓存，其次用异步结果；两者都没有时展示占位符（首次统计中或统计失败）
  const remoteStats = remote !== null && remote.key === key ? remote.stats : null
  const stats = !active || orgId === null
    ? null
    : (peekOrgPioneerOverview(orgId, recursive) ?? remoteStats)

  return { stats, loading: active && stats === null }
}
