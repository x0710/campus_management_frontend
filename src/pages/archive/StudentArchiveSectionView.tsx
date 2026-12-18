/**
 * 学生档案单类独立管理页（可复用）。
 *
 * 综合查询/批量导入保留原功能，同时每个档案分类各自提供一个独立管理入口：
 * 未选择学生时直接在页内展示学生查询列表（接口支持全校查询时展示全校记录），
 * 选择学生后查看该生该类记录，并可通过批量接口提交单条新增。
 * 组织 / 房间类不需要选择学生；组织页同时展示当前组织列表。
 */
import { ArrowLeftOutlined, ImportOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Descriptions,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { getStudent } from '../../api/students'
import type { StudentDetail, StudentInfo } from '../../api/types/students'
import {
  listAllOrganizations,
  listOrgMemberUids,
} from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import StudentArchiveTabs from '../../components/studentArchive/StudentArchiveTabs'
import AcademicBulkImportModal from '../../components/studentArchive/AcademicBulkImportModal'
import StudentQueryPanel from '../../components/studentArchive/StudentQueryPanel'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import RewardRecordsPanel from '../../components/studentArchive/RewardRecordsPanel'
import ErrorState from '../../components/ErrorState'
import {
  STUDENT_STATUS_COLOR,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'

/** 独立管理页面分类 */
export type StudentArchiveSectionCategory =
  | 'enrollment'
  | 'academic'
  | 'assessment'
  | 'volunteer'
  | 'reward'
  | 'release'
  | 'room'
  | 'organization'

/** 分类配置 */
interface SectionConfig {
  titleKey: string
  needsStudent: boolean
  tabKey?: string
  /** 全校记录查询面板：接口支持跨学生查询时直接展示全校数据 */
  recordList?: 'reward'
  /** 左侧组织树：选中组织时学生列表只展示该组织成员 */
  orgScope?: boolean
  info?: 'student' | 'organizations' | 'none'
  actions: { type: StudentArchiveOperationType; labelKey: string; requiresStudent?: boolean }[]
}

const SECTION_CONFIGS: Record<StudentArchiveSectionCategory, SectionConfig> = {
  enrollment: {
    titleKey: 'studentImport.sheet.enrollment',
    needsStudent: true,
    info: 'student',
    actions: [
      { type: 'enrollment', labelKey: 'studentArchiveManage.addEnrollment' },
      { type: 'status', labelKey: 'studentArchiveManage.addStatus', requiresStudent: true },
    ],
  },
  academic: {
    titleKey: 'studentImport.sheet.academic',
    needsStudent: true,
    orgScope: true,
    tabKey: 'academic',
    actions: [{ type: 'academic', labelKey: 'studentArchiveManage.addAcademic', requiresStudent: true }],
  },
  assessment: {
    titleKey: 'studentImport.sheet.assessment',
    needsStudent: true,
    orgScope: true,
    tabKey: 'assessments',
    actions: [{ type: 'assessment', labelKey: 'studentArchiveManage.addAssessment', requiresStudent: true }],
  },
  volunteer: {
    titleKey: 'studentImport.sheet.volunteer',
    needsStudent: true,
    orgScope: true,
    tabKey: 'volunteers',
    actions: [{ type: 'volunteer', labelKey: 'studentArchiveManage.addVolunteer', requiresStudent: true }],
  },
  reward: {
    titleKey: 'studentImport.sheet.reward',
    needsStudent: true,
    recordList: 'reward',
    actions: [{ type: 'reward', labelKey: 'studentArchiveManage.addReward', requiresStudent: true }],
  },
  release: {
    titleKey: 'studentImport.sheet.release',
    needsStudent: true,
    tabKey: 'violations',
    actions: [{ type: 'release', labelKey: 'studentArchiveManage.addRelease', requiresStudent: true }],
  },
  room: {
    titleKey: 'studentArchiveManage.roomTitle',
    needsStudent: false,
    info: 'none',
    actions: [{ type: 'room', labelKey: 'studentArchiveManage.addRoom' }],
  },
  organization: {
    titleKey: 'studentArchiveManage.organizationTitle',
    needsStudent: false,
    info: 'organizations',
    actions: [{ type: 'organization', labelKey: 'studentArchiveManage.addOrganization' }],
  },
}

/** 当前学籍信息卡片 */
function StudentDetailInfo({ studentNo }: { studentNo: string }) {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const [detail, setDetail] = useState<StudentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    getStudent(studentNo, true)
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(t('common.loadFailed'))
        void err
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [studentNo, t])
  if (error) return <ErrorState message={error} />
  if (loading || !detail) return <Spin />
  return (
    <Descriptions
      bordered
      size="small"
      column={2}
      title={t('studentArchiveManage.currentStudentInfo')}
      items={[
        { key: 'student_no', label: t('studentRecords.studentNo'), children: detail.student_no },
        { key: 'name', label: t('studentRecords.name'), children: detail.name || '—' },
        {
          key: 'status',
          label: t('studentRecords.status'),
          children: (
            <Tag color={STUDENT_STATUS_COLOR[detail.status] ?? 'default'}>
              {getStudentStatusLabel(detail.status, t)}
            </Tag>
          ),
        },
        {
          key: 'enrollment_year',
          label: t('studentRecords.enrollmentYear'),
          children: detail.enrollment_year,
        },
        {
          key: 'graduation_year',
          label: t('studentRecords.graduationYear'),
          children: detail.graduation_year,
        },
        {
          key: 'study_duration',
          label: t('studentImport.field.studyDuration'),
          children: detail.study_duration ?? '—',
        },
        {
          key: 'student_type',
          label: t('studentImport.field.studentType'),
          children: detail.student_type || '—',
        },
        {
          key: 'created_at',
          label: t('studentRecords.createdAt'),
          children: formatDateTime(detail.created_at, locale),
        },
      ]}
    />
  )
}

/** 组织列表（新建组织页） */
function OrganizationListInfo() {
  const t = useT()
  const [rows, setRows] = useState<OrganizationInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    listAllOrganizations(true)
      .then((list) => {
        if (!cancelled) setRows(list)
      })
      .catch(() => {
        if (!cancelled) setError(t('common.loadFailed'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [t])
  const parentName = useMemo(
    () => new Map(rows.map((item) => [item.id, item.name])),
    [rows],
  )
  const columns = useMemo<ColumnsType<OrganizationInfo>>(
    () => [
      { title: t('bulkMembers.col.orgCode'), dataIndex: 'code', key: 'code', width: 160 },
      { title: t('bulkMembers.col.orgName'), dataIndex: 'name', key: 'name' },
      {
        title: t('bulkMembers.col.orgParent'),
        key: 'parent',
        width: 220,
        render: (_, record) =>
          record.parent_id == null ? '—' : parentName.get(record.parent_id) ?? record.parent_id,
      },
    ],
    [t, parentName],
  )
  if (error) return <ErrorState message={error} />
  return (
    <>
      <Alert
        type="info"
        showIcon
        title={t('studentArchiveManage.organizationHint')}
        style={{ marginBottom: 12 }}
      />
      <Table<OrganizationInfo>
        size="small"
        loading={loading}
        rowKey="id"
        columns={columns}
        dataSource={rows}
        scroll={{ x: 640 }}
        pagination={{
          pageSize: 20,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          showQuickJumper: true,
          showTotal: (total: number) => formatPaginationTotal(t, total, 20),
        }}
      />
    </>
  )
}

/**
 * 学生档案单类独立管理页。
 * @param props 类型：{ category: StudentArchiveSectionCategory }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function StudentArchiveSectionView({
  category,
}: {
  category: StudentArchiveSectionCategory
}) {
  const t = useT()
  const config = SECTION_CONFIGS[category]
  const [student, setStudent] = useState<StudentInfo | null>(null)
  const [operation, setOperation] = useState<StudentArchiveOperationType | null>(null)
  // 学业成绩支持批量录入：下载模板填写后批量导入
  const [bulkOpen, setBulkOpen] = useState(false)
  const [reloadSeq, setReloadSeq] = useState(0)
  // 组织范围：开启后左侧展示组织树，选中组织时学生列表只展示该组织成员
  const orgScope = Boolean(config.orgScope)
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  const [orgUids, setOrgUids] = useState<number[] | null>(null)
  const [orgLoading, setOrgLoading] = useState(false)
  const [orgError, setOrgError] = useState<string | null>(null)

  const needsStudent = config.needsStudent

  useEffect(() => {
    if (!orgScope || !org) {
      setOrgUids(null)
      setOrgError(null)
      setOrgLoading(false)
      return
    }
    let cancelled = false
    setOrgLoading(true)
    setOrgError(null)
    listOrgMemberUids(org.id)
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
  }, [org, orgScope, reloadSeq, t])

  const headerActions = (
    <Space wrap>
      {needsStudent && !config.recordList && student && (
        <Button icon={<ArrowLeftOutlined />} onClick={() => setStudent(null)}>
          {t('studentArchiveManage.backToList')}
        </Button>
      )}
      {category === 'academic' && (
        <Tooltip title={t('academicBulk.addHint')}>
          <Button icon={<ImportOutlined />} onClick={() => setBulkOpen(true)}>
            {t('academicBulk.addButton')}
          </Button>
        </Tooltip>
      )}
      {config.actions.map((action) => (
        <Button
          key={action.type}
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setOperation(action.type)}
        >
          {t(action.labelKey)}
        </Button>
      ))}
    </Space>
  )

  const body = (
    <>
      {config.recordList === 'reward' ? (
        <RewardRecordsPanel key={`reward-${reloadSeq}`} />
      ) : needsStudent && !student ? (
        orgScope && orgLoading ? (
          <Spin />
        ) : orgScope && orgError ? (
          <ErrorState message={orgError} onRetry={() => setReloadSeq((seq) => seq + 1)} />
        ) : (
          <StudentQueryPanel
            key={`org-${org?.id ?? 'all'}`}
            onSelect={setStudent}
            {...(orgScope && org ? { scopeUids: orgUids ?? [] } : {})}
          />
        )
      ) : (
        <Spin spinning={false}>
          {config.tabKey && student ? (
            <StudentArchiveTabs
              key={`${student.user_id}-${reloadSeq}`}
              uid={student.user_id}
              visibleTabKeys={[config.tabKey]}
            />
          ) : null}
          {config.info === 'student' && student ? (
            <StudentDetailInfo key={`${student.student_no}-${reloadSeq}`} studentNo={student.student_no} />
          ) : null}
          {config.info === 'organizations' ? (
            <OrganizationListInfo key={`organizations-${reloadSeq}`} />
          ) : null}
          {config.info === 'none' ? (
            <Alert type="info" showIcon title={t('studentArchiveManage.roomHint')} />
          ) : null}
        </Spin>
      )}
    </>
  )

  return (
    <div className="data-page-view">
      {orgScope ? (
        <OrgScopeLayout
          selectedOrgId={org?.id ?? null}
          onSelectOrg={(next) => {
            setOrg(next)
            setStudent(null)
            setReloadSeq((seq) => seq + 1)
          }}
        >
          <header className="panel-card-header">
            <h3 className="panel-card-title">
              {t(config.titleKey)}
              {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
            </h3>
            {headerActions}
          </header>
          <div className="panel-card-body">{body}</div>
        </OrgScopeLayout>
      ) : (
        <section className="panel-card">
          <header className="panel-card-header">
            <h3 className="panel-card-title">{t(config.titleKey)}</h3>
            {headerActions}
          </header>
          <div className="panel-card-body">{body}</div>
        </section>
      )}

      {operation && (
        <StudentArchiveOperationModal
          key={`${operation}-${student?.student_no ?? 'none'}`}
          type={operation}
          student={student}
          requireStudent={Boolean(
            config.actions.find((action) => action.type === operation)?.requiresStudent,
          )}
          onClose={() => setOperation(null)}
          onApplied={(picked) => {
            if (picked) setStudent(picked)
            setReloadSeq((seq) => seq + 1)
          }}
        />
      )}
      {category === 'academic' && bulkOpen && (
        <AcademicBulkImportModal
          open
          onClose={() => setBulkOpen(false)}
          onImported={() => setReloadSeq((seq) => seq + 1)}
        />
      )}
    </div>
  )
}
