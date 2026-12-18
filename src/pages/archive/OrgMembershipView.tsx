/**
 * 资料端「班级任职与住宿」管理页（由原「班级任职」「住宿记录」合并）。
 *
 * 左侧组织树选择组织，右侧展示该组织成员，列包含用户 ID、姓名、职位、宿舍与操作：
 * - 职位来自 GET /organizations/{id}/members；
 * - 宿舍由 GET /students/{uid}/accommodations 逐个成员查询（该接口仅支持按学生查询），
 *   取未退宿记录，未退宿时取最近一次入住，展示为「楼栋-房间号」；
 * - 「操作」打开该学生的住宿记录明细。
 * 顶部保留新增班级任职、新增入住、新增退宿，均在弹窗内选学生后提交。
 */
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Modal, Space, Spin, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { queryOrgMembers } from '../../api/organizations'
import { queryStudentAccommodations } from '../../api/studentRecords'
import type { OrganizationInfo, OrganizationMember } from '../../api/types/organizations'
import type { StudentAccommodation } from '../../api/types/studentRecords'
import ErrorState from '../../components/ErrorState'
import OrgScopeLayout from '../../components/studentArchive/OrgScopeLayout'
import StudentArchiveOperationModal, {
  type StudentArchiveOperationType,
} from '../../components/studentArchive/StudentArchiveOperationModal'
import { usePositionLabel } from '../../composables/usePositionLabel'
import { useUserNames } from '../../composables/useUserNames'
import { STUDENT_RECORDS_PAGE_SIZE_OPTIONS } from '../../config/studentRecords'
import { useT } from '../../i18n'
import { formatDateOnly } from '../../utils/datetime'
import { formatPaginationTotal } from '../../utils/pagination'

/** 单次拉取住宿记录条数 */
const ACCOMMODATION_FETCH_SIZE = 100
/** 并行查询住宿记录的并发数，避免整页成员同时请求 */
const ACCOMMODATION_CONCURRENCY = 5

/**
 * 从住宿记录中挑选当前宿舍：优先未退宿，否则最近一次入住。
 * @param list 类型：StudentAccommodation[]；默认值：无；是否必填：必填
 * @returns 类型：StudentAccommodation | null；无记录时为 null
 */
function pickCurrentAccommodation(list: StudentAccommodation[]): StudentAccommodation | null {
  if (list.length === 0) return null
  const sorted = [...list].sort((a, b) => b.check_in_date.localeCompare(a.check_in_date))
  return sorted.find((item) => item.check_out_date === null) ?? sorted[0] ?? null
}

