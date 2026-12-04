/**
 * 教学班表单弹窗（老师端，可复用组件）：新建草稿 / 编辑草稿共用同一表单。
 * - create：空表单 + 默认值，提交 POST /api/course-offerings；
 * - edit  ：用列表已有的教学班详情回填，提交 PUT /api/course-offerings/{id} 整体替换（仅草稿可编辑，后端会校验）；
 * 选课窗口在界面上用 DatePicker(showTime) 选择，提交前转成 Unix 秒时间戳；
 * 上课时段用 Form.List 支持多条，星期 / 教学周 / 分钟数均为整数输入。
 * 保存成功后由调用方关闭弹窗并强制刷新列表与详情（代码要求 25）。
 */
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'
import {
  createCourseOffering,
  replaceCourseOffering,
} from '../../api/courseOfferings'
import { queryCourses } from '../../api/courses'
import type { CourseInfo } from '../../api/types/courses'
import type {
  CourseOfferingCreateRequest,
  CourseOfferingDetail,
  CourseOfferingSessionInput,
} from '../../api/types/courseOfferings'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import {
  SELECTION_TIME_FORMAT,
  TEACHING_CAPACITY_DEFAULT,
  TEACHING_CAPACITY_MAX,
  TEACHING_CAPACITY_MIN,
  TEACHING_DEFAULT_SESSION,
  TEACHING_MINUTE_MAX,
  TEACHING_MINUTE_MIN,
  TEACHING_WEEKDAYS,
  TEACHING_WEEK_MAX,
  TEACHING_WEEK_MIN,
  currentSemester,
} from '../../config/teachingOfferings'
import { useT } from '../../i18n'
import { fetchAllPages } from '../../utils/pagination'

/** 弹窗模式：新建草稿 / 编辑草稿 */
export type TeachingOfferingFormMode = 'create' | 'edit'

/** 上课时段表单值（与提交结构一致，均为整数） */
interface SessionFormValues {
  weekday: number
  start_week: number
  end_week: number
  start_minute: number
  end_minute: number
  location: string
}

/** 教学班表单值（选课窗口为 dayjs，提交时转 Unix 秒） */
interface OfferingFormValues {
  course_id: number
  teacher_id: number
  semester: string
  capacity: number
  selection_start_at: Dayjs
  selection_end_at: Dayjs
  sessions: SessionFormValues[]
}

interface TeachingOfferingFormModalProps {
  /** 是否打开弹窗 */
  open: boolean
  /** 弹窗模式：新建 / 编辑 */
  mode: TeachingOfferingFormMode
  /** 编辑时的教学班详情（含全部时段）；新建时可为空 */
  offering?: CourseOfferingDetail | null
  /** 新建时 teacher_id 的默认值（当前登录用户 uid；可为空） */
  defaultTeacherId?: number | null
  /** 关闭弹窗 */
  onCancel: () => void
  /** 保存成功回调（调用方负责关闭弹窗并强制刷新列表与详情） */
  onSaved: () => void
}

