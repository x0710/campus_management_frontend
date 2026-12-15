/**
 * 学生档案批量导入模板的 Excel 组装逻辑（纯函数，便于复用与验证）。
 *
 * 输出工作表：
 *   1. 各数据表（学籍信息 / 班级任职 / 宿舍 / 各类档案记录）：第 1 行表头、第 2 行填写说明、
 *      第 3–4 行示例，第 5 行起填真实数据；枚举 / 是否类列通过 Excel 数据验证提供下拉选项；
 *   2. 填写说明：数据起始行、执行顺序、用户 ID、日期 / 金额等通用规则；
 *   3. 隐藏工作表「组织列表」「班级职务列表」：作为组织名称 / 班级职务下拉选项的来源。
 *
 * 不再生成「枚举对照」表：学籍状态、严重程度、政治面貌、困难等级等均已直接提供下拉选项。
 */
import {
  STUDENT_IMPORT_DATA_START_ROW,
  STUDENT_IMPORT_DORM_KINDS,
  STUDENT_IMPORT_GUIDE_SHEET_NAME,
  STUDENT_IMPORT_HARDSHIP_LEVELS,
  STUDENT_IMPORT_ORG_LOOKUP_SHEET_NAME,
  STUDENT_IMPORT_POLITICAL_STATUSES,
  STUDENT_IMPORT_POSITION_LOOKUP_SHEET_NAME,
  STUDENT_IMPORT_SHEET_DEFS,
  STUDENT_IMPORT_VALIDATION_LAST_ROW,
  type StudentImportSheetKey,
} from '../config/studentImport'
import { STUDENT_STATUS_ORDER, getStudentStatusLabel } from '../config/studentRecords'
import { VIOLATION_SEVERITY_ORDER, getViolationSeverityLabel } from '../config/violation'
import type { TranslateFn } from '../i18n'
import { buildNameCodeOptions, type NameCodeOption, type StudentImportRefItem } from './studentImport'
import { xlsxColumnName, type XlsxListValidation, type XlsxSheet } from './xlsx'

/** 「填写说明」工作表：左列为项目、右列为说明 */
const GUIDE_ROWS: { itemKey: string; descKey: string }[] = [
  { itemKey: 'studentImport.guide.startRowItem', descKey: 'studentImport.guide.startRow' },
  { itemKey: 'studentImport.guide.orderItem', descKey: 'studentImport.guide.order' },
  { itemKey: 'studentImport.guide.newUserItem', descKey: 'studentImport.guide.newUser' },
  { itemKey: 'studentImport.guide.recordItem', descKey: 'studentImport.guide.record' },
  { itemKey: 'studentImport.guide.dateItem', descKey: 'studentImport.guide.date' },
  { itemKey: 'studentImport.guide.amountItem', descKey: 'studentImport.guide.amount' },
  { itemKey: 'studentImport.guide.enumItem', descKey: 'studentImport.guide.enum' },
  { itemKey: 'studentImport.guide.previewItem', descKey: 'studentImport.guide.preview' },
  { itemKey: 'studentImport.guide.updateItem', descKey: 'studentImport.guide.update' },
  { itemKey: 'studentImport.guide.blankItem', descKey: 'studentImport.guide.blank' },
]

/** 单列下拉校验（内联选项或引用工作表区域二选一） */
interface ValidationSpec {
  columnKey: string
  values?: string[]
  formula?: string
}

/**
 * 生成供下拉选项引用的工作表区域公式。
 * @param sheetName 隐藏工作表名（必填）
 * @param rowCount 选项行数（必填）
 * @returns string 形如 '组织列表'!$A$2:$A$10
 */
function lookupRangeFormula(sheetName: string, rowCount: number): string {
  return `'${sheetName}'!$A$2:$A$${rowCount + 1}`
}

/**
 * 某张数据表各列的下拉校验定义。
 * @param sheetKey 数据表标识（必填）
 * @param t 翻译函数（必填）
 * @param orgOptions 组织下拉选项（必填，可为空）
 * @param positionOptions 班级职务下拉选项（必填，可为空）
 * @returns ValidationSpec[] 该表的下拉校验列表
 */
