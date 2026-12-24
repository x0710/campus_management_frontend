/** 管理员端 - 用户管理：搜索、分页、增删改与详情查看；批量导入复用「批量添加新成员」页（Excel 校验导入）。 */

import DataTransfer from '../../components/transfer/DataTransfer'
import { allPages } from '../../utils/transfer/exportRows'
import CreatedDateFilter from '../../components/CreatedDateFilter'
import type { CreatedDateQuery } from '../../api/types/common'
import { getPortalPath } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'

import { useAccountSwitch } from '../../composables/useAccountSwitch'
import { isEntryActionTarget } from '../../utils/entryInteraction'
import { isVisibleUserRole } from '../../config/rbac'
import { isStudentPosition } from '../../config/positions'
import { useRequestSequence } from '../../composables/useRequestSequence'
import { useSharedResource } from '../../composables/useSharedResource'
import { myRolesResource } from '../../store/referenceData'
import {
  MoreOutlined,
  MinusCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Table,
  Tag,
  TreeSelect,
  Tooltip,
  type FormListFieldData,
  type FormListOperation,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { excludePartyOrgTree } from '../../utils/orgTree'
import {
  createUsers,
  deleteUser,
  queryUsers,
  resetUserPassword,
} from '../../api/users'
import type {
  Gender,
  UserInfo,
  UserStatus,
} from '../../api/types/users'
import { queryUserRoles } from '../../api/rbac'
import type { RoleInfo } from '../../api/types/rbac'
import { listAllOrganizations } from '../../api/organizations'
import type { OrganizationInfo } from '../../api/types/organizations'
import UsablePositionSelect from '../../components/UsablePositionSelect'
import { getCurrentUser } from '../../api/auth'
import { useAuthStore } from '../../store/auth'
import { useUiStateStore } from '../../store/uiState'
import { extractErrorReason } from '../../api/common'
import ErrorState from '../../components/ErrorState'
import RecentAccountSwitcher from '../../components/RecentAccountSwitcher'
import PersonSearchBox from '../../components/PersonSearchBox'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePositionLabel } from '../../composables/usePositionLabel'
import { usePositionNames } from '../../composables/usePositionNames'
import { useUserOrganizations } from '../../composables/useUserOrganizations'
import { useT } from '../../i18n'
import { formatPaginationTotal } from '../../utils/pagination'
import { isUidTerm } from '../../utils/personSearch'
import { DEFAULT_TABLE_PAGE_SIZE } from '../../config/table'
import { BULK_ADD_MEMBERS_ROUTE } from '../../config/bulkMembers'

interface CreateFormValues {
  /** 用户 ID（学号/工号），后端不再自动生成 */
  uid: number
  username: string
  password?: string
  name?: string
  gender?: Gender
  posts: { org_id: number; position: string; workplace?: string }[]
}

/** 草稿留在搜索组件内，避免每次按键重渲染整张用户表格。 */
function UserListSearch({ onSearch, initialValue }: { onSearch: (value: string) => void; initialValue: string }) {
  const t = useT()
  const [value, setValue] = useState(initialValue)

  return (
    <PersonSearchBox
      className="admin-search"
      value={value}
      onChange={(next) => {
        setValue(next)
        if (next === '') onSearch('')
      }}
      onSearch={onSearch}
      placeholder={t('adminUsers.searchPlaceholder')}
    />
  )
}

/**
 * 管理端：用户与账户（列表/新建/详细（详情页内编辑）/重置密码/删除）
 * @returns 类型：Element
 */
