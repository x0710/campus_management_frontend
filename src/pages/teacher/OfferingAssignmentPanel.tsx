/**
 * 老师端「课程作业」标签页（TeachingOfferingView 的子组件）。
 * 职责：
 * - 先选择教学班，再分页查询本班作业（queryOfferingAssignments → AssignmentInfo）；
 * - 发布作业（标题/说明/截止时间，due_at 由 DatePicker 转 Unix 秒）；
 * - 延期作业（extendCourseAssignmentDeadline）；
 * - 查看提交名单（queryCourseAssignmentSubmissions）并逐条批阅（reviewCourseSubmission）。
 * 批阅提交时回传「打开批阅弹窗时看到的 revision」，避免并发提交导致批阅错版本。
 * 所有写操作成功后强制刷新作业列表与提交名单（代码要求 25），并刷新本教学班列表数据。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { assignments as assignmentImport } from '../../utils/transfer/academic'
import { allPages } from '../../utils/transfer/exportRows'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Table,
  Tooltip,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import dayjs, { type Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  extendCourseAssignmentDeadline,
  publishCourseAssignment,
  queryCourseAssignmentSubmissions,
  queryOfferingAssignments,
  reviewCourseSubmission,
} from '../../api/courseAssignments'
import type {
  AssignmentInfo,
  CourseAssignmentSubmission,
} from '../../api/types/courseAssignments'
import type { CourseOfferingDetail } from '../../api/types/courseOfferings'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useRequestSequence } from '../../composables/useRequestSequence'
import {
  ASSIGNMENT_DUE_FORMAT,
  TEACHING_ASSIGNMENT_PAGE_SIZE,
  formatTeachingTimestamp,
} from '../../config/teachingOfferings'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'

/** 作业列表查询参数（教学班 + 分页） */
interface AssignmentListQuery {
  page: number
  page_size: number
}

/** 发布作业表单值 */
interface PublishAssignmentValues {
  title: string
  instructions: string
  due_at: Dayjs
}

/** 延期表单值 */
interface ExtendAssignmentValues {
  due_at: Dayjs
}

/** 批阅表单值 */
interface ReviewValues {
  score: number
  feedback?: string
}

interface OfferingAssignmentPanelProps {
  /** 教学班下拉数据（来自教学班列表，含课程与学期信息） */
  offerings: CourseOfferingDetail[]
  /** 教学班列表是否正在加载（用于下拉 loading 与避免误清空选择） */
  offeringsLoading: boolean
  /** 教学班列表是否加载失败（用于下拉提示） */
  offeringsError?: string | null
}

