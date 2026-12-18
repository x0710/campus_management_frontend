/**
 * 全校学生获奖记录查询列表（可复用）。
 *
 * 用途：资料端「学生获奖评优」页直接展示全校获奖记录，不再只能按学生查询。
 * 接口：GET /api/rewardings（支持 keyword/project/金额区间/创建时间区间/uid/uids 筛选）。
 * 交互：关键词与金额在点击「查询」后提交（避免逐字请求，代码要求 26）；
 *       创建时间区间走通用 CreatedDateFilter；双击行查看详情（代码要求 14）；
 *       每页最多 100 行、展示总数与页码跳转（代码要求 12）。
 */
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Descriptions, Input, InputNumber, Modal, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { queryRewardings } from '../../api/rewardings'
import type { RewardingDto, RewardingQuery } from '../../api/types/rewardings'
import CreatedDateFilter from '../CreatedDateFilter'
import ErrorState from '../ErrorState'
import {
  REWARDING_AMOUNT_MAX_YUAN,
  REWARDING_AMOUNT_MIN_YUAN,
  REWARDING_AMOUNT_STEP_YUAN,
} from '../../config/rewarding'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { useUserNames } from '../../composables/useUserNames'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatCentsAsYuan } from '../../utils/money'
import { formatPaginationTotal } from '../../utils/pagination'

/** 已应用的筛选条件（点击查询后才写入） */
interface AppliedFilters {
  keyword?: string
  amountMin: number | null
  amountMax: number | null
}

/**
 * 全校获奖记录面板：筛选 + 分页表格 + 详情弹窗。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function RewardRecordsPanel() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)

  const [draftKeyword, setDraftKeyword] = useState('')
  const [draftMin, setDraftMin] = useState<number | null>(null)
  const [draftMax, setDraftMax] = useState<number | null>(null)
  const [applied, setApplied] = useState<AppliedFilters>({
    keyword: undefined,
    amountMin: null,
    amountMax: null,
  })
  const [detail, setDetail] = useState<RewardingDto | null>(null)

  const list = usePaginated<RewardingDto, RewardingQuery>(queryRewardings, {
    ...(applied.keyword ? { keyword: applied.keyword } : {}),
    ...(applied.amountMin !== null ? { amount_min: Math.round(applied.amountMin * 100) } : {}),
    ...(applied.amountMax !== null ? { amount_max: Math.round(applied.amountMax * 100) } : {}),
  })
  const names = useUserNames(useMemo(() => list.data.map((row) => row.uid), [list.data]))

  /**
   * 提交筛选：回到第 1 页并重新查询。
   * @returns 类型：void
   */
  const applyFilters = () => {
    setApplied({
      keyword: draftKeyword.trim() || undefined,
      amountMin: draftMin,
      amountMax: draftMax,
    })
    list.setPage(1)
    list.reload()
  }

  const columns = useMemo<ColumnsType<RewardingDto>>(
    () => [
      {
        title: t('rewarding.colUid'),
        dataIndex: 'uid',
        key: 'uid',
        width: 130,
      },
      {
        title: t('rewarding.colName'),
        dataIndex: 'uid',
        key: 'name',
        width: 130,
        render: (uid: number) => names.get(uid) ?? '—',
      },
      {
        title: t('rewarding.colProject'),
        dataIndex: 'project',
        key: 'project',
        ellipsis: true,
        render: (project: string) => project || '—',
      },
      {
        title: t('rewarding.colAmount'),
        dataIndex: 'amount_cents',
        key: 'amount_cents',
        width: 150,
        align: 'right',
        render: (cents: number) => formatCentsAsYuan(cents, locale),
      },
      {
        title: t('rewarding.colCreatedAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 180,
        render: (value: string) => formatDateTime(value, locale),
      },
    ],
    [t, names, locale],
  )

  return (
    <>
      <div className="approval-toolbar student-records-toolbar" style={{ flexWrap: 'wrap', rowGap: 10 }}>
        <Input.Search
          allowClear
          enterButton={t('rewarding.search')}
          placeholder={t('rewarding.searchPlaceholder')}
          maxLength={100}
          value={draftKeyword}
          onChange={(event) => setDraftKeyword(event.target.value)}
          onSearch={() => applyFilters()}
          style={{ width: 240 }}
        />
        <Tooltip title={t('rewarding.filterAmountMinHint')}>
          <InputNumber
            style={{ width: 140 }}
            prefix="¥"
            step={REWARDING_AMOUNT_STEP_YUAN}
            precision={2}
            min={REWARDING_AMOUNT_MIN_YUAN}
            max={REWARDING_AMOUNT_MAX_YUAN}
            value={draftMin}
            placeholder={t('rewarding.filterAmountMin')}
            onChange={(value: number | null) => setDraftMin(value)}
          />
        </Tooltip>
        <Tooltip title={t('rewarding.filterAmountMaxHint')}>
          <InputNumber
            style={{ width: 140 }}
            prefix="¥"
            step={REWARDING_AMOUNT_STEP_YUAN}
            precision={2}
            min={REWARDING_AMOUNT_MIN_YUAN}
            max={REWARDING_AMOUNT_MAX_YUAN}
            value={draftMax}
            placeholder={t('rewarding.filterAmountMax')}
            onChange={(value: number | null) => setDraftMax(value)}
          />
        </Tooltip>
        <Tooltip title={t('rewarding.searchHint')}>
          <Button type="primary" icon={<SearchOutlined />} onClick={applyFilters}>
            {t('rewarding.search')}
          </Button>
        </Tooltip>
        <Tooltip title={t('rewarding.filterDateHint')}>
          <CreatedDateFilter value={list.dateQuery} onChange={list.setDateQuery} />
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
        <Table<RewardingDto>
          rowKey="id"
          size="small"
          loading={list.loading}
          columns={columns}
          dataSource={list.data}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 780 }}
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
        title={t('rewarding.detailTitle')}
        width={560}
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
              { key: 'id', label: t('common.id'), children: detail.id },
              { key: 'uid', label: t('rewarding.colUid'), children: detail.uid },
              {
                key: 'name',
                label: t('rewarding.colName'),
                children: names.get(detail.uid) ?? '—',
              },
              { key: 'project', label: t('rewarding.colProject'), children: detail.project || '—' },
              {
                key: 'amount',
                label: t('rewarding.colAmount'),
                children: formatCentsAsYuan(detail.amount_cents, locale),
              },
              {
                key: 'created_at',
                label: t('rewarding.colCreatedAt'),
                children: formatDateTime(detail.created_at, locale),
              },
            ]}
          />
        ) : null}
      </Modal>
    </>
  )
}
