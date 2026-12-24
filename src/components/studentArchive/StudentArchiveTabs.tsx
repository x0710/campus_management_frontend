/**
 * 学生档案页签（可复用）。
 *
 * 汇总 8 类学生档案记录查询接口（api/studentRecords.ts）：
 * 学业统计、综合测评、住宿历史、困难认定、资助明细、公益服务、奖励及奖学金、处分记录；
 * 另有可选的基本信息页签（由调用方传入 basicInfo）。
 *
 * 交互约定：
 * - 每个页签独立分页（每页最多 100 行、展示总数与快速跳页，代码要求 12）；
 * - 年份 / 学期筛选变化后回到第 1 页重新查询；刷新按钮强制绕过会话缓存；
 * - 奖励记录使用 source + id 组合作为行键（两表 id 可能重复）；
 * - 处分记录的附件按文件 ID 展示图片 / 提供下载（代码要求 35）。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { ReloadOutlined } from '@ant-design/icons'
import { Button, Descriptions, Modal, Select, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { ReactNode } from 'react'
import { useCallback, useMemo, useState } from 'react'
import {
  queryStudentAcademicSummaries,
  queryStudentAccommodations,
  queryStudentAssessments,
  queryStudentFinancialAids,
  queryStudentHardships,
  queryStudentRewards,
  queryStudentViolations,
  queryStudentVolunteers,
} from '../../api/studentRecords'
import type { PaginatedResponse } from '../../api/types/common'
import type {
  StudentAcademicSummary,
  StudentAccommodation,
  StudentAssessment,
  StudentFinancialAid,
  StudentHardship,
  StudentRecordQuery,
  StudentReward,
  StudentViolation,
  StudentVolunteer,
} from '../../api/types/studentRecords'
import type { ViolationSeverity } from '../../api/types/violations'
import {
  STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
  STUDENT_REWARD_SOURCE_COLOR,
} from '../../config/studentRecords'
import { VIOLATION_SEVERITY_COLOR } from '../../config/violation'
import { usePaginated } from '../../hooks/usePaginated'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateOnly, formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatCentsAsYuan } from '../../utils/money'
import { formatPaginationTotal } from '../../utils/pagination'
import {
  formatAcademicYear,
  getAcademicYearOptions,
  getCurrentAcademicYear,
  getSemesterValues,
} from '../../utils/studentRecords'
import ErrorState from '../ErrorState'
import FileAttachment from '../FileAttachment'

/** 列表查询参数：学业统计额外支持 semester */
type ArchiveRecordQuery = StudentRecordQuery & { semester?: string }

/** 档案记录表格通用属性 */
interface RecordTableProps<T> {
  uid: number
  fetcher: (
    uid: number,
    query: StudentRecordQuery,
    force?: boolean,
  ) => Promise<PaginatedResponse<T>>
  columns: ColumnsType<T>
  rowKey: string | ((record: T) => string)
  /** 学年筛选是否必填（学业统计接口要求 academic_year） */
  academicYearRequired?: boolean
  /** 是否展示学期筛选（仅学业统计） */
  semesterFilter?: boolean
  /** 双击行查看详情：标题 i18n key + 详情内容渲染函数 */
  detail?: { titleKey: string; render: (record: T) => ReactNode }
}

/** 学业统计请求包装：academic_year 缺失时以当前学年兜底（表单 / 筛选始终带值） */
function fetchAcademicSummaries(
  uid: number,
  query: StudentRecordQuery,
  force?: boolean,
): Promise<PaginatedResponse<StudentAcademicSummary>> {
  return queryStudentAcademicSummaries(
    uid,
    { ...query, academic_year: query.academic_year ?? getCurrentAcademicYear() },
    force,
  )
}

