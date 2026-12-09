/**
 * 先锋等级占比饼图：展示先锋级 / 示范级 / 进位级 / 警示级的人数与占比。
 *
 * 项目未引入图表库，这里用纯 SVG 圆环绘制：
 *   每个等级对应一段圆环（stroke-dasharray 控制弧长、dashoffset 控制起始位置），
 *   四个等级固定使用 utils/partyScore 的 PARTY_GRADE_COLORS 颜色，与成员列表等级标签一致。
 *
 * 供支部端 / 二级党委端 / 学校党委端工作台的顶部统计区复用（左统计、右饼图）。
 */
import { useT } from '../i18n'
import type { PartyGradeCounts } from '../utils/partyGradeDistribution'
import {
  PARTY_GRADE_COLORS,
  PARTY_GRADE_LABEL_KEYS,
  type PartyScoreGrade,
} from '../utils/partyScore'

/** 图例顺序：由高到低，与工作台统计项顺序一致 */
const GRADES: PartyScoreGrade[] = ['pioneer', 'demonstration', 'progress', 'warning']

/** 圆环半径与线宽（viewBox 140 × 140，圆心 70,70） */
const RADIUS = 52
const STROKE = 22
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * 百分比展示：总数大于 0 时保留一位小数并去掉多余的「.0」，否则显示 0%。
 * @param count 该等级人数（必填）
 * @param total 四个等级总人数（必填）
 * @returns 形如 62.5% 的文本
 */
function formatPercent(count: number, total: number): string {
  if (total <= 0) return '0%'
  const percent = Math.round((count / total) * 1000) / 10
  return `${percent}%`
}

/**
 * 先锋等级占比饼图。
 * @param counts 四个等级的人数（必填；未加载完成时传 null，图例显示占位符）
 * @param loading 是否加载中（可选，默认 false；加载中图例显示「—」）
 * @returns 类型：Element
 */
export default function PartyGradePieChart({
  counts,
  loading = false,
}: {
  counts: PartyGradeCounts | null
  loading?: boolean
}) {
  const t = useT()
  const series = GRADES.map((grade) => ({ grade, count: counts?.[grade] ?? 0 }))
  const total = series.reduce((sum, item) => sum + item.count, 0)

  // 逐段计算圆环起止位置：长度按人数占比换算成弧长，起点累加前几段
  let consumed = 0
  const segments = series
    .filter((item) => item.count > 0)
    .map((item) => {
      const length = (item.count / total) * CIRCUMFERENCE
      const segment = { ...item, length, offset: consumed }
      consumed += length
      return segment
    })

  return (
    <div className="party-grade-pie">
      <h4 className="party-grade-pie-title">{t('party.gradeChartTitle')}</h4>
      <div className="party-grade-pie-body">
        <svg
          className="party-grade-donut"
          viewBox="0 0 140 140"
          role="img"
          aria-label={t('party.gradeChartTitle')}
        >
          {/* 底环：无数据时也保留灰色圆环轮廓 */}
          <circle
            className="party-grade-donut-track"
            cx="70"
            cy="70"
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
          />
          {segments.map((segment) => (
            <circle
              key={segment.grade}
              cx="70"
              cy="70"
              r={RADIUS}
              fill="none"
              stroke={PARTY_GRADE_COLORS[segment.grade]}
              strokeWidth={STROKE}
              strokeDasharray={`${segment.length} ${CIRCUMFERENCE - segment.length}`}
              strokeDashoffset={-segment.offset}
              // 从 12 点方向开始顺时针绘制
              transform="rotate(-90 70 70)"
            >
              <title>
                {t(PARTY_GRADE_LABEL_KEYS[segment.grade])} {segment.count} ·{' '}
                {formatPercent(segment.count, total)}
              </title>
            </circle>
          ))}
          <text x="70" y="66" textAnchor="middle" className="party-grade-donut-value">
            {loading ? '—' : total}
          </text>
          <text x="70" y="86" textAnchor="middle" className="party-grade-donut-label">
            {total > 0 ? t('party.gradeChartTotal') : t('party.gradeChartEmpty')}
          </text>
        </svg>
        <ul className="party-grade-legend">
          {series.map((item) => (
            <li className="party-grade-legend-item" key={item.grade}>
              <span
                className="party-grade-legend-dot"
                style={{ background: PARTY_GRADE_COLORS[item.grade] }}
              />
              <span className="party-grade-legend-name">{t(PARTY_GRADE_LABEL_KEYS[item.grade])}</span>
              <span className="party-grade-legend-count">
                {loading ? '—' : item.count}
                <em>{t('party.gradeMembersUnit')}</em>
              </span>
              <span className="party-grade-legend-percent">
                {loading ? '' : formatPercent(item.count, total)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
