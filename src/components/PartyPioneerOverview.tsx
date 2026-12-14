/**
 * 组织先锋指数概览：左侧数据统计 + 右侧先锋等级人数占比饼图。
 *
 * 二级党委端工作台与学校党委端「组织成员管理」共用同一套展示：
 * 统计项顺序固定为 总人数 → 少数民族 → 党员人数 → 男/女党员 → 预备党员
 * → 男/女预备党员 → 平均分 → 先锋级/示范级/进位级/警示级人数。
 *
 * 数值口径说明：
 * - 总人数 / 少数民族人数 / 各等级人数：null 按 0 展示（统计结果本身就是 0 人）；
 * - 党员身份人数（按职位统计）：null 表示职位未配置或统计失败，展示「—」而不是 0；
 * - stats 为 null（首次加载中或请求失败）时所有数值均展示「—」，避免误显示为 0。
 */
import type { ReactNode } from 'react'
import PartyGradePieChart from './PartyGradePieChart'
import { useT } from '../i18n'
import { formatPartyScoreTotalDecimal } from '../utils/partyScore'
import type { PartyGradeCounts } from '../utils/partyGradeDistribution'

/** 先锋指数概览的统计数据（未取到的项为 null） */
export interface PartyOverviewStats {
  /** 总人数（按当前统计范围，含 / 不含下级组织） */
  members: number | null
  /** 少数民族人数（民族分布中排除汉族与 unknown） */
  minorityMembers: number | null
  /** 党员人数（职位为「中共党员」） */
  partyMembers: number | null
  /** 男党员人数 */
  malePartyMembers: number | null
  /** 女党员人数 */
  femalePartyMembers: number | null
  /** 预备党员人数（职位为「中共预备党员」） */
  probationaryMembers: number | null
  /** 男预备党员人数 */
  maleProbationaryMembers: number | null
  /** 女预备党员人数 */
  femaleProbationaryMembers: number | null
  /** 先锋指数平均分（后端 DecimalText） */
  averageScore: string | null
  /** 各先锋等级人数 */
  gradeCounts: PartyGradeCounts | null
}

/**
 * 先锋指数概览组件。
 * @param stats 统计数据（必填；null 表示加载中或加载失败，所有数值展示占位符）
 * @param loading 是否加载中（可选，默认 false）
 * @param title 概览标题（必填）
 * @param extra 标题右侧的附加内容，如「是否统计下级组织」开关（可选，默认不渲染）
 * @returns 类型：Element
 */
export default function PartyPioneerOverview({
  stats,
  loading = false,
  title,
  extra,
}: {
  stats: PartyOverviewStats | null
  loading?: boolean
  title: string
  extra?: ReactNode
}) {
  const t = useT()
  /** 整体占位状态：未取到统计数据时全部展示「—」 */
  const pending = loading || stats === null
  /** 总人数 / 少数民族 / 各等级人数：null 视为 0 人 */
  const statText = (value: number | null) => (pending ? '—' : String(value ?? 0))
  /** 按职位统计的人数：null 表示职位未配置或统计失败，不误显示为 0 */
  const positionCountText = (value: number | null) =>
    pending || value === null ? '—' : String(value)
  // 平均分最多保留小数点后 3 位（如 70.035），避免浮点误差产生超长文本
  const averageText = pending ? '—' : formatPartyScoreTotalDecimal(stats?.averageScore)

  /** 统计项（人数项统一带「人」单位，平均分不带单位） */
  const items = [
    {
      key: 'members',
      label: t('academy.statMembers'),
      value: statText(stats?.members ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'minorityMembers',
      label: t('partyStats.minorityMembers'),
      value: statText(stats?.minorityMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'partyMembers',
      label: t('academy.statPartyMembers'),
      value: positionCountText(stats?.partyMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'malePartyMembers',
      label: t('partyStats.maleFullMembers'),
      value: positionCountText(stats?.malePartyMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'femalePartyMembers',
      label: t('partyStats.femaleFullMembers'),
      value: positionCountText(stats?.femalePartyMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'probationaryMembers',
      label: t('academy.statProbationaryMembers'),
      value: positionCountText(stats?.probationaryMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'maleProbationaryMembers',
      label: t('partyStats.maleProbationaryMembers'),
      value: positionCountText(stats?.maleProbationaryMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'femaleProbationaryMembers',
      label: t('partyStats.femaleProbationaryMembers'),
      value: positionCountText(stats?.femaleProbationaryMembers ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'averageScore',
      label: t('academy.statAvgScore'),
      value: averageText,
      unit: '',
    },
    {
      key: 'pioneerMembers',
      label: t('party.statPioneerMembers'),
      value: statText(stats?.gradeCounts?.pioneer ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'demonstrationMembers',
      label: t('party.statDemonstrationMembers'),
      value: statText(stats?.gradeCounts?.demonstration ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'progressMembers',
      label: t('party.statProgressMembers'),
      value: statText(stats?.gradeCounts?.progress ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
    {
      key: 'warningMembers',
      label: t('party.statWarningMembers'),
      value: statText(stats?.gradeCounts?.warning ?? null),
      unit: t('orgExplorer.membersUnit'),
    },
  ]

  return (
    <section className="party-pioneer-overview">
      <div className="party-pioneer-overview-header">
        <h4 className="academy-section-title">{title}</h4>
        {extra}
      </div>
      <div className="party-overview-layout">
        <div className="party-overview-stats">
          <div className="academy-overview">
            {items.map((item) => (
              <div className="academy-overview-item" key={item.key}>
                <span className="academy-overview-label">{item.label}</span>
                <span className="academy-overview-value">
                  {item.value}
                  {item.unit && <em className="academy-overview-unit">{item.unit}</em>}
                </span>
              </div>
            ))}
          </div>
        </div>
        <PartyGradePieChart
          counts={pending ? null : (stats?.gradeCounts ?? null)}
          loading={pending}
        />
      </div>
    </section>
  )
}