/**
 * 单个档案记录表格：学年 / 学期筛选 + 刷新 + 服务端分页 + 可选行详情。
 * @param props 类型：RecordTableProps<T>；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
function RecordTable<T extends object>({
  uid,
  fetcher,
  columns,
  rowKey,
  academicYearRequired = false,
  semesterFilter = false,
  detail,
}: RecordTableProps<T>) {
  const t = useT()
  const [academicYear, setAcademicYear] = useState<number | undefined>(
    academicYearRequired ? getCurrentAcademicYear() : undefined,
  )
  const [semester, setSemester] = useState<string | undefined>(undefined)
  const [detailRow, setDetailRow] = useState<T | null>(null)

  const initialQuery = useMemo<Omit<ArchiveRecordQuery, 'page' | 'page_size'>>(
    () => ({
      ...(academicYear !== undefined ? { academic_year: academicYear } : {}),
      ...(semester !== undefined ? { semester } : {}),
    }),
    [academicYear, semester],
  )
  const load = useCallback(
    (query: ArchiveRecordQuery, force?: boolean) => fetcher(uid, query, force),
    [uid, fetcher],
  )
  const table = usePaginated<T, ArchiveRecordQuery>(load, initialQuery)

  /** 学年选项：学业统计必填时仅展示具体学年，其余表格首项为「全部学年」 */
  const yearOptions = useMemo(() => {
    const options = getAcademicYearOptions().map((year) => ({
      value: year,
      label: formatAcademicYear(year),
    }))
    return academicYearRequired
      ? options
      : [{ value: 'all' as const, label: t('studentRecords.allAcademicYears') }, ...options]
  }, [academicYearRequired, t])

  /** 学期选项：按当前选中的学年生成（第 1 / 2 学期与学年汇总） */
  const semesterOptions = useMemo(() => {
    if (!semesterFilter) return []
    const year = academicYear ?? getCurrentAcademicYear()
    const [first, second, summary] = getSemesterValues(year)
    const vars = { year, next: year + 1 }
    return [
      { value: first, label: t('studentRecords.semesterFirst', vars) },
      { value: second, label: t('studentRecords.semesterSecond', vars) },
      { value: summary, label: t('studentRecords.semesterSummary', vars) },
    ]
  }, [semesterFilter, academicYear, t])

  /**
   * 切换学年：回到第 1 页并重新查询；学期选项随学年变化，故同时清空学期筛选。
   * @param value 类型：number | 'all'；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applyAcademicYear = (value: number | 'all') => {
    setAcademicYear(value === 'all' ? undefined : value)
    setSemester(undefined)
    table.setPage(1)
    table.reload()
  }

  /**
   * 切换学期：回到第 1 页并重新查询。
   * @param value 类型：string | undefined；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applySemester = (value: string | undefined) => {
    setSemester(value)
    table.setPage(1)
    table.reload()
  }

  return (
    <>
      <div className="approval-toolbar student-records-toolbar">
        <Select<number | 'all'>
          value={academicYear ?? 'all'}
          className="student-records-status-select"
          placeholder={t('studentRecords.academicYear')}
          options={yearOptions}
          onChange={applyAcademicYear}
        />
        {semesterFilter && (
          <Select<string>
            allowClear
            value={semester}
            className="student-records-status-select"
            placeholder={t('studentRecords.allSemesters')}
            options={semesterOptions}
            onChange={applySemester}
          />
        )}
        <DataTransfer key={uid} name={[detail ? t(detail.titleKey) : '学生档案', detail ? t(detail.titleKey) : 'Student records']}
          disabled={table.loading || !!table.error} rows={table.exportRows}
          fields={Object.fromEntries(columns.flatMap(col => 'dataIndex' in col && typeof col.dataIndex === 'string' && typeof col.title === 'string'
            ? [[col.dataIndex, col.dataIndex === 'amount_cents' ? ['金额（分）', 'Amount (cents)'] : [col.title, col.title]]] : []))} />
        <Tooltip title={t('studentRecords.refreshHint')}>
          <Button
            icon={<ReloadOutlined />}
            loading={table.loading}
            onClick={() => table.refresh()}
          >
            {t('common.refresh')}
          </Button>
        </Tooltip>
      </div>
      {table.error ? (
        <ErrorState message={table.error} onRetry={() => table.refresh()} />
      ) : (
        <Table<T>
          rowKey={rowKey}
          size="small"
          loading={table.loading}
          columns={columns}
          dataSource={table.data}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 900 }}
          onRow={
            detail
              ? (record) => ({
                  onDoubleClick: (event: React.MouseEvent) => {
                    if (isEntryActionTarget(event.target)) return
                    setDetailRow(record)
                  },
                  title: t('studentRecords.rowClickHint'),
                  style: { cursor: 'pointer' },
                })
              : undefined
          }
          pagination={{
            current: table.page,
            pageSize: table.pageSize,
            total: table.total,
            showSizeChanger: true,
            pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
            showQuickJumper: true,
            showTotal: (total: number) =>
              formatPaginationTotal(t, total, table.pageSize),
            onChange: (nextPage: number, nextPageSize: number) => {
              if (nextPageSize !== table.pageSize) table.setPageSize(nextPageSize)
              else table.setPage(nextPage)
            },
          }}
        />
      )}
      {detail && (
        <Modal
          open={detailRow !== null}
          title={t(detail.titleKey)}
          width={640}
          footer={<Button onClick={() => setDetailRow(null)}>{t('common.close')}</Button>}
          onCancel={() => setDetailRow(null)}
          destroyOnHidden
        >
          {detailRow ? detail.render(detailRow) : null}
        </Modal>
      )}
    </>
  )
}

/**
 * 学生档案页签：基本信息（可选）+ 8 类档案记录。
 * @param props 类型：{ uid: number; basicInfo?: ReactNode }；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function StudentArchiveTabs({
  uid,
  basicInfo,
  visibleTabKeys,
}: {
  /** 学生用户 ID（非学号） */
  uid: number
  /** 基本信息页签内容；不传则不展示基本信息页签 */
  basicInfo?: ReactNode
  /** 仅展示指定页签（管理页按类别拆页时使用）；不传则展示全部页签 */
  visibleTabKeys?: string[]
}) {
  const t = useT()
  const locale = useSettingsStore((state) => state.locale)
  const [activeTab, setActiveTab] = useState(
    visibleTabKeys?.[0] ?? (basicInfo !== undefined ? 'basic' : 'academic'),
  )

  const academicColumns = useMemo<ColumnsType<StudentAcademicSummary>>(
    () => [
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 130,
        render: (year: number) => formatAcademicYear(year),
      },
      {
        title: t('studentRecords.semester'),
        dataIndex: 'semester',
        key: 'semester',
        width: 170,
      },
      {
        title: t('studentRecords.gpa'),
        dataIndex: 'gpa',
        key: 'gpa',
        width: 110,
        render: (value: number | null) => value ?? '—',
      },
      {
        title: t('studentRecords.gpaRank'),
        dataIndex: 'gpa_rank',
        key: 'gpa_rank',
        width: 110,
        render: (value: number | null) => value ?? '—',
      },
      {
        title: t('studentRecords.failedCount'),
        dataIndex: 'failed_count',
        key: 'failed_count',
        width: 120,
        render: (value: number | null) => value ?? '—',
      },
    ],
    [t],
  )

  const assessmentColumns = useMemo<ColumnsType<StudentAssessment>>(
    () => [
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 140,
        render: (year: number) => formatAcademicYear(year),
      },
      {
        title: t('studentRecords.score'),
        dataIndex: 'score',
        key: 'score',
        width: 120,
        render: (value: number | null) => value ?? '—',
      },
      {
        title: t('studentRecords.ranking'),
        dataIndex: 'ranking',
        key: 'ranking',
        width: 120,
        render: (value: number | null) => value ?? '—',
      },
    ],
    [t],
  )

  const accommodationColumns = useMemo<ColumnsType<StudentAccommodation>>(
    () => [
      {
        title: t('studentRecords.building'),
        dataIndex: 'building',
        key: 'building',
        width: 150,
      },
      {
        title: t('studentRecords.roomNo'),
        dataIndex: 'room_no',
        key: 'room_no',
        width: 120,
      },
      {
        title: t('studentRecords.bedNo'),
        dataIndex: 'bed_no',
        key: 'bed_no',
        width: 110,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentRecords.checkInDate'),
        dataIndex: 'check_in_date',
        key: 'check_in_date',
        width: 130,
        render: (value: string) => formatDateOnly(value),
      },
      {
        title: t('studentRecords.checkOutDate'),
        dataIndex: 'check_out_date',
        key: 'check_out_date',
        width: 130,
        render: (value: string | null) => formatDateOnly(value),
      },
    ],
    [t],
  )

  const hardshipColumns = useMemo<ColumnsType<StudentHardship>>(
    () => [
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 140,
        render: (year: number) => formatAcademicYear(year),
      },
      {
        title: t('studentRecords.hardshipLevel'),
        dataIndex: 'hardship_level',
        key: 'hardship_level',
        width: 160,
      },
      {
        title: t('studentRecords.prioritySupport'),
        dataIndex: 'priority_support',
        key: 'priority_support',
        width: 130,
        render: (value: boolean | null) =>
          value === null ? '—' : (
            <Tag color={value ? 'orange' : 'default'}>
              {value ? t('studentRecords.boolYes') : t('studentRecords.boolNo')}
            </Tag>
          ),
      },
    ],
    [t],
  )

  const financialAidColumns = useMemo<ColumnsType<StudentFinancialAid>>(
    () => [
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 130,
        render: (year: number) => formatAcademicYear(year),
      },
      {
        title: t('studentRecords.project'),
        dataIndex: 'project',
        key: 'project',
        ellipsis: true,
      },
      {
        title: t('studentRecords.amount'),
        dataIndex: 'amount_cents',
        key: 'amount_cents',
        width: 160,
        align: 'right',
        render: (cents: number) => formatCentsAsYuan(cents, locale),
      },
      {
        title: t('studentRecords.sourceKey'),
        dataIndex: 'source_key',
        key: 'source_key',
        width: 200,
        ellipsis: true,
      },
    ],
    [t, locale],
  )

  const volunteerColumns = useMemo<ColumnsType<StudentVolunteer>>(
    () => [
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 140,
        render: (year: number) => formatAcademicYear(year),
      },
      {
        title: t('studentRecords.minutes'),
        dataIndex: 'minutes',
        key: 'minutes',
        width: 170,
        render: (minutes: number | null) =>
          minutes === null
            ? '—'
            : t('studentRecords.minutesValue', { n: minutes }),
      },
      {
        title: t('studentRecords.completed'),
        dataIndex: 'completed',
        key: 'completed',
        width: 130,
        render: (value: boolean | null) =>
          value === null ? '—' : (
            <Tag color={value ? 'green' : 'default'}>
              {value ? t('studentRecords.boolYes') : t('studentRecords.boolNo')}
            </Tag>
          ),
      },
    ],
    [t],
  )

  const rewardColumns = useMemo<ColumnsType<StudentReward>>(
    () => [
      {
        title: t('studentRecords.rewardSource'),
        dataIndex: 'source',
        key: 'source',
        width: 100,
        render: (source: StudentReward['source']) => (
          <Tag color={STUDENT_REWARD_SOURCE_COLOR[source] ?? 'default'}>
            {t(`studentRecords.rewardSource_${source}`)}
          </Tag>
        ),
      },
      {
        title: t('studentRecords.project'),
        dataIndex: 'project',
        key: 'project',
        ellipsis: true,
      },
      {
        title: t('studentRecords.category'),
        dataIndex: 'category',
        key: 'category',
        width: 130,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentRecords.awardLevel'),
        dataIndex: 'award_level',
        key: 'award_level',
        width: 130,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 130,
        render: (year: number | null) => (year === null ? '—' : formatAcademicYear(year)),
      },
      {
        title: t('studentRecords.amount'),
        dataIndex: 'amount_cents',
        key: 'amount_cents',
        width: 150,
        align: 'right',
        render: (cents: number) => formatCentsAsYuan(cents, locale),
      },
    ],
    [t, locale],
  )

  const violationColumns = useMemo<ColumnsType<StudentViolation>>(
    () => [
      {
        title: t('studentRecords.category'),
        dataIndex: 'category',
        key: 'category',
        width: 130,
      },
      {
        title: t('studentRecords.recordTitle'),
        dataIndex: 'title',
        key: 'title',
        ellipsis: true,
      },
      {
        title: t('studentRecords.severity'),
        dataIndex: 'severity',
        key: 'severity',
        width: 110,
        render: (severity: string) => (
          <Tag color={VIOLATION_SEVERITY_COLOR[severity as ViolationSeverity] ?? 'default'}>
            {t(`memberDetail.severity_${severity}`)}
          </Tag>
        ),
      },
      {
        title: t('studentRecords.occurredAt'),
        dataIndex: 'occurred_at',
        key: 'occurred_at',
        width: 170,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('studentRecords.releasedAt'),
        dataIndex: 'released_at',
        key: 'released_at',
        width: 170,
        render: (value: string | null) => formatDateTime(value, locale),
      },
      {
        title: t('studentRecords.attachment'),
        dataIndex: 'attachment',
        key: 'attachment',
        width: 120,
        render: (fileId: number | null) =>
          fileId === null
            ? t('studentRecords.noAttachment')
            : t('studentRecords.hasAttachment'),
      },
    ],
    [t, locale],
  )

  return (
    <Tabs
      activeKey={activeTab}
      onChange={setActiveTab}
      items={[
        ...(basicInfo !== undefined
          ? [
              {
                key: 'basic',
                label: t('studentRecords.tabBasic'),
                children: basicInfo,
              },
            ]
          : []),
        {
          key: 'academic',
          label: t('studentRecords.tabAcademic'),
          children:
            activeTab === 'academic' ? (
              <RecordTable<StudentAcademicSummary>
                uid={uid}
                fetcher={fetchAcademicSummaries}
                rowKey="id"
                columns={academicColumns}
                academicYearRequired
                semesterFilter
              />
            ) : null,
        },
        {
          key: 'assessments',
          label: t('studentRecords.tabAssessments'),
          children:
            activeTab === 'assessments' ? (
              <RecordTable<StudentAssessment>
                uid={uid}
                fetcher={queryStudentAssessments}
                rowKey="id"
                columns={assessmentColumns}
              />
            ) : null,
        },
        {
          key: 'accommodations',
          label: t('studentRecords.tabAccommodations'),
          children:
            activeTab === 'accommodations' ? (
              <RecordTable<StudentAccommodation>
                uid={uid}
                fetcher={queryStudentAccommodations}
                rowKey="id"
                columns={accommodationColumns}
              />
            ) : null,
        },
        {
          key: 'hardships',
          label: t('studentRecords.tabHardships'),
          children:
            activeTab === 'hardships' ? (
              <RecordTable<StudentHardship>
                uid={uid}
                fetcher={queryStudentHardships}
                rowKey="id"
                columns={hardshipColumns}
              />
            ) : null,
        },
        {
          key: 'financialAids',
          label: t('studentRecords.tabFinancialAids'),
          children:
            activeTab === 'financialAids' ? (
              <RecordTable<StudentFinancialAid>
                uid={uid}
                fetcher={queryStudentFinancialAids}
                rowKey="id"
                columns={financialAidColumns}
              />
            ) : null,
        },
        {
          key: 'volunteers',
          label: t('studentRecords.tabVolunteers'),
          children:
            activeTab === 'volunteers' ? (
              <RecordTable<StudentVolunteer>
                uid={uid}
                fetcher={queryStudentVolunteers}
                rowKey="id"
                columns={volunteerColumns}
              />
            ) : null,
        },
        {
          key: 'rewards',
          label: t('studentRecords.tabRewards'),
          children:
            activeTab === 'rewards' ? (
              <RecordTable<StudentReward>
                uid={uid}
                fetcher={queryStudentRewards}
                rowKey={(record) => `${record.source}-${record.id}`}
                columns={rewardColumns}
                detail={{
                  titleKey: 'studentRecords.recordDetailTitle',
                  render: (record) => (
                    <Descriptions
                      bordered
                      size="small"
                      column={1}
                      items={[
                        {
                          key: 'source',
                          label: t('studentRecords.rewardSource'),
                          children: (
                            <Tag color={STUDENT_REWARD_SOURCE_COLOR[record.source] ?? 'default'}>
                              {t(`studentRecords.rewardSource_${record.source}`)}
                            </Tag>
                          ),
                        },
                        {
                          key: 'project',
                          label: t('studentRecords.project'),
                          children: record.project || '—',
                        },
                        {
                          key: 'category',
                          label: t('studentRecords.category'),
                          children: record.category || '—',
                        },
                        {
                          key: 'award_level',
                          label: t('studentRecords.awardLevel'),
                          children: record.award_level || '—',
                        },
                        {
                          key: 'academic_year',
                          label: t('studentRecords.academicYear'),
                          children:
                            record.academic_year === null
                              ? '—'
                              : formatAcademicYear(record.academic_year),
                        },
                        {
                          key: 'amount',
                          label: t('studentRecords.amount'),
                          children: formatCentsAsYuan(record.amount_cents, locale),
                        },
                        {
                          key: 'source_key',
                          label: t('studentRecords.sourceKey'),
                          children: record.source_key || '—',
                        },
                      ]}
                    />
                  ),
                }}
              />
            ) : null,
        },
        {
          key: 'violations',
          label: t('studentRecords.tabViolations'),
          children:
            activeTab === 'violations' ? (
              <RecordTable<StudentViolation>
                uid={uid}
                fetcher={queryStudentViolations}
                rowKey="id"
                columns={violationColumns}
                detail={{
                  titleKey: 'studentRecords.recordDetailTitle',
                  render: (record) => (
                    <Descriptions
                      bordered
                      size="small"
                      column={1}
                      items={[
                        {
                          key: 'category',
                          label: t('studentRecords.category'),
                          children: record.category || '—',
                        },
                        {
                          key: 'title',
                          label: t('studentRecords.recordTitle'),
                          children: record.title || '—',
                        },
                        {
                          key: 'severity',
                          label: t('studentRecords.severity'),
                          children: (
                            <Tag
                              color={
                                VIOLATION_SEVERITY_COLOR[record.severity as ViolationSeverity] ??
                                'default'
                              }
                            >
                              {t(`memberDetail.severity_${record.severity}`)}
                            </Tag>
                          ),
                        },
                        {
                          key: 'occurred_at',
                          label: t('studentRecords.occurredAt'),
                          children: formatDateTime(record.occurred_at, locale),
                        },
                        {
                          key: 'released_at',
                          label: t('studentRecords.releasedAt'),
                          children: formatDateTime(record.released_at, locale),
                        },
                        {
                          key: 'location',
                          label: t('studentRecords.location'),
                          children: record.location || '—',
                        },
                        {
                          key: 'description',
                          label: t('studentRecords.description'),
                          children: record.description || '—',
                        },
                        {
                          key: 'attachment',
                          label: t('studentRecords.attachment'),
                          children: <FileAttachment fileId={record.attachment} />,
                        },
                      ]}
                    />
                  ),
                }}
              />
            ) : null,
        },
      ].filter((item) => !visibleTabKeys || visibleTabKeys.includes(String(item.key)))}
    />
  )
}
