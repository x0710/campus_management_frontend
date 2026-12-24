/**
 * 学业成绩批量录入弹窗。
 *
 * 导入流程、模板生成、预览、进度与失败明细统一由通用组件 studentArchive/BulkImportModal 实现，
 * 本文件只提供学业成绩的模板列、行解析与单行提交：
 * - 模板列：学号、姓名、学年、学期、绩点、绩点排名、不及格门数（前四列必填）；
 * - 单行提交：先按学号精确查询学生并核对姓名（代码要求 38），再用 POST /api/students/batch/apply
 *   写入一条 academic 记录（批量接口单条提交，失败只影响该行）。
 *
 * 接口：
 * - props：{ open: boolean; onClose: () => void; onImported: () => void }
 * - 依赖接口：GET /api/students/{no}、POST /api/students/batch/apply
 */
import axios from 'axios'
import { useMemo } from 'react'
import { applyStudentBatch, getStudent } from '../../api/students'
import { useT } from '../../i18n'
import BulkImportModal, {
  type BulkImportColumn,
  type BulkImportRow,
  type BulkImportText,
} from './BulkImportModal'

/** 模板数据工作表名 */
const ACADEMIC_IMPORT_SHEET_NAME = '学业成绩'

/** 学年允许范围 */
const ACADEMIC_YEAR_MIN = 2000
const ACADEMIC_YEAR_MAX = 2100

/** 学期文本最大长度（与单条新增表单一致） */
const ACADEMIC_SEMESTER_MAX_LENGTH = 32

/** 弹窗属性 */
export interface AcademicBulkImportModalProps {
  open: boolean
  onClose: () => void
  /** 导入过程中至少提交过一次后，关闭弹窗时回调（用于强制刷新列表） */
  onImported: () => void
}

/**
 * 校验学年：四位年份且在允许范围内。
 * @param text 类型：string；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
function isValidYear(text: string): boolean {
  if (!/^\d{4}$/.test(text)) return false
  const year = Number(text)
  return year >= ACADEMIC_YEAR_MIN && year <= ACADEMIC_YEAR_MAX
}

/**
 * 校验绩点：0—100，最多两位小数。
 * @param text 类型：string；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
function isValidGpa(text: string): boolean {
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return false
  const value = Number(text)
  return Number.isFinite(value) && value >= 0 && value <= 100
}

/**
 * 校验正整数。
 * @param text 类型：string；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
function isPositiveInt(text: string): boolean {
  return /^\d+$/.test(text) && Number(text) > 0
}

/**
 * 校验非负整数（0 或正整数）。
 * @param text 类型：string；默认值：无；是否必填：必填
 * @returns 类型：boolean
 */
function isNonNegativeInt(text: string): boolean {
  return /^\d+$/.test(text)
}

