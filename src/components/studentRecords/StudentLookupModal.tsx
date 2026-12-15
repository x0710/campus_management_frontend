/**
 * 按学号批量查档弹窗（POST /api/students/batch/lookup）。
 *
 * 输入多个学号（换行 / 逗号 / 空格分隔），查询后只展示已建档学生，
 * 并给出未建档学号数量与清单；双击结果行可查看该学生的完整档案。
 * 请求支持 AbortSignal 取消，弹窗关闭或组件卸载时中止在途请求。
 */
import { App as AntdApp, Alert, Button, Input, Modal, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractErrorReason } from '../../api/common'
import { lookupStudents } from '../../api/students'
import type { StudentLookupItem } from '../../api/types/students'
import {
  STUDENT_BATCH_LOOKUP_MAX,
  STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
  STUDENT_STATUS_COLOR,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { useT } from '../../i18n'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { normalizeGender } from '../../utils/gender'
import { formatPaginationTotal } from '../../utils/pagination'
import { parseStudentNumbers } from '../../utils/studentRecords'
import ErrorState from '../ErrorState'

/**
 * 批量查档弹窗：输入学号 → 查询 → 展示已建档学生列表。
 * @param props 类型：{ onClose: () => void; onOpenStudent: (studentNo: string) => void }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function StudentLookupModal({
  onClose,
  onOpenStudent,
}: {
  /** 关闭弹窗 */
  onClose: () => void
  /** 打开某个学生的档案详情 */
  onOpenStudent: (studentNo: string) => void
}) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [raw, setRaw] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<StudentLookupItem[] | null>(null)
  const [submittedNumbers, setSubmittedNumbers] = useState<string[]>([])
  const [resultPageSize, setResultPageSize] = useState(20)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  /** 查询：校验数量后调用批量查档接口，失败展示带状态码的错误 */
  const submit = useCallback(async () => {
    const numbers = parseStudentNumbers(raw)
    if (numbers.length === 0) {
      message.warning(t('studentRecords.batchLookupEmpty'))
      return
    }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    setResult(null)
    setSubmittedNumbers(numbers)
    try {
      const found = await lookupStudents({ student_nos: numbers }, controller.signal)
      if (controller.signal.aborted) return
      setResult(found)
    } catch (err) {
      if (controller.signal.aborted) return
      setError(extractErrorReason(err, t))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [raw, message, t])

  /** 未建档学号：提交的学号中未出现在返回结果里的部分 */
  const missingNumbers = useMemo(() => {
    if (result === null) return []
    const found = new Set(result.map((item) => item.student_no))
    return submittedNumbers.filter((no) => !found.has(no))
  }, [result, submittedNumbers])

  const columns = useMemo<ColumnsType<StudentLookupItem>>(
    () => [
      {
        title: t('studentRecords.batchRecordStudentNo'),
        dataIndex: 'student_no',
        key: 'student_no',
        width: 150,
      },
      {
        title: t('studentRecords.batchRecordStudentName'),
        dataIndex: 'name',
        key: 'name',
        width: 130,
        render: (name: string | null) => name || '—',
      },
      {
        title: t('studentRecords.gender'),
        dataIndex: 'gender',
        key: 'gender',
        width: 90,
        render: (value: string | null) => {
          const normalized = normalizeGender(value)
          if (!normalized) return value?.trim() || '—'
          return t(normalized === 'male' ? 'profile.male' : 'profile.female')
        },
      },
      {
        title: t('studentRecords.status'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        render: (status: StudentLookupItem['status']) => (
          <Tag color={STUDENT_STATUS_COLOR[status] ?? 'default'}>
            {getStudentStatusLabel(status, t)}
          </Tag>
        ),
      },
      {
        title: t('studentRecords.enrollmentYear'),
        dataIndex: 'enrollment_year',
        key: 'enrollment_year',
        width: 110,
      },
      {
        title: t('studentRecords.graduationYear'),
        dataIndex: 'graduation_year',
        key: 'graduation_year',
        width: 110,
      },
      {
        title: t('studentRecords.userId'),
        dataIndex: 'user_id',
        key: 'user_id',
        width: 110,
      },
    ],
    [t],
  )

  const missingPreview =
    missingNumbers.slice(0, 50).join(t('studentRecords.listSeparator')) +
    (missingNumbers.length > 50 ? '…' : '')

  return (
    <Modal
      open
      title={t('studentRecords.batchLookupTitle')}
      width={920}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
      onCancel={onClose}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        title={t('studentRecords.batchLookupHint', {
          max: STUDENT_BATCH_LOOKUP_MAX,
        })}
        style={{ marginBottom: 12 }}
      />
      <Input.TextArea
        rows={5}
        value={raw}
        placeholder={t('studentRecords.batchLookupPlaceholder')}
        onChange={(event) => setRaw(event.target.value)}
        disabled={loading}
      />
      <div style={{ margin: '12px 0', display: 'flex', justifyContent: 'flex-end' }}>
        <Button type="primary" loading={loading} onClick={() => void submit()}>
          {t('studentRecords.batchLookupSubmit')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={() => void submit()} />
      ) : result !== null ? (
        <>
          <Alert
            type={missingNumbers.length > 0 ? 'warning' : 'success'}
            showIcon
            title={t('studentRecords.batchLookupSummary', {
              input: submittedNumbers.length,
              found: result.length,
              missing: missingNumbers.length,
            })}
            description={
              missingNumbers.length > 0
                ? t('studentRecords.batchLookupMissing', { list: missingPreview })
                : undefined
            }
            style={{ marginBottom: 12 }}
          />
          <Table<StudentLookupItem>
            rowKey="student_no"
            size="small"
            columns={columns}
            dataSource={result}
            locale={{ emptyText: t('common.noData') }}
            scroll={{ x: 800 }}
            pagination={{
              pageSize: resultPageSize,
              showSizeChanger: true,
              pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
              showQuickJumper: true,
              showTotal: (total: number) =>
                formatPaginationTotal(t, total, resultPageSize),
              onShowSizeChange: (_current: number, size: number) =>
                setResultPageSize(size),
            }}
            onRow={(record) => ({
              onDoubleClick: (event) => {
                if (isEntryActionTarget(event.target)) return
                onOpenStudent(record.student_no)
              },
              title: t('studentRecords.batchLookupRowHint'),
              style: { cursor: 'pointer' },
            })}
          />
        </>
      ) : null}
    </Modal>
  )
}