/**
 * 课程作业标签页：教学班选择 + 作业列表 + 发布/延期/提交名单/批阅。
 * @param { offerings, offeringsLoading, offeringsError } 类型：OfferingAssignmentPanelProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function OfferingAssignmentPanel({
  offerings,
  offeringsLoading,
  offeringsError,
}: OfferingAssignmentPanelProps) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()

  const [offeringId, setOfferingId] = useState<number | null>(null)

  // 作业列表分页状态
  const [assignmentPage, setAssignmentPage] = useState(1)
  const [assignments, setAssignments] = useState<AssignmentInfo[]>([])
  const [assignmentTotal, setAssignmentTotal] = useState(0)
  const [assignmentLoading, setAssignmentLoading] = useState(false)
  const [assignmentError, setAssignmentError] = useState<string | null>(null)
  const [assignmentReload, setAssignmentReload] = useState(0)
  const assignmentForceRef = useRef(false)
  const assignmentRequests = useRequestSequence()

  // 发布 / 延期弹窗
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publishForm] = Form.useForm<PublishAssignmentValues>()
  const [extendTarget, setExtendTarget] = useState<AssignmentInfo | null>(null)
  const [extending, setExtending] = useState(false)
  const [extendForm] = Form.useForm<ExtendAssignmentValues>()

  // 提交名单弹窗
  const [submissionTarget, setSubmissionTarget] = useState<AssignmentInfo | null>(null)
  const [submissionPage, setSubmissionPage] = useState(1)
  const [submissions, setSubmissions] = useState<CourseAssignmentSubmission[]>([])
  const [submissionTotal, setSubmissionTotal] = useState(0)
  const [submissionLoading, setSubmissionLoading] = useState(false)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [submissionReload, setSubmissionReload] = useState(0)
  const submissionForceRef = useRef(false)
  const submissionRequests = useRequestSequence()

  // 批阅弹窗：reviewTarget 即「打开时看到的提交行」，其 revision 用于回传
  const [reviewTarget, setReviewTarget] = useState<CourseAssignmentSubmission | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [reviewForm] = Form.useForm<ReviewValues>()

  /** 教学班下拉选项：ID + 课程代码/名称 + 学期，便于区分同名课程 */
  const offeringOptions = useMemo(
    () =>
      offerings.map((offering) => ({
        value: offering.id,
        label: `#${offering.id} ${
          offering.course_code ? `${offering.course_code} ` : ''
        }${offering.course_name} · ${offering.semester}`,
      })),
    [offerings],
  )

  // 教学班列表刷新后若当前所选已不存在，清空选择（加载中不误判）
  useEffect(() => {
    if (offeringId === null || offeringsLoading) return
    if (!offerings.some((offering) => offering.id === offeringId)) setOfferingId(null)
  }, [offerings, offeringsLoading, offeringId])

  // 加载本班作业（分页；手动刷新强制绕过会话缓存）
  useEffect(() => {
    if (offeringId === null) {
      setAssignments([])
      setAssignmentTotal(0)
      setAssignmentError(null)
      setAssignmentLoading(false)
      return
    }
    const isCurrent = assignmentRequests.begin()
    const force = assignmentForceRef.current
    assignmentForceRef.current = false
    const query: AssignmentListQuery = {
      page: assignmentPage,
      page_size: TEACHING_ASSIGNMENT_PAGE_SIZE,
    }
    setAssignmentLoading(true)
    setAssignmentError(null)
    void queryOfferingAssignments(offeringId, query, force)
      .then((res) => {
        if (!isCurrent()) return
        setAssignments(res.data)
        setAssignmentTotal(res.total)
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setAssignmentError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (isCurrent()) setAssignmentLoading(false)
      })
  }, [offeringId, assignmentPage, assignmentReload, t, assignmentRequests])

  // 打开提交名单时回到第一页
  const openSubmissions = useCallback((assignment: AssignmentInfo) => {
    setSubmissionPage(1)
    setSubmissionTarget(assignment)
  }, [])

  // 加载提交名单（分页；批阅后强制刷新）
  useEffect(() => {
    if (!submissionTarget) {
      setSubmissions([])
      setSubmissionTotal(0)
      setSubmissionError(null)
      setSubmissionLoading(false)
      return
    }
    const isCurrent = submissionRequests.begin()
    const force = submissionForceRef.current
    submissionForceRef.current = false
    setSubmissionLoading(true)
    setSubmissionError(null)
    void queryCourseAssignmentSubmissions(
      submissionTarget.id,
      { page: submissionPage, page_size: TEACHING_ASSIGNMENT_PAGE_SIZE },
      force,
    )
      .then((res) => {
        if (!isCurrent()) return
        setSubmissions(res.data)
        setSubmissionTotal(res.total)
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setSubmissionError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (isCurrent()) setSubmissionLoading(false)
      })
  }, [submissionTarget, submissionPage, submissionReload, t, submissionRequests])

  // 延期弹窗打开时用当前截止时间回填
  useEffect(() => {
    if (!extendTarget) return
    extendForm.setFieldsValue({ due_at: dayjs(extendTarget.due_at * 1000) })
  }, [extendTarget, extendForm])

  // 批阅弹窗打开时回填已有得分/评语；revision 固定取此行
  useEffect(() => {
    if (!reviewTarget) return
    reviewForm.setFieldsValue({
      score: reviewTarget.score ?? undefined,
      feedback: reviewTarget.feedback ?? '',
    })
  }, [reviewTarget, reviewForm])

  /** 强制刷新本班作业列表（写操作后调用） */
  const refreshAssignments = useCallback(() => {
    assignmentForceRef.current = true
    setAssignmentReload((seq) => seq + 1)
  }, [])

  /** 强制刷新提交名单（批阅后调用） */
  const refreshSubmissions = useCallback(() => {
    submissionForceRef.current = true
    setSubmissionReload((seq) => seq + 1)
  }, [])

  // 发布弹窗打开时初始化：默认截止时间为 7 天后
  useEffect(() => {
    if (!publishOpen) return
    publishForm.resetFields()
    publishForm.setFieldsValue({ due_at: dayjs().add(7, 'day') })
  }, [publishOpen, publishForm])

  /** 打开发布作业弹窗 */
  const openPublish = useCallback(() => {
    setPublishOpen(true)
  }, [])

  /** 发布作业：成功后回到第 1 页并强制刷新列表 */
  const submitPublish = useCallback(async () => {
    if (offeringId === null) return
    let values: PublishAssignmentValues
    try {
      values = await publishForm.validateFields()
    } catch {
      return
    }
    setPublishing(true)
    try {
      await publishCourseAssignment(offeringId, {
        title: values.title.trim(),
        instructions: values.instructions.trim(),
        due_at: values.due_at.unix(),
      })
      message.success(t('teachingOffering.assignmentPublishSuccess'))
      setPublishOpen(false)
      setAssignmentPage(1)
      refreshAssignments()
    } catch (err) {
      reportError(err)
    } finally {
      setPublishing(false)
    }
  }, [offeringId, publishForm, message, t, refreshAssignments, reportError])

  /** 延期作业：成功后强制刷新作业列表 */
  const submitExtend = useCallback(async () => {
    if (!extendTarget) return
    let values: ExtendAssignmentValues
    try {
      values = await extendForm.validateFields()
    } catch {
      return
    }
    setExtending(true)
    try {
      await extendCourseAssignmentDeadline(extendTarget.id, {
        due_at: values.due_at.unix(),
      })
      message.success(t('teachingOffering.assignmentExtendSuccess'))
      setExtendTarget(null)
      refreshAssignments()
    } catch (err) {
      reportError(err)
    } finally {
      setExtending(false)
    }
  }, [extendTarget, extendForm, message, t, refreshAssignments, reportError])

  /**
   * 批阅提交：revision 取「打开批阅弹窗时的 reviewTarget.revision」，
   * 不重新从列表读取，保证服务端校验的是教师实际看到的版本。
   */
  const submitReview = useCallback(async () => {
    if (!submissionTarget || !reviewTarget) return
    let values: ReviewValues
    try {
      values = await reviewForm.validateFields()
    } catch {
      return
    }
    setReviewing(true)
    try {
      await reviewCourseSubmission(submissionTarget.id, reviewTarget.student_id, {
        revision: reviewTarget.revision,
        score: values.score,
        feedback: values.feedback?.trim() || undefined,
      })
      message.success(t('teachingOffering.reviewSuccess'))
      setReviewTarget(null)
      refreshSubmissions()
      refreshAssignments()
    } catch (err) {
      reportError(err)
    } finally {
      setReviewing(false)
    }
  }, [
    submissionTarget,
    reviewTarget,
    reviewForm,
    message,
    t,
    refreshSubmissions,
    refreshAssignments,
    reportError,
  ])

  const assignmentColumns = useMemo<ColumnsType<AssignmentInfo>>(
    () => [
      {
        title: t('teachingOffering.assignmentColId'),
        dataIndex: 'id',
        key: 'id',
        width: 76,
      },
      {
        title: t('teachingOffering.assignmentColTitle'),
        dataIndex: 'title',
        key: 'title',
        width: 220,
        ellipsis: true,
        render: (value: string) => <span title={value}>{value}</span>,
      },
      {
        title: t('teachingOffering.assignmentColInstructions'),
        dataIndex: 'instructions',
        key: 'instructions',
        ellipsis: true,
        render: (value: string) => (
          <Tooltip title={value}>
            <span className="teaching-offering-clamp">{value}</span>
          </Tooltip>
        ),
      },
      {
        title: t('teachingOffering.assignmentColDue'),
        dataIndex: 'due_at',
        key: 'due_at',
        width: 168,
        render: (value: number) => formatTeachingTimestamp(value),
      },
      {
        title: t('teachingOffering.assignmentColCreated'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 168,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('teachingOffering.assignmentColActions'),
        key: 'actions',
        width: 210,
        render: (_, record) => (
          <div className="teaching-offering-actions">
            <Button type="link" size="small" onClick={() => setExtendTarget(record)}>
              {t('teachingOffering.assignmentExtend')}
            </Button>
            <Button type="link" size="small" onClick={() => openSubmissions(record)}>
              {t('teachingOffering.assignmentSubmissions')}
            </Button>
          </div>
        ),
      },
    ],
    [t, locale, openSubmissions],
  )

  const submissionColumns = useMemo<ColumnsType<CourseAssignmentSubmission>>(
    () => [
      {
        title: t('teachingOffering.submissionColStudent'),
        dataIndex: 'name',
        key: 'name',
        width: 120,
        render: (value: string | null | undefined, record) =>
          value || `#${record.student_id}`,
      },
      {
        title: t('teachingOffering.submissionColStudentNo'),
        dataIndex: 'student_no',
        key: 'student_no',
        width: 130,
        render: (value: string | null | undefined) => value || '—',
      },
      {
        title: t('teachingOffering.submissionColAnswer'),
        dataIndex: 'answer',
        key: 'answer',
        width: 260,
        render: (value: string | null | undefined) =>
          value ? (
            <Tooltip title={value}>
              <Typography.Paragraph
                className="teaching-offering-clamp"
                style={{ marginBottom: 0 }}
                ellipsis={{ rows: 2 }}
              >
                {value}
              </Typography.Paragraph>
            </Tooltip>
          ) : (
            <Typography.Text type="secondary">
              {t('teachingOffering.noAnswer')}
            </Typography.Text>
          ),
      },
      {
        title: t('teachingOffering.submissionColRevision'),
        dataIndex: 'revision',
        key: 'revision',
        width: 84,
        align: 'center',
      },
      {
        title: t('teachingOffering.submissionColScore'),
        dataIndex: 'score',
        key: 'score',
        width: 88,
        align: 'center',
        render: (value: number | null | undefined) =>
          value === null || value === undefined ? '—' : value,
      },
      {
        title: t('teachingOffering.submissionColFeedback'),
        dataIndex: 'feedback',
        key: 'feedback',
        width: 200,
        ellipsis: true,
        render: (value: string | null | undefined) => value || '—',
      },
      {
        title: t('teachingOffering.submissionColSubmittedAt'),
        dataIndex: 'submitted_at',
        key: 'submitted_at',
        width: 168,
        render: (value: string | null | undefined) =>
          formatDateTime(value ?? null, locale),
      },
      {
        title: t('teachingOffering.submissionColActions'),
        key: 'actions',
        width: 96,
        render: (_, record) => (
          <Button type="link" size="small" onClick={() => setReviewTarget(record)}>
            {t('teachingOffering.submissionReview')}
          </Button>
        ),
      },
    ],
    [t, locale],
  )

  const selectedOffering = useMemo(
    () => offerings.find((offering) => offering.id === offeringId) ?? null,
    [offerings, offeringId],
  )

  return (
    <div className="teaching-offering-tabpane">
      <div className="approval-toolbar page-fixed-toolbar teaching-offering-toolbar">
        <Select<number>
          className="teaching-offering-offering-select"
          value={offeringId ?? undefined}
          placeholder={t('teachingOffering.assignmentOfferingPlaceholder')}
          options={offeringOptions}
          loading={offeringsLoading}
          showSearch
          optionFilterProp="label"
          status={offeringsError ? 'error' : undefined}
          onChange={(value) => {
            setOfferingId(value)
            setAssignmentPage(1)
          }}
          notFoundContent={
            offeringsLoading ? t('common.loading') : t('teachingOffering.assignmentNoOfferings')
          }
        />
        {offeringId !== null && <DataTransfer key={offeringId} spec={assignmentImport(offeringId)}
          rows={allPages(p => queryOfferingAssignments(offeringId, p, true))}
          onImported={refreshAssignments} />}
        <Button
          type="primary"
          icon={<PlusOutlined />}
          disabled={offeringId === null}
          onClick={openPublish}
        >
          {t('teachingOffering.assignmentPublish')}
        </Button>
        <Button
          icon={<ReloadOutlined />}
          disabled={offeringId === null}
          loading={assignmentLoading}
          onClick={refreshAssignments}
        >
          {t('common.refresh')}
        </Button>
      </div>

      {!selectedOffering ? (
        <div className="teaching-offering-empty">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              offeringsError ?? t('teachingOffering.assignmentSelectHint')
            }
          />
        </div>
      ) : (
        <div className="data-scroll">
          {assignmentError ? (
            <ErrorState message={assignmentError} onRetry={refreshAssignments} />
          ) : (
            <Table<AssignmentInfo>
              rowKey="id"
              size="small"
              loading={assignmentLoading}
              columns={assignmentColumns}
              dataSource={assignments}
              locale={{ emptyText: t('teachingOffering.assignmentEmpty') }}
              scroll={{ x: 980 }}
              pagination={{
                current: assignmentPage,
                pageSize: TEACHING_ASSIGNMENT_PAGE_SIZE,
                total: assignmentTotal,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (total: number) =>
                  formatPaginationTotal(t, total, TEACHING_ASSIGNMENT_PAGE_SIZE),
                onChange: (page: number) => setAssignmentPage(page),
              }}
            />
          )}
        </div>
      )}

      {/* 发布作业 */}
      <Modal
        open={publishOpen}
        title={t('teachingOffering.assignmentPublishTitle')}
        width={640}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={publishing}
        onOk={() => void submitPublish()}
        onCancel={() => setPublishOpen(false)}
        destroyOnHidden
      >
        <Form form={publishForm} layout="vertical">
          <Form.Item
            name="title"
            label={t('teachingOffering.assignmentTitle')}
            rules={[
              { required: true, message: t('teachingOffering.assignmentTitleRequired') },
            ]}
          >
            <Input maxLength={200} showCount />
          </Form.Item>
          <Form.Item
            name="instructions"
            label={t('teachingOffering.assignmentInstructions')}
            rules={[
              {
                required: true,
                message: t('teachingOffering.assignmentInstructionsRequired'),
              },
            ]}
          >
            <Input.TextArea rows={5} maxLength={10000} showCount />
          </Form.Item>
          <Form.Item
            name="due_at"
            label={t('teachingOffering.assignmentDue')}
            rules={[{ required: true, message: t('teachingOffering.assignmentDueRequired') }]}
          >
            <DatePicker
              showTime
              style={{ width: '100%' }}
              format={ASSIGNMENT_DUE_FORMAT}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 延期 */}
      <Modal
        open={extendTarget !== null}
        title={t('teachingOffering.assignmentExtendTitle')}
        width={480}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={extending}
        onOk={() => void submitExtend()}
        onCancel={() => setExtendTarget(null)}
        destroyOnHidden
      >
        <Form form={extendForm} layout="vertical">
          <Form.Item
            name="due_at"
            label={t('teachingOffering.assignmentDue')}
            rules={[{ required: true, message: t('teachingOffering.assignmentDueRequired') }]}
          >
            <DatePicker
              showTime
              style={{ width: '100%' }}
              format={ASSIGNMENT_DUE_FORMAT}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 提交名单 */}
      <Modal
        open={submissionTarget !== null}
        title={`${t('teachingOffering.submissionsTitle')}${
          submissionTarget ? ` · ${submissionTarget.title}` : ''
        }`}
        width={1120}
        footer={<Button onClick={() => setSubmissionTarget(null)}>{t('common.close')}</Button>}
        onCancel={() => setSubmissionTarget(null)}
      >
        {submissionTarget && <DataTransfer key={submissionTarget.id} name={['作业提交名单', 'Submissions']}
          disabled={submissionLoading || !!submissionError}
          fields={{ student_id: '学生 ID', student_no: '学号', name: '姓名', revision: '版本', score: '分数',
            feedback: '评语', submitted_at: '提交时间', reviewed_at: '批阅时间' }}
          rows={allPages(p => queryCourseAssignmentSubmissions(submissionTarget.id, p, true))} />}
        {submissionError ? (
          <ErrorState message={submissionError} onRetry={refreshSubmissions} />
        ) : (
          <Table<CourseAssignmentSubmission>
            rowKey={(record) => `${record.student_id}:${record.revision}`}
            size="small"
            loading={submissionLoading}
            columns={submissionColumns}
            dataSource={submissions}
            locale={{ emptyText: t('teachingOffering.submissionEmpty') }}
            scroll={{ x: 1100 }}
            pagination={{
              current: submissionPage,
              pageSize: TEACHING_ASSIGNMENT_PAGE_SIZE,
              total: submissionTotal,
              showSizeChanger: false,
              showQuickJumper: true,
              showTotal: (total: number) =>
                formatPaginationTotal(t, total, TEACHING_ASSIGNMENT_PAGE_SIZE),
              onChange: (page: number) => setSubmissionPage(page),
            }}
          />
        )}
      </Modal>

      {/* 批阅：revision 来自 reviewTarget（打开时看到的版本） */}
      <Modal
        open={reviewTarget !== null}
        title={t('teachingOffering.reviewTitle')}
        width={560}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={reviewing}
        onOk={() => void submitReview()}
        onCancel={() => setReviewTarget(null)}
        destroyOnHidden
      >
        {reviewTarget && (
          <>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
              {t('teachingOffering.reviewRevisionHint', {
                revision: reviewTarget.revision,
                student:
                  reviewTarget.name || `#${reviewTarget.student_id}`,
              })}
            </Typography.Paragraph>
            <Form form={reviewForm} layout="vertical">
              <Form.Item
                name="score"
                label={t('teachingOffering.reviewScore')}
                rules={[
                  { required: true, message: t('teachingOffering.reviewScoreRequired') },
                ]}
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  max={100}
                  precision={0}
                />
              </Form.Item>
              <Form.Item name="feedback" label={t('teachingOffering.reviewFeedback')}>
                <Input.TextArea rows={4} maxLength={2000} showCount />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>
    </div>
  )
}
