/**
 * 「批量添加新成员」样表与下拉选项的 Excel 组装逻辑（可复用，代码要求 1）。
 *
 * 抽成纯函数便于复用与验证：页面只负责拉数据、调用本函数、触发下载，
 * 工作表结构（哪几张表、每张表的列与数据）全部收敛在这里。
 *
 * 输出结构：
 *   1. 新成员：二十二列表头 + 第 2 行填写说明 + 两行示例（从第 5 行起填真实数据）；
 *      组织1/身份1、组织2/身份2、组织3/身份3、角色1/角色2/角色3 均带下拉选项；
 *   2. 填写说明：数据起始行、组织与身份分组、角色下拉等通用规则；
 *   3. 隐藏的「组织列表」「身份列表」「角色列表」：作为下拉选项来源，不再展示名称与编码对照表。
 * 加载失败的数据不会写入隐藏列表，由调用方根据 missing 提示用户。
 */
import type { OrganizationInfo } from '../api/types/organizations'
import type { PositionDetail } from '../api/types/positions'
import type { RoleInfo } from '../api/types/rbac'
import {
  BULK_LOOKUP_SHEET_NAMES,
  BULK_MEMBER_SHEET_NAME,
  BULK_TEMPLATE_COLUMNS,
  BULK_TEMPLATE_GUIDE_SHEET_NAME,
  BULK_TEMPLATE_VALIDATION_LAST_ROW,
  BULK_DATA_START_ROW,
  type BulkTemplateColumn,
} from '../config/bulkMembers'
import type { TranslateFn } from '../i18n'
import {
  buildOrgOptions,
  buildPositionOptions,
  buildRoleOptions,
  type BulkMemberOrgOption,
} from './bulkMemberOptions'
import { isPositionUsableInOrganization } from './bulkMemberCheck'
import { xlsxColumnName, type XlsxListValidation, type XlsxSheet } from './xlsx'

/** 「填写说明」工作表的行：左列为项目、右列为说明 */
const GUIDE_ROWS: { labelKey: string; descKey: string }[] = [
  { labelKey: 'bulkMembers.guide.startRowItem', descKey: 'bulkMembers.guide.startRow' },
  { labelKey: 'bulkMembers.guide.exampleItem', descKey: 'bulkMembers.guide.example' },
  { labelKey: 'bulkMembers.guide.passwordItem', descKey: 'bulkMembers.guide.password' },
  { labelKey: 'bulkMembers.guide.orgIdentityItem', descKey: 'bulkMembers.guide.orgIdentity' },
  {
    labelKey: 'bulkMembers.guide.orgIdentityScopeItem',
    descKey: 'bulkMembers.guide.orgIdentityScope',
  },
  { labelKey: 'bulkMembers.guide.rolesItem', descKey: 'bulkMembers.guide.roles' },
  { labelKey: 'bulkMembers.guide.profileItem', descKey: 'bulkMembers.guide.profile' },
  { labelKey: 'bulkMembers.guide.importItem', descKey: 'bulkMembers.guide.import' },
]

/** 组装样表所需的输入 */
export interface MemberTemplateInput {
  /** 翻译函数（必填，来自 useT()） */
  t: TranslateFn
  /** 组织全量数据（必填，可为空数组） */
  orgs: OrganizationInfo[]
  /** 组织 ID → 名称（保留兼容旧调用方） */
  orgNameById?: Map<number, string>
  /** 身份（职位）全量数据（必填，可为空数组） */
  positions: PositionDetail[]
  /** 系统角色全量数据（必填，可为空数组） */
  roles: RoleInfo[]
  /**
   * 样表列定义（可选，默认当前二十二列）。
   * 项目差异由调用方传入 config/bulkImportProfile 中对应项目的 columns。
   */
  columns?: BulkTemplateColumn[]
}

/** 组装结果 */
export interface MemberTemplateResult {
  /** 交给 downloadXlsx 的工作表数组（必填，至少含「新成员」） */
  sheets: XlsxSheet[]
  /** 因数据未加载而未写入下拉选项的数据名称（必填，空数组表示全部写入） */
  missing: string[]
}

