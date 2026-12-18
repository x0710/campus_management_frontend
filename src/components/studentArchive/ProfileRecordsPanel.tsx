/**
 * 全校个人档案查询列表（可复用）。
 *
 * 用途：资料端「个人资料更新」页直接展示学生档案；传入 scopeUids 时只查这些用户。
 * 接口：GET /api/profile-details（keyword 按身份证号/籍贯模糊匹配，uids 批量筛选，支持创建日期区间）。
 * 交互：关键词在回车或点击搜索后提交（代码要求 26）；创建时间区间走通用 CreatedDateFilter；
 *       双击行查看完整档案（代码要求 14）；分页每页最多 100 行并展示总数（代码要求 12）。
 */
import { ReloadOutlined } from '@ant-design/icons'
import { Button, Descriptions, Input, Modal, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo, useState } from 'react'
import { queryProfileDetails } from '../../api/profileDetails'
import type { ProfileDetail, ProfileDetailQuery } from '../../api/types/profileDetails'
import CreatedDateFilter from '../CreatedDateFilter'
import ErrorState from '../ErrorState'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { usePaginated } from '../../hooks/usePaginated'
import { useUserNames } from '../../composables/useUserNames'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateOnly, formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { formatPaginationTotal } from '../../utils/pagination'

/**
 * 全校个人档案面板：筛选 + 分页表格 + 详情弹窗。
 * @param props 类型：{ scopeUids?: number[] }；默认值：无；是否必填：可选
 * @returns 类型：Element
 */
export default function ProfileRecordsPanel({ scopeUids }: { scopeUids?: number[] }) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const [keyword, setKeyword] = useState('')
  const [detail, setDetail] = useState<ProfileDetail | null>(null)

  const list = usePaginated<ProfileDetail, ProfileDetailQuery>(queryProfileDetails, {
    ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
    ...(scopeUids && scopeUids.length > 0 ? { uids: scopeUids.join(',') } : {}),
  })
  const names = useUserNames(useMemo(() => list.data.map((row) => row.user_id), [list.data]))

  /**
   * 提交关键词搜索：回到第 1 页并重新查询。
   * @param raw 类型：string；默认值：无；是否必填：必填；搜索框原始输入
   * @returns 类型：void
   */
  const applyKeyword = (raw: string) => {
    setKeyword(raw.trim())
    list.setPage(1)
    list.reload()
  }

  const columns = useMemo<ColumnsType<ProfileDetail>>(
    () => [
      {
        title: t('studentRecords.userId'),
        dataIndex: 'user_id',
        key: 'user_id',
        width: 110,
      },
      {
        title: t('studentRecords.name'),
        dataIndex: 'user_id',
        key: 'name',
        width: 120,
        render: (uid: number) => names.get(uid) ?? '—',
      },
      {
        title: t('studentImport.field.idCard'),
        dataIndex: 'id_card',
        key: 'id_card',
        width: 190,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentImport.field.nativePlace'),
        dataIndex: 'native_place',
        key: 'native_place',
        ellipsis: true,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('profile.phone'),
        dataIndex: 'phone',
        key: 'phone',
        width: 140,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('profile.email'),
        dataIndex: 'email',
        key: 'email',
        ellipsis: true,
        render: (value: string | null) => value || '—',
      },
      {
        title: t('studentRecords.createdAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 180,
        render: (value: string | null) => formatDateTime(value, locale),
      },
    ],
    [t, names, locale],
  )

  return (
    <>
      <div className="approval-toolbar student-records-toolbar" style={{ flexWrap: 'wrap', rowGap: 10 }}>
        <Input.Search
          allowClear
          enterButton={t('common.search')}
          placeholder={t('studentArchiveManage.profileSearchPlaceholder')}
          maxLength={100}
          onSearch={applyKeyword}
          style={{ width: 280 }}
        />
        <Tooltip title={t('common.createdDateRange')}>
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
        <Table<ProfileDetail>
          rowKey="id"
          size="small"
          loading={list.loading}
          columns={columns}
          dataSource={list.data}
          locale={{ emptyText: t('common.noData') }}
          scroll={{ x: 1000 }}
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
        title={t('studentArchiveManage.currentProfile')}
        width={720}
        footer={<Button onClick={() => setDetail(null)}>{t('common.close')}</Button>}
        onCancel={() => setDetail(null)}
        destroyOnHidden
      >
        {detail ? (
          <Descriptions
            bordered
            size="small"
            column={2}
            items={[
              { key: 'user_id', label: t('studentRecords.userId'), children: detail.user_id },
              {
                key: 'name',
                label: t('studentRecords.name'),
                children: names.get(detail.user_id) ?? '—',
              },
              {
                key: 'id_card',
                label: t('studentImport.field.idCard'),
                children: detail.id_card || '—',
              },
              { key: 'ethnic', label: t('studentImport.field.ethnic'), children: detail.ethnic || '—' },
              {
                key: 'birth',
                label: t('profile.birthday'),
                children: detail.birth_date ? formatDateOnly(detail.birth_date) : '—',
              },
              { key: 'phone', label: t('profile.phone'), children: detail.phone || '—' },
              { key: 'email', label: t('profile.email'), children: detail.email || '—' },
              {
                key: 'native',
                label: t('studentImport.field.nativePlace'),
                children: detail.native_place || '—',
              },
              {
                key: 'household',
                label: t('studentImport.field.householdLocation'),
                children: detail.household_location || '—',
              },
              {
                key: 'household_type',
                label: t('studentImport.field.householdType'),
                children: detail.household_type || '—',
              },
              {
                key: 'father',
                label: t('studentImport.field.fatherName'),
                children: detail.father_name || '—',
              },
              {
                key: 'father_phone',
                label: t('studentImport.field.fatherPhone'),
                children: detail.father_phone || '—',
              },
              {
                key: 'father_company',
                label: t('studentImport.field.fatherCompany'),
                children: detail.father_company || '—',
              },
              {
                key: 'mother',
                label: t('studentImport.field.motherName'),
                children: detail.mother_name || '—',
              },
              {
                key: 'mother_phone',
                label: t('studentImport.field.motherPhone'),
                children: detail.mother_phone || '—',
              },
              {
                key: 'mother_company',
                label: t('studentImport.field.motherCompany'),
                children: detail.mother_company || '—',
              },
            ]}
          />
        ) : null}
      </Modal>
    </>
  )
}
