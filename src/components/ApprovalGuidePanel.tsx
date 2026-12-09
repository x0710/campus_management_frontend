/**
 * 审批指南面板（可复用）：展示已启用的审批模板及其审批流程。
 *
 * 数据来源：
 * - GET /api/approvals/templates 审批模板列表（会话缓存，只保留启用中的模板）；
 * - GET /api/approvals/templates/{id} 模板详情（展开时按需加载步骤与说明文案）；
 * - POST /api/approvals/templates/{id}/mock 模拟提交，解析各步骤实际审批人。
 *
 * 党员端「我的-审批指南」与学生端「审批指南」菜单共用本组件，避免重复实现；
 * 模板 description 的标题按项目用语区分：党建为「加分细则」，校园为「审批说明」
 * （见 i18n/terminology/party.ts 与 campus.ts）。
 * 步骤中的「审批人角色」为职位编码，展示时映射为职位名称（映射失败回退编码）。
 */
import { Alert, Button, Collapse, Empty, Spin, Steps, Tag } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { getApprovalTemplateDetail, mockApprovalTemplate, queryApprovalTemplates } from '../api/approvalmodel'
import { extractErrorReason } from '../api/common'
import type { ApprovalStep, ApprovalTemplate, MockApprovalApprover } from '../api/types/approvalmodel'
import { APPROVAL_TEMPLATE_PAGE_SIZE } from '../config/approvalTemplate'
import { PARTY_TEMPLATE_BUSINESS_TYPE } from '../config/partyDeclaration'
import { usePositionLabel } from '../composables/usePositionLabel'
import { useUserNames } from '../composables/useUserNames'
import { useT } from '../i18n'
import ErrorState from './ErrorState'
import OrganizationName from './OrganizationName'

/** ApprovalGuidePanel 组件参数 */
interface ApprovalGuidePanelProps {
  /**
   * 是否绕过会话缓存拉取模板列表与详情（默认 false）。
   * 独立页面手动刷新时传 true，确保展开后看到最新流程。
   */
  force?: boolean
  /**
   * 是否只展示党建审批模板（默认 false）。
   * 党建侧传 true，仅展示 business_type=party；校园管理侧保持 false，固定排除 party 模板。
   */
  partyOnly?: boolean
}

/**
 * ApprovalGuidePanel 组件。
 *
 * @param props 类型：ApprovalGuidePanelProps；默认值：{ force: false }；是否必填：可选
 * @returns 类型：Element；默认值：无；是否必填：无
 */
