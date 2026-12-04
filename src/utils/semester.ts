/**
 * 学期工具函数：根据当前日期推算学年学期标识，并生成可选的学期列表。
 *
 * 后端统一使用 `YYYY-YYYY-N` 形式的学期标识（N 为 1 或 2），本文件只负责
 * 提供默认值与下拉候选，不写入任何具体学校的教学计划数据。
 */

/**
 * 根据日期推算当前学期标识。
 * 规则：9 月至次年 1 月为第一学期，2 月至 8 月为第二学期。
 * @param date 类型：Date；默认值：new Date()；是否必填：可选
 * @returns 类型：string，例如 2026-2027-1
 */
export function getCurrentSemester(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  if (month >= 9) return `${year}-${year + 1}-1`
  if (month === 1) return `${year - 1}-${year}-1`
  return `${year - 1}-${year}-2`
}

/**
 * 生成当前学期前后若干学年的学期候选列表（由近到远）。
 * @param count 类型：number；默认值：6；是否必填：可选（生成多少个学期）
 * @param date 类型：Date；默认值：new Date()；是否必填：可选
 * @returns 类型：string[]，例如 ['2026-2027-1', '2025-2026-2', ...]
 */
export function getSemesterOptions(count = 6, date: Date = new Date()): string[] {
  const current = getCurrentSemester(date)
  const [startYear, , term] = current.split('-')
  const baseYear = Number(startYear)
  const result: string[] = []
  // 从当前学期开始向前倒推：第一学期之后是上一学年的第二学期
  let year = baseYear
  let currentTerm = Number(term)
  for (let i = 0; i < count; i += 1) {
    result.push(`${year}-${year + 1}-${currentTerm}`)
    if (currentTerm === 1) {
      currentTerm = 2
      year -= 1
    } else {
      currentTerm = 1
    }
  }
  return result
}
