/**
 * 老师端：工作台（当前班级概况 + 班级切换 + 待办审批）。
 *
 * 数据来源（均走真实接口，查询经会话缓存）：
 *   GET /api/credentials/me                     当前登录用户（uid）
 *   GET /api/organization-members?uids={uid}    本人全部任职组织（同时管理多个班级时用于切换）
 *   POST /api/organizations/member-counts       所选组织人数（recursive=false，只统计本组织）
 *   GET /api/approvals                          本人待办审批步骤（后端缺省按 approver_id=自己过滤）
 *
 * 交互：
 *   - 顶部下拉切换班级（组织），切换后人数与「当前班级」信息随之更新；
 *   - 下方待办事项列出等待中 / 待审批的审批步骤（默认只展示最近若干条），
 *     点击「去处理」跳到老师端「请假审批」模块处理。
 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { approvalFields } from '../../utils/transfer/reports'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import { ReloadOutlined } from '@ant-design/icons'
import { Alert, Button, Col, Row, Select, Statistic, Tag } from 'antd'
import ResponsiveTable, { type ListColumn } from '../../components/ResponsiveTable'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { queryApprovals } from '../../api/approvals'
import type { ApprovalInstanceStep, ApprovalStepStatus } from '../../api/types/approvals'
import { getCurrentUser } from '../../api/auth'
import { extractErrorReason } from '../../api/common'
import {
  listUserOrganizations,
  queryOrganizationMemberCounts,
} from '../../api/organizations'
import ErrorState from '../../components/ErrorState'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateTime } from '../../utils/datetime'
import { LEAVE_STATUS_COLOR } from '../../config/leave'

/** 待办审批一次拉取的条数（后端单页上限 100，用于统计待办总数） */
const WORKBENCH_TODO_FETCH_SIZE = 100

/** 待办表格最多展示的条数（其余到「请假审批」模块中处理） */
const WORKBENCH_TODO_DISPLAY_LIMIT = 5

/** 老师本人任职的组织（用于班级切换） */
interface TeacherClass {
  id: number
  name: string
}

/** 审批步骤是否仍待处理（等待中 / 待审批） */
function isActionable(status: ApprovalStepStatus): boolean {
  return status === 'waiting' || status === 'pending'
}

/** TeacherWorkbenchView 组件。
 * @returns 类型：Element
 */
