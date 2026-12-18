/**
 * 资料端「综合查询」页（学生信息）。
 *
 * 职责：左侧组织树选择组织后，右侧只展示该组织成员的学生名单
 * （按姓名/学号关键词与学习状态分页查询）；双击行打开学生档案弹窗
 * （基本信息 + 档案记录页签，见 StudentArchiveModal），右上角「批量导入」进入导入页。
 *
 * /api/students 不支持按组织过滤，因此选中组织时先拉取该组织成员用户 ID，
 * 再用 createScopedStudentQuery 在内存过滤并按页切片（全部学生分页请求走会话缓存）。
 *
 * 交互约定：关键词只在回车或点击搜索按钮时提交，禁止逐字请求（代码要求 26）；
 * 分页每页最多 100 行，并展示总数、页码与每页条数（代码要求 12）。
 */
import { ImportOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, Input, Select, Spin, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { listOrgMemberUids } from '../../api/organizations'
import { queryStudents } from '../../api/students'
import type { OrganizationInfo } from '../../api/types/organizations'
import type {
  StudentInfo,
  StudentQuery,
  StudentStatus,
} from '../../api/types/students'
import ErrorState from '../../components/ErrorState'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import StudentArchiveModal from '../../components/studentArchive/StudentArchiveModal'
import { STUDENT_IMPORT_ROUTE } from '../../config/studentImport'
import { getPortalPath } from '../../config/routes'
import {
  RECORD_KEYWORD_MAX_LENGTH,
  STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
  STUDENT_STATUS_COLOR,
  STUDENT_STATUS_ORDER,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { usePortalParams } from '../../hooks/usePortalParams'
import type { TranslateFn } from '../../i18n'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { normalizeGender } from '../../utils/gender'
import { formatPaginationTotal } from '../../utils/pagination'
import { createScopedStudentQuery } from '../../utils/studentScope'
import './StudentRecordsView.css'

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
 * 学生名单面板：关键词 / 学籍状态筛选 + 分页表格 + 学生档案弹窗。
 * @param props 类型：{ scopeUids?: number[] }；默认值：无；是否必填：可选
 * @returns 类型：Element
 */
function StudentPane({ scopeUids }: { scopeUids?: number[] }) {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()

  const [studentKeyword, setStudentKeyword] = useState('')
  const [studentStatus, setStudentStatus] = useState<StudentStatus | 'all'>('all')

  /** 按组织过滤时使用内存过滤查询，否则走服务端分页 */
  const fetcher = useMemo(
    () => (scopeUids ? createScopedStudentQuery(scopeUids) : queryStudents),
    [scopeUids],
  )

  const studentList = usePaginated<StudentInfo, StudentQuery>(fetcher, {
    ...(studentKeyword.trim() ? { keyword: studentKeyword.trim() } : {}),
    ...(studentStatus === 'all' ? {} : { status: studentStatus }),
  })

  // 学生档案弹窗：null 表示关闭
  const [studentDetailNo, setStudentDetailNo] = useState<string | null>(null)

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

  /** 学生表格列：学号、姓名、性别、状态、创建时间（行点击查看详情） */
  const studentColumns: ColumnsType<StudentInfo> = [
    {
      title: t('studentRecords.studentNo'),
      dataIndex: 'student_no',
      key: 'student_no',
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

  return (
    <>
      <div className="approval-toolbar page-fixed-toolbar student-records-toolbar">
        <Input.Search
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
        <Tooltip title={t('studentRecords.refreshHint')}>
          <Button
            icon={<ReloadOutlined />}
            loading={studentList.loading}
            onClick={() => studentList.refresh()}
          >
            {t('common.refresh')}
          </Button>
        </Tooltip>
      </div>
      <div className="data-scroll">
        {studentList.error ? (
          <ErrorState
            message={studentList.error}
            onRetry={() => studentList.refresh()}
          />
        ) : (
          <Table<StudentInfo>
            rowKey="student_no"
            loading={studentList.loading}
            columns={studentColumns}
            dataSource={studentList.data}
            locale={{ emptyText: t('common.noData') }}
            scroll={{ x: 720 }}
            onRow={(record: StudentInfo) => ({
              onDoubleClick: (event) => {
                if (isEntryActionTarget(event.target)) return
                setStudentDetailNo(record.student_no)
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

      {/* 学生档案：行双击打开；基本信息 + 档案记录页签 */}
      <StudentArchiveModal
        studentNo={studentDetailNo}
        onClose={() => setStudentDetailNo(null)}
      />
    </>
  )
}

/**
 * 资料端「综合查询」视图：组织树 + 学生名单。
 * @returns 类型：Element
 */
export default function StudentRecordsView() {
  const t = useT()
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  /** 选中组织的成员用户 ID；null 表示未按组织过滤 */
  const [orgUids, setOrgUids] = useState<number[] | null>(null)
  const [orgLoading, setOrgLoading] = useState(false)
  const [orgError, setOrgError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)

  useEffect(() => {
    if (!org) {
      setOrgUids(null)
      setOrgError(null)
      setOrgLoading(false)
      return
    }
    let cancelled = false
    setOrgLoading(true)
    setOrgError(null)
    listOrgMemberUids(org.id, reloadSeq > 0)
      .then((ids) => {
        if (!cancelled) setOrgUids(ids)
      })
      .catch(() => {
        if (!cancelled) setOrgError(t('common.loadFailed'))
      })
      .finally(() => {
        if (!cancelled) setOrgLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [org, reloadSeq, t])

  return (
    <div className="data-page-view">
      <OrgScopeLayout
        selectedOrgId={org?.id ?? null}
        onSelectOrg={(next) => {
          setOrg(next)
          setReloadSeq((seq) => seq + 1)
        }}
      >
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            {t('studentRecords.title')}
            {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
          </h3>
        </header>
        <div className="panel-card-body data-page-body">
          {orgLoading ? (
            <Spin />
          ) : orgError ? (
            <ErrorState message={orgError} onRetry={() => setReloadSeq((seq) => seq + 1)} />
          ) : (
            <StudentPane
              key={`${org?.id ?? 'all'}-${reloadSeq}`}
              scopeUids={org ? (orgUids ?? []) : undefined}
            />
          )}
        </div>
      </OrgScopeLayout>
    </div>
  )
}