/**
 * 学业成绩批量录入弹窗。
 * @param props 类型：AcademicBulkImportModalProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function AcademicBulkImportModal({
  open,
  onClose,
  onImported,
}: AcademicBulkImportModalProps) {
  const t = useT()

  const columns = useMemo<BulkImportColumn[]>(
    () => [
      { key: 'uid', title: t('academicBulk.colUid'), width: 130, templateWidth: 18, required: true },
      { key: 'name', title: t('academicBulk.colName'), width: 110, templateWidth: 14, required: true },
      {
        key: 'academic_year',
        title: t('academicBulk.colYear'),
        width: 90,
        templateWidth: 12,
        required: true,
      },
      {
        key: 'semester',
        title: t('academicBulk.colSemester'),
        width: 150,
        templateWidth: 18,
        required: true,
      },
      { key: 'gpa', title: t('academicBulk.colGpa'), width: 90, templateWidth: 10 },
      { key: 'gpa_rank', title: t('academicBulk.colRank'), width: 110, templateWidth: 12 },
      { key: 'failed_count', title: t('academicBulk.colFailed'), width: 110, templateWidth: 12 },
    ],
    [t],
  )

  const guideRows = useMemo<Array<[string, string]>>(
    () => [
      [t('academicBulk.colUid'), t('academicBulk.ruleUid')],
      [t('academicBulk.colName'), t('academicBulk.ruleName')],
      [t('academicBulk.colYear'), t('academicBulk.ruleYear')],
      [t('academicBulk.colSemester'), t('academicBulk.ruleSemester')],
      [t('academicBulk.colGpa'), t('academicBulk.ruleGpa')],
      [t('academicBulk.colRank'), t('academicBulk.ruleRank')],
      [t('academicBulk.colFailed'), t('academicBulk.ruleFailed')],
      [t('academicBulk.guideRow'), t('academicBulk.ruleStartRow', { row: 2 })],
    ],
    [t],
  )

  const rules = useMemo(() => guideRows.map(([, rule]) => rule), [guideRows])

  const text: BulkImportText = {
    download: t('academicBulk.download'),
    downloadHint: t('academicBulk.downloadHint'),
    downloaded: t('academicBulk.downloaded'),
    choose: t('academicBulk.choose'),
    chooseHint: (row) => t('academicBulk.chooseHint', { row }),
    selected: (name) => t('academicBulk.selected', { name }),
    rulesTitle: t('academicBulk.rulesTitle'),
    guideField: t('academicBulk.guideField'),
    guideDesc: t('academicBulk.guideDesc'),
    start: t('academicBulk.startImport'),
    importing: (done, total) => t('academicBulk.importing', { done, total }),
    close: t('common.close'),
    finish: t('common.done'),
    failureTitle: t('academicBulk.failureTitle'),
    colNo: t('academicBulk.colRow'),
    colStatus: t('academicBulk.colStatus'),
    colReason: t('academicBulk.colReason'),
    valid: t('academicBulk.statusPassed'),
    summary: ({ rows, valid, invalid }) =>
      t('academicBulk.parsedSummary', { rows, valid, invalid }),
    done: ({ success, failed }) => t('academicBulk.importDone', { success, failed }),
  }

  /**
   * 解析一行学业成绩数据并做本地校验。
   * @param cells 类型：string[]（已 trim 的单元格文本）；默认值：无；是否必填：必填
   * @param rowNo 类型：number（Excel 行号）；默认值：无；是否必填：必填
   * @returns 类型：BulkImportRow
   */
  const parseRow = (cells: string[], rowNo: number): BulkImportRow => {
    const values = {
      uid: cells[0] ?? '',
      name: cells[1] ?? '',
      academic_year: cells[2] ?? '',
      semester: cells[3] ?? '',
      gpa: cells[4] ?? '',
      gpa_rank: cells[5] ?? '',
      failed_count: cells[6] ?? '',
    }
    const issues: string[] = []
    if (!values.uid) issues.push(t('academicBulk.issueUid'))
    if (!values.name) issues.push(t('academicBulk.issueName'))
    if (!isValidYear(values.academic_year)) issues.push(t('academicBulk.issueYear'))
    if (!values.semester || values.semester.length > ACADEMIC_SEMESTER_MAX_LENGTH) {
      issues.push(t('academicBulk.issueSemester'))
    }
    if (values.gpa && !isValidGpa(values.gpa)) issues.push(t('academicBulk.issueGpa'))
    if (values.gpa_rank && !isPositiveInt(values.gpa_rank)) {
      issues.push(t('academicBulk.issueRank'))
    }
    if (values.failed_count && !isNonNegativeInt(values.failed_count)) {
      issues.push(t('academicBulk.issueFailed'))
    }
    return { key: String(rowNo), rowNo, values, issues }
  }

  /**
   * 提交一行：按学号精确查学生并核对姓名，再写入一条学业成绩记录。
   * @param row 类型：BulkImportRow；默认值：无；是否必填：必填
   * @returns 类型：Promise<string | null>；null 表示成功，字符串为失败原因
   */
  const submitRow = async (row: BulkImportRow): Promise<string | null> => {
    let student
    try {
      student = await getStudent(row.values.uid)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return t('academicBulk.studentNotFound', { uid: row.values.uid })
      }
      throw err
    }
    // 代码要求 38：学号必须附带姓名，系统姓名与填写姓名不一致时拒绝该行
    const systemName = (student.name ?? '').trim()
    if (!systemName || systemName !== row.values.name) {
      return t('academicBulk.nameMismatch', { name: systemName || '—' })
    }
    await applyStudentBatch({
      operations: [
        {
          kind: 'record',
          student_no: row.values.uid,
          record: {
            type: 'academic',
            academic_year: Number(row.values.academic_year),
            semester: row.values.semester,
            gpa: row.values.gpa ? Number(row.values.gpa) : null,
            gpa_rank: row.values.gpa_rank ? Number(row.values.gpa_rank) : null,
            failed_count: row.values.failed_count ? Number(row.values.failed_count) : null,
          },
        },
      ],
    })
    return null
  }

  return (
    <BulkImportModal
      open={open}
      title={t('academicBulk.title')}
      templateFileName={t('academicBulk.templateFileName')}
      sheetName={ACADEMIC_IMPORT_SHEET_NAME}
      guideSheetName={t('academicBulk.guideSheet')}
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
