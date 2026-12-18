/**
 * 奖学金及补助批量导入弹窗。
 *
 * 导入流程、模板生成、预览、进度与失败明细统一由通用组件 studentArchive/BulkImportModal 实现，
 * 本文件只提供奖学金业务的模板列、行解析与单行提交：
 * - 模板列：学号、姓名、项目、金额（元），四列均为必填；
 * - 行校验：学号/姓名/项目非空，金额为大于 0 且最多两位小数的数字；
 * - 单行提交：先按学号精确查询学生并核对姓名（代码要求 38），再调用 POST /api/rewardings（金额元转分）。
 *
 * 接口：
 * - props：{ open: boolean; onClose: () => void; onImported: () => void }
 * - 依赖接口：GET /api/students/{no}、POST /api/rewardings
 */
import axios from 'axios'
import { useMemo } from 'react'
import { createRewarding } from '../api/rewardings'
import { getStudent } from '../api/students'
import { useT } from '../i18n'
import BulkImportModal, {
  type BulkImportColumn,
  type BulkImportRow,
  type BulkImportText,
} from './studentArchive/BulkImportModal'

/** 模板文件名 */
const REWARDING_IMPORT_FILE_NAME = '奖学金及补助导入模板.xlsx'

/** 模板数据工作表名 */
const REWARDING_IMPORT_SHEET_NAME = '奖学金及补助'

/** 金额上限（元），与单条新增表单保持一致的安全边界 */
const REWARDING_AMOUNT_MAX_YUAN = 100_000_000

/** 弹窗属性 */
export interface RewardingBulkImportModalProps {
  open: boolean
  onClose: () => void
  /** 导入过程中至少提交过一次后，关闭弹窗时回调（用于强制刷新列表） */
  onImported: () => void
}

/**
 * 解析金额文本（元）。
 * @param text 类型：string；默认值：无；是否必填：必填
 * @returns 类型：number | null；大于 0、最多两位小数且不超过上限时返回数字，否则 null
 */
function parseAmountYuan(text: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const value = Number(text)
  if (!Number.isFinite(value) || value <= 0 || value > REWARDING_AMOUNT_MAX_YUAN) return null
  return value
}

/**
 * 奖学金及补助批量导入弹窗。
 * @param props 类型：RewardingBulkImportModalProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function RewardingBulkImportModal({
  open,
  onClose,
  onImported,
}: RewardingBulkImportModalProps) {
  const t = useT()

  const columns = useMemo<BulkImportColumn[]>(
    () => [
      { key: 'uid', title: t('rewarding.bulkColUid'), width: 130, templateWidth: 18, required: true },
      { key: 'name', title: t('rewarding.bulkColName'), width: 110, templateWidth: 14, required: true },
      {
        key: 'project',
        title: t('rewarding.bulkColProject'),
        width: 240,
        templateWidth: 30,
        required: true,
      },
      {
        key: 'amount',
        title: t('rewarding.bulkColAmount'),
        width: 130,
        templateWidth: 14,
        required: true,
      },
    ],
    [t],
  )

  const guideRows = useMemo<Array<[string, string]>>(
    () => [
      [t('rewarding.bulkColUid'), t('rewarding.bulkRuleUid')],
      [t('rewarding.bulkColName'), t('rewarding.bulkRuleName')],
      [t('rewarding.bulkColProject'), t('rewarding.bulkRuleProject')],
      [t('rewarding.bulkColAmount'), t('rewarding.bulkRuleAmount')],
      [t('rewarding.bulkGuideColRow'), t('rewarding.bulkRuleStartRow', { row: 2 })],
    ],
    [t],
  )

  const rules = useMemo(
    () => guideRows.map(([, rule]) => rule),
    [guideRows],
  )

  const text: BulkImportText = {
    download: t('rewarding.bulkDownloadTemplate'),
    downloadHint: t('rewarding.bulkTemplateHint'),
    downloaded: t('rewarding.bulkTemplateDownloaded'),
    choose: t('rewarding.bulkChooseFile'),
    chooseHint: (row) => t('rewarding.bulkChooseFileHint', { row }),
    selected: (name) => t('rewarding.bulkSelectedFile', { name }),
    rulesTitle: t('rewarding.bulkRulesTitle'),
    guideField: t('rewarding.bulkGuideColField'),
    guideDesc: t('rewarding.bulkGuideColDesc'),
    start: t('rewarding.bulkStartImport'),
    importing: (done, total) => t('rewarding.bulkImporting', { done, total }),
    close: t('common.close'),
    finish: t('common.done'),
    failureTitle: t('rewarding.bulkFailureTitle'),
    colNo: t('rewarding.bulkColRow'),
    colStatus: t('rewarding.bulkColStatus'),
    colReason: t('rewarding.bulkColReason'),
    valid: t('rewarding.bulkStatusPassed'),
    summary: ({ rows, valid, invalid }) =>
      t('rewarding.bulkParsedSummary', { rows, valid, invalid }),
    done: ({ success, failed }) => t('rewarding.bulkImportDone', { success, failed }),
  }

  /**
   * 解析一行奖学金数据并做本地校验。
   * @param cells 类型：string[]（已 trim 的单元格文本）；默认值：无；是否必填：必填
   * @param rowNo 类型：number（Excel 行号）；默认值：无；是否必填：必填
   * @returns 类型：BulkImportRow
   */
  const parseRow = (cells: string[], rowNo: number): BulkImportRow => {
    const values = {
      uid: cells[0] ?? '',
      name: cells[1] ?? '',
      project: cells[2] ?? '',
      amount: cells[3] ?? '',
    }
    const issues: string[] = []
    if (!values.uid) issues.push(t('rewarding.bulkIssueUidRequired'))
    if (!values.name) issues.push(t('rewarding.bulkIssueNameRequired'))
    if (!values.project) issues.push(t('rewarding.bulkIssueProjectRequired'))
    if (parseAmountYuan(values.amount) === null) {
      issues.push(t('rewarding.bulkIssueAmountInvalid'))
    }
    return { key: String(rowNo), rowNo, values, issues }
  }

  /**
   * 提交一行：按学号精确查学生并核对姓名，再创建获奖记录。
   * @param row 类型：BulkImportRow；默认值：无；是否必填：必填
   * @returns 类型：Promise<string | null>；null 表示成功，字符串为失败原因
   */
  const submitRow = async (row: BulkImportRow): Promise<string | null> => {
    let student
    try {
      student = await getStudent(row.values.uid)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return t('rewarding.bulkStudentNotFound', { uid: row.values.uid })
      }
      throw err
    }
    // 代码要求 38：学号必须附带姓名，系统姓名与填写姓名不一致时拒绝该行
    const systemName = (student.name ?? '').trim()
    if (!systemName || systemName !== row.values.name) {
      return t('rewarding.bulkNameMismatch', { name: systemName || '—' })
    }
    await createRewarding({
      uid: student.user_id,
      project: row.values.project,
      amount_cents: Math.round((parseAmountYuan(row.values.amount) ?? 0) * 100),
    })
    return null
  }

  return (
    <BulkImportModal
      open={open}
      title={t('rewarding.bulkImportTitle')}
      templateFileName={REWARDING_IMPORT_FILE_NAME}
      sheetName={REWARDING_IMPORT_SHEET_NAME}
      guideSheetName={t('rewarding.bulkGuideSheet')}
      columns={columns}
      guideRows={guideRows}
      rules={rules}
      text={text}
      parseRow={parseRow}
      submitRow={submitRow}
      onClose={onClose}
      onImported={onImported}
    />
  )
}