function validationSpecsForSheet(
  sheetKey: StudentImportSheetKey,
  t: TranslateFn,
  orgOptions: NameCodeOption[],
  positionOptions: NameCodeOption[],
): ValidationSpec[] {
  const boolLabels = [t('studentRecords.boolYes'), t('studentRecords.boolNo')]
  const statusLabels = STUDENT_STATUS_ORDER.map((status) => getStudentStatusLabel(status, t))
  const severityLabels = VIOLATION_SEVERITY_ORDER.map((severity) =>
    getViolationSeverityLabel(severity, t),
  )

  switch (sheetKey) {
    case 'enrollment':
    case 'status':
      return [{ columnKey: 'status', values: statusLabels }]
    case 'organization': {
      const specs: ValidationSpec[] = [{ columnKey: 'active', values: boolLabels }]
      if (orgOptions.length > 0) {
        specs.push({
          columnKey: 'orgName',
          formula: lookupRangeFormula(STUDENT_IMPORT_ORG_LOOKUP_SHEET_NAME, orgOptions.length),
        })
      }
      if (positionOptions.length > 0) {
        specs.push({
          columnKey: 'position',
          formula: lookupRangeFormula(
            STUDENT_IMPORT_POSITION_LOOKUP_SHEET_NAME,
            positionOptions.length,
          ),
        })
      }
      return specs
    }
    case 'dorm':
      return [
        {
          columnKey: 'dormKind',
          values: STUDENT_IMPORT_DORM_KINDS.map((kind) => t(kind.labelKey)),
        },
      ]
    case 'profile':
      return [
        { columnKey: 'gender', values: [t('profile.male'), t('profile.female')] },
        { columnKey: 'politicalStatus', values: [...STUDENT_IMPORT_POLITICAL_STATUSES] },
      ]
    case 'hardship':
      return [
        { columnKey: 'hardshipLevel', values: [...STUDENT_IMPORT_HARDSHIP_LEVELS] },
        { columnKey: 'prioritySupport', values: boolLabels },
      ]
    case 'volunteer':
      return [{ columnKey: 'completed', values: boolLabels }]
    case 'violation':
      return [{ columnKey: 'severity', values: severityLabels }]
    default:
      return []
  }
}

/**
 * 枚举 / 是否 / 引用类列的两行示例：随当前语言与引用数据生成，与下拉选项保持一致。
 * @param sheet 数据表标识（必填）
 * @param columnKey 列标识（必填）
 * @param fallbackA 配置中的示例 A（必填，未命中时使用）
 * @param fallbackB 配置中的示例 B（必填，未命中时使用）
 * @param t 翻译函数（必填）
 * @param orgOptions 组织下拉选项（必填）
 * @param positionOptions 班级职务下拉选项（必填）
 * @returns [string, string] 两行示例文本
 */
function localizedSamples(
  sheet: StudentImportSheetKey,
  columnKey: string,
  fallbackA: string,
  fallbackB: string,
  t: TranslateFn,
  orgOptions: NameCodeOption[],
  positionOptions: NameCodeOption[],
): [string, string] {
  switch (`${sheet}.${columnKey}`) {
    case 'enrollment.status':
      return [getStudentStatusLabel('enrolled', t), getStudentStatusLabel('enrolled', t)]
    case 'status.status':
      return [getStudentStatusLabel('suspended', t), getStudentStatusLabel('enrolled', t)]
    case 'organization.orgName':
      return [
        orgOptions[0]?.label ?? '',
        orgOptions[1]?.label ?? orgOptions[0]?.label ?? '',
      ]
    case 'organization.position':
      return [
        positionOptions[0]?.label ?? '',
        positionOptions[1]?.label ?? positionOptions[0]?.label ?? '',
      ]
    case 'organization.active':
      return [t('studentRecords.boolYes'), t('studentRecords.boolYes')]
    case 'dorm.dormKind':
      return [t('studentImport.kind.check_in'), t('studentImport.kind.check_out')]
    case 'profile.gender':
      return [t('profile.male'), t('profile.female')]
    case 'profile.politicalStatus':
      return ['群众', '共青团员']
    case 'hardship.hardshipLevel':
      return ['一般困难', '特别困难']
    case 'hardship.prioritySupport':
      return [t('studentRecords.boolNo'), t('studentRecords.boolYes')]
    case 'volunteer.completed':
      return [t('studentRecords.boolYes'), t('studentRecords.boolNo')]
    case 'violation.severity':
      return [getViolationSeverityLabel('low', t), getViolationSeverityLabel('medium', t)]
    default:
      return [fallbackA, fallbackB]
  }
}

