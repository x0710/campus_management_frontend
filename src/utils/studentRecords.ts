/**
 * 学生档案记录相关纯函数：学年推算、学期选项与批量学号解析。
 *
 * 与 config/studentRecords.ts 配合使用：常量放 config，纯计算放 utils，
 * 供学生档案页签与批量登记弹窗复用，避免页面内重复实现。
 */
import { STUDENT_ACADEMIC_YEAR_COUNT } from '../config/studentRecords'

/**
 * 当前学年起始年份：9 月 1 日起算新学年（8 月及以前算上一学年）。
 * @param now 类型：Date；默认值：new Date()；是否必填：可选
 * @returns 类型：number；如 2026 表示 2026—2027 学年
 */
export function getCurrentAcademicYear(now: Date = new Date()): number {
  const year = now.getFullYear()
  return now.getMonth() + 1 >= 9 ? year : year - 1
}

/**
 * 学年筛选可选年份：当前学年在前，依次向前递减。
 * @param now 类型：Date；默认值：new Date()；是否必填：可选
 * @returns 类型：number[]；长度固定为 STUDENT_ACADEMIC_YEAR_COUNT
 */
export function getAcademicYearOptions(now: Date = new Date()): number[] {
  const current = getCurrentAcademicYear(now)
  return Array.from({ length: STUDENT_ACADEMIC_YEAR_COUNT }, (_, index) => current - index)
}

/**
 * 学年展示文案（如 2026-2027）。
 * @param year 类型：number；默认值：无；是否必填：必填；学年起始年份
 * @returns 类型：string
 */
export function formatAcademicYear(year: number): string {
  return `${year}-${year + 1}`
}

/**
 * 指定学年可筛选的学期标识：第 1 学期、第 2 学期、学年汇总（末位 0）。
 * @param year 类型：number；默认值：无；是否必填：必填；学年起始年份
 * @returns 类型：string[]；如 ['2026-2027-1', '2026-2027-2', '2026-2027-0']
 */
export function getSemesterValues(year: number): string[] {
  return [1, 2, 0].map((index) => `${year}-${year + 1}-${index}`)
}

/**
 * 解析批量学号输入：支持换行、空格、英文/中文逗号与分号分隔，去重并保持输入顺序。
 * @param raw 类型：string；默认值：无；是否必填：必填；用户原始输入
 * @returns 类型：string[]；解析后的学号列表（可能为空）
 */
export function parseStudentNumbers(raw: string): string[] {
  const tokens = raw
    .split(/[\s,，;；]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
  return Array.from(new Set(tokens))
}
