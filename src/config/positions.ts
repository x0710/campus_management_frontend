/**
 * 职位展示约定：职位由管理员自建（code 由前端指定、name 由后端维护），
 * 前端只按名称识别「学生」，用于把任职里的「工作地点」展示成「宿舍」。
 */

/** 学生职位名称：与后端职位字典的 name 完全一致时视为学生 */
export const STUDENT_POSITION_NAME = '学生'

/**
 * 判断一条任职是否为「学生」职位；是学生时「工作地点」在界面上展示为「宿舍」。
 * @param name 类型：string | null | undefined；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
export function isStudentPosition(name?: string | null): boolean {
  return (name ?? '').trim() === STUDENT_POSITION_NAME
}