/**
 * 教学班新建 / 编辑表单弹窗。
 * @param { open, mode, offering, defaultTeacherId, onCancel, onSaved } 类型：TeachingOfferingFormModalProps；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function TeachingOfferingFormModal({
  open,
  mode,
  offering,
  defaultTeacherId,
  onCancel,
  onSaved,
}: TeachingOfferingFormModalProps) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const [form] = Form.useForm<OfferingFormValues>()

  /** 课程下拉选项（课程接口分页拉全量） */
  const [courseOptions, setCourseOptions] = useState<
    { value: number; label: string }[]
  >([])
  const [coursesLoading, setCoursesLoading] = useState(false)
  const [coursesError, setCoursesError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // 打开时拉取课程下拉（走会话缓存；多次打开不会重复请求）
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setCoursesLoading(true)
    setCoursesError(null)
    void fetchAllPages<CourseInfo>((page) => queryCourses({ page, page_size: 100 }), 100)
      .then((list) => {
        if (cancelled) return
        setCourseOptions(
          list.map((course) => ({
            value: course.id,
            label: course.course_code
              ? `${course.course_code} ${course.course_name}`
              : course.course_name,
          })),
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) setCoursesError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, t])

  // 打开时初始化表单：新建填默认值，编辑回填该教学班全部字段与时段
  useEffect(() => {
    if (!open) return
    form.resetFields()
    if (mode === 'create') {
      form.setFieldsValue({
        teacher_id: defaultTeacherId ?? undefined,
        semester: currentSemester(),
        capacity: TEACHING_CAPACITY_DEFAULT,
        selection_start_at: dayjs(),
        selection_end_at: dayjs().add(7, 'day'),
        sessions: [{ ...TEACHING_DEFAULT_SESSION }],
      })
      return
    }
    if (!offering) return
    form.setFieldsValue({
      course_id: offering.course_id,
      teacher_id: offering.teacher_id,
      semester: offering.semester,
      capacity: offering.capacity,
      selection_start_at: dayjs(offering.selection_start_at * 1000),
      selection_end_at: dayjs(offering.selection_end_at * 1000),
      sessions: offering.sessions.map((session) => ({ ...session })),
    })
  }, [open, mode, offering, defaultTeacherId, form])

  // 提交：新建 → POST；编辑 → PUT 整体替换（仅草稿可编辑）
  const submit = async () => {
    let values: OfferingFormValues
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const sessions: CourseOfferingSessionInput[] = values.sessions.map((session) => ({
      weekday: session.weekday,
      start_week: session.start_week,
      end_week: session.end_week,
      start_minute: session.start_minute,
      end_minute: session.end_minute,
      location: session.location.trim(),
    }))
    const payload: CourseOfferingCreateRequest = {
      course_id: values.course_id,
      teacher_id: values.teacher_id,
      semester: values.semester.trim(),
      capacity: values.capacity,
      selection_start_at: values.selection_start_at.unix(),
      selection_end_at: values.selection_end_at.unix(),
      sessions,
    }
    setSaving(true)
    try {
      if (mode === 'edit' && offering) {
        await replaceCourseOffering(offering.id, payload)
        message.success(t('teachingOffering.updateSuccess'))
      } else {
        await createCourseOffering(payload)
        message.success(t('teachingOffering.createSuccess'))
      }
      onSaved()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  const title =
    mode === 'edit' ? t('teachingOffering.editTitle') : t('teachingOffering.createTitle')

  return (
    <Modal
      open={open}
      title={title}
      width={900}
      okText={t('common.confirm')}
      cancelText={t('common.cancel')}
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={onCancel}
      destroyOnHidden
    >
      {coursesError ? (
        <ErrorState message={coursesError} />
      ) : coursesLoading && courseOptions.length === 0 ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <Form form={form} layout="vertical" className="teaching-offering-form">
          <div className="teaching-offering-form-grid">
            <Form.Item
              name="course_id"
              label={t('teachingOffering.fieldCourse')}
              rules={[{ required: true, message: t('teachingOffering.courseRequired') }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                options={courseOptions}
                placeholder={t('teachingOffering.fieldCourse')}
              />
            </Form.Item>
            <Form.Item
              name="teacher_id"
              label={t('teachingOffering.fieldTeacher')}
              rules={[{ required: true, message: t('teachingOffering.teacherRequired') }]}
              extra={t('teachingOffering.teacherDefaultHint')}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={1}
                precision={0}
                placeholder={t('teachingOffering.fieldTeacher')}
              />
            </Form.Item>
            <Form.Item
              name="semester"
              label={t('teachingOffering.fieldSemester')}
              rules={[{ required: true, message: t('teachingOffering.semesterRequired') }]}
            >
              <Input
                maxLength={32}
                placeholder={t('teachingOffering.semesterPlaceholder')}
              />
            </Form.Item>
            <Form.Item
              name="capacity"
              label={t('teachingOffering.fieldCapacity')}
              rules={[{ required: true, message: t('teachingOffering.capacityRequired') }]}
            >
              <InputNumber
                style={{ width: '100%' }}
                min={TEACHING_CAPACITY_MIN}
                max={TEACHING_CAPACITY_MAX}
                precision={0}
              />
            </Form.Item>
            <Form.Item
              name="selection_start_at"
              label={t('teachingOffering.fieldSelectionStart')}
              rules={[{ required: true, message: t('teachingOffering.selectionStartRequired') }]}
            >
              <DatePicker
                showTime
                style={{ width: '100%' }}
                format={SELECTION_TIME_FORMAT}
                placeholder={t('teachingOffering.fieldSelectionStart')}
              />
            </Form.Item>
            <Form.Item
              name="selection_end_at"
              label={t('teachingOffering.fieldSelectionEnd')}
              dependencies={['selection_start_at']}
              rules={[
                { required: true, message: t('teachingOffering.selectionEndRequired') },
                ({ getFieldValue }) => ({
                  validator(_, value: Dayjs | null) {
                    const start = getFieldValue('selection_start_at') as Dayjs | null
                    if (!value || !start || value.isAfter(start)) return Promise.resolve()
                    return Promise.reject(
                      new Error(t('teachingOffering.selectionWindowInvalid')),
                    )
                  },
                }),
              ]}
            >
              <DatePicker
                showTime
                style={{ width: '100%' }}
                format={SELECTION_TIME_FORMAT}
                placeholder={t('teachingOffering.fieldSelectionEnd')}
              />
            </Form.Item>
          </div>

          <Form.Item
            label={t('teachingOffering.fieldSessions')}
            required
            extra={t('teachingOffering.minuteHint')}
          >
            <Form.List
              name="sessions"
              rules={[
                {
                  validator: async (_, value: SessionFormValues[] | undefined) => {
                    if (!value || value.length === 0) {
                      throw new Error(t('teachingOffering.sessionsRequired'))
                    }
                  },
                },
              ]}
            >
              {(fields, { add, remove }, { errors }) => (
                <>
                  {fields.map((field) => (
                    <div key={field.key} className="teaching-offering-session-row">
                      <Form.Item
                        name={[field.name, 'weekday']}
                        label={t('teachingOffering.fieldWeekday')}
                        rules={[{ required: true }]}
                      >
                        <Select
                          options={TEACHING_WEEKDAYS.map((weekday) => ({
                            value: weekday,
                            label: t(`teachingOffering.weekday_${weekday}`),
                          }))}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'start_week']}
                        label={t('teachingOffering.fieldStartWeek')}
                        rules={[{ required: true }]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={TEACHING_WEEK_MIN}
                          max={TEACHING_WEEK_MAX}
                          precision={0}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'end_week']}
                        label={t('teachingOffering.fieldEndWeek')}
                        dependencies={['sessions', field.name, 'start_week']}
                        rules={[
                          { required: true },
                          ({ getFieldValue }) => ({
                            validator(_, value: number | null) {
                              const start = getFieldValue([
                                'sessions',
                                field.name,
                                'start_week',
                              ]) as number | null
                              if (!value || start === null || start === undefined || value >= start) {
                                return Promise.resolve()
                              }
                              return Promise.reject(
                                new Error(t('teachingOffering.weekRangeInvalid')),
                              )
                            },
                          }),
                        ]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={TEACHING_WEEK_MIN}
                          max={TEACHING_WEEK_MAX}
                          precision={0}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'start_minute']}
                        label={t('teachingOffering.fieldStartMinute')}
                        rules={[{ required: true }]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={TEACHING_MINUTE_MIN}
                          max={TEACHING_MINUTE_MAX}
                          precision={0}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'end_minute']}
                        label={t('teachingOffering.fieldEndMinute')}
                        dependencies={['sessions', field.name, 'start_minute']}
                        rules={[
                          { required: true },
                          ({ getFieldValue }) => ({
                            validator(_, value: number | null) {
                              const start = getFieldValue([
                                'sessions',
                                field.name,
                                'start_minute',
                              ]) as number | null
                              if (!value || start === null || start === undefined || value > start) {
                                return Promise.resolve()
                              }
                              return Promise.reject(
                                new Error(t('teachingOffering.minuteRangeInvalid')),
                              )
                            },
                          }),
                        ]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={TEACHING_MINUTE_MIN}
                          max={TEACHING_MINUTE_MAX}
                          precision={0}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'location']}
                        label={t('teachingOffering.fieldLocation')}
                        rules={[{ required: true, message: t('teachingOffering.locationRequired') }]}
                      >
                        <Input maxLength={100} placeholder={t('teachingOffering.fieldLocation')} />
                      </Form.Item>
                      <Button
                        type="text"
                        danger
                        aria-label={t('teachingOffering.removeSession')}
                        title={t('teachingOffering.removeSession')}
                        icon={<DeleteOutlined />}
                        onClick={() => remove(field.name)}
                      />
                    </div>
                  ))}
                  <Button
                    type="dashed"
                    block
                    icon={<PlusOutlined />}
                    onClick={() => add({ ...TEACHING_DEFAULT_SESSION })}
                  >
                    {t('teachingOffering.addSession')}
                  </Button>
                  <Form.ErrorList errors={errors} />
                </>
              )}
            </Form.List>
          </Form.Item>
        </Form>
      )}
    </Modal>
  )
}
