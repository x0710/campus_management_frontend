/**
 * 全校学生困难认定记录查询列表（可复用）。
 *
 * 用途：资料端「困难认定」页直接展示认定记录，并可按组织筛选。
 * 接口：GET /api/hardships（支持 keyword 姓名/学号、academic_year、hardship_level、
 *       priority_support、organization_id 组织（含下级组织）筛选，每条记录自带学生姓名与学号）。
 * 交互：关键词在回车或点击「查询」后提交（代码要求 26）；双击行查看详情（代码要求 14）；
 *       分页每页最多 100 行并展示总数（代码要求 12）。
 */
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Descriptions, Input, Modal, Select, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { queryHardshipRecords } from '../../api/studentRecords'
import type { HardshipListQuery, HardshipRow } from '../../api/types/studentRecords'
import { STUDENT_IMPORT_HARDSHIP_LEVELS } from '../../config/studentImport'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { useT } from '../../i18n'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatPaginationTotal } from '../../utils/pagination'
import { formatAcademicYear, getAcademicYearOptions } from '../../utils/studentRecords'
import ErrorState from '../ErrorState'

/**
 * 困难认定面板：筛选 + 分页表格 + 详情弹窗。
 * @param props 类型：{ organizationId?: number }；默认值：无；是否必填：可选
 * @returns 类型：Element
 */
export default function HardshipRecordsPanel({
  organizationId,
}: {
  /** 按组织筛选（后端包含所有下级组织）；不传表示全校 */
  organizationId?: number
}) {
  const t = useT()
  const [keyword, setKeyword] = useState('')
  const [year, setYear] = useState<number | 'all'>('all')
  const [level, setLevel] = useState<string | 'all'>('all')
  const [priority, setPriority] = useState<'all' | 'yes' | 'no'>('all')
  const [detail, setDetail] = useState<HardshipRow | null>(null)

  const list = usePaginated<HardshipRow, HardshipListQuery>(queryHardshipRecords, {
    ...(keyword ? { keyword } : {}),
    ...(year === 'all' ? {} : { academic_year: year }),
    ...(level === 'all' ? {} : { hardship_level: level }),
    ...(priority === 'all' ? {} : { priority_support: priority === 'yes' }),
    ...(organizationId ? { organization_id: organizationId } : {}),
  })

  const yearOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('studentRecords.allAcademicYears') },
      ...getAcademicYearOptions().map((value) => ({ value, label: formatAcademicYear(value) })),
    ],
    [t],
  )

  const levelOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('common.all') },
      ...STUDENT_IMPORT_HARDSHIP_LEVELS.map((value) => ({ value, label: value })),
    ],
    [t],
  )

  const priorityOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('common.all') },
      { value: 'yes' as const, label: t('studentRecords.boolYes') },
      { value: 'no' as const, label: t('studentRecords.boolNo') },
    ],
    [t],
  )

  /** 提交关键词：回到第 1 页并重新查询 */
  const applySearch = (raw: string) => {
    setKeyword(raw.trim())
    list.setPage(1)
    list.reload()
  }

  /** 下拉筛选变更：回到第 1 页并重新查询 */
  const applyFilter = () => {
    list.setPage(1)
    list.reload()
  }

  const columns = useMemo<ColumnsType<HardshipRow>>(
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
        title: t('studentRecords.hardshipLevel'),
        dataIndex: 'hardship_level',
        key: 'hardship_level',
        width: 140,
        render: (value: string) => (value ? <Tag>{value}</Tag> : '—'),
      },
      {
        title: t('studentRecords.prioritySupport'),
        dataIndex: 'priority_support',
        key: 'priority_support',
        width: 130,
        render: (value: boolean | null) =>
          value === null || value === undefined
            ? '—'
            : value
              ? t('studentRecords.boolYes')
              : t('studentRecords.boolNo'),
      },
    ],
    [t],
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
        <Select<number | 'all'>
          value={year}
          options={yearOptions}
          onChange={(value) => {
            setYear(value)
            applyFilter()
          }}
          style={{ width: 160 }}
        />
        <Select<string | 'all'>
          value={level}
          options={levelOptions}
          onChange={(value) => {
            setLevel(value)
            applyFilter()
          }}
          style={{ width: 150 }}
        />
        <Tooltip title={t('studentArchiveManage.prioritySupportHint')}>
          <Select<'all' | 'yes' | 'no'>
            value={priority}
            options={priorityOptions}
            onChange={(value) => {
              setPriority(value)
              applyFilter()
            }}
            style={{ width: 150 }}
          />
        </Tooltip>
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
        <Table<HardshipRow>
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
        title={t('studentRecords.tabHardships')}
        width={480}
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
              {
                key: 'level',
                label: t('studentRecords.hardshipLevel'),
                children: detail.hardship_level || '—',
              },
              {
                key: 'priority',
                label: t('studentRecords.prioritySupport'),
                children:
                  detail.priority_support === null || detail.priority_support === undefined
                    ? '—'
                    : detail.priority_support
                      ? t('studentRecords.boolYes')
                      : t('studentRecords.boolNo'),
              },
            ]}
          />
        ) : null}
      </Modal>
    </>
  )
}