/**
 * 为某列生成下拉校验：引用隐藏工作表区域。
 * @param columns 样表列定义（必填）
 * @param columnKey 列标识（必填）
 * @param formula 下拉来源公式（必填）
 * @param label 该列名称（必填，用于提示文案）
 * @param t 翻译函数（必填）
 * @returns XlsxListValidation | null 列不存在时返回 null
 */
function buildListValidation(
  columns: BulkTemplateColumn[],
  columnKey: string,
  formula: string,
  label: string,
  t: TranslateFn,
): XlsxListValidation | null {
  const index = columns.findIndex((column) => column.key === columnKey)
  if (index < 0) return null
  const letter = xlsxColumnName(index)
  return {
    sqref: `${letter}${BULK_DATA_START_ROW}:${letter}${BULK_TEMPLATE_VALIDATION_LAST_ROW}`,
    formula,
    promptTitle: t('bulkMembers.validation.promptTitle'),
    prompt: t('bulkMembers.validation.prompt', { field: label }),
    errorTitle: t('bulkMembers.validation.errorTitle'),
    error: t('bulkMembers.validation.error', { field: label }),
  }
}

/**
 * 在某个组织下找一个可用的身份示例。
 * @param org 组织选项（必填）
 * @param positions 身份全量（必填）
 * @param positionOptions 身份下拉选项（必填）
 * @param orgs 组织全量（必填）
 * @param offset 取第几个可用身份（必填，按可用列表下标取模）
 * @returns string 身份展示文本；没有可用身份时返回空串
 */
function samplePositionLabel(
  org: BulkMemberOrgOption | undefined,
  positions: PositionDetail[],
  positionOptions: { label: string; code: string }[],
  orgs: OrganizationInfo[],
  offset: number,
): string {
  if (!org) return ''
  const usable = positions.filter((position) =>
    isPositionUsableInOrganization(position, org.id, orgs),
  )
  if (usable.length === 0) return ''
  const picked = usable[offset % usable.length]
  return positionOptions.find((option) => option.code === picked.code)?.label ?? picked.name
}

/**
 * 组装「新成员 + 填写说明 + 隐藏下拉来源表」的工作表数组。
 * @param input 见 MemberTemplateInput（必填）
 * @returns MemberTemplateResult 工作表与缺失数据名称
 */
