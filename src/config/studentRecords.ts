/**
 * 资料端「学生信息 / 日常记录」相关常量。
 *
 * 职责（代码要求 7）：集中维护学生状态、记录性质的枚举顺序与配色，
 * 以及分页大小、表单长度限制，供 StudentRecordsView 复用，避免页面内散落魔法值。
 * 文案统一走 i18n（studentRecords.*），本文件只负责枚举映射与限制值。
 */
import type { RecordType } from '../api/types/records'
import type { StudentStatus } from '../api/types/students'
import type { TranslateFn } from '../i18n'
import { DEFAULT_TABLE_PAGE_SIZE } from './table'

/** 学生学习状态枚举顺序（筛选下拉与标签渲染共用） */
export const STUDENT_STATUS_ORDER: StudentStatus[] = [
  'enrolled',
  'graduated',
  'suspended',
  'withdrawn',
  'retained',
  'dropped_out',
  'transferred',
  'expelled',
  'unregistered',
]

/** 学生学习状态 → Tag 配色（使用 antd 预设色，浅色/夜间主题均自适应） */
export const STUDENT_STATUS_COLOR: Record<StudentStatus, string> = {
  enrolled: 'green',
  graduated: 'blue',
  suspended: 'orange',
  withdrawn: 'volcano',
  retained: 'gold',
  dropped_out: 'red',
  transferred: 'cyan',
  expelled: 'magenta',
  unregistered: 'default',
}

/** 日常记录性质枚举顺序 */
export const RECORD_NATURE_ORDER: RecordType[] = ['positive', 'negative', 'neutral']

/** 日常记录性质 → Tag 配色（antd 预设色随主题自适应） */
export const RECORD_NATURE_COLOR: Record<RecordType, string> = {
  positive: 'green',
  negative: 'red',
  neutral: 'blue',
}

/** 列表默认每页条数（与全局表格默认一致，上限 100，代码要求 12） */
export const STUDENT_RECORDS_PAGE_SIZE = DEFAULT_TABLE_PAGE_SIZE

/** 每页条数可选项（上限 100，代码要求 12） */
export const STUDENT_RECORDS_PAGE_SIZE_OPTIONS = [20, 50, 100]

/** 学年筛选下拉展示的学年数量（含当前学年，向前逐学年递减） */
export const STUDENT_ACADEMIC_YEAR_COUNT = 8

/** 学号批量查档单次最多提交的学号数量（后端 POST /students/batch/lookup 上限） */
export const STUDENT_BATCH_LOOKUP_MAX = 500

/** 批量预检 / 提交单次最多包含的操作项数量（后端 StudentBatch 上限） */
export const STUDENT_BATCH_MAX_OPERATIONS = 500

/** 批量登记可选的档案记录类型（均为 StudentRecord 判别字段 type） */
export type StudentBatchRecordKind =
  | 'status'
  | 'academic'
  | 'assessment'
  | 'hardship'
  | 'aid'
  | 'volunteer'
  | 'reward'
  | 'violation'
  | 'check_in'
  | 'check_out'

/** 批量登记记录类型顺序（表单下拉与类型标签共用） */
export const STUDENT_BATCH_RECORD_KINDS: StudentBatchRecordKind[] = [
  'status',
  'academic',
  'assessment',
  'hardship',
  'aid',
  'volunteer',
  'reward',
  'violation',
  'check_in',
  'check_out',
]

/** 奖励及奖学金来源 → Tag 配色（来源需与 id 组合识别唯一记录） */
export const STUDENT_REWARD_SOURCE_COLOR: Record<'rewarding' | 'financial_aid', string> = {
  rewarding: 'green',
  financial_aid: 'blue',
}

/** 记录内容最大长度（与表单输入限制保持一致） */
export const RECORD_CONTENT_MAX_LENGTH = 2000

/** 关键词输入最大长度（姓名/学号/记录内容模糊搜索） */
export const RECORD_KEYWORD_MAX_LENGTH = 100

/** 学生用户 ID 最小值（后端 users.id 为正整数） */
export const RECORD_USER_ID_MIN = 1

/**
 * 学生学习状态展示文案（统一走 studentRecords.status_*）
 * @param status 类型：StudentStatus；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string
 */
export function getStudentStatusLabel(status: StudentStatus, t: TranslateFn): string {
  return t(`studentRecords.status_${status}`)
}

/**
 * 日常记录性质展示文案（统一走 studentRecords.nature_*）
 * @param nature 类型：RecordType；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string
 */
export function getRecordNatureLabel(nature: RecordType, t: TranslateFn): string {
  return t(`studentRecords.nature_${nature}`)
}
