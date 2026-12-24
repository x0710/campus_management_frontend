import DataTransfer from '../../../components/transfer/DataTransfer'
import { allPages } from '../../../utils/transfer/exportRows'
import { unix } from '../../../utils/transfer/fields'
import { ReloadOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Input, Modal, Pagination, Select, Skeleton, Space, Statistic, Tag } from 'antd'
import ResponsiveTable, { type ListColumn } from '../../../components/ResponsiveTable'
import { useQueryResult } from '../../../hooks/useQueryResult'
import { useRequestSequence } from '../../../composables/useRequestSequence'
import { formatUnix } from '../../../utils/datetime'
import type { AssignmentInfo } from '../../../api/types/courseAssignments'
import axios from 'axios'
import { useCallback, useMemo, useState } from 'react'

import { extractErrorReason } from '../../../api/common'
import { getMyCourseSubmission, queryMyCourseAssignments, submitCourseAssignment } from '../../../api/courseAssignments'
import type { CourseAssignmentSubmission, SubmissionStatus } from '../../../api/types/courseAssignments'
import ErrorState from '../../../components/ErrorState'
import { ASSIGNMENT_ANSWER_MAX_LENGTH, LEARNING_PAGE_SIZE } from '../../../config/learning'
import { useT } from '../../../i18n'
import { useSettingsStore } from '../../../store/settings'
import { formatDateTime } from '../../../utils/datetime'
import { formatPaginationTotal } from '../../../utils/pagination'

