/**
 * 学生端「学习中心」。
 *
 * 汇总三块与学生本人学习相关的真实接口：
 * - 学分进度：GET /api/me/learning/credits、PUT /api/me/learning/credit-goal；
 * - 学习任务：GET/POST/PUT/DELETE /api/me/learning/tasks；
 * - 课程作业：GET /api/course-assignments/mine、GET/PUT /api/course-assignments/{id}/submission。
 *
 * 三个 Tab 各自独立加载与重试，单个接口失败不影响其他 Tab；写操作后强制刷新对应列表。
 */
import {
  CheckCircleOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Popconfirm,
  Progress,
  Select,
  Skeleton,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { extractErrorReason } from '../../api/common'
import {
  createLearningSchedule,
  createLearningTask,
  deleteLearningSchedule,
  deleteLearningTask,
  getLearningCredits,
  queryLearningSchedules,
  queryLearningTasks,
  setLearningCreditGoal,
  updateLearningSchedule,
  updateLearningTask,
} from '../../api/learning'
import {
  getMyCourseSubmission,
  queryMyCourseAssignments,
  submitCourseAssignment,
} from '../../api/courseAssignments'
import type {
  CreditProgress,
  LearningTask,
  Schedule,
  ScheduleInput,
  TaskInput,
} from '../../api/types/learning'
import type {
  CourseAssignmentSubmission,
  SubmissionStatus,
} from '../../api/types/courseAssignments'
import type { PaginatedResponse } from '../../api/types/common'
import ErrorState from '../../components/ErrorState'
import {
  ASSIGNMENT_ANSWER_MAX_LENGTH,
  CREDIT_TARGET_MAX,
  CREDIT_TARGET_MIN,
  LEARNING_PAGE_SIZE,
  LEARNING_TASK_KINDS,
  LEARNING_TASK_KIND_COLOR,
  LEARNING_TASK_NOTES_MAX_LENGTH,
} from '../../config/learning'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'
import { getCurrentSemester } from '../../utils/semester'

/** 后端作业列表项（swagger AssignmentInfo；接口层目前返回 unknown，这里按已知字段断言） */
interface MyAssignment {
  id: number
  offering_id: number
  semester: string
  course_name: string
  title: string
  instructions: string
  due_at: number
  created_at: string
}

/** Unix 秒 → 本地时间 */
function formatUnix(value: number | null | undefined, locale: 'zh' | 'en'): string {
  if (!value) return '—'
  return formatDateTime(new Date(value * 1000).toISOString(), locale)
}

/** 任务表单字段 */
interface TaskFormValues {
  title: string
  course_name: string
  kind: string
  due_at: Dayjs
  completed: boolean
  notes?: string
}

/** 学分进度面板 */
function CreditsPanel() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [credits, setCredits] = useState<CreditProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalDraft, setGoalDraft] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        setCredits(await getLearningCredits(force))
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void load()
  }, [load])

  const earned = Number(credits?.earned_credit ?? 0)
  const target = credits?.target_credit ? Number(credits.target_credit) : null
  const percent =
    target && target > 0 ? Math.min(100, Math.round((earned / target) * 100)) : 0

  const saveGoal = async () => {
    setSaving(true)
    try {
      await setLearningCreditGoal({
        target_credit: goalDraft === null ? null : String(goalDraft),
      })
      message.success(t('learningCenter.goalSaved'))
      setGoalOpen(false)
      await load(true)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnsType<CreditProgress['categories'][number]>>(
    () => [
      {
        title: t('learningCenter.colCourseType'),
        dataIndex: 'course_type',
        key: 'course_type',
        render: (value: string) => t(`learningCenter.courseType_${value}`),
      },
      {
        title: t('learningCenter.colEarned'),
        dataIndex: 'earned_credit',
        key: 'earned_credit',
        width: 140,
      },
      {
        title: t('learningCenter.colPassedCourses'),
        dataIndex: 'passed_courses',
        key: 'passed_courses',
        width: 140,
      },
    ],
    [t],
  )

  if (loading) return <Skeleton active paragraph={{ rows: 5 }} />
  if (error) return <ErrorState message={error} onRetry={() => void load(true)} />
  if (!credits) return <Empty description={t('common.noData')} />

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <div className="learning-credit-overview">
        <Progress
          type="dashboard"
          percent={percent}
          size={150}
          strokeColor="#2f54eb"
          format={() => (
            <span className="learning-credit-ring">
              <strong>{credits.earned_credit}</strong>
              <span>/ {target ?? '—'}</span>
            </span>
          )}
        />
        <div className="learning-credit-stats">
          <Statistic title={t('learningCenter.earnedCredit')} value={credits.earned_credit} />
          <Statistic
            title={t('learningCenter.targetCredit')}
            value={credits.target_credit ?? '—'}
          />
          <Statistic
            title={t('learningCenter.remainingCredit')}
            value={credits.remaining_credit ?? '—'}
          />
          <Button icon={<EditOutlined />} onClick={() => {
            setGoalDraft(target)
            setGoalOpen(true)
          }}>
            {t('learningCenter.setGoal')}
          </Button>
        </div>
      </div>
      <Table
        rowKey="course_type"
        size="small"
        columns={columns}
        dataSource={credits.categories}
        pagination={false}
        locale={{ emptyText: t('common.noData') }}
      />
      <Modal
        title={t('learningCenter.setGoalTitle')}
        open={goalOpen}
        onCancel={() => setGoalOpen(false)}
        onOk={() => void saveGoal()}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <p className="learning-goal-hint">{t('learningCenter.setGoalHint')}</p>
        <InputNumber
          min={CREDIT_TARGET_MIN}
          max={CREDIT_TARGET_MAX}
          value={goalDraft}
          onChange={setGoalDraft}
          style={{ width: '100%' }}
          placeholder={t('learningCenter.goalPlaceholder')}
        />
      </Modal>
    </Space>
  )
}

