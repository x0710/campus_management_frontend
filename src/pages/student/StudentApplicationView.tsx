/**
 * 学生端「我的申请」：提交申请 + 本人申请记录。
 *
 * 功能：
 *   - 申请类型取自启用中的审批模板（校园侧，排除党建 party 模板），选中后展示审批说明；
 *   - 申请事由 + 附件（先上传 /api/files 再随申请提交）；
 *   - 「我的申请」列表展示审批状态（审核中 / 已通过 / 已驳回 / 已撤回），双击行进入详情。
 *
 * 过渡实现（代码要求 3：不改后端）：
 * 校园后端暂无通用学生申请接口，提交暂借党建成绩申报通道（分数固定 0），
 * 细节见 api/studentApplications.ts 与 config/studentApplication.ts。
 * 页面不展示任何分数字段，避免被误认为党员积分申报。
 */
import DataTransfer from '../../components/transfer/DataTransfer'
import { applicationFields } from '../../utils/transfer/reports'
import { ReloadOutlined } from '@ant-design/icons'
import { App as AntdApp, Button, Empty, Form, Input, Select, Spin, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import AttachmentUploader from '../../components/AttachmentUploader'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import ErrorState from '../../components/ErrorState'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import {
  createStudentApplication,
  getStudentApplicationTemplate,
  listStudentApplicationTemplates,
  queryMyStudentApplications,
} from '../../api/studentApplications'
import type { ApprovalTemplate } from '../../api/types/approvalmodel'
import type { PartyScore } from '../../api/types/partyScores'
import { APPROVAL_READ_PERMISSION } from '../../config/approvalTemplate'
import { getPortalPath } from '../../config/routes'
import {
  STUDENT_APPLICATION_MAX_FILES,
  STUDENT_APPLICATION_PAGE_SIZE,
  STUDENT_APPLICATION_REASON_MAX_LENGTH,
  STUDENT_APPLICATION_STATUS_COLOR,
  STUDENT_APPLICATION_TEMPLATE_SEARCH_DEBOUNCE_MS,
  STUDENT_APPLY_TAB_GENERAL,
} from '../../config/studentApplication'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePartyScoreApplicationStatuses } from '../../composables/usePartyScoreApplicationStatuses'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { usePaginated } from '../../hooks/usePaginated'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { isEntryActionTarget } from '../../utils/entryInteraction'

/** 申请表单字段 */
interface ApplicationFormValues {
  /** 申请类型（审批模板 ID） */
  template_id: number
  /** 申请事由 */
  reason: string
  /** 附件文件 ID 列表（AttachmentUploader 上传 /api/files 后回填） */
  files?: number[]
}

/** 已选申请类型的审批说明状态 */
interface TemplateRulesState {
  /** 模板 ID */
  templateId: number
  /** 审批说明（模板 description；未配置时为 null） */
  description: string | null
  /** 详情接口是否加载中 */
  loading: boolean
  /** 详情接口错误文案（加载失败时展示重试） */
  error: string | null
}

/**
 * 学生端：我的申请（提交 + 记录）
 * @returns 类型：Element
 */
