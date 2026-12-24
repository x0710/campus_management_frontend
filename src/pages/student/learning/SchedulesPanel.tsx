import DataTransfer from '../../../components/transfer/DataTransfer'
import { schedules as scheduleImport } from '../../../utils/transfer/personal'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space } from 'antd'
import ResponsiveTable, { type ListColumn } from '../../../components/ResponsiveTable'
import { useQueryResult } from '../../../hooks/useQueryResult'
import dayjs, { type Dayjs } from 'dayjs'
import axios from 'axios'
import { useCallback, useState } from 'react'

import { extractErrorReason } from '../../../api/common'
import { createLearningSchedule, deleteLearningSchedule, queryLearningSchedules, updateLearningSchedule } from '../../../api/learning'
import type { Schedule, ScheduleInput } from '../../../api/types/learning'
import ErrorState from '../../../components/ErrorState'
import { useT } from '../../../i18n'
import { getCurrentSemester } from '../../../utils/semester'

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
export default function SchedulesPanel() {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<ScheduleFormValues>()
  const [semesterDraft, setSemesterDraft] = useState(getCurrentSemester())
  const [semester, setSemester] = useState(getCurrentSemester())
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [saving, setSaving] = useState(false)

  const query = useCallback((force: boolean) => queryLearningSchedules({ semester }, force), [semester])
  const { data: schedules = [], loading, error, refresh } = useQueryResult(query)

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

  const columns: ListColumn<Schedule>[] = [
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
  ]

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
        <DataTransfer disabled={loading || !!error} spec={scheduleImport} rows={schedules} onImported={refresh} />
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <ResponsiveTable<Schedule>
          rowKey="id"
          scroll={{ x: 940 }}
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
