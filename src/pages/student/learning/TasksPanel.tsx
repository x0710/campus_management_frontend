import DataTransfer from '../../../components/transfer/DataTransfer'
import { tasks as taskImport } from '../../../utils/transfer/personal'
import { allPages } from '../../../utils/transfer/exportRows'
import { CheckCircleOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, DatePicker, Form, Input, Modal, Pagination, Popconfirm, Select, Space, Switch, Tag } from 'antd'
import ResponsiveTable, { type ListColumn } from '../../../components/ResponsiveTable'
import { useQueryResult } from '../../../hooks/useQueryResult'
import { formatUnix } from '../../../utils/datetime'
import dayjs, { type Dayjs } from 'dayjs'
import axios from 'axios'
import { useCallback, useMemo, useState } from 'react'

import { extractErrorReason } from '../../../api/common'
import { createLearningTask, deleteLearningTask, queryLearningTasks, updateLearningTask } from '../../../api/learning'
import type { LearningTask, TaskInput } from '../../../api/types/learning'
import ErrorState from '../../../components/ErrorState'
import { LEARNING_PAGE_SIZE, LEARNING_TASK_KINDS, LEARNING_TASK_KIND_COLOR, LEARNING_TASK_NOTES_MAX_LENGTH } from '../../../config/learning'
import { useT } from '../../../i18n'
import { useSettingsStore } from '../../../store/settings'
import { formatPaginationTotal } from '../../../utils/pagination'

/** 任务表单字段 */
interface TaskFormValues {
  title: string
  course_name: string
  kind: string
  due_at: Dayjs
  completed: boolean
  notes?: string
}

/** 学习任务面板 */
export default function TasksPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<TaskFormValues>()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<'all' | 'todo' | 'done'>('all')
  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<LearningTask | null>(null)
  const [saving, setSaving] = useState(false)

  const filters = useMemo(() => status === 'all' ? {} : { completed: status === 'done' }, [status])
  const query = useCallback((force: boolean) => queryLearningTasks({
    ...filters, page, page_size: LEARNING_PAGE_SIZE,
  }, force), [page, filters])
  const { data, loading, error, refresh } = useQueryResult(query)
  const { data: tasks = [], total = 0 } = data ?? {}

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

  const columns: ListColumn<LearningTask>[] = [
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
          aria-label={t('learningCenter.colCompleted') + ' ' + record.title}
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
  ]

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
        <DataTransfer disabled={loading || !!error} spec={taskImport} onImported={refresh}
          rows={allPages(p => queryLearningTasks({ ...filters, ...p }, true))} />
        <Button icon={<ReloadOutlined />} onClick={refresh}>
          {t('common.refresh')}
        </Button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <>
          <ResponsiveTable<LearningTask>
            rowKey="id"
            scroll={{ x: 880 }}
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
