/**
 * 学生档案记录接口（后端 campus-student，均按 uid 分页查询）：
 * - GET /api/students/{uid}/academic       学业统计（额外支持 semester）
 * - GET /api/students/{uid}/assessments    综合测评
 * - GET /api/students/{uid}/accommodations 住宿历史
 * - GET /api/students/{uid}/hardships      困难认定
 * - GET /api/students/{uid}/financial-aids 资助明细
 * - GET /api/students/{uid}/volunteers     公益服务
 * - GET /api/students/{uid}/rewards        奖励及奖学金
 * - GET /api/students/{uid}/violations     处分记录
 *
 * 查询统一走会话缓存 cachedGet：相同条件只请求一次，手动刷新传 force=true 绕过缓存。
 */
import { cachedGet } from './cache'
import type { PaginatedResponse } from './types/common'
import type {
  FinancialAidListQuery,
  FinancialAidRow,
  HardshipListQuery,
  HardshipRow,
  StudentAcademicQuery,
  StudentAcademicSummary,
  StudentAccommodation,
  StudentAssessment,
  StudentFinancialAid,
  StudentHardship,
  StudentRecordQuery,
  StudentReward,
  StudentViolation,
  StudentVolunteer,
} from './types/studentRecords'

/**
 * GET /api/financial-aids 分页查询权限范围内的资助记录（每条附带学生信息）。
 * 支持学年、姓名/学号关键词、资助项目与组织（含下级组织）筛选。
 * @param params 类型：FinancialAidListQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<FinancialAidRow>>
 */
export function queryFinancialAidRecords(
  params: FinancialAidListQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<FinancialAidRow>> {
  return cachedGet<PaginatedResponse<FinancialAidRow>>(
    '/financial-aids',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/hardships 分页查询权限范围内的困难认定记录（每条附带学生信息）。
 * 支持学年、姓名/学号关键词、困难等级、是否重点保障与组织（含下级组织）筛选。
 * @param params 类型：HardshipListQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<HardshipRow>>
 */
export function queryHardshipRecords(
  params: HardshipListQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<HardshipRow>> {
  return cachedGet<PaginatedResponse<HardshipRow>>(
    '/hardships',
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/academic 分页查询学业统计（按学期 / 学年筛选）。
 * @param uid 类型：number；默认值：无；是否必填：必填（用户 ID，非学号）
 * @param params 类型：StudentAcademicQuery；默认值：无；是否必填：必填（含学年）
 * @param force 类型：boolean；默认值：无；是否必填：可选（true 时绕过会话缓存）
 * @returns 类型：Promise<PaginatedResponse<StudentAcademicSummary>>
 */
export function queryStudentAcademicSummaries(
  uid: number,
  params: StudentAcademicQuery,
  force?: boolean,
): Promise<PaginatedResponse<StudentAcademicSummary>> {
  return cachedGet<PaginatedResponse<StudentAcademicSummary>>(
    `/students/${uid}/academic`,
    { ...params },
    { force },
  )
}

/**
 * GET /api/students/{uid}/assessments 分页查询综合测评。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentAssessment>>
 */
export function queryStudentAssessments(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentAssessment>> {
  return cachedGet<PaginatedResponse<StudentAssessment>>(
    `/students/${uid}/assessments`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/accommodations 分页查询住宿历史。
 * 后端按住宿日期与学年（9 月 1 日起算）是否重叠筛选。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentAccommodation>>
 */
export function queryStudentAccommodations(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentAccommodation>> {
  return cachedGet<PaginatedResponse<StudentAccommodation>>(
    `/students/${uid}/accommodations`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/hardships 分页查询困难认定。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentHardship>>
 */
export function queryStudentHardships(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentHardship>> {
  return cachedGet<PaginatedResponse<StudentHardship>>(
    `/students/${uid}/hardships`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/financial-aids 分页查询资助明细（金额单位为分）。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentFinancialAid>>
 */
export function queryStudentFinancialAids(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentFinancialAid>> {
  return cachedGet<PaginatedResponse<StudentFinancialAid>>(
    `/students/${uid}/financial-aids`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/volunteers 分页查询公益服务。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentVolunteer>>
 */
export function queryStudentVolunteers(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentVolunteer>> {
  return cachedGet<PaginatedResponse<StudentVolunteer>>(
    `/students/${uid}/volunteers`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/rewards 分页查询奖励及奖学金。
 * 后端在调用方另有该学生资助读取权限时，会合并资助项目中名称含「奖学金」的记录，
 * 因此返回项需用 source + id 组合识别唯一记录。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentReward>>
 */
export function queryStudentRewards(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentReward>> {
  return cachedGet<PaginatedResponse<StudentReward>>(
    `/students/${uid}/rewards`,
    params as Record<string, unknown>,
    { force },
  )
}

/**
 * GET /api/students/{uid}/violations 分页查询处分记录。
 * 后端按北京时间处分发生日期筛选，学年自 9 月 1 日起算。
 * @param uid 类型：number；默认值：无；是否必填：必填
 * @param params 类型：StudentRecordQuery；默认值：{}；是否必填：可选
 * @param force 类型：boolean；默认值：无；是否必填：可选
 * @returns 类型：Promise<PaginatedResponse<StudentViolation>>
 */
export function queryStudentViolations(
  uid: number,
  params: StudentRecordQuery = {},
  force?: boolean,
): Promise<PaginatedResponse<StudentViolation>> {
  return cachedGet<PaginatedResponse<StudentViolation>>(
    `/students/${uid}/violations`,
    params as Record<string, unknown>,
    { force },
  )
}
