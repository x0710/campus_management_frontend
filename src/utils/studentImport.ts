/**
 * 学生档案批量导入（Excel）解析与本地校验（纯函数，便于复用与单测）。
 *
 * 输入：按工作表名组织好的二维单元格数据（utils/xlsxReader.readXlsxSheets 的结果）。
 * 输出：可直接交给 POST /api/students/batch/preview 与 /apply 的操作数组，以及逐行校验问题。
 *
 * 执行顺序固定为：学籍信息 → 班级任职 → 宿舍入住/退宿 → 各类档案记录，
 * 保证同一文件内的依赖关系（学籍先于记录）成立。
 *
 * 组织名称、班级职务、学籍状态、严重程度等列在模板中通过 Excel 下拉选择，
 * 解析时再把名称转换为后端需要的组织编码 / 岗位编码 / 枚举代码。
 */
import type {
  StudentBatchOperation,
  StudentProfilePatch,
  StudentRecord,
  StudentStatus,
} from '../api/types/students'
import {
  STUDENT_IMPORT_DATA_START_ROW,
  STUDENT_IMPORT_DORM_KINDS,
  STUDENT_IMPORT_SHEET_DEF_BY_KEY,
  STUDENT_IMPORT_SHEET_NAMES,
  STUDENT_IMPORT_SHEET_ORDER,
  type StudentImportSheetKey,
} from '../config/studentImport'
import { STUDENT_STATUS_ORDER } from '../config/studentRecords'
import { VIOLATION_SEVERITY_ORDER } from '../config/violation'
import { translate, type TranslateFn } from '../i18n'
import { yuanToCents } from './money'
import type { XlsxCellValue } from './xlsxReader'

/** 单条校验问题（sheet 为空表示文件级问题，row 为 0 时展示时不带行号） */
export interface StudentImportIssue {
  sheet: string
  /** Excel 行号（1 基） */
  row: number
  message: string
}

/** 批量导入解析结果 */
export interface StudentImportResult {
  /** 读取到的非空数据行数（所有数据表合计） */
  totalRows: number
  /** 按执行顺序排列的批量操作 */
  operations: StudentBatchOperation[]
  /** 逐行校验问题（非空时不允许预检 / 提交） */
  issues: StudentImportIssue[]
}

/** 组织 / 岗位等「名称 → 编码」引用项 */
export interface StudentImportRefItem {
  name: string
  code: string
}

/** 解析所需的外部引用数据（页面在分析前加载） */
export interface StudentImportReferenceData {
  /** 全部组织（用于把组织名称转换为 membership 的 class_code） */
  organizations: StudentImportRefItem[]
  /** 全部岗位（用于把班级职务名称转换为 membership 的 position 编码） */
  positions: StudentImportRefItem[]
  /**
   * 自动生成的业务唯一键前缀（同一文件重复上传时保持一致）。
   * 资助 / 获奖 / 违纪记录的后端 source_key 必填，但不应由用户填写。
   */
  sourceKeyPrefix?: string
}

/** 下拉选项：展示文本 + 实际提交编码 + 原始名称 */
export interface NameCodeOption {
  label: string
  code: string
  name: string
}

/**
 * 生成「名称 → 编码」下拉选项：名称唯一时直接用名称，
 * 名称重复时在名称后追加编码避免下拉项重名。
 * @param items 名称与编码列表（必填）
 * @returns NameCodeOption[] 按展示文本排序的选项
 */
