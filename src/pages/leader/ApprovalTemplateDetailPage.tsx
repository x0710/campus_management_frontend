/** 领导端 - 审批模板详情页：模板信息与审批步骤增改删。 */

import { getPortalPath, CAMPUS_PATH } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'

import { usePositionLabel } from '../../composables/usePositionLabel'
/**
 * 领导端：审批指标（审批模板）详情页。
 *
 * 从「指标」模块列表双击整行或「详情」按钮进入，作为 PortalWorkspace 的子路由渲染
 * （路由：<门户路径>/approval-templates/:id?from=<moduleKey>），
 * 不再使用弹窗，刷新后仍可通过 URL 中的指标 ID 恢复。
 *
 * 页面空间分配：
 *   - 左栏「指标信息」：编码、名称、业务类型、启用状态、创建/更新时间，
 *     以及整块展示的「审批详情」（模板 description 字段）；
 *   - 右栏「审批步骤」：步骤表格（编号 / 审批人角色 / 审批人工号 / 审批人姓名 / 步骤说明 / 操作），
 *     支持新增、编辑、删除步骤；编辑指标基础信息沿用原有编辑弹窗。
 *
 * 接口：
 *   GET    /api/approvals/templates/{id}       指标详情（含审批步骤）
 *   DELETE /api/approvals/templates/{id}/steps/{stepId}   删除步骤
 *   PATCH  /api/approvals/templates/{id}       更新指标（编辑弹窗内触发）
 *   GET    /api/positions                      职位列表（审批人角色编码 → 名称）
 */
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Col,
  Descriptions,
  Form,
  Input,
  Popconfirm,
  Row,
  Select,
  Skeleton,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  deleteApprovalTemplateStep,
  getApprovalTemplateDetail,
  updateApprovalTemplate,
} from '../../api/approvalmodel'
import { extractErrorReason } from '../../api/common'
import { queryPositions } from '../../api/positions'
import type { ApprovalStep, ApprovalTemplateDetail } from '../../api/types/approvalmodel'
import ApprovalTemplateStepModal, {
  type ApprovalTemplateStepMode,
} from '../../components/ApprovalTemplateStepModal'
import ErrorState from '../../components/ErrorState'
import OrganizationName from '../../components/OrganizationName'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useUserNames } from '../../composables/useUserNames'
import {
  APPROVAL_BUSINESS_TYPE_OPTIONS,
  APPROVAL_BUSINESS_TYPE_OTHER,
  APPROVAL_BUSINESS_TYPE_CUSTOM_MAX_LENGTH,
  APPROVAL_POSITION_FETCH_SIZE,
  APPROVAL_TEMPLATE_DESC_MAX_LENGTH,
  APPROVAL_TEMPLATE_NAME_MAX_LENGTH,
  BUSINESS_TYPE_PORTAL_KEYS,
  getBusinessTypeColor,
  getBusinessTypeLabel,
  getBusinessTypeOptions,
} from '../../config/approvalTemplate'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'

/** 步骤弹窗状态：关闭 / 新增 / 编辑（编辑携带步骤数据） */
interface StepModalState {
  mode: ApprovalTemplateStepMode
  step?: ApprovalStep
}

/** 指标信息卡片内联编辑表单值（类型仅在领导端可编辑） */
interface TemplateInfoFormValues {
  name: string
  business_type?: string
  business_type_custom?: string
  enabled: boolean
  description?: string
}

/** ApprovalTemplateDetailPage 组件。
 * @returns 类型：Element
 */
