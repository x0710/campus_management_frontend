/**
 * 资料端「学生信息 / 日常记录」页。
 *
 * 职责：
 * 1. 学生信息 Tab：按姓名/学号关键词与学习状态分页查询学生（queryStudents），
 *    双击行打开学生档案弹窗（基本信息 + 8 类档案记录，见 StudentArchiveModal），
 *    右上角「批量导入」进入独立的学生档案批量导入页；
 * 2. 日常记录 Tab：按关键词、记录性质、发生时间范围分页查询记录（queryRecords），
 *    行点击调用 getRecord(id) 打开详情弹窗，并支持新建、编辑、删除；
 *    写操作成功后强制刷新列表（refresh）与已打开的详情（force=true）。
 *
 * 交互约定：关键词只在回车或点击搜索按钮时提交，禁止逐字请求（代码要求 26）；
 * 分页每页最多 100 行，并展示总数、页码与每页条数（代码要求 12）。
 */
import { listOrgMemberUids } from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import { createScopedStudentQuery } from '../../utils/studentScope'
import { useQueryResult } from '../../hooks/useQueryResult'
import { inScope } from '../../utils/transfer/workbook'
import DataTransfer from '../../components/transfer/DataTransfer'
import { records } from '../../utils/transfer/academic'
import { withDetails } from '../../utils/transfer/exportRows'
import {
  DeleteOutlined,
  EditOutlined,
  ImportOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Tabs,
  Tag,
  Tooltip,
} from 'antd'
import { useTableDisplay } from '../../components/useTableDisplay'
import ResponsiveTable, { type ListColumn } from '../../components/ResponsiveTable'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { extractErrorReason } from '../../api/common'
import {
  createRecord,
  deleteRecord,
  getRecord,
  queryRecords,
  updateRecord,
} from '../../api/records'
import { queryStudents } from '../../api/students'
import type {
  DailyRecordDetail,
  DailyRecordInfo,
  DailyRecordQuery,
  RecordType,
} from '../../api/types/records'
import type {
  StudentInfo,
  StudentQuery,
  StudentStatus,
} from '../../api/types/students'
import ErrorState from '../../components/ErrorState'
import StudentArchiveModal from '../../components/studentArchive/StudentArchiveModal'
import { STUDENT_IMPORT_ROUTE } from '../../config/studentImport'
import { getPortalPath } from '../../config/routes'
import {
  RECORD_CONTENT_MAX_LENGTH,
  RECORD_KEYWORD_MAX_LENGTH,
  RECORD_NATURE_COLOR,
  RECORD_NATURE_ORDER,
  RECORD_USER_ID_MIN,
  STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
  STUDENT_STATUS_COLOR,
  STUDENT_STATUS_ORDER,
  getRecordNatureLabel,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePaginated } from '../../hooks/usePaginated'
import { usePortalParams } from '../../hooks/usePortalParams'
import type { TranslateFn } from '../../i18n'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { normalizeGender } from '../../utils/gender'
import { formatPaginationTotal } from '../../utils/pagination'
import './StudentRecordsView.css'

/** 记录编辑弹窗的表单值（发生时间用 Dayjs，提交时转为 RFC3339 字符串） */
interface RecordFormValues {
  /** 记录对象（学生）用户 ID */
  user_id: number
  /** 记录性质 */
  nature: RecordType
  /** 记录内容 */
  content: string
  /** 发生时间 */
  occurred_at: Dayjs
}

/** 记录编辑弹窗状态：新建 / 编辑（编辑时携带详情，用于回填与定位记录 ID） */
type RecordEditorState = { mode: 'create' } | { mode: 'edit'; record: DailyRecordDetail }

/**
 * 渲染性别：兼容后端英文（male/female）与中文（男/女）写法。
 * @param value 类型：string | null；默认值：无；是否必填：必填
 * @param t 类型：TranslateFn；默认值：无；是否必填：必填
 * @returns 类型：string；无法识别时原样展示，空值展示「—」
 */
