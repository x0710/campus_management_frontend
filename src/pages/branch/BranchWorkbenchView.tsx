/**
 * 支部端：工作台（本支部概况 / 待办事项）。
 *
 * 已接入真实接口：
 *   支部总人数（人）  经 composables/usePortalOrg 定位当前用户所属支部 →
 *                   POST /api/organizations/member-counts（org_id + recursive=true，
 *                   后端按用户 ID 去重，含全部下级组织）
 *   党员人数（人）  按职位名称「中共党员」经 GET /api/positions 解析职位编码后，
 *                   调用 POST /api/organizations/member-counts（position + recursive=true）
 *   预备党员人数（人） 同上，按职位名称「中共预备党员」统计
 *   党员 / 预备党员的男女分布  同上统计加 ?include=gender，返回 male / female 人数
 *   少数民族人数（人） 支部总人数同一次统计加 ?include=ethnic，
 *                   从 ethnic_counts 中排除「汉族 / unknown」后求和
 *   待审核申报（条） 前端用 GET /api/party-scores + /api/approvals 合成党建加分审批步骤，
 *                   按 status=waiting / pending 各取一页后合计条数；
 *                   底层接口不返回分页 total，故以返回条数计（默认过滤「我的待办」= 当前审批人的待处理申报）
 *   平均分          GET /api/party/scores/organization-average?organization_id=…&recursive=true
 *   各等级人数      前端拉取支部成员 uid，再经 GET /api/party/scores 批量查询分数后按等级统计
 *
 * 卡片跳转：待审核申报 → 审核管理（branch_m3）；支部总人数只做展示，不可点击。
 */

import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { queryOrganizationMemberCounts } from '../../api/organizations'
import type { OrganizationMemberCountItem } from '../../api/types/organizations'
import {
  getPartyScoreOrganizationAverage,
  queryPartyScoreApprovals,
} from '../../api/partyScores'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import {
  countOrgMembersByPositionNamesWithGender,
  type PositionGenderCount,
} from '../../composables/useOrgPositionMemberCounts'
import { resolvePortalOrg } from '../../composables/usePortalOrg'
import { BRANCH_ANCESTOR_DEPTHS } from '../../config/organization'
import {
  PARTY_FULL_MEMBER_STATUS_NAME,
  PARTY_PROBATIONARY_STATUS_NAME,
} from '../../config/partyProfile'
import { PARTY_SCORE_TODO_PAGE_SIZE } from '../../config/partyScoreApproval'
import { useT } from '../../i18n'
import { countEthnicMinority } from '../../utils/ethnic'
import { formatPartyScoreTotalDecimal } from '../../utils/partyScore'
import { countPartyGrades, type PartyGradeCounts } from '../../utils/partyGradeDistribution'
import PartyGradePieChart from '../../components/PartyGradePieChart'

/** BranchWorkbenchView 组件。
 * @returns 类型：Element
 */