export default function StudentApplicationView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const navigate = useNavigate()
  const { portalKey, moduleKey } = usePortalParams<{ portalKey: string; moduleKey?: string }>()
  const [form] = Form.useForm<ApplicationFormValues>()
  // 审批模板接口要求 approval.read 权限；无权限时给出明确提示，避免直接展示接口 403
  const { can, loading: permissionLoading } = useUserPermissions()
  const canReadTemplates = can(APPROVAL_READ_PERMISSION)

  const [submitting, setSubmitting] = useState(false)
  /** 当前登录用户 ID（用于按 user_id 过滤本人申请；就绪前不拉取列表，避免取到他人数据） */
  const [myUid, setMyUid] = useState<number | null>(null)
  /** 申请类型候选模板 */
  const [templates, setTemplates] = useState<ApprovalTemplate[]>([])
  const [templatesError, setTemplatesError] = useState<string | null>(null)
  /** 申请类型下拉是否正在请求（输入搜索 / 初次加载） */
  const [templatesLoading, setTemplatesLoading] = useState(true)
  /** 模板 ID → 名称的累积映射：搜索后已选模板仍能展示名称 */
  const [templateNames, setTemplateNames] = useState<Map<number, string>>(new Map())
  /** 当前选中的模板：搜索后结果不含它时，下拉仍能展示名称 */
  const [selectedTemplate, setSelectedTemplate] = useState<ApprovalTemplate | null>(null)
  /** 申请类型搜索请求序号：快速连续搜索时丢弃过期响应 */
  const templatesReqRef = useRef(0)
  /** 申请类型输入搜索的防抖计时器 */
  const templateSearchTimerRef = useRef<number | null>(null)
  /** 已选申请类型的审批说明 */
  const [rules, setRules] = useState<TemplateRulesState | null>(null)
  /** 审批说明请求序号：快速切换模板时丢弃过期响应 */
  const rulesReqRef = useRef(0)

  /**
   * 加载可用的申请类型（服务端按 keyword 模糊匹配模板名称 / 编码）。
   * 初次加载失败在表单区展示错误与重试；输入搜索失败只弹提示、保留当前选项。
   * @param keyword 搜索关键字（可选，空值表示加载全部可用模板）
   * @param options 额外选项（可选）：force 绕过缓存、silent 静默失败
   */
  const loadTemplates = useCallback(
    async (keyword?: string, options?: { force?: boolean; silent?: boolean }) => {
      const reqId = templatesReqRef.current + 1
      templatesReqRef.current = reqId
      const silent = options?.silent ?? false
      setTemplatesLoading(true)
      if (!silent) setTemplatesError(null)
      try {
        const list = await listStudentApplicationTemplates(keyword, options?.force)
        if (templatesReqRef.current !== reqId) return
        setTemplates(list)
        setTemplateNames((prev) => {
          const merged = new Map(prev)
          list.forEach((item) => merged.set(item.id, item.name))
          return merged
        })
      } catch (err) {
        if (templatesReqRef.current !== reqId) return
        if (silent) reportError(err)
        else setTemplatesError(extractErrorReason(err, t))
      } finally {
        if (templatesReqRef.current === reqId) setTemplatesLoading(false)
      }
    },
    [reportError, t],
  )

  useEffect(() => {
    if (permissionLoading) return
    if (!canReadTemplates) {
      setTemplatesLoading(false)
      return
    }
    void loadTemplates()
  }, [canReadTemplates, loadTemplates, permissionLoading])

  /** 卸载时清理尚未触发的搜索防抖计时器 */
  useEffect(
    () => () => {
      if (templateSearchTimerRef.current !== null) {
        window.clearTimeout(templateSearchTimerRef.current)
        templateSearchTimerRef.current = null
      }
    },
    [],
  )

  /**
   * 加载所选申请类型的审批说明：先用列表里的 description 即时展示，
   * 再用模板详情接口返回的 description 覆盖，保证以详情为准。
   * @param templateId 模板 ID（必填）
   * @param force 是否绕过会话缓存（可选，默认 false；点击重试时传 true）
   */
  const loadRules = useCallback(
    async (templateId: number, force = false) => {
      const reqId = rulesReqRef.current + 1
      rulesReqRef.current = reqId
      const fallback = templates.find((item) => item.id === templateId)?.description ?? null
      setRules({ templateId, description: fallback, loading: true, error: null })
      try {
        const detail = await getStudentApplicationTemplate(templateId, force)
        if (rulesReqRef.current !== reqId) return
        setRules({
          templateId,
          description: detail.description?.trim() ? detail.description : null,
          loading: false,
          error: null,
        })
      } catch (err) {
        if (rulesReqRef.current !== reqId) return
        setRules({
          templateId,
          description: null,
          loading: false,
          error: extractErrorReason(err, t),
        })
      }
    },
    [t, templates],
  )

  /**
   * 申请类型输入搜索：停止输入 1 秒后才按关键字请求模糊匹配。
   * @param value 搜索关键字（必填，可为空串表示恢复全部模板）
   */
  const onTemplateSearch = useCallback(
    (value: string) => {
      if (templateSearchTimerRef.current !== null) {
        window.clearTimeout(templateSearchTimerRef.current)
      }
      templateSearchTimerRef.current = window.setTimeout(() => {
        templateSearchTimerRef.current = null
        void loadTemplates(value, { silent: true })
      }, STUDENT_APPLICATION_TEMPLATE_SEARCH_DEBOUNCE_MS)
    },
    [loadTemplates],
  )

  /**
   * 选择申请类型：记录已选模板（搜索后其不在结果中也仍展示名称），并加载审批说明。
   * @param value 选中的模板 ID（可为 undefined，表示清空选择）
   */
  const onTemplateChange = useCallback(
    (value: number | undefined) => {
      const picked = value === undefined ? null : templates.find((item) => item.id === value) ?? null
      setSelectedTemplate(picked)
      if (value === undefined) {
        setRules(null)
        // 使仍在途的审批说明请求失效，避免清空选择后右侧仍展示旧模板说明
        rulesReqRef.current += 1
        return
      }
      void loadRules(value)
    },
    [loadRules, templates],
  )

  /** 申请类型下拉选项：当前结果 + 已选模板兜底（搜索后已选项不在结果中仍显示名称） */
  const templateOptions = useMemo(() => {
    const options = templates.map((item) => ({
      value: item.id,
      label: item.name,
      title: item.description || item.name,
    }))
    if (selectedTemplate && !templates.some((item) => item.id === selectedTemplate.id)) {
      options.unshift({
        value: selectedTemplate.id,
        label: selectedTemplate.name,
        title: selectedTemplate.description || selectedTemplate.name,
      })
    }
    return options
  }, [templates, selectedTemplate])

  /** 获取当前登录用户：用于按 user_id 过滤本人申请 */
  useEffect(() => {
    let cancelled = false
    getCurrentUser()
      .then((user) => {
        if (!cancelled) setMyUid(user.uid)
      })
      .catch((err) => {
        if (!cancelled) reportError(err)
      })
    return () => {
      cancelled = true
    }
  }, [reportError])

  /** 我的申请：显式按 user_id 过滤；uid 就绪前返回空页占位，避免短暂展示他人数据 */
  const { exportRows, data, total, loading, error, page, pageSize, setPage, setPageSize, reload, refresh, dateQuery, setDateQuery } =
    usePaginated<PartyScore>(
      async (query, force) => {
        if (myUid === null) {
          return Promise.resolve({
            data: [],
            total: 0,
            page: 1,
            page_size: query.page_size ?? STUDENT_APPLICATION_PAGE_SIZE,
            total_pages: 0,
          })
        }
        return queryMyStudentApplications(query, myUid, force)
      },
    )

  /** 申请审核进度：审批记录 + 模板步骤判定（与成绩申报记录同一口径） */
  const { statuses } = usePartyScoreApplicationStatuses(data)

  /** uid 就绪后重新拉取本人申请 */
  useEffect(() => {
    if (myUid !== null) reload()
  }, [myUid, reload])

  /**
   * 打开申请详情：跳转独立详情页，携带来源模块与页签，
   * 以便侧栏保持「申请中心」高亮、返回时回到「其他申请」页签。
   * @param id 申请 ID（必填）
   */
  const openDetail = useCallback(
    (id: number) => {
      if (!portalKey) return
      navigate(
        `${getPortalPath(portalKey)}/applications/${id}?from=${moduleKey ?? 'student_m2'}&tab=${STUDENT_APPLY_TAB_GENERAL}`,
      )
    },
    [moduleKey, navigate, portalKey],
  )

  const columns = useMemo<ColumnsType<PartyScore>>(
    () => [
      {
        title: t('studentApplication.colId'),
        dataIndex: 'id',
        key: 'id',
        width: 110,
      },
      {
        title: t('studentApplication.colType'),
        dataIndex: 'template_id',
        key: 'template_id',
        width: 220,
        render: (_, row) =>
          row.template_id != null
            ? templateNames.get(row.template_id) ?? row.template_id
            : t('common.unknown'),
      },
      {
        title: t('studentApplication.colStatus'),
        key: 'status',
        width: 120,
        align: 'center',
        render: (_, record) => {
          const status = statuses.get(record.id)
          return status ? (
            <Tag color={STUDENT_APPLICATION_STATUS_COLOR[status]}>
              {t(`studentApplication.status_${status}`)}
            </Tag>
          ) : (
            <Spin size="small" />
          )
        },
      },
      {
        title: t('studentApplication.colCreatedAt'),
        dataIndex: 'created_at',
        key: 'created_at',
        width: 180,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('studentApplication.colAction'),
        key: 'action',
        width: 100,
        align: 'center',
        render: (_, record) => (
          <Button type="link" onClick={() => openDetail(record.id)}>
            {t('studentApplication.actionView')}
          </Button>
        ),
      },
    ],
    [locale, openDetail, statuses, t, templateNames],
  )

  /** 提交申请：成功后重置表单并刷新本人申请记录（代码要求 25） */
  const onFinish = async (values: ApplicationFormValues) => {
    if (myUid === null) return
    setSubmitting(true)
    try {
      await createStudentApplication({
        template_id: values.template_id,
        reason: values.reason?.trim() ?? '',
        files: values.files ?? [],
      })
      message.success(t('studentApplication.createSuccess'))
      form.resetFields()
      setRules(null)
      setSelectedTemplate(null)
      // 使仍在途的审批说明请求失效，避免提交后右侧闪现旧模板说明
      rulesReqRef.current += 1
      // 恢复完整的申请类型列表（清掉上一次输入搜索的结果）
      void loadTemplates()
      if (page === 1) refresh()
      else setPage(1)
    } catch (err) {
      reportError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="student-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('studentApplication.formTitle')}</h3>
        </header>
        <div className="panel-card-body">
          {permissionLoading ? (
            <Spin />
          ) : !canReadTemplates ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentApplication.noPermission')}
            />
          ) : templatesError ? (
            <ErrorState message={templatesError} onRetry={() => void loadTemplates()} />
          ) : (
            <div className="party-declaration-layout">
              <Form<ApplicationFormValues>
                form={form}
                layout="vertical"
                requiredMark={false}
                onFinish={onFinish}
                disabled={myUid === null}
              >
                <Form.Item
                  name="template_id"
                  label={t('studentApplication.fieldType')}
                  rules={[{ required: true, message: t('studentApplication.typeRequired') }]}
                >
                  <Select
                    showSearch
                    // 关键字由服务端按名称 / 编码模糊匹配（输入停止 1 秒后才搜索），前端不做本地过滤
                    filterOption={false}
                    loading={templatesLoading}
                    notFoundContent={templatesLoading ? <Spin size="small" /> : t('common.noData')}
                    placeholder={t('studentApplication.typePlaceholder')}
                    options={templateOptions}
                    onSearch={onTemplateSearch}
                    onChange={onTemplateChange}
                  />
                </Form.Item>

                <Form.Item
                  name="reason"
                  label={t('studentApplication.fieldReason')}
                  rules={[{ required: true, message: t('studentApplication.reasonRequired') }]}
                >
                  <Input.TextArea
                    rows={8}
                    maxLength={STUDENT_APPLICATION_REASON_MAX_LENGTH}
                    showCount
                    placeholder={t('studentApplication.reasonPlaceholder')}
                  />
                </Form.Item>

                <Form.Item
                  name="files"
                  label={t('studentApplication.fieldFiles')}
                  extra={t('studentApplication.filesHint')}
                >
                  <AttachmentUploader maxCount={STUDENT_APPLICATION_MAX_FILES} />
                </Form.Item>

                <Form.Item className="leave-submit-item">
                  <Button type="primary" htmlType="submit" loading={submitting}>
                    {t('studentApplication.submit')}
                  </Button>
                </Form.Item>
              </Form>

              <aside className="party-declaration-rules" aria-live="polite">
                <div className="party-declaration-rules-title">
                  {t('studentApplication.rulesTitle')}
                </div>
                {rules === null ? (
                  <p className="party-declaration-rules-hint">{t('studentApplication.rulesHint')}</p>
                ) : (
                  <>
                    <div className="party-declaration-rules-name">
                      {templateNames.get(rules.templateId) ?? rules.templateId}
                    </div>
                    {rules.loading && rules.description?.trim() ? (
                      // 列表已带回审批说明时先展示，详情接口返回后再覆盖
                      <p className="party-declaration-rules-text">{rules.description}</p>
                    ) : rules.loading ? (
                      <span className="party-declaration-rules-loading">
                        <Spin size="small" /> {t('common.loading')}
                      </span>
                    ) : rules.error ? (
                      <ErrorState
                        message={rules.error}
                        onRetry={() => void loadRules(rules.templateId, true)}
                      />
                    ) : rules.description?.trim() ? (
                      <p className="party-declaration-rules-text">{rules.description}</p>
                    ) : (
                      <p className="party-declaration-rules-hint">
                        {t('studentApplication.rulesNone')}
                      </p>
                    )}
                  </>
                )}
              </aside>
            </div>
          )}
        </div>
      </section>

      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('studentApplication.listTitle')}</h3>
          <DataTransfer rows={exportRows} disabled={loading || !!error} name={['学生申请', 'Applications']} fields={applicationFields} />
          <CreatedDateFilter value={dateQuery} onChange={setDateQuery} />
          <Button icon={<ReloadOutlined />} onClick={refresh}>
            {t('common.refresh')}
          </Button>
        </header>
        <div className="panel-card-body">
          {error ? (
            <ErrorState message={error} onRetry={refresh} />
          ) : (
            <Table<PartyScore>
              rowKey="id"
              loading={loading || myUid === null}
              columns={columns}
              dataSource={data}
              scroll={{ x: 760 }}
              onRow={(record) => ({
                onDoubleClick: (event) => {
                  if (isEntryActionTarget(event.target)) return
                  openDetail(record.id)
                },
                title: t('studentApplication.rowClickHint'),
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize,
                total,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (n: number) =>
                  `${t('common.total')} ${n} ${t('common.items')} · ${t('common.totalPages', {
                    n: Math.max(1, Math.ceil(n / pageSize)),
                  })}`,
                onChange: (nextPage: number, nextSize: number) => {
                  if (nextSize !== pageSize) setPageSize(nextSize)
                  else setPage(nextPage)
                },
              }}
            />
          )}
        </div>
      </section>
    </div>
  )
}