function renderGender(value: string | null, t: TranslateFn): string {
  const normalized = normalizeGender(value)
  if (!normalized) return value?.trim() || t('common.unknown')
  return t(normalized === 'male' ? 'profile.male' : 'profile.female')
}

/**
 * 资料端「学生信息 / 日常记录」视图。
 * @returns 类型：Element
 */
function RecordsPane({ org, scopeUids, activeTab, setActiveTab }: {
  org: OrganizationInfo | null
  scopeUids?: number[]
  activeTab: string
  setActiveTab: (tab: string) => void
}) {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()

  // ============ 学生信息 Tab ============
  const [studentKeyword, setStudentKeyword] = useState('')
  const [studentStatus, setStudentStatus] = useState<StudentStatus | 'all'>('all')

  const studentQuery = useMemo(() => scopeUids ? createScopedStudentQuery(scopeUids) : queryStudents, [scopeUids])
  const studentFilters = {
    ...(studentKeyword.trim() ? { keyword: studentKeyword.trim() } : {}),
    ...(studentStatus === 'all' ? {} : { status: studentStatus }),
  }
  const studentList = usePaginated<StudentInfo, StudentQuery>(studentQuery, studentFilters)
  // 组织查询已在内存中筛选全量名单，导出时只拉取一次。
  const exportStudents = scopeUids
    ? async () => (await studentQuery({ ...studentFilters, page: 1, page_size: Math.max(1, scopeUids.length) }, true)).data
    : studentList.exportRows

  // 学生档案弹窗：null 表示关闭
  const [studentDetailNo, setStudentDetailNo] = useState<string | null>(null)

  // ============ 日常记录 Tab ============
  const [recordKeyword, setRecordKeyword] = useState('')
  const [recordNature, setRecordNature] = useState<RecordType | undefined>(undefined)
  // 发生时间范围（按本地日期取当天 00:00:00 ~ 23:59:59，再转为 UTC RFC3339）
  const [recordDateRange, setRecordDateRange] = useState<[Dayjs, Dayjs] | null>(null)
  const recordFromAt = recordDateRange?.[0].startOf('day').toISOString()
  const recordToAt = recordDateRange?.[1].endOf('day').toISOString()

  const memberIds = useMemo(() => scopeUids && new Set(scopeUids), [scopeUids])
  const recordList = usePaginated<DailyRecordInfo, DailyRecordQuery>((query, force) => {
    if (scopeUids?.length === 0) {
      return Promise.resolve({ data: [], total: 0, page: query.page ?? 1, page_size: query.page_size ?? 100, total_pages: 0 })
    }
    return queryRecords(query, force)
  }, {
    ...(scopeUids ? { uids: scopeUids.join(',') } : {}),
    ...(recordKeyword.trim() ? { keyword: recordKeyword.trim() } : {}),
    ...(recordNature ? { nature: recordNature } : {}),
    ...(recordFromAt ? { from_at: recordFromAt } : {}),
    ...(recordToAt ? { to_at: recordToAt } : {}),
  })

  // 记录详情弹窗
  const [recordDetailOpen, setRecordDetailOpen] = useState(false)
  const [recordDetail, setRecordDetail] = useState<DailyRecordDetail | null>(null)
  const [recordDetailId, setRecordDetailId] = useState<number | null>(null)
  const [recordDetailLoading, setRecordDetailLoading] = useState(false)
  const [recordDetailError, setRecordDetailError] = useState<string | null>(null)
  const recordDetailReq = useRef(0)

  // 记录新建/编辑弹窗
  const [editor, setEditor] = useState<RecordEditorState | null>(null)
  const [saving, setSaving] = useState(false)
  const [editLoadingId, setEditLoadingId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [recordForm] = Form.useForm<RecordFormValues>()

  /**
   * 打开学生详情弹窗并按学号拉取详情。
   * @param studentNo 类型：string；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const openStudentDetail = (studentNo: string) => {
    setStudentDetailNo(studentNo)
  }

  /**
   * 加载日常记录详情（内部先自增请求序号，过期响应直接丢弃）。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @param force 类型：boolean；默认值：false；是否必填：可选；true 时绕过会话缓存
   * @returns 类型：Promise<void>
   */
  const loadRecordDetail = useCallback(
    async (id: number, force = false) => {
      const seq = ++recordDetailReq.current
      setRecordDetailId(id)
      setRecordDetailLoading(true)
      setRecordDetailError(null)
      try {
        const detail = await getRecord(id, force)
        if (seq !== recordDetailReq.current) return
        setRecordDetail(detail)
      } catch (err) {
        if (seq !== recordDetailReq.current) return
        setRecordDetailError(extractErrorReason(err, t))
      } finally {
        if (seq === recordDetailReq.current) setRecordDetailLoading(false)
      }
    },
    [t],
  )

  /**
   * 打开日常记录详情弹窗并按 ID 拉取详情。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const openRecordDetail = (id: number) => {
    setRecordDetail(null)
    setRecordDetailOpen(true)
    void loadRecordDetail(id)
  }

  /**
   * 关闭日常记录详情弹窗，并使在途请求失效。
   * @returns 类型：void
   */
  const closeRecordDetail = () => {
    recordDetailReq.current += 1
    setRecordDetailOpen(false)
  }

  // 弹窗打开、表单挂载后再回填：Modal 关闭时会卸载 Form（destroyOnHidden），
  // 立即调用 form 方法会触发 antd「useForm 未连接 Form」开发警告。
  useEffect(() => {
    if (!editor) return
    if (editor.mode === 'edit') {
      const record = editor.record
      recordForm.setFieldsValue({
        user_id: record.user_id,
        nature: record.nature,
        content: record.content,
        occurred_at: dayjs(record.occurred_at),
      })
      return
    }
    // 新建：清空表单，不预填任何业务数据（代码要求 8）
    recordForm.resetFields()
  }, [editor, recordForm])

  /**
   * 提交学生搜索：回车或点击搜索按钮时调用；提交后才请求，避免逐字请求。
   * @param raw 类型：string；默认值：无；是否必填：必填；搜索框原始输入
   * @returns 类型：void
   */
  const applyStudentSearch = (raw: string) => {
    setStudentKeyword(raw.trim())
    studentList.setPage(1)
    studentList.reload()
  }

  /**
   * 切换学生状态筛选：回到第 1 页并重新加载。
   * @param value 类型：StudentStatus | 'all'；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applyStudentStatus = (value: StudentStatus | 'all') => {
    setStudentStatus(value)
    studentList.setPage(1)
    studentList.reload()
  }

  /**
   * 提交记录关键词搜索：回车或点击搜索按钮时调用；提交后才请求，避免逐字请求。
   * @param raw 类型：string；默认值：无；是否必填：必填；搜索框原始输入
   * @returns 类型：void
   */
  const applyRecordSearch = (raw: string) => {
    setRecordKeyword(raw.trim())
    recordList.setPage(1)
    recordList.reload()
  }

  /**
   * 切换记录性质筛选：回到第 1 页并重新加载。
   * @param value 类型：RecordType | undefined；默认值：无；是否必填：必填；undefined 表示不限
   * @returns 类型：void
   */
  const applyRecordNature = (value: RecordType | undefined) => {
    setRecordNature(value)
    recordList.setPage(1)
    recordList.reload()
  }

  /**
   * 切换记录发生时间范围（可选）：清空或选择后回到第 1 页并重新加载。
   * @param dates 类型：[Dayjs, Dayjs] | null；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applyRecordDateRange = (dates: [Dayjs, Dayjs] | null) => {
    const from = dates?.[0] ?? null
    const to = dates?.[1] ?? null
    setRecordDateRange(from && to ? [from, to] : null)
    recordList.setPage(1)
    recordList.reload()
  }

  /**
   * 刷新当前 Tab 的列表（force=true 绕过会话缓存）。
   * @returns 类型：void
   */
  const refreshActiveList = () => {
    if (activeTab === 'students') studentList.refresh()
    else recordList.refresh()
  }

  /**
   * 新建记录：打开空表单（不预填学生 ID、性质、内容与发生时间）。
   * @returns 类型：void
   */
  const openCreate = () => {
    setEditor({ mode: 'create' })
  }

  /**
   * 用已加载的详情打开编辑弹窗。
   * @param record 类型：DailyRecordDetail；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const openEdit = (record: DailyRecordDetail) => {
    setEditor({ mode: 'edit', record })
  }

  /**
   * 从列表行进入编辑：先按 ID 拉取最新详情（含 content），再打开编辑弹窗。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @returns 类型：Promise<void>
   */
  const openEditById = async (id: number) => {
    setEditLoadingId(id)
    try {
      const detail = await getRecord(id, true)
      setEditor({ mode: 'edit', record: detail })
    } catch (err) {
      reportError(err)
    } finally {
      setEditLoadingId(null)
    }
  }

  /**
   * 提交新建/编辑表单；成功后强制刷新列表，并在详情弹窗打开同一记录时强制刷新详情。
   * @returns 类型：Promise<void>
   */
  const submitRecord = async () => {
    if (!editor) return
    let values: RecordFormValues
    try {
      values = await recordForm.validateFields()
    } catch {
      // 校验失败由 antd 在表单项下展示具体原因
      return
    }
    setSaving(true)
    try {
      const occurredAt = values.occurred_at.toISOString()
      if (editor.mode === 'create') {
        await createRecord({
          user_id: values.user_id,
          nature: values.nature,
          content: values.content.trim(),
          occurred_at: occurredAt,
        })
        message.success(t('studentRecords.createSuccess'))
        setEditor(null)
      } else {
        const updatedId = editor.record.id
        await updateRecord(updatedId, {
          nature: values.nature,
          content: values.content.trim(),
          occurred_at: occurredAt,
        })
        message.success(t('studentRecords.updateSuccess'))
        setEditor(null)
        // 写操作成功后强制刷新已打开的详情（代码要求 25）
        if (recordDetailOpen && recordDetailId === updatedId) {
          void loadRecordDetail(updatedId, true)
        }
      }
      // 写操作成功后强制刷新列表（代码要求 25）
      recordList.refresh()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  /**
   * 删除记录：成功后关闭对应详情并强制刷新列表（代码要求 25）。
   * @param id 类型：number；默认值：无；是否必填：必填
   * @returns 类型：Promise<void>
   */
  const removeRecord = async (id: number) => {
    setDeletingId(id)
    try {
      await deleteRecord(id)
      message.success(t('studentRecords.deleteSuccess'))
      if (recordDetailId === id) closeRecordDetail()
      recordList.refresh()
    } catch (err) {
      reportError(err)
    } finally {
      setDeletingId(null)
    }
  }

  /** 学生表格列：学号、姓名、性别、状态、创建时间（行点击查看详情） */
  const studentColumns: ListColumn<StudentInfo>[] = [
    {
      title: t('studentRecords.studentNo'),
      dataIndex: 'student_no',
      key: 'student_no',
      render: (no: string) => <Button type="link" size="small" onClick={() => openStudentDetail(no)}>{no}</Button>,
      fixed: 'left',
      width: 150,
    },
    {
      title: t('studentRecords.name'),
      dataIndex: 'name',
      key: 'name',
      width: 150,
      render: (name: string | null) =>
        name || <span className="cell-sub">{t('common.unknown')}</span>,
    },
    {
      title: t('studentRecords.gender'),
      dataIndex: 'gender',
      key: 'gender',
      width: 90,
      render: (gender: string | null) => renderGender(gender, t),
    },
    {
      title: t('studentRecords.status'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (status: StudentStatus) => (
        <Tag color={STUDENT_STATUS_COLOR[status] ?? 'default'}>
          {getStudentStatusLabel(status, t)}
        </Tag>
      ),
    },
    {
      title: t('studentRecords.createdAt'),
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: (value: string) => formatDateTime(value, locale),
    },
  ]

  /** 记录表格列：记录 ID、学生用户 ID、性质、发生时间、记录人姓名、创建时间 + 操作 */
  const recordColumns: ListColumn<DailyRecordInfo>[] = [
    {
      title: t('studentRecords.recordId'),
      dataIndex: 'id',
      key: 'id',
      render: (id: number) => <Button type="link" size="small" onClick={() => openRecordDetail(id)}>{id}</Button>,
      fixed: 'left',
      width: 100,
    },
    {
      title: t('studentRecords.recordUserId'),
      dataIndex: 'user_id',
      key: 'user_id',
      width: 130,
    },
    {
      title: t('studentRecords.nature'),
      dataIndex: 'nature',
      key: 'nature',
      width: 100,
      render: (nature: RecordType) => (
        <Tag color={RECORD_NATURE_COLOR[nature] ?? 'default'}>
          {getRecordNatureLabel(nature, t)}
        </Tag>
      ),
    },
    {
      title: t('studentRecords.occurredAt'),
      dataIndex: 'occurred_at',
      key: 'occurred_at',
      width: 180,
      render: (value: string) => formatDateTime(value, locale),
    },
    {
      title: t('studentRecords.recorderName'),
      dataIndex: 'recorder_name',
      key: 'recorder_name',
      width: 130,
      render: (value: string | null) => value || <span className="cell-sub">—</span>,
    },
    {
      title: t('studentRecords.createdAt'),
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: (value: string) => formatDateTime(value, locale),
    },
    {
      title: t('studentRecords.actions'),
      key: 'actions',
      fixed: 'right',
      width: 170,
      render: (_, record) => (
        // 阻止行点击：操作按钮不触发详情弹窗
        <div
          className="student-records-actions"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            loading={editLoadingId === record.id}
            onClick={() => void openEditById(record.id)}
          >
            {t('studentRecords.edit')}
          </Button>
          <Popconfirm
            title={t('studentRecords.deleteConfirm')}
            okText={t('studentRecords.delete')}
            cancelText={t('common.cancel')}
            okButtonProps={{ danger: true, loading: deletingId === record.id }}
            onConfirm={() => void removeRecord(record.id)}
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              {t('studentRecords.delete')}
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ]

  const studentDisplay = useTableDisplay(studentColumns)
  const recordDisplay = useTableDisplay(recordColumns)
  const [studentSearchKey, resetStudentSearch] = useState(0)
  const [recordSearchKey, resetRecordSearch] = useState(0)

  /** 学生状态筛选选项（「全部」复用 common.all，其余按配置枚举顺序） */
  const studentStatusOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('common.all') },
      ...STUDENT_STATUS_ORDER.map((status) => ({
        value: status,
        label: getStudentStatusLabel(status, t),
      })),
    ],
    [t],
  )

  /** 记录性质筛选/表单选项 */
  const natureOptions = useMemo(
    () =>
      RECORD_NATURE_ORDER.map((nature) => ({
        value: nature,
        label: getRecordNatureLabel(nature, t),
      })),
    [t],
  )

  /** 学生信息 Tab：工具条（关键词提交式搜索 + 状态筛选）+ 可滚动表格 */
  const studentPane = (
    <>
      <div className="approval-toolbar page-fixed-toolbar student-records-toolbar">
        <Input.Search
          key={studentSearchKey}
          allowClear
          enterButton={t('common.search')}
          className="admin-search"
          maxLength={RECORD_KEYWORD_MAX_LENGTH}
          placeholder={t('studentRecords.studentSearchPlaceholder')}
          onSearch={applyStudentSearch}
        />
        <Select<StudentStatus | 'all'>
          value={studentStatus}
          className="student-records-status-select"
          options={studentStatusOptions}
          onChange={applyStudentStatus}
        />
        <Button onClick={() => {
          resetStudentSearch(key => key + 1)
          setStudentStatus('all')
          applyStudentSearch('')
        }}>{t('common.resetFilters')}</Button>
        <DataTransfer name={['学生信息', 'Students']} rows={exportStudents}
          fields={{ student_no: '学号', user_id: '用户 ID', name: '姓名', gender: '性别', status: '学籍状态', created_at: '创建时间' }} />
        <Tooltip title={t('studentImport.entryHint')}>
          <Button
            type="primary"
            icon={<ImportOutlined />}
            onClick={() =>
              navigate(`${getPortalPath(portalKey)}/${STUDENT_IMPORT_ROUTE}?from=archive_m7`)
            }
          >
            {t('studentImport.entry')}
          </Button>
        </Tooltip>
      </div>
      <div className="data-scroll">
        {studentList.error ? (
          <ErrorState message={studentList.error} onRetry={() => studentList.refresh()} />
        ) : (
          <ResponsiveTable<StudentInfo>
            rowKey="student_no"
            loading={studentList.loading}
            {...studentDisplay.props}
            dataSource={studentList.data}
            locale={{ emptyText: t('common.noData') }}
            sticky
            onDetail={row => openStudentDetail(row.student_no)}
            onRow={(record: StudentInfo) => ({
              onDoubleClick: (event) => {
                if (isEntryActionTarget(event.target)) return
                openStudentDetail(record.student_no)
              },
              title: t('studentRecords.rowClickHint'),
              style: { cursor: 'pointer' },
            })}
            pagination={{
              current: studentList.page,
              pageSize: studentList.pageSize,
              total: studentList.total,
              showSizeChanger: true,
              pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
              showQuickJumper: true,
              showTotal: (n: number) =>
                formatPaginationTotal(t, n, studentList.pageSize),
              onChange: (nextPage: number, nextPageSize: number) => {
                if (nextPageSize !== studentList.pageSize) {
                  studentList.setPageSize(nextPageSize)
                } else {
                  studentList.setPage(nextPage)
                }
              },
            }}
          />
        )}
      </div>
    </>
  )

  /** 日常记录 Tab：工具条（关键词 + 性质 + 发生时间范围 + 新建）+ 可滚动表格 */
  const recordPane = (
    <>
      <div className="approval-toolbar page-fixed-toolbar student-records-toolbar">
        <Input.Search
          key={recordSearchKey}
          allowClear
          enterButton={t('common.search')}
          className="admin-search"
          maxLength={RECORD_KEYWORD_MAX_LENGTH}
          placeholder={t('studentRecords.recordSearchPlaceholder')}
          onSearch={applyRecordSearch}
        />
        <Select<RecordType>
          allowClear
          value={recordNature}
          className="student-records-nature-select"
          placeholder={t('studentRecords.natureFilter')}
          options={natureOptions}
          onChange={(value) => applyRecordNature(value)}
        />
        <DatePicker.RangePicker
          allowClear
          allowEmpty={[true, true]}
          format="YYYY-MM-DD"
          value={recordDateRange}
          placeholder={[t('common.startDate'), t('common.endDate')]}
          onChange={(dates) =>
            applyRecordDateRange(
              dates?.[0] && dates[1] ? [dates[0], dates[1]] : null,
            )
          }
        />
        <Button onClick={() => {
          resetRecordSearch(key => key + 1)
          setRecordNature(undefined)
          setRecordDateRange(null)
          applyRecordSearch('')
        }}>{t('common.resetFilters')}</Button>
        <DataTransfer spec={memberIds ? inScope(records, 'user_id', memberIds) : records} onImported={recordList.refresh}
          fields={{ id: '记录 ID', ...records.fields, recorder_name: '记录人', created_at: '创建时间' }}
          rows={withDetails(recordList.exportRows, row => getRecord(row.id))} />
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {t('studentRecords.newRecord')}
        </Button>
      </div>
      <div className="data-scroll">
        {recordList.error ? (
          <ErrorState message={recordList.error} onRetry={() => recordList.refresh()} />
        ) : (
          <ResponsiveTable<DailyRecordInfo>
            rowKey="id"
            loading={recordList.loading}
            {...recordDisplay.props}
            dataSource={recordList.data}
            locale={{ emptyText: t('common.noData') }}
            sticky
            onDetail={row => openRecordDetail(row.id)}
            onRow={(record: DailyRecordInfo) => ({
              onDoubleClick: (event) => {
                if (isEntryActionTarget(event.target)) return
                openRecordDetail(record.id)
              },
              title: t('studentRecords.rowClickHint'),
              style: { cursor: 'pointer' },
            })}
            pagination={{
              current: recordList.page,
              pageSize: recordList.pageSize,
              total: recordList.total,
              showSizeChanger: true,
              pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
              showQuickJumper: true,
              showTotal: (n: number) =>
                formatPaginationTotal(t, n, recordList.pageSize),
              onChange: (nextPage: number, nextPageSize: number) => {
                if (nextPageSize !== recordList.pageSize) {
                  recordList.setPageSize(nextPageSize)
                } else {
                  recordList.setPage(nextPage)
                }
              },
            }}
          />
        )}
      </div>
    </>
  )

  return (
    <>
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('studentRecords.title')}{org && <Tag>{org.name}</Tag>}</h3>
          <div className="approval-toolbar">
            {activeTab === 'students' ? studentDisplay.controls : recordDisplay.controls}
            <Button
              icon={<ReloadOutlined />}
              loading={
                activeTab === 'students' ? studentList.loading : recordList.loading
              }
              onClick={refreshActiveList}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        {/* 卡片体固定：Tabs 标签与筛选工具条不动，仅下方表格区域滚动（代码要求 23） */}
        <div className="panel-card-body data-page-body">
          <Tabs
            className="fill-tabs"
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'students',
                label: t('studentRecords.tabStudents'),
                children: studentPane,
              },
              {
                key: 'records',
                label: t('studentRecords.tabRecords'),
                children: recordPane,
              },
            ]}
          />
        </div>

      {/* 学生档案：行双击打开；基本信息 + 8 类档案记录页签 */}
      <StudentArchiveModal
        studentNo={studentDetailNo}
        onClose={() => setStudentDetailNo(null)}
      />

      {/* 日常记录详情：行点击打开；底部提供编辑/删除（删除需 Popconfirm 确认） */}
      <Modal
        open={recordDetailOpen}
        title={t('studentRecords.recordDetailTitle')}
        width={640}
        footer={
          recordDetail ? (
            <div className="student-records-modal-footer">
              <Popconfirm
                title={t('studentRecords.deleteConfirm')}
                okText={t('studentRecords.delete')}
                cancelText={t('common.cancel')}
                okButtonProps={{ danger: true, loading: deletingId === recordDetail.id }}
                onConfirm={() => void removeRecord(recordDetail.id)}
              >
                <Button danger icon={<DeleteOutlined />}>
                  {t('studentRecords.delete')}
                </Button>
              </Popconfirm>
              <Button onClick={closeRecordDetail}>{t('common.close')}</Button>
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => openEdit(recordDetail)}
              >
                {t('studentRecords.edit')}
              </Button>
            </div>
          ) : (
            <Button onClick={closeRecordDetail}>{t('common.close')}</Button>
          )
        }
        onCancel={closeRecordDetail}
        destroyOnHidden
      >
        {recordDetailError ? (
          <ErrorState
            message={recordDetailError}
            onRetry={() => {
              if (recordDetailId !== null) void loadRecordDetail(recordDetailId, true)
            }}
          />
        ) : (
          <Spin spinning={recordDetailLoading}>
            <Descriptions
              bordered
              column={1}
              size="small"
              items={[
                {
                  key: 'id',
                  label: t('studentRecords.recordId'),
                  children: recordDetail?.id ?? '—',
                },
                {
                  key: 'user_id',
                  label: t('studentRecords.recordUserId'),
                  children: recordDetail?.user_id ?? '—',
                },
                {
                  key: 'nature',
                  label: t('studentRecords.nature'),
                  children: recordDetail ? (
                    <Tag color={RECORD_NATURE_COLOR[recordDetail.nature] ?? 'default'}>
                      {getRecordNatureLabel(recordDetail.nature, t)}
                    </Tag>
                  ) : (
                    '—'
                  ),
                },
                {
                  key: 'occurred_at',
                  label: t('studentRecords.occurredAt'),
                  children: recordDetail
                    ? formatDateTime(recordDetail.occurred_at, locale)
                    : '—',
                },
                {
                  key: 'recorder_id',
                  label: t('studentRecords.recorderId'),
                  children: recordDetail?.recorder_id ?? '—',
                },
                {
                  key: 'created_at',
                  label: t('studentRecords.createdAt'),
                  children: recordDetail
                    ? formatDateTime(recordDetail.created_at, locale)
                    : '—',
                },
                {
                  key: 'updated_at',
                  label: t('studentRecords.updatedAt'),
                  children: recordDetail
                    ? formatDateTime(recordDetail.updated_at, locale)
                    : '—',
                },
              ]}
            />
            {recordDetail?.content && (
              <>
                <div className="student-records-detail-label">
                  {t('studentRecords.content')}
                </div>
                <p className="student-records-content">{recordDetail.content}</p>
              </>
            )}
          </Spin>
        )}
      </Modal>

      {/* 新建 / 编辑记录：学生用户 ID、性质、内容、发生时间 */}
      <Modal
        open={editor !== null}
        title={
          editor?.mode === 'edit'
            ? t('studentRecords.editTitle')
            : t('studentRecords.createTitle')
        }
        width={560}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        confirmLoading={saving}
        onCancel={() => setEditor(null)}
        onOk={() => void submitRecord()}
        destroyOnHidden
      >
        <Form form={recordForm} layout="vertical" preserve={false}>
          <Form.Item
            name="user_id"
            label={t('studentRecords.recordUserId')}
            rules={[
              { required: true, message: t('studentRecords.userIdRequired') },
              {
                validator: (_, value: number | null) =>
                  !value || !memberIds || memberIds.has(value) || editor?.mode === 'edit'
                    ? Promise.resolve()
                    : Promise.reject(new Error(locale === 'zh' ? '该学生不在当前组织内' : 'Student outside this organization')),
              },
              {
                validator: (_, value: number | null) =>
                  value === null || value === undefined || (Number.isInteger(value) && value >= RECORD_USER_ID_MIN)
                    ? Promise.resolve()
                    : Promise.reject(new Error(t('studentRecords.userIdInvalid'))),
              },
            ]}
          >
            <InputNumber
              min={RECORD_USER_ID_MIN}
              precision={0}
              disabled={editor?.mode === 'edit'}
              style={{ width: '100%' }}
              placeholder={t('studentRecords.userIdPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="nature"
            label={t('studentRecords.nature')}
            rules={[{ required: true, message: t('studentRecords.natureRequired') }]}
          >
            <Select<RecordType>
              options={natureOptions}
              placeholder={t('studentRecords.naturePlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="content"
            label={t('studentRecords.content')}
            rules={[{ required: true, message: t('studentRecords.contentRequired') }]}
          >
            <Input.TextArea
              rows={5}
              maxLength={RECORD_CONTENT_MAX_LENGTH}
              showCount
              placeholder={t('studentRecords.contentPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="occurred_at"
            label={t('studentRecords.occurredAt')}
            rules={[{ required: true, message: t('studentRecords.occurredAtRequired') }]}
          >
            <DatePicker
              showTime
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              placeholder={t('studentRecords.occurredAtPlaceholder')}
            />
          </Form.Item>
        </Form>
      </Modal>

    </>
  )
}

export default function StudentRecordsView() {
  const [activeTab, setActiveTab] = useState('students')
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  const query = useCallback(async () => org ? listOrgMemberUids(org.id, true) : undefined, [org])
  const { data, loading, error, refresh } = useQueryResult(query)
  return (
    <div className="data-page-view">
      <OrgScopeLayout selectedOrgId={org?.id ?? null} onSelectOrg={setOrg}>
        {loading ? <Spin /> : error ? <ErrorState message={error} onRetry={refresh} /> :
          <RecordsPane key={org?.id ?? 'all'} org={org} activeTab={activeTab} setActiveTab={setActiveTab} scopeUids={org ? data ?? [] : undefined} />}
      </OrgScopeLayout>
    </div>
  )
}