export default function BranchWorkbenchView() {
  const t = useT()
  const { portalKey } = usePortalParams<{ portalKey: string }>()

  /** 本支部总人数（人）；null 表示未取到（加载中或加载失败） */
  const [members, setMembers] = useState<number | null>(null)
  /** 本支部党员人数（职位为「中共党员」）；null 表示未取到或职位未配置 */
  const [partyMembers, setPartyMembers] = useState<number | null>(null)
  /** 本支部预备党员人数（职位为「中共预备党员」）；null 表示未取到或职位未配置 */
  const [probationaryMembers, setProbationaryMembers] = useState<number | null>(null)
  /** 中共党员中的男性人数；null 表示未取到或职位未配置 */
  const [malePartyMembers, setMalePartyMembers] = useState<number | null>(null)
  /** 中共党员中的女性人数；null 表示未取到或职位未配置 */
  const [femalePartyMembers, setFemalePartyMembers] = useState<number | null>(null)
  /** 预备党员中的男性人数；null 表示未取到或职位未配置 */
  const [maleProbationaryMembers, setMaleProbationaryMembers] = useState<number | null>(null)
  /** 预备党员中的女性人数；null 表示未取到或职位未配置 */
  const [femaleProbationaryMembers, setFemaleProbationaryMembers] = useState<number | null>(null)
  /** 本支部少数民族人数（民族分布中排除汉族与 unknown 后的人数） */
  const [minorityMembers, setMinorityMembers] = useState<number | null>(null)
  /** 待审核申报条数（waiting + pending） */
  const [todoApprove, setTodoApprove] = useState<number | null>(null)
  /** 本支部党建活动加分平均分（后端为字符串；null 表示无数据或加载失败） */
  const [averageScore, setAverageScore] = useState<string | null>(null)
  /** 各先锋指数等级人数（前端根据成员分数计算；null 表示加载中或未取到） */
  const [gradeCounts, setGradeCounts] = useState<PartyGradeCounts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 注意：load 内不得在首个 await 之前 setState，否则会触发 react(set-state-in-effect) 告警
  const load = useCallback(async () => {
    try {
      const { orgId } = await resolvePortalOrg(BRANCH_ANCESTOR_DEPTHS)
      const [
        memberCounts,
        waitingSteps,
        pendingSteps,
        average,
        counts,
        partyCounts,
      ] = await Promise.all([
        // 支部总人数与少数民族人数同一次统计：include=ethnic 返回 ethnic_counts
        orgId === null
          ? Promise.resolve<OrganizationMemberCountItem[]>([])
          : queryOrganizationMemberCounts([{ org_id: orgId, recursive: true }], ['ethnic']),
        queryPartyScoreApprovals({ status: 'waiting', page: 1, page_size: PARTY_SCORE_TODO_PAGE_SIZE }),
        queryPartyScoreApprovals({ status: 'pending', page: 1, page_size: PARTY_SCORE_TODO_PAGE_SIZE }),
        orgId === null
          ? Promise.resolve({ average_score: null } as const)
          : getPartyScoreOrganizationAverage({ organization_id: orgId, recursive: true }),
        orgId === null
          ? Promise.resolve<PartyGradeCounts | null>(null)
          : countPartyGrades(orgId),
        // 党员 / 预备党员人数及男女分布：按职位名称（身份）解析编码后递归统计
        orgId === null
          ? Promise.resolve({} as Record<string, PositionGenderCount>)
          : countOrgMembersByPositionNamesWithGender(orgId, [
              PARTY_FULL_MEMBER_STATUS_NAME,
              PARTY_PROBATIONARY_STATUS_NAME,
            ]),
      ])
      setMembers(memberCounts[0]?.member_count ?? 0)
      setMinorityMembers(countEthnicMinority(memberCounts[0]?.ethnic_counts))
      setPartyMembers(partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.total ?? null)
      setMalePartyMembers(partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.male ?? null)
      setFemalePartyMembers(partyCounts[PARTY_FULL_MEMBER_STATUS_NAME]?.female ?? null)
      setProbationaryMembers(partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.total ?? null)
      setMaleProbationaryMembers(partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.male ?? null)
      setFemaleProbationaryMembers(partyCounts[PARTY_PROBATIONARY_STATUS_NAME]?.female ?? null)
      setTodoApprove(waitingSteps.length + pendingSteps.length)
      setAverageScore(average.average_score)
      setGradeCounts(counts)
    } catch (err) {
      // 401 由 http 拦截器统一处理登录态，此处不重复提示
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
        setError(extractErrorReason(err, t))
      }
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  /** 重新加载（事件回调内可安全重置加载态） */
  const retry = useCallback(() => {
    setLoading(true)
    setError(null)
    void load()
  }, [load])

  /** 加载中显示占位符，避免先闪出 0 再跳变为真实值 */
  const statText = (value: number | null) => (loading ? '—' : String(value ?? 0))
  /** 按职位统计的人数：加载中或职位未配置时显示占位符，不误显示为 0 */
  const positionCountText = (value: number | null) =>
    loading || value === null ? '—' : String(value)
  // 支部平均分同样最多保留小数点后 3 位（与学校端 / 学院端口径一致）
  const averageText = loading ? '—' : formatPartyScoreTotalDecimal(averageScore)

  return (
    <div className="party-view">
      {error && (
        <ErrorState
          message={error}
          onRetry={retry}
        />
      )}

      {/* 本支部概况（红色背景统计区，与学院端工作台保持一致） */}
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('branch.overviewTitle')}</h3>
        </header>
        <div className="panel-card-body">
          {/* 左：数据统计；右：先锋等级人数占比饼图 */}
          <div className="party-overview-layout">
            <div className="party-overview-stats">
              <div className="branch-overview">
            {/* 支部总人数：仅展示人数，不可点击 */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('branch.statMembers')}</div>
              <div className="branch-overview-value">
                {statText(members)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            {/* 少数民族人数：民族分布中排除汉族与 unknown */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('partyStats.minorityMembers')}</div>
              <div className="branch-overview-value">
                {statText(minorityMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            {/* 党员人数：按职位「中共党员」统计（含全部下级组织） */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('branch.statPartyMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(partyMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            {/* 男 / 女中共党员人数 */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('partyStats.maleFullMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(malePartyMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('partyStats.femaleFullMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(femalePartyMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            {/* 预备党员人数：按职位「中共预备党员」统计（含全部下级组织） */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('branch.statProbationaryMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(probationaryMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            {/* 男 / 女预备党员人数 */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('partyStats.maleProbationaryMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(maleProbationaryMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('partyStats.femaleProbationaryMembers')}</div>
              <div className="branch-overview-value">
                {positionCountText(femaleProbationaryMembers)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('branch.statAvgScore')}</div>
              <div className="branch-overview-value">
                {averageText}
                <span className="branch-overview-unit">{t('party.scoreUnit')}</span>
              </div>
            </div>
            {/* 先锋指数各等级人数（含全部下级组织，按成员去重） */}
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('party.statPioneerMembers')}</div>
              <div className="branch-overview-value">
                {statText(gradeCounts?.pioneer ?? null)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('party.statDemonstrationMembers')}</div>
              <div className="branch-overview-value">
                {statText(gradeCounts?.demonstration ?? null)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('party.statProgressMembers')}</div>
              <div className="branch-overview-value">
                {statText(gradeCounts?.progress ?? null)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            <div className="branch-overview-item">
              <div className="branch-overview-label">{t('party.statWarningMembers')}</div>
              <div className="branch-overview-value">
                {statText(gradeCounts?.warning ?? null)}
                <span className="branch-overview-unit">{t('branch.membersUnit')}</span>
              </div>
            </div>
            </div>
            </div>
            <PartyGradePieChart counts={gradeCounts} loading={loading} />
          </div>
        </div>
      </section>

      {/* 待办事项（待审核申报：我的党建加分审批待办中 waiting + pending 条数） */}
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('branch.todoTitle')}</h3>
        </header>
        <div className="panel-card-body">
          <ul className="branch-todo-list">
            {/* 待审核申报 → 审核管理（处理待办审批） */}
            <li className="branch-todo-item">
              <Link className="branch-todo-link" to={`${getPortalPath(portalKey)}/branch_m3`}>
                <span className="branch-todo-label">{t('branch.todo_approve')}</span>
                <span className="branch-todo-count">
                  {statText(todoApprove)}
                  <span className="branch-todo-unit">{t('branch.todoUnitItems')}</span>
                </span>
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  )
}