export default function TeacherWorkbenchView() {
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { portalKey } = usePortalParams<{ portalKey?: string }>()
  const reportError = useErrorFeedback()

  /** 本人管理的全部班级（组织） */
  const [classes, setClasses] = useState<TeacherClass[]>([])
  const [classesLoading, setClassesLoading] = useState(true)
  const [classesError, setClassesError] = useState<string | null>(null)
  /** 当前选中的班级 ID（默认取第一个任职组织） */
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  /** 当前班级人数；null 表示尚未取到 */
  const [memberCount, setMemberCount] = useState<number | null>(null)
  const [countLoading, setCountLoading] = useState(false)
  /** 待办审批（仅等待中 / 待审批） */
  const [todos, setTodos] = useState<ApprovalInstanceStep[]>([])
  const [todosLoading, setTodosLoading] = useState(true)
  const [todosError, setTodosError] = useState<string | null>(null)
  /** 刷新令牌：手动刷新时重新拉取班级、人数与待办 */
  const [reloadSeq, setReloadSeq] = useState(0)

  const selectedClass = useMemo(
    () => classes.find((item) => item.id === selectedClassId) ?? null,
    [classes, selectedClassId],
  )

  /** 加载本人管理的班级列表，默认选中第一个 */
  const loadClasses = useCallback(async () => {
    try {
      const me = await getCurrentUser()
      const list = await listUserOrganizations(me.uid)
      const next = list.map((item) => ({
        id: item.organization_id,
        name: item.organization_name,
      }))
      setClasses(next)
      // 班级列表就绪后人数需要重新统计，先进入加载态避免先闪出 0
      setCountLoading(true)
      setSelectedClassId((current) => {
        if (current !== null && next.some((item) => item.id === current)) return current
        return next[0]?.id ?? null
      })
    } catch (err) {
      // 401 由 http 拦截器统一处理登录态，此处不重复提示
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
        setClassesError(extractErrorReason(err, t))
      }
    } finally {
      setClassesLoading(false)
    }
  }, [t])

  /** 加载待办审批：接口缺省返回「我的待办」，再按等待中 / 待审批过滤 */
  const loadTodos = useCallback(async () => {
    try {
      const steps = await queryApprovals({ page: 1, page_size: WORKBENCH_TODO_FETCH_SIZE })
      setTodos(steps.filter((step) => isActionable(step.status)))
    } catch (err) {
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) {
        setTodosError(extractErrorReason(err, t))
      }
    } finally {
      setTodosLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadClasses()
    void loadTodos()
  }, [loadClasses, loadTodos, reloadSeq])

  /** 选中班级变化时统计该班级人数（recursive=false：只统计本组织） */
  useEffect(() => {
    if (selectedClassId === null) return
    let cancelled = false
    queryOrganizationMemberCounts([{ org_id: selectedClassId, recursive: false }])
      .then((items) => {
        if (!cancelled) setMemberCount(items[0]?.member_count ?? 0)
      })
      .catch((err) => {
        if (cancelled) return
        setMemberCount(null)
        if (!(axios.isAxiosError(err) && err.response?.status === 401)) reportError(err)
      })
      .finally(() => {
        if (!cancelled) setCountLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedClassId, reloadSeq, reportError])

  /** 手动刷新：恢复加载态并重新拉取（事件回调内可安全重置状态） */
  const refresh = useCallback(() => {
    setClassesLoading(true)
    setClassesError(null)
    setTodosLoading(true)
    setTodosError(null)
    setCountLoading(true)
    setReloadSeq((seq) => seq + 1)
  }, [])

  /** 切换班级：人数重新统计前先置空，避免短暂展示上一个班级的人数 */
  const changeClass = useCallback((nextId: number) => {
    setSelectedClassId(nextId)
    setMemberCount(null)
    setCountLoading(true)
  }, [])

  /** 待办表格：只展示最近若干条，其余到「请假审批」模块处理 */
  const visibleTodos = useMemo(
    () => todos.slice(0, WORKBENCH_TODO_DISPLAY_LIMIT),
    [todos],
  )

  const approvePath = `${getPortalPath(portalKey)}/teacher_m2`

  const columns = useMemo<ListColumn<ApprovalInstanceStep>[]>(
    () => [
      {
        title: t('approval.colInstanceId'),
        dataIndex: 'instance_id',
        key: 'instance_id',
        width: 150,
      },
      {
        title: t('approval.colStepOrder'),
        dataIndex: 'step_order',
        key: 'step_order',
        width: 96,
        render: (n: number) => t('approval.stepOrderValue', { n: String(n) }),
      },
      {
        title: t('approval.colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 100,
        render: (status: ApprovalStepStatus) => (
          <Tag color={LEAVE_STATUS_COLOR[status]}>{t(`approval.status_${status}`)}</Tag>
        ),
      },
      {
        title: t('approval.colStartedAt'),
        dataIndex: 'started_at',
        key: 'started_at',
        width: 170,
        render: (value: string) => formatDateTime(value, locale),
      },
      {
        title: t('teacherWorkbench.todoAction'),
        key: 'action',
        fixed: 'right',
        width: 110,
        render: () => (
          <Link to={approvePath}>{t('teacherWorkbench.todoHandle')}</Link>
        ),
      },
    ],
    [t, locale, approvePath],
  )

  return (
    <div className="data-page-view">
      {/* 当前班级：支持在多个班级之间切换，切换后人数随之更新 */}
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('teacherWorkbench.classTitle')}</h3>
          <div className="approval-toolbar">
            <Select
              showSearch
              optionFilterProp="label"
              loading={classesLoading}
              value={selectedClassId ?? undefined}
              placeholder={t('teacherWorkbench.classPlaceholder')}
              style={{ width: 220 }}
              options={classes.map((item) => ({ value: item.id, label: item.name }))}
              onChange={changeClass}
            />
            <Button icon={<ReloadOutlined />} loading={classesLoading} onClick={refresh}>
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {classesError ? (
            <ErrorState message={classesError} onRetry={refresh} />
          ) : !classesLoading && classes.length === 0 ? (
            <Alert type="info" showIcon title={t('teacherWorkbench.noClass')} />
          ) : (
            <Row gutter={16}>
              <Col xs={24} sm={12} md={8}>
                <Statistic
                  title={t('teacherWorkbench.currentClass')}
                  value={selectedClass?.name ?? '—'}
                />
              </Col>
              <Col xs={24} sm={12} md={8}>
                <Statistic
                  title={t('teacherWorkbench.classCount')}
                  value={countLoading ? '—' : String(memberCount ?? 0)}
                  suffix={t('teacherWorkbench.peopleUnit')}
                  loading={countLoading}
                />
              </Col>
            </Row>
          )}
        </div>
      </section>

      {/* 待办事项：待处理的审批（等待中 / 待审批），点击去请假审批页处理 */}
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('teacherWorkbench.todoTitle')}</h3>
          <DataTransfer name={['待办事项', 'Pending approvals']} fields={approvalFields} rows={todos} disabled={todosLoading || !!todosError} />
          <span className="cell-sub">
            {t('teacherWorkbench.todoCount', { count: todos.length })}
          </span>
        </header>
        <div className="panel-card-body">
          {todosError ? (
            <ErrorState message={todosError} onRetry={refresh} />
          ) : (
            <ResponsiveTable<ApprovalInstanceStep>
              rowKey="id"
              size="small"
              loading={todosLoading}
              columns={columns}
              dataSource={visibleTodos}
              locale={{ emptyText: t('teacherWorkbench.todoEmpty') }}
              pagination={false}
            />
          )}
        </div>
      </section>
    </div>
  )
}