/**
 * 班级任职与住宿管理：组织树 + 成员（职位/宿舍）列表。
 * @param props 类型：无；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function OrgMembershipView() {
  const t = useT()
  const positionLabel = usePositionLabel()
  const [org, setOrg] = useState<OrganizationInfo | null>(null)
  const [rows, setRows] = useState<OrganizationMember[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(STUDENT_RECORDS_PAGE_SIZE_OPTIONS[0])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  const [operation, setOperation] = useState<StudentArchiveOperationType | null>(null)
  // 当前页成员的宿舍：undefined 表示查询中，null 表示无住宿记录
  const [dorms, setDorms] = useState<Record<number, StudentAccommodation | null>>({})
  // 住宿明细弹窗
  const [detailUid, setDetailUid] = useState<number | null>(null)
  const [history, setHistory] = useState<StudentAccommodation[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historySeq, setHistorySeq] = useState(0)

  useEffect(() => {
    if (!org) {
      setRows([])
      setTotal(0)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    queryOrgMembers(org.id, { page, page_size: pageSize }, reloadSeq > 0)
      .then((result) => {
        if (cancelled) return
        setRows(result.data)
        setTotal(result.total)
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
  }, [org, page, pageSize, reloadSeq, t])

  // 逐个成员查询住宿记录（接口只支持按学生查询），限并发并逐条回填
  useEffect(() => {
    if (rows.length === 0) {
      setDorms({})
      return
    }
    let cancelled = false
    const queue = rows.map((row) => row.user_id)
    const result: Record<number, StudentAccommodation | null> = {}
    setDorms({})
    const worker = async () => {
      while (queue.length > 0) {
        const uid = queue.shift()
        if (uid === undefined || cancelled) return
        try {
          const res = await queryStudentAccommodations(uid, {
            page: 1,
            page_size: ACCOMMODATION_FETCH_SIZE,
          })
          result[uid] = pickCurrentAccommodation(res.data)
        } catch {
          result[uid] = null
        }
        if (cancelled) return
        setDorms({ ...result })
      }
    }
    void Promise.all(
      Array.from({ length: Math.min(ACCOMMODATION_CONCURRENCY, queue.length) }, worker),
    )
    return () => {
      cancelled = true
    }
  }, [rows])

  // 打开住宿明细弹窗：拉取该学生全部住宿记录
  useEffect(() => {
    if (detailUid === null) {
      setHistory([])
      setHistoryError(null)
      setHistoryLoading(false)
      return
    }
    let cancelled = false
    setHistoryLoading(true)
    setHistoryError(null)
    queryStudentAccommodations(detailUid, { page: 1, page_size: ACCOMMODATION_FETCH_SIZE })
      .then((result) => {
        if (!cancelled) setHistory(result.data)
      })
      .catch(() => {
        if (!cancelled) setHistoryError(t('common.loadFailed'))
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [detailUid, historySeq, t])

  const names = useUserNames(useMemo(() => rows.map((row) => row.user_id), [rows]))

  const columns = useMemo<ColumnsType<OrganizationMember>>(
    () => [
      { title: t('studentRecords.userId'), dataIndex: 'user_id', key: 'user_id', width: 120 },
      {
        title: t('studentRecords.name'),
        dataIndex: 'user_id',
        key: 'name',
        width: 130,
        render: (uid: number) => names.get(uid) ?? '—',
      },
      {
        title: t('adminOrg.colPosition'),
        dataIndex: 'position',
        key: 'position',
        width: 150,
        render: (code: string) => (code ? positionLabel(code) : '—'),
      },
      {
        title: t('studentArchiveManage.dorm'),
        key: 'dorm',
        width: 140,
        render: (_, record) => {
          const dorm = dorms[record.user_id]
          if (dorm === undefined) return '…'
          if (dorm === null) return '—'
          return `${dorm.building}-${dorm.room_no}`
        },
      },
      {
        title: t('studentRecords.actions'),
        key: 'action',
        width: 100,
        render: (_, record) => (
          <Tooltip title={t('studentArchiveManage.viewAccommodationHint')}>
            <Button type="link" size="small" onClick={() => setDetailUid(record.user_id)}>
              {t('common.preview')}
            </Button>
          </Tooltip>
        ),
      },
    ],
    [t, names, positionLabel, dorms],
  )

  return (
    <div className="data-page-view">
      <OrgScopeLayout
        selectedOrgId={org?.id ?? null}
        onSelectOrg={(next) => {
          setOrg(next)
          setPage(1)
          setReloadSeq((seq) => seq + 1)
        }}
      >
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            {t('studentArchiveManage.membershipTitle')}
            {org ? <Tag style={{ marginLeft: 8 }}>{org.name}</Tag> : null}
          </h3>
          <Space wrap>
            <Tooltip title={t('studentRecords.refreshHint')}>
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => {
                  setPage(1)
                  setReloadSeq((seq) => seq + 1)
                }}
              >
                {t('common.refresh')}
              </Button>
            </Tooltip>
            <Tooltip title={t('studentArchiveManage.addMembershipHint')}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setOperation('membership')}
              >
                {t('studentArchiveManage.addMembership')}
              </Button>
            </Tooltip>
            <Tooltip title={t('studentArchiveManage.addCheckInHint')}>
              <Button icon={<PlusOutlined />} onClick={() => setOperation('check_in')}>
                {t('studentArchiveManage.addCheckIn')}
              </Button>
            </Tooltip>
            <Tooltip title={t('studentArchiveManage.addCheckOutHint')}>
              <Button icon={<PlusOutlined />} onClick={() => setOperation('check_out')}>
                {t('studentArchiveManage.addCheckOut')}
              </Button>
            </Tooltip>
          </Space>
        </header>
        <div className="panel-card-body">
          {!org ? (
            <Alert type="info" showIcon title={t('adminOrg.selectHint')} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => setReloadSeq((seq) => seq + 1)} />
          ) : (
            <Table<OrganizationMember>
              rowKey="id"
              size="small"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{ emptyText: t('studentArchiveManage.orgMembersEmpty') }}
              scroll={{ x: 860 }}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                pageSizeOptions: STUDENT_RECORDS_PAGE_SIZE_OPTIONS,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, pageSize),
                onChange: (nextPage: number, nextPageSize: number) => {
                  if (nextPageSize !== pageSize) {
                    setPageSize(nextPageSize)
                    setPage(1)
                  } else {
                    setPage(nextPage)
                  }
                },
              }}
            />
          )}
        </div>
      </OrgScopeLayout>

      <Modal
        open={detailUid !== null}
        title={t('studentRecords.tabAccommodations')}
        width={640}
        footer={<Button onClick={() => setDetailUid(null)}>{t('common.close')}</Button>}
        onCancel={() => setDetailUid(null)}
        destroyOnHidden
      >
        {historyLoading ? (
          <Spin />
        ) : historyError ? (
          <ErrorState message={historyError} onRetry={() => setHistorySeq((seq) => seq + 1)} />
        ) : (
          <Table<StudentAccommodation>
            rowKey="id"
            size="small"
            dataSource={history}
            pagination={false}
            locale={{ emptyText: t('common.noData') }}
            columns={[
              {
                title: t('studentArchiveManage.dorm'),
                key: 'dorm',
                render: (_, record) => `${record.building}-${record.room_no}`,
              },
              {
                title: t('studentRecords.bedNo'),
                dataIndex: 'bed_no',
                key: 'bed_no',
                render: (value: string | null) => value || '—',
              },
              {
                title: t('studentRecords.checkInDate'),
                dataIndex: 'check_in_date',
                key: 'check_in_date',
                render: (value: string) => formatDateOnly(value),
              },
              {
                title: t('studentRecords.checkOutDate'),
                dataIndex: 'check_out_date',
                key: 'check_out_date',
                render: (value: string | null) => (value ? formatDateOnly(value) : '—'),
              },
            ]}
          />
        )}
      </Modal>

      {operation && (
        <StudentArchiveOperationModal
          type={operation}
          student={null}
          requireStudent
          onClose={() => setOperation(null)}
          onApplied={() => setReloadSeq((seq) => seq + 1)}
        />
      )}
    </div>
  )
}