export default function UsersAdminView() {
  const t = useT()
  const { message, modal } = AntdApp.useApp()
  const navigate = useNavigate()
  const { portalKey } = usePortalParams<{ portalKey: string }>()

  const listKey = `${portalKey}:admin_m1`
  const [savedList] = useState(() => useUiStateStore.getState().userLists[listKey])
  const [viewToken] = useState(() => useAuthStore.getState().token)

  const [rows, setRows] = useState<UserInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(savedList?.page ?? 1)
  const [createdDates, setCreatedDates] = useState<CreatedDateQuery>(savedList?.createdDates ?? {})
  const [total, setTotal] = useState(0)
  const [keyword, setKeyword] = useState(savedList?.keyword ?? '')
  // 学号精确筛选（对应后端 ids 查询参数）
  const [uidFilter, setUidFilter] = useState(savedList?.uidFilter ?? '')
  const [status, setStatus] = useState<UserStatus | 'all'>(savedList?.status ?? 'all')
  useEffect(() => {
    if (useAuthStore.getState().token !== viewToken) return
    useUiStateStore.getState().setUserListState(listKey, { page, keyword, uidFilter, status, createdDates })
  }, [listKey, page, keyword, uidFilter, status, viewToken, createdDates])

  // 列表重载令牌：seq 变化触发重新加载，force=true 时绕过会话缓存（手动刷新）
  const [reload, setReload] = useState<{ seq: number; force: boolean }>({
    seq: 0,
    force: false,
  })

  const [rolesError, setRolesError] = useState<string | null>(null)
  const requests = useRequestSequence()
  const [roleMap, setRoleMap] = useState<Map<number, RoleInfo[]>>(new Map())
  // 组织 / 职位选项：仅用于新建用户弹窗（编辑入口已移到成员详情页，见 MemberDetailPage）
  const [organizations, setOrganizations] = useState<OrganizationInfo[]>([])
  // 组织 ID → 组织信息：用户任职列直接用这份全量组织数据展示名称与编码，
  // 不再按 org_id 逐个请求 GET /organizations/{id}（组织量多时会产生大量零散请求）。
  const organizationById = useMemo(
    () => new Map(organizations.map((org) => [org.id, org])),
    [organizations],
  )
  const [myUid, setMyUid] = useState<number | null>(null)
  const { data: myRoles } = useSharedResource(myRolesResource)
  const isSuperAdmin = myRoles.some((role) => role.code === 'super_admin')
  const { switchAccount, switchingUid } = useAccountSwitch()

  // 当前页用户的组织任职（走会话缓存，与组织架构页共用）
  const pageUids = useMemo(() => rows.map((u) => u.uid), [rows])
  const userOrgs = useUserOrganizations(pageUids)
  // 职位编码 → 职位名称（任职接口只返回编码，展示时映射为名称，管理员附带编号）
  const positionLabel = usePositionLabel()
  // 新建用户时按所选职位切换「工作地点 / 宿舍」文案
  const positionNameMap = usePositionNames()

  // 双击行进入成员详情页（与组织架构共用同一页面，?from=admin_m1 让侧栏保持高亮本模块）
  const openDetail = useCallback(
    (uid: number) => {
      navigate(`${getPortalPath(portalKey)}/organization-members/${uid}?from=admin_m1`)
    },
    [navigate, portalKey],
  )

  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createForm] = Form.useForm<CreateFormValues>()

  const [resetResult, setResetResult] = useState<string | null>(null)
  // 重置密码弹窗：可指定新密码（留空则由后端生成随机密码）
  const [resetUid, setResetUid] = useState<number | null>(null)
  const [resetRunning, setResetRunning] = useState(false)
  const [resetPwdForm] = Form.useForm<{ password?: string }>()
  const [actingUid, setActingUid] = useState<number | null>(null)

  const reportError = useErrorFeedback()

  // 当前用户与组织独立加载，组织分页不能延迟本人操作保护。
  useEffect(() => {
    let cancelled = false
    void getCurrentUser().then((me) => {
      if (!cancelled) setMyUid(me.uid)
    }).catch(() => {})
    void listAllOrganizations().then((orgList) => {
      if (!cancelled) setOrganizations(orgList)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const filters = useMemo(() => ({
    ...createdDates, keyword: keyword.trim() || undefined, ids: uidFilter || undefined,
    ...(status === 'all' ? {} : { status }),
  }), [createdDates, keyword, uidFilter, status])
  const load = useCallback(async () => {
    const isCurrent = requests.begin()
    setLoading(true)
    setError(null)
    setRolesError(null)
    setRoleMap(new Map())
    try {
      const res = await queryUsers(
        {
          page,
          page_size: DEFAULT_TABLE_PAGE_SIZE,
          ...filters,
        },
        reload.force,
      )
      if (!isCurrent()) return
      setRows(res.data)
      setTotal(res.total)
      // 列表已可用；角色在后台补齐，不延长整张表的加载状态。
      setLoading(false)

      // 按当前页查询；查询他人需 admin，不能通过调整本人位置绕过权限检查。
      const uids = res.data.map((u) => u.uid)
      if (uids.length) {
        try {
          const userRoles = await queryUserRoles(uids, reload.force)
          if (!isCurrent()) return
          const map = new Map<number, RoleInfo[]>(uids.map((uid) => [uid, []]))
          for (const role of userRoles) {
            const arr = map.get(role.uid)
            if (arr) arr.push(role)
            else map.set(role.uid, [role])
          }
          setRoleMap(map)
        } catch (err) {
          if (isCurrent() && !(axios.isAxiosError(err) && err.response?.status === 401)) {
            const reason = extractErrorReason(err, t)
            setRolesError(axios.isAxiosError(err) && err.response?.status === 403
              ? `${reason} ${t('adminUsers.rolesPermissionHint')}` : reason)
          }
        }
      }
    } catch (err) {
      if (isCurrent() && !(axios.isAxiosError(err) && err.response?.status === 401)) {
        setError(extractErrorReason(err, t))
      }
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }, [page, filters, reload.force, t, requests])

  useEffect(() => {
    void load()
    return () => requests.invalidate()
  }, [load, reload.seq, requests])

  /**
   * 人员搜索：提交后按输入内容筛选列表。
   * - 纯数字 → 视为学号，用 ids 精确筛选（当前列表字段为 keyword/ids 二选一，此处清空 keyword）；
   * - 其他 → 视为姓名，用 keyword 模糊筛选（清空 ids）；
   * - 空串 → 同时清空两者，恢复完整列表。
   * 判定为学号的规则与组织架构页共用（见 utils/personSearch）。
   * @param raw 搜索框输入值（必填，可含首尾空白）
   */
  const onSearchPerson = (raw: string) => {
    const term = raw.trim()
    if (!term) {
      setKeyword('')
      setUidFilter('')
    } else if (isUidTerm(term)) {
      setUidFilter(term)
      setKeyword('')
    } else {
      setKeyword(term)
      setUidFilter('')
    }
    setPage(1)
  }

  const orgOptions = useMemo(
    () =>
      excludePartyOrgTree(organizations).map((o) => ({
        value: o.id,
        title: `${o.name}（${o.code}）`,
      })),
    [organizations],
  )

  const openCreate = () => {
    // 后端创建用户时必须至少写入一条组织任职（空 org/pos/workplaces 会触发其 SQL 构造缺陷）
    createForm.setFieldsValue({ posts: [{}] })
    setCreateOpen(true)
  }

  const submitCreate = async () => {
    const values = await createForm.validateFields()
    if (!values.posts || values.posts.length === 0) {
      message.warning(t('adminUsers.postRequired'))
      return
    }
    setCreating(true)
    try {
      const count = await createUsers([
        {
          uid: values.uid,
          username: values.username.trim(),
          password: values.password?.trim() || undefined,
          name: values.name?.trim() || undefined,
          gender: values.gender,
          org: values.posts.map((p) => p.org_id),
          pos: values.posts.map((p) => p.position),
          workplaces: values.posts.map((p) => p.workplace?.trim() || ''),
        },
      ])
      setCreateOpen(false)
      createForm.resetFields()
      setPage(1)
      setReload((r) => ({ seq: r.seq + 1, force: false }))
      // 后端响应仅为创建条数；未显式设置的密码由后端生成但不返回明文，
      // 需在列表中使用“重置密码”获取。
      modal.info({
        title: t('adminUsers.createSuccess'),
        content: `${t('adminUsers.createdCount', { count })} ${t('adminUsers.createDoneHint2')}`,
      })
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return
      reportError(err)
    } finally {
      setCreating(false)
    }
  }

  /** 打开重置密码弹窗（可指定新密码，留空则由后端生成随机密码） */
  const openResetPassword = useCallback(
    (uid: number) => {
      resetPwdForm.resetFields()
      setResetUid(uid)
    },
    [resetPwdForm],
  )

  /** 提交重置密码：填了新密码则重置为指定值，否则由后端生成随机密码 */
  const doResetPassword = async () => {
    if (resetUid === null) return
    const raw = resetPwdForm.getFieldValue('password')
    const newPassword = typeof raw === 'string' ? raw.trim() : ''
    setResetRunning(true)
    try {
      const res = await resetUserPassword(resetUid, newPassword || undefined)
      setResetResult(res.new_password)
      setResetUid(null)
      resetPwdForm.resetFields()
    } catch (err) {
      reportError(err)
    } finally {
      setResetRunning(false)
    }
  }

  const doDelete = useCallback(async (uid: number) => {
    setActingUid(uid)
    try {
      await deleteUser(uid)
      message.success(t('adminUsers.deleteSuccess'))
      setReload((r) => ({ seq: r.seq + 1, force: false }))
    } catch (err) {
      reportError(err)
    } finally {
      setActingUid(null)
    }
  }, [message, reportError, t])

  const columns = useMemo<ColumnsType<UserInfo>>(
    () => [
      {
        title: 'UID',
        dataIndex: 'uid',
        key: 'uid',
        // 10 位 UID 需要约 110px 才能整行显示（代码要求 37）
        width: 110,
        ellipsis: true,
      },
      {
        title: t('adminUsers.fieldName'),
        dataIndex: 'name',
        key: 'name',
        width: 160,
        render: (name: string | null, record) => name || `UID ${record.uid}`,
      },
      {
        title: t('adminUsers.fieldRoles'),
        key: 'roles',
        render: (_, record) => {
          if (rolesError) return <span className="cell-sub">{t('common.loadFailed')}</span>
          if (!roleMap.has(record.uid)) return <span className="cell-sub">{t('common.loading')}</span>
          const list = roleMap.get(record.uid)?.filter(isVisibleUserRole)
          if (!list || list.length === 0) return <span className="cell-sub">—</span>
          return list.map((r) => (
            <Tag key={r.id} color="purple">
              {r.name}
            </Tag>
          ))
        },
      },
      {
        // 用户的组织任职：组织名/身份（职位名称，如「中共党员（ZGDY）」），数据来自 GET /organization-members?uids=
        title: t('adminUsers.colOrgPos'),
        key: 'org_pos',
        width: 260,
        render: (_, record) => {
          if (!userOrgs.has(record.uid)) {
            return <span className="cell-sub">{t('common.loading')}</span>
          }
          const list = userOrgs.get(record.uid) ?? []
          if (list.length === 0) return <span className="cell-sub">—</span>
          return (
            <span className="org-member-tags">
              {list.map((o) => {
                // 组织名称 / 编码优先取全量组织列表，缺失时回退任职记录自带的组织名称；
                // 全程不做单组织查询，避免按行逐个请求 GET /organizations/{id}
                const org = organizationById.get(o.organization_id)
                const orgName = org?.name ?? o.organization_name
                const orgCode = org?.code
                return (
                  <Tag
                    key={`${o.organization_id}-${o.position}`}
                    title={`${orgName}${orgCode ? `（${orgCode}）` : ''} / ${positionLabel(o.position)}${o.workplace ? ' / ' + o.workplace : ''}`}
                  >
                    {orgName}
                    {orgCode ? `（${orgCode}）` : ''}/{positionLabel(o.position)}
                  </Tag>
                )
              })}
            </span>
          )
        },
      },
      {
        title: t('approval.colAction'),
        key: 'action',
        width: isSuperAdmin ? 230 : 130,
        render: (_, record) => (
          <div className="approval-actions">
            {/* 「详细」进入成员详情页：资料 / 系统角色 / 组织任职的编辑入口都在详情页内（与组织架构一致） */}
            <Button type="link" size="small" onClick={() => openDetail(record.uid)}>
              {t('memberDetail.detail')}
            </Button>
            {isSuperAdmin && myUid !== null && myUid !== record.uid && (
              <Popconfirm
                title={t('adminUsers.switchConfirm', { name: record.name || String(record.uid) })}
                okText={t('adminUsers.switchAccount')}
                cancelText={t('approval.cancel')}
                onConfirm={() => switchAccount(record.uid, record.name)}
                okButtonProps={{ loading: switchingUid === record.uid }}
              >
                <Button type="link" size="small" disabled={switchingUid !== null} loading={switchingUid === record.uid}>
                  {t('adminUsers.switchAccount')}
                </Button>
              </Popconfirm>
            )}
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'reset-password', label: t('adminUsers.resetPassword') },
                  ...(myUid !== null && myUid !== record.uid
                    ? [{ key: 'delete', label: t('adminOrg.delete'), danger: true }]
                    : []),
                ],
                onClick: ({ key }) => {
                  if (key === 'reset-password') {
                    openResetPassword(record.uid)
                    return
                  }
                  if (key !== 'delete') return
                  modal.confirm({
                    title: t('adminUsers.deleteConfirm'),
                    content: `${record.name || record.uid} (${record.uid})`,
                    okText: t('adminOrg.delete'),
                    cancelText: t('approval.cancel'),
                    okButtonProps: { danger: true },
                    onOk: () => doDelete(record.uid),
                  })
                },
              }}
            >
              <Tooltip title={t('adminUsers.moreActions')}>
                <Button type="text" size="small" icon={<MoreOutlined />} loading={actingUid === record.uid} aria-label={t('adminUsers.moreActions')} />
              </Tooltip>
            </Dropdown>
          </div>
        ),
      },
    ],
    [
      t,
      roleMap,
      rolesError,
      userOrgs,
      organizationById,
      positionLabel,
      actingUid,
      modal,
      myUid,
      openResetPassword,
      openDetail,
      isSuperAdmin,
      switchingUid,
      switchAccount,
      doDelete,
    ],
  )

  return (
    <div className="data-page-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('adminUsers.title')}</h3>
          <div className="approval-toolbar" style={{ flexWrap: 'wrap' }}>
            <CreatedDateFilter value={createdDates} onChange={(next) => { setPage(1); setCreatedDates(next) }} />
            <DataTransfer name={['用户', 'Users']} rows={allPages(p => queryUsers({ ...p, ...filters }, true))}
              fields={{ uid: '用户 ID', name: '姓名', created_at: '创建时间' }} />
            <UserListSearch onSearch={onSearchPerson} initialValue={uidFilter || keyword} />
            <Select
              value={status}
              style={{ width: 120 }}
              options={[
                { value: 'all', label: t('publish.filterAll') },
                { value: 'enabled', label: t('adminUsers.statusActive') },
                { value: 'disabled', label: t('adminUsers.statusDisabled') },
              ]}
              onChange={(v: UserStatus | 'all') => {
                setPage(1)
                setStatus(v)
              }}
            />
            <Button
              icon={<ReloadOutlined />}
              onClick={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
            >
              {t('common.refresh')}
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {t('adminUsers.newUser')}
            </Button>
            <Button
              icon={<TeamOutlined />}
              onClick={() => navigate(`${getPortalPath(portalKey)}/${BULK_ADD_MEMBERS_ROUTE}?from=admin_m1`)}
            >
              {t('orgTree.bulkAddMembers')}
            </Button>
          </div>
        </header>
        {isSuperAdmin && <RecentAccountSwitcher />}
        <div className="panel-card-body">
          {rolesError && !error && (
            <Alert
              type="warning"
              showIcon
              title={t('adminUsers.rolesLoadFailed')}
              description={rolesError}
              style={{ marginBottom: 12 }}
            />
          )}
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setReload((r) => ({ seq: r.seq + 1, force: true }))}
            />
          ) : (
            <Table<UserInfo>
              rowKey="uid"
              loading={loading}
              columns={columns}
              dataSource={rows}
              locale={{ emptyText: t('common.noData') }}
              // 双击行任意位置进入成员详情页（按钮区域不触发，避免与详细/重置/删除冲突）
              onRow={(record: UserInfo) => ({
                onDoubleClick: (e: React.MouseEvent) => {
                  if (isEntryActionTarget(e.target)) return
                  if ((e.target as HTMLElement).closest('button')) return
                  openDetail(record.uid)
                },
                title: t('memberDetail.rowClickHint'),
                style: { cursor: 'pointer' },
              })}
              pagination={{
                current: page,
                pageSize: DEFAULT_TABLE_PAGE_SIZE,
                total,
                showSizeChanger: false,
                showQuickJumper: true,
                showTotal: (n: number) => formatPaginationTotal(t, n, DEFAULT_TABLE_PAGE_SIZE),
                onChange: (p: number) => setPage(p),
              }}
            />
          )}
        </div>
      </section>

      <Modal
        open={createOpen}
        title={t('adminUsers.newUser')}
        width={640}
        okText={t('adminUsers.create')}
        cancelText={t('approval.cancel')}
        confirmLoading={creating}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void submitCreate()}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" initialValues={{ posts: [] }}>
          <div className="leave-form-grid">
            <Form.Item
              name="uid"
              label={t('adminUsers.fieldUid')}
              extra={t('adminUsers.uidHint')}
              rules={[
                { required: true, message: t('adminUsers.uidRequired') },
                {
                  validator: (_, value: number | null) =>
                    value === null || value === undefined || (Number.isInteger(value) && value > 0)
                      ? Promise.resolve()
                      : Promise.reject(new Error(t('adminUsers.uidInvalid'))),
                },
              ]}
            >
              <InputNumber min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="username"
              label={t('adminUsers.fieldUsername')}
              rules={[{ required: true, message: t('adminUsers.usernameRequired') }]}
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item name="password" label={t('adminUsers.fieldPassword')}>
              <Input.Password maxLength={64} placeholder={t('adminUsers.passwordHint')} />
            </Form.Item>
            <Form.Item name="name" label={t('adminUsers.fieldName')}>
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item name="gender" label={t('adminUsers.fieldGender')}>
              <Select
                allowClear
                options={[
                  { value: 'male', label: t('adminUsers.genderMale') },
                  { value: 'female', label: t('adminUsers.genderFemale') },
                ]}
              />
            </Form.Item>
          </div>

          <div className="user-edit-label">{t('adminUsers.postsTitle')}</div>
          <Alert
            type="warning"
            showIcon
            title={t('adminUsers.postRequired')}
            style={{ marginBottom: 12 }}
          />
          <Form.List name="posts">
            {(
              fields: FormListFieldData[],
              { add, remove }: FormListOperation,
            ) => (
              <div className="user-posts-list">
                {fields.map((field: FormListFieldData) => (
                  <div key={field.key} className="user-post-row">
                    <Form.Item
                      name={[field.name, 'org_id']}
                      rules={[{ required: true, message: t('adminUsers.selectOrg') }]}
                    >
                      <TreeSelect
                        onChange={() => createForm.setFieldValue(['posts', field.name, 'position'], undefined)}
                        treeData={orgOptions}
                        placeholder={t('adminUsers.selectOrg')}
                        allowClear
                        showSearch
                        treeNodeFilterProp="title"
                      />
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate>
                      {({ getFieldValue }) => (
                        <Form.Item name={[field.name, 'position']} rules={[{ required: true, message: t('adminOrg.positionPlaceholder') }]}>
                          <UsablePositionSelect organizationId={getFieldValue(['posts', field.name, 'org_id'])} placeholder={t('adminOrg.positionPlaceholder')} allowClear />
                        </Form.Item>
                      )}
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate>
                      {({ getFieldValue }) => (
                        <Form.Item name={[field.name, 'workplace']}>
                          <Input
                            placeholder={
                              isStudentPosition(
                                positionNameMap.get(
                                  getFieldValue(['posts', field.name, 'position']),
                                ),
                              )
                                ? t('adminOrg.dormitoryPlaceholder')
                                : t('adminOrg.colWorkplace')
                            }
                          />
                        </Form.Item>
                      )}
                    </Form.Item>
                    <Button
                      type="text"
                      danger
                      icon={<MinusCircleOutlined />}
                      onClick={() => remove(field.name)}
                    />
                  </div>
                ))}
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add()}>
                  {t('adminUsers.addPost')}
                </Button>
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>

      <Modal
        open={resetUid !== null}
        title={resetUid !== null ? `${t('adminUsers.resetPassword')} #${resetUid}` : ''}
        width={420}
        okText={t('adminUsers.resetPassword')}
        cancelText={t('approval.cancel')}
        confirmLoading={resetRunning}
        onCancel={() => setResetUid(null)}
        onOk={() => void doResetPassword()}
        destroyOnHidden
      >
        <Form form={resetPwdForm} layout="vertical">
          <Form.Item
            name="password"
            label={t('adminUsers.newPassword')}
            extra={t('adminUsers.passwordHint')}
          >
            <Input.Password maxLength={64} placeholder={t('adminUsers.passwordHint')} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={resetResult !== null}
        title={t('adminUsers.resetDoneTitle')}
        footer={null}
        onCancel={() => setResetResult(null)}
      >
        <Alert
          type="warning"
          showIcon
          title={t('adminUsers.resetDoneHint')}
          style={{ marginBottom: 12 }}
        />
        <Input.TextArea
          readOnly
          rows={2}
          value={resetResult ? `${t('adminUsers.newPassword')}: ${resetResult}` : ''}
        />
      </Modal>
    </div>
  )
}