export function buildNameCodeOptions(items: StudentImportRefItem[]): NameCodeOption[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    counts.set(item.name, (counts.get(item.name) ?? 0) + 1)
  }
  return items
    .map((item) => ({
      label: (counts.get(item.name) ?? 0) > 1 ? `${item.name}（${item.code}）` : item.name,
      code: item.code,
      name: item.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'))
}

/**
 * 把用户填写的组织名称 / 班级职务解析为对应编码。
 * 支持下拉展示文本、原始名称（名称唯一时）与编码本身。
 * @param raw 用户填写值（必填）
 * @param options 下拉选项（必填）
 * @returns NameCodeOption | null 匹配不到或不唯一时返回 null
 */
function resolveNameCodeOption(
  raw: string,
  options: NameCodeOption[],
): NameCodeOption | null {
  const exact = options.find((option) => option.label === raw) ??
    options.find((option) => option.code === raw)
  if (exact) return exact
  const byName = options.filter((option) => option.name === raw)
  return byName.length === 1 ? byName[0] : null
}

/**
 * 生成同一文件重复上传时保持稳定的 source_key 前缀。
 * @param fileName 文件名（必填）
 * @param size 文件字节数（必填）
 * @param lastModified 文件最后修改时间戳（必填）
 * @returns string 形如 student-import-xxxx 的前缀
 */
export function buildImportSourceKeyPrefix(
  fileName: string,
  size: number,
  lastModified: number,
): string {
  let hash = 5381
  const text = `${fileName}:${size}:${lastModified}`
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0
  }
  return `student-import-${hash.toString(36)}`
}

/** 枚举字段的可选值与可接受文案 */
interface EnumOption {
  value: string
  labels: string[]
}

/** 各工作表的列名 → 列下标 */
const COLUMN_INDEX: Record<string, Record<string, number>> = Object.fromEntries(
  STUDENT_IMPORT_SHEET_ORDER.map((sheet) => [
    sheet,
    Object.fromEntries(
      STUDENT_IMPORT_SHEET_DEF_BY_KEY[sheet].columns.map((column, index) => [
        column.key,
        index,
      ]),
    ),
  ]),
)

/** 学籍状态可选值（英文代码 + 中英文名称） */
const STATUS_OPTIONS: EnumOption[] = STUDENT_STATUS_ORDER.map((status) => ({
  value: status,
  labels: [
    translate('zh', `studentRecords.status_${status}`),
    translate('en', `studentRecords.status_${status}`),
  ],
}))

/** 违纪严重程度可选值（英文代码 + 中英文名称） */
const SEVERITY_OPTIONS: EnumOption[] = VIOLATION_SEVERITY_ORDER.map((severity) => ({
  value: severity,
  labels: [
    translate('zh', `memberDetail.severity_${severity}`),
    translate('en', `memberDetail.severity_${severity}`),
  ],
}))

/** 宿舍操作类型 */
const DORM_KIND_OPTIONS: EnumOption[] = STUDENT_IMPORT_DORM_KINDS.map((kind) => ({
  value: kind.value,
  labels: [translate('zh', kind.labelKey), translate('en', kind.labelKey)],
}))

/** 单个字段在导出 / 校验时的展示名 */
function fieldLabel(sheet: StudentImportSheetKey, key: string, t: TranslateFn): string {
  const column = STUDENT_IMPORT_SHEET_DEF_BY_KEY[sheet].columns.find((item) => item.key === key)
  return column ? t(column.labelKey) : key
}

/** 取单元格文本（数字转字符串，空值返回空串） */
function cellText(row: XlsxCellValue[], sheet: StudentImportSheetKey, key: string): string {
  const index = COLUMN_INDEX[sheet]?.[key] ?? -1
  if (index < 0) return ''
  const value = row[index]
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/** 整行是否为空（全空行跳过） */
function isBlankRow(row: XlsxCellValue[]): boolean {
  return row.every(
    (value) => value === null || value === undefined || String(value).trim() === '',
  )
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

/**
 * 解析日期（YYYY-MM-DD 或 YYYY/M/D），返回标准 YYYY-MM-DD；非法返回 null。
 * @param raw 原始文本（必填）
 * @returns string | null
 */
function parseDateValue(raw: string): string | null {
  const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(raw)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return `${year}-${pad2(month)}-${pad2(day)}`
}

/**
 * 解析日期时间（YYYY-MM-DD HH:mm 或仅日期），返回 RFC3339 字符串；非法返回 null。
 * @param raw 原始文本（必填）
 * @returns string | null
 */
function parseDateTimeValue(raw: string): string | null {
  const match =
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = match[4] === undefined ? 0 : Number(match[4])
  const minute = match[5] === undefined ? 0 : Number(match[5])
  const second = match[6] === undefined ? 0 : Number(match[6])
  if (hour > 23 || minute > 59 || second > 59) return null
  const date = new Date(year, month - 1, day, hour, minute, second)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date.toISOString()
}

/**
 * 解析批量导入工作表并生成批量操作。
 * @param sheets 类型：Record<string, XlsxCellValue[][]>；默认值：无；是否必填：必填；
 *   由 readXlsxSheets 读取的全部工作表（缺某张表视为该表无数据）
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填；用于生成问题文案
 * @param references 类型：StudentImportReferenceData；默认值：空列表；是否必填：可选；
 *   组织 / 岗位列表与 source_key 前缀（由页面加载后传入）
 * @returns StudentImportResult 操作数组与逐行问题
 */
export function parseStudentImportSheets(
  sheets: Record<string, XlsxCellValue[][]>,
  t: TranslateFn,
  references: StudentImportReferenceData = { organizations: [], positions: [] },
): StudentImportResult {
  const issues: StudentImportIssue[] = []
  let totalRows = 0
  const orgOptions = buildNameCodeOptions(references.organizations)
  const positionOptions = buildNameCodeOptions(references.positions)
  const sourceKeyPrefix = references.sourceKeyPrefix ?? 'student-import'

  /** 操作分桶：最后按固定顺序拼接 */
  const buckets = {
    enrollments: [] as StudentBatchOperation[],
    memberships: [] as StudentBatchOperation[],
    dormRecords: [] as StudentBatchOperation[],
    records: [] as StudentBatchOperation[],
  }
  type BucketKey = keyof typeof buckets
  type ParsedOp = { bucket: BucketKey; operation: StudentBatchOperation }
  type PushIssue = (message: string) => void

  /** 解析一行文本字段 */
  const textField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    required = false,
  ): string => {
    const value = cellText(row, sheet, key)
    if (required && !value) {
      push(t('studentImport.issue.required', { field: fieldLabel(sheet, key, t) }))
    }
    return value
  }

  /** 取可选文本字段：空单元格返回 null（表示不修改 / 不写入） */
  const optionalText = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
  ): string | null => {
    const value = cellText(row, sheet, key)
    return value ? value : null
  }

  /** 解析数字 / 整数字段 */
  const numberField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    options: { required?: boolean; integer?: boolean; min?: number } = {},
  ): number | null => {
    const raw = cellText(row, sheet, key)
    const label = fieldLabel(sheet, key, t)
    if (!raw) {
      if (options.required) {
        push(t('studentImport.issue.required', { field: label }))
      }
      return null
    }
    const value = Number(raw)
    if (!Number.isFinite(value)) {
      push(t('studentImport.issue.number', { field: label }))
      return null
    }
    if (options.integer && !Number.isInteger(value)) {
      push(t('studentImport.issue.integer', { field: label }))
      return null
    }
    if (options.min !== undefined && value < options.min) {
      push(t('studentImport.issue.min', { field: label, min: options.min }))
      return null
    }
    return value
  }

  /** 解析是 / 否字段 */
  const boolField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    required = false,
  ): boolean | null => {
    const raw = cellText(row, sheet, key).toLowerCase()
    if (!raw) {
      if (required) {
        push(t('studentImport.issue.required', { field: fieldLabel(sheet, key, t) }))
      }
      return null
    }
    if (['是', '在职', 'true', '1', 'yes', 'y'].includes(raw)) return true
    if (['否', '离职', 'false', '0', 'no', 'n'].includes(raw)) return false
    push(t('studentImport.issue.boolean', { field: fieldLabel(sheet, key, t) }))
    return null
  }

  /** 解析日期字段（YYYY-MM-DD） */
  const dateField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    required = false,
  ): string | null => {
    const raw = cellText(row, sheet, key)
    if (!raw) {
      if (required) {
        push(t('studentImport.issue.required', { field: fieldLabel(sheet, key, t) }))
      }
      return null
    }
    const parsed = parseDateValue(raw)
    if (!parsed) {
      push(t('studentImport.issue.date', { field: fieldLabel(sheet, key, t) }))
    }
    return parsed
  }

  /** 解析日期时间字段（RFC3339 输出） */
  const dateTimeField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    required = false,
  ): string | null => {
    const raw = cellText(row, sheet, key)
    if (!raw) {
      if (required) {
        push(t('studentImport.issue.required', { field: fieldLabel(sheet, key, t) }))
      }
      return null
    }
    const parsed = parseDateTimeValue(raw)
    if (!parsed) {
      push(t('studentImport.issue.datetime', { field: fieldLabel(sheet, key, t) }))
    }
    return parsed
  }

  /** 解析枚举字段（接受代码或中英文名称） */
  const enumField = (
    row: XlsxCellValue[],
    sheet: StudentImportSheetKey,
    key: string,
    push: PushIssue,
    options: EnumOption[],
    required = false,
  ): string | null => {
    const raw = cellText(row, sheet, key)
    if (!raw) {
      if (required) {
        push(t('studentImport.issue.required', { field: fieldLabel(sheet, key, t) }))
      }
      return null
    }
    const normalized = raw.toLowerCase()
    const hit = options.find(
      (option) =>
        option.value.toLowerCase() === normalized ||
        option.labels.some((label) => label.toLowerCase() === normalized),
    )
    if (!hit) {
      push(t('studentImport.issue.enum', { field: fieldLabel(sheet, key, t), value: raw }))
      return null
    }
    return hit.value
  }

  /**
   * 遍历某张数据表的所有非空数据行，收集该行的问题；无问题才把操作放入分桶。
   * @param sheet 类型：StudentImportSheetKey；默认值：无；是否必填：必填
   * @param parseRow 类型：(row, push, rowNumber) => ParsedOp | ParsedOp[] | null；默认值：无；是否必填：必填
   */
  const processSheet = (
    sheet: StudentImportSheetKey,
    parseRow: (
      row: XlsxCellValue[],
      push: PushIssue,
      rowNumber: number,
    ) => ParsedOp | ParsedOp[] | null,
  ) => {
    const rows = sheets[STUDENT_IMPORT_SHEET_NAMES[sheet]]
    if (!rows) return
    const sheetName = STUDENT_IMPORT_SHEET_NAMES[sheet]
    for (let index = STUDENT_IMPORT_DATA_START_ROW - 1; index < rows.length; index += 1) {
      const row = rows[index] ?? []
      if (isBlankRow(row)) continue
      totalRows += 1
      const rowNumber = index + 1
      const localIssues: StudentImportIssue[] = []
      const push: PushIssue = (message) => {
        localIssues.push({ sheet: sheetName, row: rowNumber, message })
      }
      const parsed = parseRow(row, push, rowNumber)
      if (localIssues.length > 0) {
        issues.push(...localIssues)
        continue
      }
      if (!parsed) continue
      const list = Array.isArray(parsed) ? parsed : [parsed]
      for (const item of list) {
        buckets[item.bucket].push(item.operation)
      }
    }
  }

  // ==================== 学籍信息（enrollment） ====================
  const enrollmentNos = new Set<string>()
  processSheet('enrollment', (row, push) => {
    const studentNo = textField(row, 'enrollment', 'studentNo', push, true)
    const name = optionalText(row, 'enrollment', 'name')
    const idCard = optionalText(row, 'enrollment', 'idCard')
    const enrollmentYear = numberField(row, 'enrollment', 'enrollmentYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const graduationYear = numberField(row, 'enrollment', 'graduationYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const studyDuration = numberField(row, 'enrollment', 'studyDuration', push, {
      integer: true,
      min: 1,
    })
    const studentType = optionalText(row, 'enrollment', 'studentType')
    const status = enumField(row, 'enrollment', 'status', push, STATUS_OPTIONS, true)
    const statusRemark = optionalText(row, 'enrollment', 'statusRemark')
    if (studentNo) {
      if (enrollmentNos.has(studentNo)) {
        push(
          t('studentImport.issue.duplicate', {
            field: fieldLabel('enrollment', 'studentNo', t),
            value: studentNo,
          }),
        )
      } else {
        enrollmentNos.add(studentNo)
      }
    }
    if (!studentNo || enrollmentYear === null || graduationYear === null || !status) {
      return null
    }
    const operation: StudentBatchOperation = {
      kind: 'enrollment',
      student_no: studentNo,
      enrollment_year: enrollmentYear,
      graduation_year: graduationYear,
      status: status as StudentStatus,
      name,
      id_card: idCard,
      student_type: studentType,
      status_remark: statusRemark,
      study_duration: studyDuration,
    }
    return { bucket: 'enrollments', operation }
  })

  // ==================== 班级任职（membership） ====================
  processSheet('organization', (row, push) => {
    const orgName = textField(row, 'organization', 'orgName', push, true)
    const userId = numberField(row, 'organization', 'userId', push, {
      required: true,
      integer: true,
      min: 1,
    })
    const positionRaw = textField(row, 'organization', 'position', push, true)
    const active = boolField(row, 'organization', 'active', push, true)
    let classCode: string | null = null
    if (orgName) {
      const hit = resolveNameCodeOption(orgName, orgOptions)
      if (hit) classCode = hit.code
      else push(t('studentImport.issue.orgNotFound', { value: orgName }))
    }
    let position: string | null = null
    if (positionRaw) {
      const hit = resolveNameCodeOption(positionRaw, positionOptions)
      if (hit) position = hit.code
      else push(t('studentImport.issue.positionNotFound', { value: positionRaw }))
    }
    if (!classCode || userId === null || !position || active === null) return null
    return {
      bucket: 'memberships',
      operation: {
        kind: 'membership',
        class_code: classCode,
        user_id: userId,
        position,
        active,
      },
    }
  })

  // ==================== 宿舍（check_in / check_out） ====================
  processSheet('dorm', (row, push) => {
    const kind = enumField(row, 'dorm', 'dormKind', push, DORM_KIND_OPTIONS, true)
    if (!kind) return null
    if (kind === 'check_in') {
      const studentNo = textField(row, 'dorm', 'studentNo', push, true)
      const building = textField(row, 'dorm', 'building', push, true)
      const roomNo = textField(row, 'dorm', 'roomNo', push, true)
      const bedNo = optionalText(row, 'dorm', 'bedNo')
      const date = dateField(row, 'dorm', 'date', push, true)
      if (!studentNo || !building || !roomNo || !date) return null
      const record: StudentRecord = {
        type: 'check_in',
        building,
        room_no: roomNo,
        date,
        bed_no: bedNo,
      }
      return {
        bucket: 'dormRecords',
        operation: { kind: 'record', student_no: studentNo, record },
      }
    }
    const studentNo = textField(row, 'dorm', 'studentNo', push, true)
    const date = dateField(row, 'dorm', 'date', push, true)
    if (!studentNo || !date) return null
    return {
      bucket: 'dormRecords',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: { type: 'check_out', date },
      },
    }
  })

  // ==================== 学籍状态变更（record: status） ====================
  processSheet('status', (row, push) => {
    const studentNo = textField(row, 'status', 'studentNo', push, true)
    const status = enumField(row, 'status', 'status', push, STATUS_OPTIONS, true)
    const remark = optionalText(row, 'status', 'statusRemark')
    if (!studentNo || !status) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: { type: 'status', status: status as StudentStatus, status_remark: remark },
      },
    }
  })

  // ==================== 个人资料更新（record: profile） ====================
  processSheet('profile', (row, push) => {
    const studentNo = textField(row, 'profile', 'studentNo', push, true)
    const gender = optionalText(row, 'profile', 'gender')
    const birthday = dateField(row, 'profile', 'birthday', push)
    const phone = optionalText(row, 'profile', 'phone')
    const email = optionalText(row, 'profile', 'email')
    const ethnic = optionalText(row, 'profile', 'ethnic')
    const politicalStatus = optionalText(row, 'profile', 'politicalStatus')
    const nativePlace = optionalText(row, 'profile', 'nativePlace')
    const householdLocation = optionalText(row, 'profile', 'householdLocation')
    const householdType = optionalText(row, 'profile', 'householdType')
    const fatherName = optionalText(row, 'profile', 'fatherName')
    const fatherPhone = optionalText(row, 'profile', 'fatherPhone')
    const fatherCompany = optionalText(row, 'profile', 'fatherCompany')
    const motherName = optionalText(row, 'profile', 'motherName')
    const motherPhone = optionalText(row, 'profile', 'motherPhone')
    const motherCompany = optionalText(row, 'profile', 'motherCompany')
    const idCard = optionalText(row, 'profile', 'idCard')
    const patch: StudentProfilePatch = {
      ...(gender ? { gender } : {}),
      ...(birthday ? { birthday } : {}),
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      ...(ethnic ? { ethnic } : {}),
      ...(politicalStatus ? { political_status: politicalStatus } : {}),
      ...(nativePlace ? { native_place: nativePlace } : {}),
      ...(householdLocation ? { household_location: householdLocation } : {}),
      ...(householdType ? { household_type: householdType } : {}),
      ...(fatherName ? { father_name: fatherName } : {}),
      ...(fatherPhone ? { father_phone: fatherPhone } : {}),
      ...(fatherCompany ? { father_company: fatherCompany } : {}),
      ...(motherName ? { mother_name: motherName } : {}),
      ...(motherPhone ? { mother_phone: motherPhone } : {}),
      ...(motherCompany ? { mother_company: motherCompany } : {}),
      ...(idCard ? { id_card: idCard } : {}),
    }
    if (Object.keys(patch).length === 0) {
      push(t('studentImport.issue.profileEmpty'))
    }
    if (!studentNo) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: { type: 'profile', ...patch },
      },
    }
  })

  // ==================== 学业成绩（record: academic） ====================
  processSheet('academic', (row, push) => {
    const studentNo = textField(row, 'academic', 'studentNo', push, true)
    const academicYear = numberField(row, 'academic', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const semester = textField(row, 'academic', 'semester', push, true)
    const gpa = numberField(row, 'academic', 'gpa', push, { min: 0 })
    const gpaRank = numberField(row, 'academic', 'gpaRank', push, { integer: true, min: 1 })
    const failedCount = numberField(row, 'academic', 'failedCount', push, {
      integer: true,
      min: 0,
    })
    if (!studentNo || academicYear === null || !semester) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'academic',
          academic_year: academicYear,
          semester,
          gpa,
          gpa_rank: gpaRank,
          failed_count: failedCount,
        },
      },
    }
  })

  // ==================== 综合测评（record: assessment） ====================
  processSheet('assessment', (row, push) => {
    const studentNo = textField(row, 'assessment', 'studentNo', push, true)
    const academicYear = numberField(row, 'assessment', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const score = numberField(row, 'assessment', 'score', push)
    const ranking = numberField(row, 'assessment', 'ranking', push, { integer: true, min: 1 })
    if (!studentNo || academicYear === null) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: { type: 'assessment', academic_year: academicYear, score, ranking },
      },
    }
  })

  // ==================== 困难认定（record: hardship） ====================
  processSheet('hardship', (row, push) => {
    const studentNo = textField(row, 'hardship', 'studentNo', push, true)
    const academicYear = numberField(row, 'hardship', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const hardshipLevel = textField(row, 'hardship', 'hardshipLevel', push, true)
    const prioritySupport = boolField(row, 'hardship', 'prioritySupport', push)
    if (!studentNo || academicYear === null || !hardshipLevel) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'hardship',
          academic_year: academicYear,
          hardship_level: hardshipLevel,
          priority_support: prioritySupport,
        },
      },
    }
  })

  // ==================== 资助发放（record: aid） ====================
  processSheet('aid', (row, push, rowNumber) => {
    const studentNo = textField(row, 'aid', 'studentNo', push, true)
    const academicYear = numberField(row, 'aid', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const project = textField(row, 'aid', 'project', push, true)
    const amountYuan = numberField(row, 'aid', 'amountYuan', push, { required: true, min: 0 })
    if (!studentNo || academicYear === null || !project || amountYuan === null) {
      return null
    }
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'aid',
          academic_year: academicYear,
          source_key: `${sourceKeyPrefix}:aid:${rowNumber}:${studentNo}`,
          project,
          amount_cents: yuanToCents(amountYuan),
        },
      },
    }
  })

  // ==================== 志愿服务（record: volunteer） ====================
  processSheet('volunteer', (row, push) => {
    const studentNo = textField(row, 'volunteer', 'studentNo', push, true)
    const academicYear = numberField(row, 'volunteer', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const minutes = numberField(row, 'volunteer', 'minutes', push, { integer: true, min: 0 })
    const completed = boolField(row, 'volunteer', 'completed', push)
    if (!studentNo || academicYear === null) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'volunteer',
          academic_year: academicYear,
          minutes,
          completed,
        },
      },
    }
  })

  // ==================== 获奖记录（record: reward） ====================
  processSheet('reward', (row, push, rowNumber) => {
    const studentNo = textField(row, 'reward', 'studentNo', push, true)
    const academicYear = numberField(row, 'reward', 'academicYear', push, {
      required: true,
      integer: true,
      min: 1900,
    })
    const project = textField(row, 'reward', 'project', push, true)
    const category = textField(row, 'reward', 'category', push, true)
    const amountYuan = numberField(row, 'reward', 'amountYuan', push, { required: true, min: 0 })
    const awardLevel = optionalText(row, 'reward', 'awardLevel')
    if (
      !studentNo ||
      academicYear === null ||
      !project ||
      !category ||
      amountYuan === null
    ) {
      return null
    }
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'reward',
          academic_year: academicYear,
          source_key: `${sourceKeyPrefix}:reward:${rowNumber}:${studentNo}`,
          project,
          category,
          amount_cents: yuanToCents(amountYuan),
          award_level: awardLevel,
        },
      },
    }
  })

  // ==================== 违纪记录（record: violation） ====================
  processSheet('violation', (row, push, rowNumber) => {
    const studentNo = textField(row, 'violation', 'studentNo', push, true)
    const category = textField(row, 'violation', 'category', push, true)
    const title = textField(row, 'violation', 'title', push, true)
    const severity = enumField(row, 'violation', 'severity', push, SEVERITY_OPTIONS, true)
    const occurredAt = dateTimeField(row, 'violation', 'occurredAt', push, true)
    const releasedAt = dateTimeField(row, 'violation', 'releasedAt', push)
    const description = optionalText(row, 'violation', 'description')
    if (
      !studentNo ||
      !category ||
      !title ||
      !severity ||
      !occurredAt
    ) {
      return null
    }
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: {
          type: 'violation',
          source_key: `${sourceKeyPrefix}:violation:${rowNumber}:${studentNo}`,
          category,
          title,
          severity,
          occurred_at: occurredAt,
          description,
          released_at: releasedAt,
        },
      },
    }
  })

  // ==================== 违纪解除（record: release） ====================
  processSheet('release', (row, push) => {
    const studentNo = textField(row, 'release', 'studentNo', push, true)
    const violationId = numberField(row, 'release', 'violationId', push, {
      required: true,
      integer: true,
      min: 1,
    })
    const releasedAt = dateTimeField(row, 'release', 'releasedAt', push, true)
    if (!studentNo || violationId === null || !releasedAt) return null
    return {
      bucket: 'records',
      operation: {
        kind: 'record',
        student_no: studentNo,
        record: { type: 'release', violation_id: violationId, released_at: releasedAt },
      },
    }
  })

  // 模板内是否至少包含一张可识别的数据工作表
  const hasKnownSheet = STUDENT_IMPORT_SHEET_ORDER.some(
    (sheet) => sheets[STUDENT_IMPORT_SHEET_NAMES[sheet]] !== undefined,
  )
  if (!hasKnownSheet) {
    issues.push({ sheet: '', row: 0, message: t('studentImport.issue.templateRequired') })
  }

  const operations: StudentBatchOperation[] = [
    ...buckets.enrollments,
    ...buckets.memberships,
    ...buckets.dormRecords,
    ...buckets.records,
  ]

  return { totalRows, operations, issues }
}