export default function ApprovalGuidePanel({
  force = false,
  partyOnly = false,
}: ApprovalGuidePanelProps) {
  const t = useT()
  const positionLabel = usePositionLabel()
  const [templates, setTemplates] = useState<ApprovalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadSeq, setReloadSeq] = useState(0)
  // 已加载的步骤详情：模板 ID → 步骤列表
  const [stepsByTemplate, setStepsByTemplate] = useState<Record<number, ApprovalStep[]>>({})
  // 模板详情中的「加分细则」（模板 description；列表可能未返回，以详情为准）
  const [rulesByTemplate, setRulesByTemplate] = useState<Record<number, string | null>>({})
  // 正在请求步骤的模板 ID
  const [stepsLoading, setStepsLoading] = useState<number[]>([])
  // 步骤加载失败的模板 ID → 错误文案
  const [stepsError, setStepsError] = useState<Record<number, string>>({})
  // 已加载的模拟提交结果：模板 ID → 各步骤实际审批人（step_order 对应模板步骤 step_no）
  const [approversByTemplate, setApproversByTemplate] = useState<
    Record<number, MockApprovalApprover[]>
  >({})
  // 模拟提交失败的模板 ID → 错误文案
  const [approversError, setApproversError] = useState<Record<number, string>>({})

  useEffect(() => {
    let cancelled = false
    queryApprovalTemplates(
      { page: 1, page_size: APPROVAL_TEMPLATE_PAGE_SIZE },
      force,
    )
      .then((res) => {
        if (cancelled) return
        // 后端 enabled 为 i8（1 启用 / 0 停用），审批指南只展示启用中的模板；
        // 同时按门户隔离业务类型：党建侧只取 party，校园管理侧固定排除 party
        setTemplates(
          res.data.filter((row) =>
            partyOnly
              ? row.business_type === PARTY_TEMPLATE_BUSINESS_TYPE
              : row.business_type !== PARTY_TEMPLATE_BUSINESS_TYPE,
          ).filter((row) => !!row.enabled),
        )
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [force, reloadSeq, t, partyOnly])

  /** 重新拉取模板列表：先切回加载态并清空错误，再触发 effect 重查 */
  const reloadTemplates = () => {
    setError(null)
    setLoading(true)
    setReloadSeq((prev) => prev + 1)
  }

  // 汇总各模板模拟提交解析出的审批人 ID，统一批量解析姓名
  const approverIds = useMemo(
    () =>
      Object.values(approversByTemplate).flatMap((list) => list.map((item) => item.approver_id)),
    [approversByTemplate],
  )
  const approverNames = useUserNames(approverIds)

  /**
   * 加载单个模板的步骤详情与实际审批人。
   *
   * @param templateId 类型：number；默认值：无；是否必填：必填（审批模板 ID）
   * @returns 类型：Promise<void>；默认值：无；是否必填：无
   */
  const loadSteps = useCallback(
    async (templateId: number) => {
      setStepsLoading((prev) => (prev.includes(templateId) ? prev : [...prev, templateId]))
      setStepsError((prev) => {
        if (!(templateId in prev)) return prev
        const next = { ...prev }
        delete next[templateId]
        return next
      })
      setApproversError((prev) => {
        if (!(templateId in prev)) return prev
        const next = { ...prev }
        delete next[templateId]
        return next
      })
      const template = templates.find((row) => row.id === templateId)
      // 模拟提交：按模板所属组织解析各步骤实际审批人；模板缺失时降级为空列表
      const mockRequest = template
        ? mockApprovalTemplate(templateId, template.organization_id)
        : Promise.resolve<MockApprovalApprover[]>([])
      const [detailResult, approversResult] = await Promise.allSettled([
        getApprovalTemplateDetail(templateId, force),
        mockRequest,
      ])
      if (detailResult.status === 'fulfilled') {
        setStepsByTemplate((prev) => ({ ...prev, [templateId]: detailResult.value.steps ?? [] }))
        // 模板详情中的 description 即「加分细则」，与审批流程一并展示
        setRulesByTemplate((prev) => ({
          ...prev,
          [templateId]: detailResult.value.description?.trim() ? detailResult.value.description : null,
        }))
      } else {
        setStepsError((prev) => ({ ...prev, [templateId]: extractErrorReason(detailResult.reason, t) }))
      }
      if (approversResult.status === 'fulfilled') {
        setApproversByTemplate((prev) => ({ ...prev, [templateId]: approversResult.value }))
      } else {
        setApproversError((prev) => ({
          ...prev,
          [templateId]: extractErrorReason(approversResult.reason, t),
        }))
      }
      setStepsLoading((prev) => prev.filter((id) => id !== templateId))
    },
    [force, t, templates],
  )

  /** 展开模板时懒加载其步骤详情（已加载 / 加载中 / 失败的不重复请求） */
  const handleExpand = (keys: string | string[]) => {
    const opened = Array.isArray(keys) ? keys : [keys]
    opened.forEach((key) => {
      const templateId = Number(key)
      if (
        stepsByTemplate[templateId] === undefined &&
        !stepsError[templateId] &&
        !stepsLoading.includes(templateId)
      ) {
        void loadSteps(templateId)
      }
    })
  }

  const renderSteps = (template: ApprovalTemplate) => {
    if (stepsLoading.includes(template.id)) {
      return (
        <div className="party-guide-loading">
          <Spin size="small" />
          <span>{t('common.loading')}</span>
        </div>
      )
    }
    const stepError = stepsError[template.id]
    if (stepError) {
      return <ErrorState message={stepError} onRetry={() => void loadSteps(template.id)} />
    }
    const steps = [...(stepsByTemplate[template.id] ?? [])].sort((a, b) => a.step_no - b.step_no)
    if (steps.length === 0) {
      return (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('partyProfile.guideStepsEmpty')} />
      )
    }
    const approvers = approversByTemplate[template.id] ?? []
    const approverError = approversError[template.id]
    return (
      <>
        <Steps
          orientation="vertical"
          size="small"
          items={steps.map((step) => {
            const role = step.position
              ? positionLabel(step.position)
              : step.assignee_value ?? t('partyProfile.guideRoleUnset')
            const approver = approvers.find((item) => item.step_order === step.step_no)
            const parts = []
            if (step.description?.trim()) parts.push(<div key="desc">{step.description}</div>)
            if (step.position && step.assignee_value) {
              parts.push(
                <div key="assignee">
                  {t('partyProfile.guideAssignee', { value: step.assignee_value })}
                </div>,
              )
            }
            if (approver) {
              const approverName = approverNames.get(approver.approver_id)
              parts.push(
                <div key="approver">
                  {t('partyProfile.guideApprover', {
                    name: approverName === undefined ? t('common.loading') : approverName ?? '-',
                  })}
                </div>,
              )
            }
            return {
              // 统一所有步骤为「进行中」态（process），让每步的圆圈与文字颜色都和第一步一致，
              // 避免 antd 默认仅把第 1 步高亮为蓝色、后续步骤置灰造成颜色不统一。
              status: 'process' as const,
              title: t('partyProfile.guideStepTitle', { no: step.step_no, role }),
              content: parts.length > 0 ? <>{parts}</> : undefined,
            }
          })}
        />
        {approverError ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 8 }}
            title={t('partyProfile.guideApproverError', { reason: approverError })}
            action={
              <Button size="small" type="link" onClick={() => void loadSteps(template.id)}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : null}
      </>
    )
  }

  if (loading) {
    return (
      <div className="party-placeholder">
        <Spin />
      </div>
    )
  }

  if (error) {
    return <ErrorState message={error} onRetry={reloadTemplates} />
  }

  if (templates.length === 0) {
    return (
      <div className="party-placeholder">
        <Empty description={t('partyProfile.guideEmpty')} />
      </div>
    )
  }

  return (
    <div className="party-guide">
      <Collapse
        items={templates.map((template) => ({
          key: String(template.id),
          label: (
            <span className="party-guide-title">
              <span>{template.name}</span>
              <Tag>
                {t('approvalTemplate.fieldOrganization')}：<OrganizationName id={template.organization_id} />
              </Tag>
            </span>
          ),
          children: (
            <div className="party-guide-body">
              {/* 加分细则：优先使用模板详情接口返回的 description（列表可能未返回该字段） */}
              {(() => {
                const rules =
                  template.id in rulesByTemplate
                    ? rulesByTemplate[template.id]
                    : template.description
                return (
                  <div className="party-guide-rules">
                    <div className="party-guide-rules-title">
                      {t('partyProfile.guideRulesTitle')}
                    </div>
                    <p className="party-guide-rules-text">
                      {rules?.trim() ? rules : t('partyProfile.guideRulesNone')}
                    </p>
                  </div>
                )
              })()}
              {renderSteps(template)}
            </div>
          ),
        }))}
        onChange={handleExpand}
      />
    </div>
  )
}
