/**
 * 全校学生资助记录查询列表（可复用）。
 *
 * 用途：资料端「学生资助工作」页直接展示资助记录，并可按组织筛选。
 * 接口：GET /api/financial-aids（支持 keyword 姓名/学号、project 项目、academic_year、
 *       organization_id 组织（含下级组织）筛选，每条记录自带学生姓名与学号）。
 * 交互：关键词与项目在回车或点击「查询」后提交（代码要求 26）；双击行查看详情（代码要求 14）；
 *       分页每页最多 100 行并展示总数（代码要求 12）。
 */
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Descriptions, Input, Modal, Select, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { queryFinancialAidRecords } from '../../api/studentRecords'
import type { FinancialAidListQuery, FinancialAidRow } from '../../api/types/studentRecords'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatCentsAsYuan } from '../../utils/money'
import { formatPaginationTotal } from '../../utils/pagination'
import { formatAcademicYear, getAcademicYearOptions } from '../../utils/studentRecords'
import ErrorState from '../ErrorState'

/**
 * 资助记录面板：筛选 + 分页表格 + 详情弹窗。
 * @param props 类型：{ organizationId?: number }；默认值：无；是否必填：可选
 * @returns 类型：Element
 */
export default function FinancialAidRecordsPanel({
  organizationId,
}: {
  /** 按组织筛选（后端包含所有下级组织）；不传表示全校 */
  organizationId?: number
}) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const [keyword, setKeyword] = useState('')
  const [project, setProject] = useState('')
  const [draftProject, setDraftProject] = useState('')
  const [year, setYear] = useState<number | 'all'>('all')
  const [detail, setDetail] = useState<FinancialAidRow | null>(null)

  const list = usePaginated<FinancialAidRow, FinancialAidListQuery>(queryFinancialAidRecords, {
    ...(keyword ? { keyword } : {}),
    ...(project ? { project } : {}),
    ...(year === 'all' ? {} : { academic_year: year }),
    ...(organizationId ? { organization_id: organizationId } : {}),
  })

  const yearOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('studentRecords.allAcademicYears') },
      ...getAcademicYearOptions().map((value) => ({
        value,
        label: formatAcademicYear(value),
      })),
    ],
    [t],
  )

  /**
   * 提交查询：关键词与项目同时生效，回到第 1 页。
   * @param raw 类型：string；默认值：无；是否必填：必填；姓名/学号关键词
   * @returns 类型：void
   */
  const applySearch = (raw: string) => {
    setKeyword(raw.trim())
    setProject(draftProject.trim())
    list.setPage(1)
    list.reload()
  }

  const columns = useMemo<ColumnsType<FinancialAidRow>>(
    () => [
      { title: t('studentRecords.studentNo'), dataIndex: 'student_no', key: 'student_no', width: 150 },
      {
        title: t('studentRecords.name'),
        dataIndex: 'name',
        key: 'name',
        width: 130,
        render: (name: string | null) => name || '—',
      },
      {
        title: t('studentRecords.academicYear'),
        dataIndex: 'academic_year',
        key: 'academic_year',
        width: 130,
        render: (value: number) => formatAcademicYear(value),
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
        width: 150,
        align: 'right',
        render: (cents: number) => formatCentsAsYuan(cents, locale),
      },
    ],
    [t, locale],
  )

  return (
    <>
      <div className="approval-toolbar student-records-toolbar" style={{ flexWrap: 'wrap', rowGap: 10 }}>
        <Input.Search
          allowClear
          enterButton={t('common.search')}
          placeholder={t('studentRecords.studentSearchPlaceholder')}
          maxLength={100}
          onSearch={applySearch}
          style={{ width: 240 }}
        />
        <Input
          allowClear
          placeholder={t('studentArchiveManage.projectSearchPlaceholder')}
          maxLength={100}
          value={draftProject}
          onChange={(event) => setDraftProject(event.target.value)}
          onPressEnter={() => applySearch(keyword)}
          style={{ width: 200 }}
        />
        <Select<number | 'all'>
          value={year}
          options={yearOptions}
          onChange={(value) => {
            setYear(value)
            list.setPage(1)
            list.reload()
          }}
          style={{ width: 160 }}
        />
        <Tooltip title={t('studentArchiveManage.searchHint')}>
          <Button type="primary" icon={<SearchOutlined />} onClick={() => applySearch(keyword)}>
            {t('common.search')}
          </Button>
        </Tooltip>
        <Tooltip title={t('studentRecords.refreshHint')}>
          <Button icon={<ReloadOutlined />} loading={list.loading} onClick={() => list.refresh()}>
            {t('common.refresh')}
          </Button>
        </Tooltip>
      </div>
      {list.error ? (
        <ErrorState message={list.error} onRetry={() => list.refresh()} />
      ) : (
        <Table<FinancialAidRow>
          rowKey="id"
          size="small"
          loading={list.loading}
          columns={columns}
          dataSource={list.data}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 860 }}
          onRow={(record) => ({
            onDoubleClick: (event) => {
              if (isEntryActionTarget(event.target)) return
              setDetail(record)
            },
            title: t('studentRecords.rowClickHint'),
            style: { cursor: 'pointer' },
          })}
          pagination={{
            current: list.page,
            pageSize: list.pageSize,
            total: list.total,
            showSizeChanger: true,
            pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
            showQuickJumper: true,
            showTotal: (total: number) => formatPaginationTotal(t, total, list.pageSize),
            onChange: (nextPage: number, nextPageSize: number) => {
              if (nextPageSize !== list.pageSize) list.setPageSize(nextPageSize)
              else list.setPage(nextPage)
            },
          }}
        />
      )}

      <Modal
        open={detail !== null}
        title={t('studentRecords.tabFinancialAids')}
        width={520}
        footer={<Button onClick={() => setDetail(null)}>{t('common.close')}</Button>}
        onCancel={() => setDetail(null)}
        destroyOnHidden
      >
        {detail ? (
          <Descriptions
            bordered
            column={1}
            size="small"
            items={[
              { key: 'student_no', label: t('studentRecords.studentNo'), children: detail.student_no },
              { key: 'name', label: t('studentRecords.name'), children: detail.name || '—' },
              {
                key: 'year',
                label: t('studentRecords.academicYear'),
                children: formatAcademicYear(detail.academic_year),
              },
              { key: 'project', label: t('studentRecords.project'), children: detail.project || '—' },
              {
                key: 'amount',
                label: t('studentRecords.amount'),
                children: formatCentsAsYuan(detail.amount_cents, locale),
              },
              { key: 'source', label: t('studentRecords.sourceKey'), children: detail.source_key || '—' },
            ]}
          />
        ) : null}
      </Modal>
    </>
  )
}
