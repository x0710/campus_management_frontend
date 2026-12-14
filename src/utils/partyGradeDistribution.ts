/**
 * 先锋指数等级人数统计（支部端 / 二级党委端 / 学校党委端工作台共用）。
 *
 * 后端没有「按等级聚合」的接口，等级也完全由前端按分数线划分（先锋 ≥ 90 / 示范 ≥ 80 /
 * 进位 ≥ 70 / 其余为警示），因此这里用现有接口在前端汇总：
 *   1. GET /api/organizations 一次取回可见组织，本地求子树得到本级及全部下级组织；
 *   2. GET /api/organizations/{id}/members 逐组织分页拉成员，按 user_id 去重；
 *   3. GET /api/party/scores?uids=…  分批查询成员党建加分总计；
 *   4. 经 toPartyScoreTotal / getPartyScoreGrade 换算后按等级计数。
 *
 * 未返回分数的成员按 0 分处理（换算后为基础分 70，即进位级）。
 */
import { listAllOrganizations, queryOrgMembers } from '../api/organizations'
import { getPartyScoreTotals } from '../api/partyScores'
import { mapInBatches } from './mapInBatches'
import { collectOrgSubtree } from './orgTree'
import {
  getPartyScoreGrade,
  toPartyScoreTotal,
  type PartyScoreGrade,
} from './partyScore'

/** 组织成员单页条数（后端允许的最大值） */
const MEMBER_PAGE_SIZE = 100
/** 同时拉取成员的组织数上限 */
const ORG_FETCH_CONCURRENCY = 5
/** 批量查询分数时单次携带的 uid 数量（避免 url 过长） */
const SCORE_UID_CHUNK_SIZE = 200

/** 各等级人数（键与 PartyScoreGrade 一致） */
export type PartyGradeCounts = Record<PartyScoreGrade, number>

/**
 * 构造全 0 的等级人数结果。
 * @returns PartyGradeCounts 全 0 结果
 */
function emptyPartyGradeCounts(): PartyGradeCounts {
  return { pioneer: 0, demonstration: 0, progress: 0, warning: 0 }
}

/**
 * 收集组织下的去重成员 uid。
 * 组织范围用一次「全部组织」查询在本地求子树，避免逐个组织请求下级列表。
 * @param rootOrgId 根组织 ID（必填）
 * @param recursive 是否包含全部下级组织（可选，默认 true；false 时只统计该组织本身）
 * @returns Promise<number[]> 去重后的用户 ID 数组
 */
async function collectMemberIds(rootOrgId: number, recursive: boolean): Promise<number[]> {
  const orgIds = recursive
    ? collectOrgSubtree(await listAllOrganizations(), rootOrgId).map((org) => org.id)
    : [rootOrgId]
  const memberIds = new Set<number>()
  await mapInBatches(
    orgIds,
    async (orgId) => {
      for (let page = 1; ; page += 1) {
        const res = await queryOrgMembers(orgId, { page, page_size: MEMBER_PAGE_SIZE })
        for (const member of res.data) memberIds.add(member.user_id)
        if (page >= res.total_pages) break
      }
    },
    ORG_FETCH_CONCURRENCY,
  )
  return [...memberIds]
}

/**
 * 统计组织内各先锋指数等级的人数。
 * @param rootOrgId 根组织 ID（必填）
 * @param recursive 是否包含全部下级组织（可选，默认 true；false 时只统计该组织本身）
 * @returns Promise<PartyGradeCounts> 各等级人数
 */
export async function countPartyGrades(
  rootOrgId: number,
  recursive = true,
): Promise<PartyGradeCounts> {
  const memberIds = await collectMemberIds(rootOrgId, recursive)
  const counts = emptyPartyGradeCounts()
  if (memberIds.length === 0) return counts

  const scoreByUid = new Map<number, string>()
  for (let start = 0; start < memberIds.length; start += SCORE_UID_CHUNK_SIZE) {
    const chunk = memberIds.slice(start, start + SCORE_UID_CHUNK_SIZE)
    const items = await getPartyScoreTotals(chunk)
    for (const [uid, score] of items) scoreByUid.set(uid, score)
  }

  for (const uid of memberIds) {
    const total = toPartyScoreTotal(scoreByUid.get(uid) ?? '0') ?? 0
    counts[getPartyScoreGrade(total).grade] += 1
  }
  return counts
}
