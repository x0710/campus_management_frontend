/**
 * 管理端：职位管理
 * - 职位 CRUD（GET/POST /positions，PATCH/DELETE /positions/{code}）
 * - 支持按编码/名称关键字搜索、手动刷新（绕过会话缓存）
 * - 双击表格行查看职位详情（GET /positions/{code}）
 * code 为主键，创建时指定、创建后不可修改。
 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { positions as positionImport } from '../../utils/transfer/administration'
import { inScope } from '../../utils/transfer/workbook'
import { listAllOrganizations } from '../../api/organizations'
import { collectOrgSubtree } from '../../utils/orgTree'
import { listAllPositions } from '../../api/positions'
import { useQueryResult } from '../../hooks/useQueryResult'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Spin,
  Select,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createPosition,
  deletePosition,
  getPosition,
  queryPositions,
  queryPositionsInOrganizationSubtree,
  updatePosition,
} from '../../api/positions'
import type { PositionUsageScope, PositionDetail } from '../../api/types/positions'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import OrganizationSelect from '../../components/OrganizationSelect'
import OrganizationName from '../../components/OrganizationName'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useRequestSequence } from '../../composables/useRequestSequence'
import {
  POSITION_CODE_MAX_LENGTH,
  POSITION_DESC_MAX_LENGTH,
  POSITION_NAME_MAX_LENGTH,
  POSITION_PAGE_SIZE,
  POSITION_USAGE_SCOPE_LABEL_KEYS,
} from '../../config/position'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { useT } from '../../i18n'
import { formatPaginationTotal } from '../../utils/pagination'

type PositionFormValues = {
  usage_scope: PositionUsageScope
  code: string
  organization_id: number
  name: string
  description?: string
}

/** PositionsAdminView 组件。
 * @returns 类型：Element
 */