export default function ApprovalTemplateDetailPage() {
  const t = useT()
  const positionLabel = usePositionLabel()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const { portalKey, id } = usePortalParams<{ portalKey: string; id: string }>()
  /** 是否展示并编辑类型：仅领导端指标管理需要，党建侧指标不区分类型 */
  const typeSelectable = Boolean(
    portalKey && BUSINESS_TYPE_PORTAL_KEYS.includes(portalKey),
  )
  /** 来源模块：用于返回指标列表与父布局侧栏高亮 */
  const fromModuleKey = new URLSearchParams(location.search).get('from')

  const [detail, setDetail] = useState<ApprovalTemplateDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [positionOptions, setPositionOptions] = useState<
    { value: string; label: string }[]
  >([])
  const [positionsLoading, setPositionsLoading] = useState(false)
  /** 指标信息卡片内联编辑状态：查看 / 编辑 */
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [infoForm] = Form.useForm<TemplateInfoFormValues>()
  /** 当前选中的类型值：选中「其他」时展开自定义输入框 */
  const businessTypeValue = Form.useWatch('business_type', infoForm)
  /** 类型下拉选项：保留已有类型，避免历史数据在选项中缺失 */
  const businessTypeOptions = useMemo(
    () => getBusinessTypeOptions(t, detail?.business_type),
    [t, detail?.business_type],
  )
  const [stepModal, setStepModal] = useState<StepModalState | null>(() =>
    new URLSearchParams(location.search).get('action') === 'add-step' ? { mode: 'create' } : null,
  )
  const closeStepModal = () => {
    setStepModal(null)
    const query = new URLSearchParams(location.search)
    if (query.get('action') === 'add-step') {
      query.delete('action')
      navigate({ pathname: location.pathname, search: query.toString() }, { replace: true })
    }
  }
  const [deletingStepId, setDeletingStepId] = useState<number | null>(null)

  const reportError = useErrorFeedback()

  const load = useCallback(
    async (force = false) => {
      const numId = Number(id)
      if (!Number.isFinite(numId) || numId <= 0) {
        setError(t('common.loadFailed'))
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)
      try {
        setDetail(await getApprovalTemplateDetail(numId, force))
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setError(extractErrorReason(err, t))
      } finally {
        setLoading(false)
      }
    },
    [id, t],
  )

  useEffect(() => {
    void load()
  }, [load])

  /** 职位列表：审批步骤的 position 存职位编码，展示时需要映射为职位名称 */
  useEffect(() => {
    let cancelled = false
    setPositionsLoading(true)
    queryPositions({ page: 1, page_size: APPROVAL_POSITION_FETCH_SIZE })
      .then((res) => {
        if (!cancelled) {
          setPositionOptions(
            res.data.map((position) => ({
              value: position.code,
              label: position.name,
            })),
          )
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPositionOptions([])
          reportError(err)
        }
      })
      .finally(() => {
        if (!cancelled) setPositionsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reportError])

  /** 职位编码 → 职位名称映射（未命中时回退显示编码，兼容职位被删除的历史数据） */
  const positionNameMap = useMemo(
    () => new Map(positionOptions.map((position) => [position.value, position.label])),
    [positionOptions],
  )

  /** 审批步骤按步骤编号升序展示 */
  const steps = useMemo(
    () => [...(detail?.steps ?? [])].sort((a, b) => a.step_no - b.step_no),
    [detail],
  )

  /** 审批步骤中「指定审批人工号」对应的用户 ID（批量解析姓名用） */
  const assigneeIds = useMemo(
    () =>
      steps
        .map((step) => step.assignee_value)
        .filter((value): value is number => value != null && value > 0),
    [steps],
  )
  /** 工号 → 用户姓名；Map 中不存在表示仍在解析 */
  const assigneeNames = useUserNames(assigneeIds)

  /** 返回指标列表；没有来源模块信息时回退门户首页 */
  const backToList = useCallback(() => {
    if (portalKey && fromModuleKey) {
      navigate(`${getPortalPath(portalKey)}/${fromModuleKey}`)
    } else if (portalKey) {
      navigate(getPortalPath(portalKey))
    } else if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate(CAMPUS_PATH)
    }
  }, [portalKey, fromModuleKey, navigate])

  /** 进入指标信息卡片内联编辑：回填当前详情 */
  const startEdit = useCallback(() => {
    if (!detail) return
    // 类型回填：默认选项之外的值落到「其他」并回填自定义输入
    const isKnownType = APPROVAL_BUSINESS_TYPE_OPTIONS.includes(detail.business_type)
    infoForm.setFieldsValue({
      name: detail.name,
      ...(typeSelectable
        ? {
            business_type: isKnownType ? detail.business_type : APPROVAL_BUSINESS_TYPE_OTHER,
            business_type_custom: isKnownType ? undefined : (detail.business_type ?? undefined),
          }
        : {}),
      enabled: Boolean(detail.enabled),
      description: detail.description ?? undefined,
    })
    setEditing(true)
  }, [detail, infoForm, typeSelectable])

  /** 取消内联编辑：丢弃未保存内容并恢复卡片展示态 */
  const cancelEdit = useCallback(() => {
    setEditing(false)
    infoForm.resetFields()
  }, [infoForm])

  /** 保存指标信息：直接在卡片内提交 PATCH，成功后刷新详情 */
  const saveInfo = useCallback(async () => {
    if (!detail) return
    try {
      const values = await infoForm.validateFields()
      setSaving(true)
      // 类型仅在领导端维护（选「其他」时取自定义输入）；党建侧不提交该字段，保持原值
      const businessType = typeSelectable
        ? values.business_type === APPROVAL_BUSINESS_TYPE_OTHER
          ? (values.business_type_custom ?? '').trim()
          : values.business_type
        : undefined
      await updateApprovalTemplate(detail.id, {
        name: values.name.trim(),
        ...(typeSelectable ? { business_type: businessType } : {}),
        enabled: values.enabled,
        description: values.description?.trim() ? values.description.trim() : null,
      })
      message.success(t('approvalTemplate.updateSuccess'))
      setEditing(false)
      await load(true)
    } catch (err) {
      // 表单校验失败由 antd 在字段下方提示，不再额外弹出统一错误
      if (typeof err === 'object' && err !== null && 'errorFields' in err) return
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      reportError(err)
    } finally {
      setSaving(false)
    }
  }, [detail, infoForm, typeSelectable, load, message, t, reportError])

  /** 删除审批步骤：成功后强制刷新详情，保证表格与服务端一致 */
  const doDeleteStep = useCallback(
    async (stepId: number) => {
      if (!detail) return
      setDeletingStepId(stepId)
      try {
        await deleteApprovalTemplateStep(detail.id, stepId)
        message.success(t('approvalTemplate.stepDeleteSuccess'))
        await load(true)
      } catch (err) {
        reportError(err)
      } finally {
        setDeletingStepId(null)
      }
    },
    [detail, load, message, t, reportError],
  )

  const stepColumns = useMemo<ColumnsType<ApprovalStep>>(
    () => [
      {
        title: t('approvalTemplate.colStepNo'),
        dataIndex: 'step_no',
        key: 'step_no',
        width: 72,
        align: 'center',
      },
      {
        title: t('approvalTemplate.colStepPosition'),
        dataIndex: 'position',
        key: 'position',
        width: 150,
        render: (value: string | null) => {
          if (!value) return <span className="cell-sub">—</span>
          const name = positionNameMap.get(value)
          return (
            <div className="step-position">
              <span>{name ?? positionLabel(value, undefined)}</span>
              {/* 名称解析成功时附上编码，便于核对；仅有编码时不重复展示 */}
              {name ? <span className="cell-sub">{value}</span> : null}
            </div>
          )
        },
      },
      {
        // 工号与姓名合并为「指定审批人」分组表头，节省窄栏宽度
        title: t('approvalTemplate.colAssigneeGroup'),
        key: 'assignee',
        children: [
          {
            title: t('approvalTemplate.colAssigneeId'),
            dataIndex: 'assignee_value',
            key: 'assignee_value',
            width: 90,
            render: (value: string | null) =>
              value == null || value === '' ? <span className="cell-sub">—</span> : String(value),
          },
          {
            title: t('approvalTemplate.colAssigneeName'),
            key: 'assignee_name',
            width: 90,
            render: (_, record) => {
              const uid = record.assignee_value
              if (uid == null || uid <= 0) return <span className="cell-sub">—</span>
              // Map 中不存在表示姓名仍在解析，存在空值表示解析失败
              if (!assigneeNames.has(uid)) {
                return <span className="cell-sub">{t('common.loading')}</span>
              }
              return assigneeNames.get(uid) || <span className="cell-sub">—</span>
            },
          },
        ],
      },
      {
        title: t('approvalTemplate.colStepDescription'),
        dataIndex: 'description',
        key: 'description',
        render: (value: string | null) =>
          value ? <div className="step-description">{value}</div> : <span className="cell-sub">—</span>,
      },
      {
        title: t('approvalTemplate.colStepActions'),
        key: 'action',
        width: 88,
        align: 'center',
        render: (_, record) => (
          <div className="approval-actions">
            <Tooltip title={t('approvalTemplate.editStepHint')}>
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                aria-label={t('approvalTemplate.editStep')}
                onClick={() => setStepModal({ mode: 'edit', step: record })}
              />
            </Tooltip>
            <Popconfirm
              title={t('approvalTemplate.stepDeleteConfirm')}
              okText={t('common.confirm')}
              cancelText={t('common.cancel')}
              okButtonProps={{ danger: true, loading: deletingStepId === record.id }}
              onConfirm={() => void doDeleteStep(record.id)}
            >
              <Tooltip title={t('approvalTemplate.deleteStepHint')}>
                <Button
                  type="link"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t('approvalTemplate.deleteStep')}
                  loading={deletingStepId === record.id}
                />
              </Tooltip>
            </Popconfirm>
          </div>
        ),
      },
    ],
    [t, positionNameMap, positionLabel, deletingStepId, doDeleteStep, assigneeNames],
  )

  return (
    <div className="party-approval-detail">
      <div className="party-approval-detail-header">
        <Button type="primary" icon={<ArrowLeftOutlined />} onClick={backToList}>
          {t('approvalTemplate.backToList')}
        </Button>
        <div className="party-approval-detail-title">
          <h3>{detail?.name ?? t('approvalTemplate.detailTitle')}</h3>
          {detail ? (
            <Tag color={detail.enabled ? 'success' : 'default'}>
              {detail.enabled
                ? t('approvalTemplate.enabled_yes')
                : t('approvalTemplate.enabled_no')}
            </Tag>
          ) : null}
        </div>
        <Tooltip title={t('approvalTemplate.refreshHint')}>
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => {
              // 刷新会重新拉取详情，若正在编辑则退出编辑态，避免表单值覆盖服务端结果
              setEditing(false)
              void load(true)
            }}
          >
            {t('common.refresh')}
          </Button>
        </Tooltip>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load(true)} />
      ) : loading && !detail ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : detail ? (
        <div className="party-approval-detail-layout approval-template-detail-layout">
          {/* 左栏：指标基础信息 + 审批详情；编辑入口位于卡片右上角，编辑时在卡片内展开表单 */}
          <section className="panel-card">
            <header className="panel-card-header">
              <h3 className="panel-card-title">{t('approvalTemplate.infoTitle')}</h3>
              {editing ? (
                <Space size={8}>
                  <Button size="small" onClick={cancelEdit}>
                    {t('common.cancel')}
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    loading={saving}
                    onClick={() => void saveInfo()}
                  >
                    {t('common.save')}
                  </Button>
                </Space>
              ) : (
                <Tooltip title={t('approvalTemplate.editInfoHint')}>
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={startEdit}
                  >
                    {t('approvalTemplate.edit')}
                  </Button>
                </Tooltip>
              )}
            </header>
            <div className="panel-card-body">
              {editing ? (
                <Form
                  form={infoForm}
                  layout="vertical"
                  className="approval-template-info-form"
                >
                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item label={t('approvalTemplate.fieldOrganization')}>
                        <OrganizationName id={detail.organization_id} showTree />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="name"
                        label={t('approvalTemplate.fieldName')}
                        rules={[
                          { required: true, message: t('approvalTemplate.nameRequired') },
                        ]}
                      >
                        <Input
                          maxLength={APPROVAL_TEMPLATE_NAME_MAX_LENGTH}
                          placeholder={t('approvalTemplate.fieldName')}
                        />
                      </Form.Item>
                    </Col>
                    {typeSelectable && (
                      <Col span={24}>
                        <Form.Item
                          name="business_type"
                          label={t('approvalTemplate.fieldBusinessType')}
                          rules={[
                            {
                              required: true,
                              message: t('approvalTemplate.businessTypeRequired'),
                            },
                          ]}
                        >
                          <Select
                            placeholder={t('approvalTemplate.fieldBusinessTypePlaceholder')}
                            options={businessTypeOptions}
                          />
                        </Form.Item>
                      </Col>
                    )}
                    {typeSelectable && businessTypeValue === APPROVAL_BUSINESS_TYPE_OTHER && (
                      <Col span={24}>
                        <Form.Item
                          name="business_type_custom"
                          label={t('approvalTemplate.fieldBusinessTypeCustom')}
                          rules={[
                            {
                              required: true,
                              message: t('approvalTemplate.businessTypeCustomRequired'),
                            },
                          ]}
                        >
                          <Input
                            maxLength={APPROVAL_BUSINESS_TYPE_CUSTOM_MAX_LENGTH}
                            placeholder={t('approvalTemplate.fieldBusinessTypeCustomPlaceholder')}
                          />
                        </Form.Item>
                      </Col>
                    )}
                  </Row>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="enabled"
                        label={t('approvalTemplate.fieldEnabled')}
                        valuePropName="checked"
                      >
                        <Switch
                          checkedChildren={t('approvalTemplate.enabled_yes')}
                          unCheckedChildren={t('approvalTemplate.enabled_no')}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item
                    name="description"
                    label={t('approvalTemplate.fieldDescription')}
                  >
                    <Input.TextArea
                      rows={8}
                      maxLength={APPROVAL_TEMPLATE_DESC_MAX_LENGTH}
                      showCount
                      placeholder={t('approvalTemplate.fieldDescriptionPlaceholder')}
                    />
                  </Form.Item>
                </Form>
              ) : (
                <>
                  <Descriptions column={1} bordered size="small">
                    <Descriptions.Item label={t('approvalTemplate.fieldOrganization')}>
                      <OrganizationName id={detail.organization_id} showTree />
                    </Descriptions.Item>
                    <Descriptions.Item label={t('approvalTemplate.fieldName')}>
                      {detail.name}
                    </Descriptions.Item>
                    {/* 类型仅领导端展示；党建侧指标不区分类型 */}
                    {typeSelectable && (
                      <Descriptions.Item label={t('approvalTemplate.fieldBusinessType')}>
                        <Tag color={getBusinessTypeColor(detail.business_type)}>
                          {getBusinessTypeLabel(detail.business_type, t)}
                        </Tag>
                      </Descriptions.Item>
                    )}
                    <Descriptions.Item label={t('approvalTemplate.fieldEnabled')}>
                      <Tag color={detail.enabled ? 'success' : 'default'}>
                        {detail.enabled
                          ? t('approvalTemplate.enabled_yes')
                          : t('approvalTemplate.enabled_no')}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t('approvalTemplate.fieldCreatedAt')}>
                      {formatDateTime(detail.created_at, locale)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t('approvalTemplate.fieldUpdatedAt')}>
                      {formatDateTime(detail.updated_at, locale)}
                    </Descriptions.Item>
                  </Descriptions>
                  <div className="party-approval-reason-block">
                    <div className="party-approval-reason-label">
                      {t('approvalTemplate.fieldDescription')}
                    </div>
                    <div className="party-approval-reason-content">
                      {detail.description?.trim() ? detail.description : '—'}
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* 右栏：审批步骤 */}
          <section className="panel-card">
            <header className="panel-card-header">
              <h3 className="panel-card-title">{t('approvalTemplate.stepsTitle')}</h3>
              <Tooltip title={t('approvalTemplate.addStepHint')}>
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setStepModal({ mode: 'create' })}
                >
                  {t('approvalTemplate.addStep')}
                </Button>
              </Tooltip>
            </header>
            <div className="panel-card-body">
              <Table<ApprovalStep>
                rowKey="id"
                size="small"
                className="approval-step-table"
                tableLayout="fixed"
                scroll={{ x: 640 }}
                columns={stepColumns}
                dataSource={steps}
                pagination={false}
                locale={{ emptyText: t('approvalTemplate.stepsEmpty') }}
              />
            </div>
          </section>
        </div>
      ) : null}

      {/* 编辑指标基础信息已改为卡片内联编辑，不再使用弹窗 */}
      {detail ? (
        <ApprovalTemplateStepModal
          open={stepModal !== null}
          mode={stepModal?.mode ?? 'create'}
          templateId={detail.id}
          step={stepModal?.step ?? null}
          positionOptions={positionOptions.map((option) => ({ ...option, label: positionLabel(option.value, option.label) }))}
          positionsLoading={positionsLoading}
          onCancel={closeStepModal}
          onSaved={() => {
            closeStepModal()
            void load(true)
          }}
        />
      ) : null}
    </div>
  )
}