export function buildMemberTemplateSheets(input: MemberTemplateInput): MemberTemplateResult {
  const { t, orgs, positions, roles } = input
  const columns = input.columns ?? BULK_TEMPLATE_COLUMNS

  const orgOptions = buildOrgOptions(orgs)
  const positionOptions = buildPositionOptions(positions)
  const roleOptions = buildRoleOptions(roles)

  const firstOrg = orgOptions[0]
  const secondOrg = orgOptions[1] ?? orgOptions[0]
  const secondOrgExisting = orgOptions[1]
  const firstRole = roleOptions[0]
  const secondRole = roleOptions[1]

  /** 按列标识生成两行示例值；组织 / 身份 / 角色使用真实下拉选项 */
  const sampleFor = (key: string, row: 0 | 1): string => {
    switch (key) {
      case 'org1':
        return row === 0 ? (firstOrg?.label ?? '') : (secondOrg?.label ?? '')
      case 'identity1':
        return row === 0
          ? samplePositionLabel(firstOrg, positions, positionOptions, orgs, 0)
          : samplePositionLabel(secondOrg, positions, positionOptions, orgs, 0)
      case 'org2':
        return row === 0 ? (secondOrgExisting?.label ?? '') : ''
      case 'identity2':
        return row === 0
          ? samplePositionLabel(secondOrgExisting, positions, positionOptions, orgs, 0)
          : ''
      case 'role1':
        return firstRole?.label ?? ''
      case 'role2':
        return row === 0 ? (secondRole?.label ?? '') : ''
      default: {
        const column = columns.find((item) => item.key === key)
        if (!column) return ''
        return row === 0 ? column.sampleA : column.sampleB
      }
    }
  }

  const orgFormula =
    orgOptions.length > 0
      ? `'${BULK_LOOKUP_SHEET_NAMES.orgs}'!$A$2:$A$${orgOptions.length + 1}`
      : ''
  const positionFormula =
    positionOptions.length > 0
      ? `'${BULK_LOOKUP_SHEET_NAMES.positions}'!$A$2:$A$${positionOptions.length + 1}`
      : ''
  const roleFormula =
    roleOptions.length > 0
      ? `'${BULK_LOOKUP_SHEET_NAMES.roles}'!$A$2:$A$${roleOptions.length + 1}`
      : ''

  const validationKeyMap: { key: string; formula: string }[] = [
    { key: 'org1', formula: orgFormula },
    { key: 'identity1', formula: positionFormula },
    { key: 'org2', formula: orgFormula },
    { key: 'identity2', formula: positionFormula },
    { key: 'org3', formula: orgFormula },
    { key: 'identity3', formula: positionFormula },
    { key: 'role1', formula: roleFormula },
    { key: 'role2', formula: roleFormula },
    { key: 'role3', formula: roleFormula },
  ]
  const dataValidations = validationKeyMap.flatMap((item) => {
    if (!item.formula) return []
    const column = columns.find((col) => col.key === item.key)
    if (!column) return []
    const validation = buildListValidation(
      columns,
      item.key,
      item.formula,
      t(column.labelKey),
      t,
    )
    return validation ? [validation] : []
  })

  const sheets: XlsxSheet[] = [
    {
      name: BULK_MEMBER_SHEET_NAME,
      columns: columns.map((col) => ({
        header: t(col.labelKey),
        width: col.excelWidth,
        ...(col.highlight ? { headerStyle: 'danger' as const } : {}),
      })),
      rows: [
        // 第 2 行为填写说明，与第 3–4 行示例一起由导入程序自动跳过
        columns.map((col) => t(col.descKey)),
        columns.map((col) => sampleFor(col.key, 0)),
        columns.map((col) => sampleFor(col.key, 1)),
      ],
      rowHeights: { 2: 96 },
      ...(dataValidations.length > 0 ? { dataValidations } : {}),
    },
    {
      // 通用填写规则（第 5 行起填、密码由后端生成等），放在第 2 张表便于用户先看到
      name: BULK_TEMPLATE_GUIDE_SHEET_NAME,
      columns: [
        { header: t('bulkMembers.guide.colItem'), width: 20 },
        { header: t('bulkMembers.guide.colDesc'), width: 96 },
      ],
      rows: GUIDE_ROWS.map((row) => [t(row.labelKey), t(row.descKey)]),
    },
  ]

  const missing: string[] = []

  if (orgOptions.length > 0) {
    sheets.push({
      name: BULK_LOOKUP_SHEET_NAMES.orgs,
      hidden: true,
      columns: [{ header: t('bulkMembers.col.orgName'), width: 44 }],
      rows: orgOptions.map((option) => [option.label]),
    })
  } else {
    missing.push(t('bulkMembers.orgTitle'))
  }

  if (positionOptions.length > 0) {
    sheets.push({
      name: BULK_LOOKUP_SHEET_NAMES.positions,
      hidden: true,
      columns: [{ header: t('bulkMembers.col.posName'), width: 44 }],
      rows: positionOptions.map((option) => [option.label]),
    })
  } else {
    missing.push(t('bulkMembers.posTitle'))
  }

  if (roleOptions.length > 0) {
    sheets.push({
      name: BULK_LOOKUP_SHEET_NAMES.roles,
      hidden: true,
      columns: [{ header: t('bulkMembers.col.roleName'), width: 44 }],
      rows: roleOptions.map((option) => [option.label]),
    })
  } else {
    missing.push(t('bulkMembers.roleTitle'))
  }

  return { sheets, missing }
}