/** 课程作业面板 */
export default function AssignmentsPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<SubmissionStatus | 'all'>('all')

  const [selected, setSelected] = useState<AssignmentInfo | null>(null)
  const [submission, setSubmission] = useState<CourseAssignmentSubmission | null>(null)
  const [submissionLoading, setSubmissionLoading] = useState(false)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const filters = useMemo(() => status === 'all' ? {} : { status }, [status])
  const query = useCallback((force: boolean) => queryMyCourseAssignments({
    ...filters, page, page_size: LEARNING_PAGE_SIZE,
  }, force), [page, filters])
  const { data, loading, error, refresh } = useQueryResult(query)
  const { data: items = [], total = 0 } = data ?? {}
  const details = useRequestSequence()

  const openDetail = async (assignment: AssignmentInfo) => {
    const isCurrent = details.begin()
    setSelected(assignment)
    setSubmission(null)
    setAnswer('')
    setSubmissionError(null)
    setSubmissionLoading(true)
    try {
      const result = await getMyCourseSubmission(assignment.id)
      if (!isCurrent()) return
      setSubmission(result)
      setAnswer(result.answer ?? '')
    } catch (err) {
      if (!isCurrent()) return
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      if (!(axios.isAxiosError(err) && err.response?.status === 404)) {
        setSubmissionError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setSubmissionLoading(false)
    }
  }

  const submit = async () => {
    if (!selected) return
    if (!answer.trim()) {
      message.warning(t('learningCenter.answerRequired'))
      return
    }
    const isCurrent = details.begin()
    setSubmitting(true)
    try {
      await submitCourseAssignment(selected.id, { answer })
      message.success(t('learningCenter.answerSubmitted'))
      if (isCurrent()) await openDetail(selected)
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  const columns: ListColumn<AssignmentInfo>[] = [
    {
      title: t('learningCenter.colAssignment'),
      dataIndex: 'title',
      key: 'title',
      render: (value: string) => <strong>{value}</strong>,
    },
    {
      title: t('learningCenter.colCourse'),
      dataIndex: 'course_name',
      key: 'course_name',
      width: 180,
    },
    {
      title: t('learningCenter.colSemester'),
      dataIndex: 'semester',
      key: 'semester',
      width: 130,
    },
    {
      title: t('learningCenter.colDueAt'),
      dataIndex: 'due_at',
      key: 'due_at',
      width: 170,
      render: (value: number) => formatUnix(value, locale),
    },
    {
      title: t('learningCenter.colAction'),
      key: 'action',
      width: 130,
      render: (_, record) => (
        <Button size="small" type="link" onClick={() => void openDetail(record)}>
          {t('learningCenter.viewAssignment')}
        </Button>
      ),
    },
  ]

  const reviewed = submission?.reviewed_at != null

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div className="learning-toolbar">
        <Select
          value={status}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
          style={{ width: 160 }}
          options={[
            { value: 'all', label: t('learningCenter.assignmentFilterAll') },
            { value: 'pending', label: t('learningCenter.submission_pending') },
            { value: 'submitted', label: t('learningCenter.submission_submitted') },
            { value: 'reviewed', label: t('learningCenter.submission_reviewed') },
          ]}
        />
        <DataTransfer disabled={loading || !!error} name={['课程作业', 'Assignments']}
          fields={{ id: '作业 ID', course_name: '课程', semester: '学期', title: '标题', instructions: '作业说明', due_at: unix(['截止时间', 'Due at']) }}
          rows={allPages(p => queryMyCourseAssignments({ ...filters, ...p }, true))} />
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          <ResponsiveTable<AssignmentInfo>
            rowKey="id"
            scroll={{ x: 820 }}
            size="small"
            loading={loading}
            columns={columns}
            dataSource={items}
            pagination={false}
            locale={{ emptyText: t('learningCenter.assignmentsEmpty') }}
          />
          {total > LEARNING_PAGE_SIZE && (
            <div className="learning-pagination">
              <Pagination
                current={page}
                pageSize={LEARNING_PAGE_SIZE}
                total={total}
                showSizeChanger={false}
                showQuickJumper
                showTotal={(n: number) => formatPaginationTotal(t, n, LEARNING_PAGE_SIZE)}
                onChange={setPage}
              />
            </div>
          )}
        </>
      )}
      <Modal
        title={selected?.title ?? t('learningCenter.viewAssignment')}
        open={selected !== null}
        onCancel={() => { details.invalidate(); setSelected(null) }}
        footer={null}
        width={720}
        destroyOnHidden
      >
        {selected && (
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <div className="learning-assignment-meta">
              <Tag color="blue">{selected.course_name}</Tag>
              <Tag>{selected.semester}</Tag>
              <span>{t('learningCenter.dueAtLabel')}: {formatUnix(selected.due_at, locale)}</span>
            </div>
            <p className="learning-assignment-instructions">{selected.instructions}</p>
            {submissionLoading ? (
              <Skeleton active paragraph={{ rows: 3 }} />
            ) : submissionError ? (
              <ErrorState message={submissionError} onRetry={() => void openDetail(selected)} />
            ) : (
              <>
                {submission?.submitted_at && (
                  <div className="learning-assignment-meta">
                    <Tag color="processing">
                      {t('learningCenter.submittedAt', {
                        time: formatDateTime(submission.submitted_at, locale),
                      })}
                    </Tag>
                    {reviewed && (
                      <Tag color="green">
                        {t('learningCenter.reviewedAt', {
                          time: formatDateTime(submission.reviewed_at ?? null, locale),
                        })}
                      </Tag>
                    )}
                  </div>
                )}
                {reviewed && (
                  <div className="learning-assignment-review">
                    <Statistic title={t('learningCenter.score')} value={submission?.score ?? '—'} />
                    <div>
                      <div className="learning-assignment-label">{t('learningCenter.feedback')}</div>
                      <p>{submission?.feedback || t('learningCenter.noFeedback')}</p>
                    </div>
                  </div>
                )}
                <Input.TextArea
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  rows={6}
                  maxLength={ASSIGNMENT_ANSWER_MAX_LENGTH}
                  showCount
                  disabled={reviewed}
                  placeholder={t('learningCenter.answerPlaceholder')}
                />
                {!reviewed && (
                  <div className="learning-assignment-actions">
                    <Button type="primary" loading={submitting} onClick={() => void submit()}>
                      {t('learningCenter.submitAnswer')}
                    </Button>
                  </div>
                )}
              </>
            )}
          </Space>
        )}
      </Modal>
    </Space>
  )
}