export default function PositionsAdminView({ rootOrgId }: { rootOrgId?: number }) {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()

  // ---- 列表 ----
  const [positions, setPositions] = useState<PositionDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>({})
  const [total, setTotal] = useState(0)
  const [keyword, setKeyword] = useState('')
  // 重载令牌：seq 变化触发重新加载，force=true 时绕过会话缓存（手动刷新）
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({
    seq: 0,
    force: false,
  })

  // ---- 表单弹窗 ----
  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; position?: PositionDetail } | null>(
    null,
  )
  const [saving, setSaving] = useState(false)
  const [actingCode, setActingCode] = useState<string | null>(null)
  const [form] = Form.useForm<PositionFormValues>()

  // ---- 详情弹窗 ----
  const [detailCode, setDetailCode] = useState<string | null>(null)
  const [detail, setDetail] = useState<PositionDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const reportError = useErrorFeedback()
  const requests = useRequestSequence()

  // ============ 列表加载 ============
  const scope = useQueryResult(useCallback(async (force: boolean) => rootOrgId === undefined ? null
    : new Set(collectOrgSubtree(await listAllOrganizations(force), rootOrgId).map(o => o.id)), [rootOrgId]))
  const filters = useMemo(() => ({ ...createdDates, keyword: keyword.trim() || undefined }), [createdDates, keyword])
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    try {
      const params = {
        ...filters, page, page_size: POSITION_PAGE_SIZE,
      }
      const res = rootOrgId === undefined
        ? await queryPositions(params, reload.force)
        : await queryPositionsInOrganizationSubtree(rootOrgId, params, reload.force)
      if (!isCurrent()) return
      if (rootOrgId !== undefined && res.page !== page) setPage(res.page)
      setPositions(res.data)
      setTotal(res.total)
    } catch (err) {
      if (isCurrent() && !(axios.isAxiosError(err) && err.response?.status === 401)) {
        setError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [page, filters, reload.seq, reload.force, rootOrgId, requests, t]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load()
  }, [load])

  // ============ 详情 ============
  const openDetail = async (code: string) => {
    setDetailCode(code)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      setDetail(await getPosition(code))
    } catch (err) {
      setDetailError(extractErrorReason(err, t))
    } finally {
      setDetailLoading(false)
    }
  }

  // ============ 新建 / 编辑 ============
  // 弹窗打开、表单挂载后再回填：Modal 关闭时会卸载 Form（destroyOnHidden），
  // 若在 setModal 后立即调用 form 方法会触发 antd「useForm 未连接 Form」开发警告
  useEffect(() => {
    if (!modal) return
    if (modal.mode === 'edit' && modal.position) {
      const position = modal.position
      form.setFieldsValue({
        usage_scope: position.usage_scope,
        code: position.code,
        organization_id: position.organization_id,
        name: position.name,
        description: position.description ?? undefined,
      })
      return
    }
    form.resetFields()
    form.setFieldValue('usage_scope', 'self_only')
  }, [modal, form])

  const openCreate = () => {
    setModal({ mode: 'create' })
  }

  const openEdit = (position: PositionDetail) => {
    setModal({ mode: 'edit', position })
  }

  const submit = async () => {
    const values = await form.validateFields()
    if (!modal) return
    setSaving(true)
    try {
      if (modal.mode === 'create') {
        await createPosition({
          code: values.code.trim(),
          organization_id: values.organization_id,
          usage_scope: values.usage_scope,
          name: values.name.trim(),
          description: values.description?.trim() || undefined,
        })
        message.success(t('adminPositions.createSuccess'))
      } else {
        // 描述始终提交：留空即清空（不再省略字段保留原值）
        await updatePosition(modal.position!.code, {
          usage_scope: values.usage_scope,
          name: values.name.trim(),
          description: values.description?.trim() ?? '',
        })
        message.success(t('adminPositions.updateSuccess'))
      }
      setModal(null)
      setReload((r) => ({ seq: r.seq + 1, force: false }))
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async (position: PositionDetail) => {
    setActingCode(position.code)
    try {
      await deletePosition(position.code)
      message.success(t('adminPositions.deleteSuccess'))
      setReload((r) => ({ seq: r.seq + 1, force: false }))
    } catch (err) {
      reportError(err)
    } finally {
      setActingCode(null)
    }
  }

  // ============ 列定义 ============
  const columns = useMemo<ColumnsType<PositionDetail>>(
    () => [
      {
        title: t('adminPositions.fieldCode'),
        dataIndex: 'code',
        key: 'code',
        width: 180,
        render: (v: string) => <Tag color="geekblue">{v}</Tag>,
      },
      {
        title: t('adminPositions.fieldOrganization'),
        dataIndex: 'organization_id',
        key: 'organization_id',
        width: 220,
        ellipsis: true,
        render: (id: number) => <OrganizationName id={id} showTree />,
      },
      {
        title: t('adminPositions.fieldUsageScope'),
        dataIndex: 'usage_scope',
        width: 220,
        onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
        render: (scope: PositionUsageScope) => t(POSITION_USAGE_SCOPE_LABEL_KEYS[scope]),
      },
      { title: t('adminPositions.fieldName'), dataIndex: 'name', key: 'name', width: 180 },
      {
        title: t('adminPositions.fieldDesc'),
        dataIndex: 'description',
        key: 'description',
        width: 280,
        ellipsis: { showTitle: false },
        render: (value: string | null) => value ? (
          <Tooltip title={
            <div style={{ maxHeight: 240, overflowY: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {value}
            </div>
          }>
            <span>{value}</span>
          </Tooltip>
        ) : '—',
      },
      {
        title: t('adminPositions.colCreatedAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 170,
        render: (v: string) => formatDateTime(v, locale),
      },
      {
        title: t('approval.colAction'),
        key: 'action',
        width: 180,
        render: (_, record) => (
          <div className="approval-actions">
            <Tooltip title={t('adminPositions.editHint')}>
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                onClick={() => openEdit(record)}
              >
                {t('adminPositions.edit')}
              </Button>
            </Tooltip>
            <Popconfirm
              title={t('adminPositions.deleteConfirm')}
              okText={t('adminPositions.delete')}
              cancelText={t('approval.cancel')}
              okButtonProps={{ danger: true, loading: actingCode === record.code }}
              onConfirm={() => void doDelete(record)}
            >
              <Tooltip title={t('adminPositions.deleteHint')}>
                <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                  {t('adminPositions.delete')}
                </Button>
              </Tooltip>
            </Popconfirm>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, locale, actingCode],
  )

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('adminPositions.title')}</h3>
        </header>
        {/* 搜索/刷新/新建固定在卡片体内顶部，仅表格区域滚动（代码要求 23） */}
        <div className="panel-card-body data-page-body">
          <div className="approval-toolbar page-fixed-toolbar" style={{ flexWrap: 'wrap' }}>
            <DataTransfer key={rootOrgId} spec={scope.data ? inScope(positionImport, 'organization_id', scope.data) : positionImport}
              disabled={loading || !!error || (rootOrgId !== undefined && (!scope.data || scope.loading || !!scope.error))}
              rows={async () => (await listAllPositions(true, filters)).filter(p => !scope.data || scope.data.has(p.organization_id))}
              onImported={() => setReload(r => ({ seq: r.seq + 1, force: true }))} />
            <CreatedDateFilter value={createdDates} onChange={(next) => { setPage(1); setCreatedDates(next) }} />
            <Input.Search
              allowClear
              className="admin-search"
              placeholder={t('adminPositions.searchPlaceholder')}
              onSearch={(v: string) => {
                setPage(1)
                setKeyword(v)
              }}
            />
            <Tooltip title={t('adminPositions.refreshHint')}>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
              >
                {t('common.refresh')}
              </Button>
            </Tooltip>
            <Tooltip title={t('adminPositions.newHint')}>
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                {t('adminPositions.newPosition')}
              </Button>
            </Tooltip>
          </div>

          <div className="data-scroll">
            {error ? (
              <ErrorState
                message={error}
                onRetry={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
              />
            ) : (
              <Table<PositionDetail>
              rowKey="code"
              tableLayout="fixed"
              scroll={{ x: 1430 }}
              loading={loading}
              columns={columns}
              dataSource={positions}
              locale={{ emptyText: t('common.noData') }}
              onRow={(record: PositionDetail) => ({
                onDoubleClick: (e: React.MouseEvent) => {
                  if (isEntryActionTarget(e.target)) return
                  // 点击按钮/链接/气泡时不触发行点击
                  const target = e.target as HTMLElement
                  if (target.closest('button') || target.closest('.ant-popover')) return
                  void openDetail(record.code)
                },
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: POSITION_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, POSITION_PAGE_SIZE),
                onChange: (p: number) => setPage(p),
              }}
              />
            )}
          </div>
        </div>
      </section>

      {/* 新建 / 编辑 */}
      <Modal
        open={modal !== null}
        title={
          modal?.mode === 'create'
            ? t('adminPositions.newPosition')
            : t('adminPositions.editPosition')
        }
        okText={t('adminPositions.save')}
        cancelText={t('approval.cancel')}
        confirmLoading={saving}
        onCancel={() => setModal(null)}
        onOk={() => void submit()}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="code"
            label={t('adminPositions.fieldCode')}
            rules={[{ required: true, message: t('adminPositions.codeRequired') }]}
            extra={modal?.mode === 'edit' ? t('adminPositions.codeImmutableHint') : undefined}
          >
            <Input
              maxLength={POSITION_CODE_MAX_LENGTH}
              disabled={modal?.mode === 'edit'}
              placeholder={t('adminPositions.codePlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="organization_id"
            label={t('adminPositions.fieldOrganization')}
            rules={[{ required: true, message: t('adminPositions.orgRequired') }]}
          >
            <OrganizationSelect
              rootOrgId={rootOrgId}
              disabled={modal?.mode === 'edit'}
              placeholder={t('adminPositions.orgPlaceholder')}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={t('adminPositions.fieldName')}
            rules={[{ required: true, message: t('adminPositions.nameRequired') }]}
          >
            <Input maxLength={POSITION_NAME_MAX_LENGTH} />
          </Form.Item>
          <Form.Item name="usage_scope" label={t('adminPositions.fieldUsageScope')} rules={[{ required: true }]}>
            <Select options={Object.entries(POSITION_USAGE_SCOPE_LABEL_KEYS).map(([value, labelKey]) => ({
              value, label: t(labelKey),
            }))} />
          </Form.Item>
          <Form.Item name="description" label={t('adminPositions.fieldDesc')}>
            <Input.TextArea rows={3} maxLength={POSITION_DESC_MAX_LENGTH} showCount />
          </Form.Item>
        </Form>
      </Modal>

      {/* 详情 */}
      <Modal
        open={detailCode !== null}
        title={t('adminPositions.detailTitle')}
        footer={
          <Button onClick={() => setDetailCode(null)}>{t('common.close')}</Button>
        }
        onCancel={() => setDetailCode(null)}
        destroyOnHidden
      >
        {detailError ? (
          <ErrorState message={detailError} />
        ) : (
          <Spin spinning={detailLoading}>
            <Descriptions
              bordered
              column={1}
              size="small"
              items={[
                {
                  key: 'code',
                  label: t('adminPositions.fieldCode'),
                  children: detail?.code ?? '—',
                },
                {
                  key: 'organization_id',
                  label: t('adminPositions.fieldOrganization'),
                  children: detail ? <OrganizationName id={detail.organization_id} showTree /> : '—',
                },
                {
                  key: 'name',
                  label: t('adminPositions.fieldName'),
                  children: detail?.name ?? '—',
                },
                {
                  key: 'usage_scope',
                  label: t('adminPositions.fieldUsageScope'),
                  children: detail ? t(POSITION_USAGE_SCOPE_LABEL_KEYS[detail.usage_scope]) : '—',
                },
                {
                  key: 'description',
                  label: t('adminPositions.fieldDesc'),
                  children: detail?.description || '—',
                },
                {
                  key: 'created_at',
                  label: t('adminPositions.colCreatedAt'),
                  children: detail ? formatDateTime(detail.created_at, locale) : '—',
                },
                {
                  key: 'updated_at',
                  label: t('adminPositions.colUpdatedAt'),
                  children: detail ? formatDateTime(detail.updated_at, locale) : '—',
                },
              ]}
            />
          </Spin>
        )}
      </Modal>
    </div>
  )
}