/**
 * 组装学生档案批量导入模板的全部工作表。
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填；用于按当前语言生成表头与说明
 * @param organizations 类型：StudentImportRefItem[]；默认值：无；是否必填：必填；
 *   全部组织（用于生成组织名称下拉选项）
 * @param positions 类型：StudentImportRefItem[]；默认值：无；是否必填：必填；
 *   全部岗位（用于生成班级职务下拉选项）
 * @returns XlsxSheet[] 可供 downloadXlsx 使用的工作表数组
 */
export function buildStudentImportTemplateSheets(
  t: TranslateFn,
  organizations: StudentImportRefItem[],
  positions: StudentImportRefItem[],
): XlsxSheet[] {
  const orgOptions = buildNameCodeOptions(organizations)
  const positionOptions = buildNameCodeOptions(positions)

  const sheets: XlsxSheet[] = STUDENT_IMPORT_SHEET_DEFS.map((def) => {
    const dataValidations: XlsxListValidation[] = validationSpecsForSheet(
      def.key,
      t,
      orgOptions,
      positionOptions,
    ).flatMap((spec) => {
      const columnIndex = def.columns.findIndex((column) => column.key === spec.columnKey)
      if (columnIndex < 0) return []
      const letter = xlsxColumnName(columnIndex)
      const field = t(def.columns[columnIndex].labelKey)
      if (spec.values !== undefined && spec.values.join(',').length > 255) return []
      return [
        {
          sqref: `${letter}${STUDENT_IMPORT_DATA_START_ROW}:${letter}${STUDENT_IMPORT_VALIDATION_LAST_ROW}`,
          ...(spec.formula !== undefined ? { formula: spec.formula } : { values: spec.values }),
          promptTitle: t('studentImport.validation.promptTitle'),
          prompt: t('studentImport.validation.prompt', { field }),
          errorTitle: t('studentImport.validation.errorTitle'),
          error: t('studentImport.validation.error', { field }),
        },
      ]
    })

    const samples = def.columns.map((column) =>
      localizedSamples(
        def.key,
        column.key,
        column.sampleA,
        column.sampleB,
        t,
        orgOptions,
        positionOptions,
      ),
    )

    return {
      name: def.sheetName,
      columns: def.columns.map((column) => ({
        header: t(column.labelKey),
        width: column.width,
        ...(column.required ? { headerStyle: 'danger' as const } : {}),
      })),
      rows: [
        def.columns.map((column) => t(column.descKey)),
        samples.map((sample) => sample[0]),
        samples.map((sample) => sample[1]),
      ],
      rowHeights: { 2: 96 },
      ...(dataValidations.length > 0 ? { dataValidations } : {}),
    }
  })

  sheets.push({
    name: STUDENT_IMPORT_GUIDE_SHEET_NAME,
    columns: [
      { header: t('bulkMembers.guide.colItem'), width: 20 },
      { header: t('bulkMembers.guide.colDesc'), width: 96 },
    ],
    rows: GUIDE_ROWS.map((row) => [t(row.itemKey), t(row.descKey)]),
  })

  if (orgOptions.length > 0) {
    sheets.push({
      name: STUDENT_IMPORT_ORG_LOOKUP_SHEET_NAME,
      hidden: true,
      columns: [{ header: t('studentImport.field.orgName'), width: 44 }],
      rows: orgOptions.map((option) => [option.label]),
    })
  }
  if (positionOptions.length > 0) {
    sheets.push({
      name: STUDENT_IMPORT_POSITION_LOOKUP_SHEET_NAME,
      hidden: true,
      columns: [{ header: t('studentImport.field.position'), width: 44 }],
      rows: positionOptions.map((option) => [option.label]),
    })
  }

  return sheets
}