/** 学习任务面板 */
function TasksPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<TaskFormValues>()
  const [tasks, setTasks] = useState<LearningTask[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<'all' | 'todo' | 'done'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<LearningTask | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        const result = await queryLearningTasks(
          {
            page,
            page_size: LEARNING_PAGE_SIZE,
            ...(status === 'all' ? {} : { completed: status === 'done' }),
          },
          force,
        )
        setTasks(result.data)
        setTotal(result.total)
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [page, status, t],
  )

  useEffect(() => {
    const force = forceRef.current
    forceRef.current = false
    void load(force)
  }, [load, reloadKey])

  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ kind: 'assignment', completed: false })
    setEditOpen(true)
  }

  const openEdit = (task: LearningTask) => {
    setEditing(task)
    form.setFieldsValue({
      title: task.title,
      course_name: task.course_name,
      kind: task.kind,
      due_at: task.due_at ? dayjs(task.due_at * 1000) : dayjs(),
      completed: task.completed,
      notes: task.notes,
    })
    setEditOpen(true)
  }

  const submitForm = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const body: TaskInput = {
        title: values.title.trim(),
        course_name: values.course_name.trim(),
        kind: values.kind,
        due_at: values.due_at.unix(),
        completed: values.completed,
        notes: values.notes?.trim() ?? '',
      }
      if (editing) await updateLearningTask(editing.id, body)
      else await createLearningTask(body)
      message.success(editing ? t('learningCenter.taskUpdated') : t('learningCenter.taskCreated'))
      setEditOpen(false)
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSaving(false)
    }
  }

  const toggleCompleted = async (task: LearningTask) => {
    try {
      await updateLearningTask(task.id, {
        title: task.title,
        course_name: task.course_name,
        kind: task.kind,
        due_at: task.due_at,
        completed: !task.completed,
        notes: task.notes,
      })
      message.success(t('learningCenter.taskUpdated'))
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    }
  }

  const remove = async (task: LearningTask) => {
    try {
      await deleteLearningTask(task.id)
      message.success(t('learningCenter.taskDeleted'))
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    }
  }

  const columns = useMemo<ColumnsType<LearningTask>>(
    () => [
      {
        title: t('learningCenter.colTask'),
        key: 'title',
        render: (_, record) => (
          <div>
            <span className={record.completed ? 'learning-task-done' : ''}>
              {record.title}
            </span>
            {!record.completed && record.due_at * 1000 < Date.now() && (
              <Tag color="red" className="learning-overdue-tag">
                {t('learningCenter.overdue')}
              </Tag>
            )}
          </div>
        ),
      },
      {
        title: t('learningCenter.colCourse'),
        dataIndex: 'course_name',
        key: 'course_name',
        width: 180,
      },
      {
        title: t('learningCenter.colKind'),
        dataIndex: 'kind',
        key: 'kind',
        width: 110,
        render: (kind: string) => (
          <Tag color={LEARNING_TASK_KIND_COLOR[kind] ?? 'default'}>
            {t(`learningCenter.taskKind_${kind}`)}
          </Tag>
        ),
      },
      {
        title: t('learningCenter.colDueAt'),
        dataIndex: 'due_at',
        key: 'due_at',
        width: 170,
        render: (value: number) => formatUnix(value, locale),
      },
      {
        title: t('learningCenter.colCompleted'),
        dataIndex: 'completed',
        key: 'completed',
        width: 110,
        render: (value: boolean, record) => (
          <Switch
            checked={value}
            checkedChildren={<CheckCircleOutlined />}
            onChange={() => void toggleCompleted(record)}
          />
        ),
      },
      {
        title: t('learningCenter.colAction'),
        key: 'action',
        width: 150,
        render: (_, record) => (
          <Space size={4}>
            <Button size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
            <Popconfirm
              title={t('learningCenter.deleteTaskConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              onConfirm={() => void remove(record)}
            >
              <Button size="small" danger>
                {t('learningCenter.deleteTask')}
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [locale, t],
  )

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div className="learning-toolbar">
        <Select
          value={status}
          onChange={(value) => {
            setStatus(value)
            setPage(1)
          }}
          style={{ width: 150 }}
          options={[
            { value: 'all', label: t('learningCenter.taskFilterAll') },
            { value: 'todo', label: t('learningCenter.taskFilterTodo') },
            { value: 'done', label: t('learningCenter.taskFilterDone') },
          ]}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {t('learningCenter.addTask')}
        </Button>
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          <Table<LearningTask>
            rowKey="id"
            size="small"
            loading={loading}
            columns={columns}
            dataSource={tasks}
            pagination={false}
            locale={{ emptyText: t('learningCenter.tasksEmpty') }}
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
        title={editing ? t('learningCenter.editTask') : t('learningCenter.addTask')}
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={() => void submitForm()}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" requiredMark>
          <Form.Item
            name="title"
            label={t('learningCenter.fieldTitle')}
            rules={[{ required: true, message: t('learningCenter.fieldRequired') }]}
          >
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item
            name="course_name"
            label={t('learningCenter.fieldCourse')}
            rules={[{ required: true, message: t('learningCenter.fieldRequired') }]}
          >
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="kind" label={t('learningCenter.fieldKind')} rules={[{ required: true }]}>
            <Select
              options={LEARNING_TASK_KINDS.map((kind) => ({
                value: kind,
                label: t(`learningCenter.taskKind_${kind}`),
              }))}
            />
          </Form.Item>
          <Form.Item name="due_at" label={t('learningCenter.fieldDueAt')} rules={[{ required: true }]}>
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="completed" label={t('learningCenter.fieldCompleted')} valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="notes" label={t('learningCenter.fieldNotes')}>
            <Input.TextArea rows={3} maxLength={LEARNING_TASK_NOTES_MAX_LENGTH} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  )
}

/** 课程作业面板 */
function AssignmentsPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const [items, setItems] = useState<MyAssignment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<SubmissionStatus | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)

  const [selected, setSelected] = useState<MyAssignment | null>(null)
  const [submission, setSubmission] = useState<CourseAssignmentSubmission | null>(null)
  const [submissionLoading, setSubmissionLoading] = useState(false)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(
    async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        const result = (await queryMyCourseAssignments(
          {
            page,
            page_size: LEARNING_PAGE_SIZE,
            ...(status === 'all' ? {} : { status }),
          },
          force,
        )) as unknown as PaginatedResponse<MyAssignment>
        setItems(result.data ?? [])
        setTotal(result.total ?? 0)
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [page, status, t],
  )

  useEffect(() => {
    const force = forceRef.current
    forceRef.current = false
    void load(force)
  }, [load, reloadKey])

  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  const openDetail = async (assignment: MyAssignment) => {
    setSelected(assignment)
    setSubmission(null)
    setAnswer('')
    setSubmissionError(null)
    setSubmissionLoading(true)
    try {
      const result = await getMyCourseSubmission(assignment.id)
      setSubmission(result)
      setAnswer(result.answer ?? '')
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      if (!(axios.isAxiosError(err) && err.response?.status === 404)) {
        setSubmissionError(extractErrorReason(err, t))
      }
    } finally {
      setSubmissionLoading(false)
    }
  }

  const submit = async () => {
    if (!selected) return
    if (!answer.trim()) {
      message.warning(t('learningCenter.answerRequired'))
      return
    }
    setSubmitting(true)
    try {
      await submitCourseAssignment(selected.id, { answer })
      message.success(t('learningCenter.answerSubmitted'))
      await openDetail(selected)
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  const columns = useMemo<ColumnsType<MyAssignment>>(
    () => [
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
    ],
    [locale, t],
  )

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
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          <Table<MyAssignment>
            rowKey="id"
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
        onCancel={() => setSelected(null)}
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

/** 学习安排表单字段 */
interface ScheduleFormValues {
  semester: string
  course_name: string
  location: string
  term_start: Dayjs
  weekday: number
  start_week: number
  end_week: number
  week_pattern: string
  start_minute: number
  end_minute: number
}

/** 分钟数 → HH:mm */
function formatMinuteValue(minutes: number): string {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** 学习安排面板（个人课表条目 CRUD） */
function SchedulesPanel() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<ScheduleFormValues>()
  const [semesterDraft, setSemesterDraft] = useState(getCurrentSemester())
  const [semester, setSemester] = useState(getCurrentSemester())
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    async (force = false) => {
      setLoading(true)
      setError(null)
      try {
        setSchedules((await queryLearningSchedules({ semester }, force)) ?? [])
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [semester, t],
  )

  useEffect(() => {
    const force = forceRef.current
    forceRef.current = false
    void load(force)
  }, [load, reloadKey])

  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      semester,
      weekday: 1,
      start_week: 1,
      end_week: 16,
      week_pattern: 'all',
      start_minute: 480,
      end_minute: 570,
    })
    setEditorOpen(true)
  }

  const openEdit = (schedule: Schedule) => {
    setEditing(schedule)
    form.setFieldsValue({
      semester: schedule.semester,
      course_name: schedule.course_name,
      location: schedule.location,
      term_start: dayjs(schedule.term_start),
      weekday: schedule.weekday,
      start_week: schedule.start_week,
      end_week: schedule.end_week,
      week_pattern: schedule.week_pattern,
      start_minute: schedule.start_minute,
      end_minute: schedule.end_minute,
    })
    setEditorOpen(true)
  }

  const submit = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const body: ScheduleInput = {
        semester: values.semester.trim(),
        course_name: values.course_name.trim(),
        location: values.location.trim(),
        term_start: values.term_start.format('YYYY-MM-DD'),
        weekday: values.weekday,
        start_week: values.start_week,
        end_week: values.end_week,
        week_pattern: values.week_pattern,
        start_minute: values.start_minute,
        end_minute: values.end_minute,
      }
      if (editing) await updateLearningSchedule(editing.id, body)
      else await createLearningSchedule(body)
      message.success(
        editing ? t('learningCenter.scheduleUpdated') : t('learningCenter.scheduleCreated'),
      )
      setEditorOpen(false)
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (schedule: Schedule) => {
    try {
      await deleteLearningSchedule(schedule.id)
      message.success(t('learningCenter.scheduleDeleted'))
      refresh()
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      message.error(extractErrorReason(err, t))
    }
  }

  const columns = useMemo<ColumnsType<Schedule>>(
    () => [
      { title: t('learningCenter.colCourse'), dataIndex: 'course_name', key: 'course_name' },
      {
        title: t('learningCenter.colWeekday'),
        dataIndex: 'weekday',
        key: 'weekday',
        width: 90,
        render: (value: number) => t(`schedule.day_${value}`),
      },
      {
        title: t('learningCenter.colWeeks'),
        key: 'weeks',
        width: 130,
        render: (_, record) =>
          t('learningCenter.weeksRange', {
            start: record.start_week,
            end: record.end_week,
          }),
      },
      {
        title: t('learningCenter.colTime'),
        key: 'time',
        width: 130,
        render: (_, record) =>
          `${formatMinuteValue(record.start_minute)}-${formatMinuteValue(record.end_minute)}`,
      },
      {
        title: t('learningCenter.colPattern'),
        dataIndex: 'week_pattern',
        key: 'week_pattern',
        width: 100,
        render: (value: string) => t(`learningCenter.pattern_${value}`),
      },
      {
        title: t('learningCenter.colLocation'),
        dataIndex: 'location',
        key: 'location',
        width: 160,
      },
      {
        title: t('learningCenter.colAction'),
        key: 'action',
        width: 140,
        render: (_, record) => (
          <Space size={4}>
            <Button size="small" onClick={() => openEdit(record)}>
              {t('common.edit')}
            </Button>
            <Popconfirm
              title={t('learningCenter.deleteScheduleConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              onConfirm={() => void remove(record)}
            >
              <Button size="small" danger>
                {t('learningCenter.deleteTask')}
              </Button>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [t],
  )

  return (
    <Space orientation="vertical" size={12} style={{ width: '100%' }}>
      <div className="learning-toolbar">
        <Input
          value={semesterDraft}
          onChange={(event) => setSemesterDraft(event.target.value)}
          onPressEnter={() => setSemester(semesterDraft.trim() || getCurrentSemester())}
          placeholder={t('learningCenter.scheduleSemesterPlaceholder')}
          style={{ width: 190 }}
          allowClear
        />
        <Button onClick={() => setSemester(semesterDraft.trim() || getCurrentSemester())}>
          {t('common.search')}
        </Button>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {t('learningCenter.addSchedule')}
        </Button>
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <Table<Schedule>
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={schedules}
          pagination={false}
          locale={{ emptyText: t('learningCenter.schedulesEmpty') }}
        />
      )}
      <Modal
        title={editing ? t('learningCenter.editSchedule') : t('learningCenter.addSchedule')}
        open={editorOpen}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submit()}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        destroyOnHidden
        width={640}
      >
        <Form form={form} layout="vertical" requiredMark>
          <Form.Item name="semester" label={t('learningCenter.fieldScheduleSemester')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="course_name" label={t('learningCenter.fieldCourse')} rules={[{ required: true }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="location" label={t('learningCenter.fieldLocation')} rules={[{ required: true }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="term_start" label={t('learningCenter.fieldTermStart')} rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <div className="learning-schedule-grid">
            <Form.Item name="weekday" label={t('learningCenter.fieldWeekday')} rules={[{ required: true }]}>
              <Select
                options={Array.from({ length: 7 }, (_, index) => ({
                  value: index + 1,
                  label: t(`schedule.day_${index + 1}`),
                }))}
              />
            </Form.Item>
            <Form.Item name="week_pattern" label={t('learningCenter.fieldPattern')} rules={[{ required: true }]}>
              <Select
                options={['all', 'odd', 'even'].map((value) => ({
                  value,
                  label: t(`learningCenter.pattern_${value}`),
                }))}
              />
            </Form.Item>
            <Form.Item name="start_week" label={t('learningCenter.fieldStartWeek')} rules={[{ required: true }]}>
              <InputNumber min={1} max={30} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="end_week" label={t('learningCenter.fieldEndWeek')} rules={[{ required: true }]}>
              <InputNumber min={1} max={30} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="start_minute" label={t('learningCenter.fieldStartMinute')} rules={[{ required: true }]}>
              <InputNumber min={0} max={1440} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="end_minute" label={t('learningCenter.fieldEndMinute')} rules={[{ required: true }]}>
              <InputNumber min={0} max={1440} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <p className="learning-goal-hint">{t('learningCenter.minuteHint')}</p>
        </Form>
      </Modal>
    </Space>
  )
}

/** LearningCenterView 组件。
 * @returns 类型：Element
 */
export default function LearningCenterView() {
  const t = useT()
  return (
    <div className="data-page-view learning-center-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('learningCenter.title')}</h3>
        </header>
        <div className="panel-card-body learning-center-body">
          <Tabs
            items={[
              { key: 'credits', label: t('learningCenter.tabCredits'), children: <CreditsPanel /> },
              { key: 'tasks', label: t('learningCenter.tabTasks'), children: <TasksPanel /> },
              {
                key: 'assignments',
                label: t('learningCenter.tabAssignments'),
                children: <AssignmentsPanel />,
              },
              {
                key: 'schedules',
                label: t('learningCenter.tabSchedules'),
                children: <SchedulesPanel />,
              },
            ]}
          />
        </div>
      </section>
    </div>
  )
}
