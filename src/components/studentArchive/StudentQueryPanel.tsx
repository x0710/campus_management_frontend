/**
 * 学生查询面板（可复用）。
 *
 * 用途：资料端各学生档案独立管理页在未选择学生时，直接在页面内展示查询区与学生列表，
 * 不再只显示「请先选择学生」的空提示，保证页面本身具备查询能力并展示已有数据。
 * 接口：GET /api/students（分页查询，走会话缓存；手动刷新 force=true 绕过缓存）。
 * 传入 scopeUids 时按组织成员范围过滤：先一次拉取全部学生（按页缓存），再在前端按
 * 组织成员、关键词与学籍状态过滤并分页，避免逐页请求导致总数不一致。
 * 交互：关键词仅在回车或点击搜索按钮时提交（代码要求 26）；
 *       双击行或点击「查看」选中学生（代码要求 14），分页上限 100 行（代码要求 12）。
 */
import { Button, Input, Select, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { queryStudents } from '../../api/students'
import type { StudentInfo, StudentQuery, StudentStatus } from '../../api/types/students'
import {
  STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
  STUDENT_STATUS_COLOR,
  STUDENT_STATUS_ORDER,
  getStudentStatusLabel,
} from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { useT } from '../../i18n'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatPaginationTotal } from '../../utils/pagination'
import { createScopedStudentQuery } from '../../utils/studentScope'
import ErrorState from '../ErrorState'

/**
 * 学生查询面板：关键词 + 学籍状态筛选，分页展示学生并选中一名。
 * @param props 类型：{ onSelect: (student: StudentInfo) => void; scopeUids?: number[] }；默认值：无；是否必填：onSelect 必填
 * @returns 类型：Element
 */
export default function StudentQueryPanel({
  onSelect,
  scopeUids,
}: {
  /** 选中学生后的回调（必填） */
  onSelect: (student: StudentInfo) => void
  /** 按组织成员范围过滤学生；不传表示全校学生 */
  scopeUids?: number[]
}) {
  const t = useT()
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<StudentStatus | 'all'>('all')

  /** 按组织过滤时使用内存过滤查询，否则走服务端分页 */
  const fetcher = useMemo(
    () => (scopeUids ? createScopedStudentQuery(scopeUids) : queryStudents),
    [scopeUids],
  )

  const list = usePaginated<StudentInfo, StudentQuery>(fetcher, {
    ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
    ...(status === 'all' ? {} : { status }),
  })

  /** 学籍状态筛选选项（首项为「全部状态」） */
  const statusOptions = useMemo(
    () => [
      { value: 'all' as const, label: t('common.all') },
      ...STUDENT_STATUS_ORDER.map((value) => ({
        value,
        label: getStudentStatusLabel(value, t),
      })),
    ],
    [t],
  )

  /**
   * 提交关键词搜索：回车或点击搜索按钮时调用，避免逐字请求（代码要求 26）。
   * @param raw 类型：string；默认值：无；是否必填：必填；搜索框原始输入
   * @returns 类型：void
   */
  const applyKeyword = (raw: string) => {
    setKeyword(raw.trim())
    list.setPage(1)
    list.reload()
  }

  /**
   * 切换学籍状态筛选：回到第 1 页并重新加载。
   * @param value 类型：StudentStatus | 'all'；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const applyStatus = (value: StudentStatus | 'all') => {
    setStatus(value)
    list.setPage(1)
    list.reload()
  }

  const columns = useMemo<ColumnsType<StudentInfo>>(
    () => [
      {
        title: t('studentRecords.studentNo'),
        dataIndex: 'student_no',
        key: 'student_no',
        width: 160,
      },
      {
        title: t('studentRecords.name'),
        dataIndex: 'name',
        key: 'name',
        render: (name: string | null) => name || '—',
      },
      {
        title: t('studentRecords.status'),
        dataIndex: 'status',
        key: 'status',
        width: 120,
        render: (value: StudentInfo['status']) => (
          <Tag color={STUDENT_STATUS_COLOR[value] ?? 'default'}>
            {getStudentStatusLabel(value, t)}
          </Tag>
        ),
      },
      {
        title: t('studentRecords.actions'),
        key: 'action',
        width: 100,
        render: (_, record) => (
          <Button type="link" size="small" onClick={() => onSelect(record)}>
            {t('studentArchiveManage.selectStudent')}
          </Button>
        ),
      },
    ],
    [t, onSelect],
  )

  return (
    <>
      <div className="approval-toolbar student-records-toolbar">
        <Input.Search
          allowClear
          enterButton={t('common.search')}
          placeholder={t('studentArchiveManage.studentQueryHint')}
          maxLength={100}
          onSearch={applyKeyword}
          style={{ width: 280 }}
        />
        <Tooltip title={t('studentArchiveManage.studentQueryStatusHint')}>
          <Select<StudentStatus | 'all'>
            value={status}
            className="student-records-status-select"
            placeholder={t('studentRecords.status')}
            options={statusOptions}
            onChange={applyStatus}
          />
        </Tooltip>
      </div>
      {list.error ? (
        <ErrorState message={list.error} onRetry={() => list.refresh()} />
      ) : (
        <Table<StudentInfo>
          rowKey="student_no"
          size="small"
          loading={list.loading}
          columns={columns}
          dataSource={list.data}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 720 }}
          onRow={(record) => ({
            onDoubleClick: (event) => {
              if (isEntryActionTarget(event.target)) return
              onSelect(record)
            },
            title: t('studentArchiveManage.rowClickHint'),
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
    </>
  )
}
