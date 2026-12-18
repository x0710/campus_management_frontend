/** 管理员端 - 用户编辑面板：基础信息、组织任职与角色维护。 */

import { isVisibleUserRole } from '../../config/rbac'
import { isStudentPosition } from '../../config/positions'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Divider,
  Empty,
  Form,
  Input,
  Popconfirm,
  Select,
  Table,
  Tag,
  Tooltip,
  TreeSelect,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react'
import {
  addOrgMember,
  listUserOrganizations,
  removeOrgMember,
} from '../../api/organizations'
import type {
  OrganizationInfo,
  UserOrganization,
} from '../../api/types/organizations'
import UsablePositionSelect from '../../components/UsablePositionSelect'
import OrganizationName from '../../components/OrganizationName'
import { assignUserRoles, queryUserRoleRelations } from '../../api/rbac'
import { getUser, updateUser } from '../../api/users'
import { excludePartyOrgTree } from '../../utils/orgTree'
import type { UserDetail, Gender } from '../../api/types/users'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { usePositionLabel } from '../../composables/usePositionLabel'
import { usePositionNames } from '../../composables/usePositionNames'
import { useT } from '../../i18n'
import { normalizeGender } from '../../utils/gender'

interface ProfileFormValues {
  name?: string
  email?: string
  phone?: string
  birthday?: Dayjs | null
  gender?: Gender
}

/** 编辑区块：资料（姓名/性别等）、系统角色、组织任职 */
export type EditSection = 'profile' | 'roles' | 'organizations'

interface Props {
  uid: number
  roles: { id: number; code: string; name: string }[]
  organizations: OrganizationInfo[]
  onChanged: () => void
  /**
   * 只展示指定区块（成员详情页把「资料 / 系统角色 / 组织任职」拆成三个独立编辑入口，
   * 避免一个弹窗同时编辑多个部分）；不传则三个区块全部展示（兼容整页编辑场景）。
   */
  section?: EditSection
}

/**
 * 编辑用户：资料修改（PATCH /users/{id}）、角色分配（POST /rbac/users/{uid}）、组织任职管理
 * @param { uid, roles, organizations, onChanged, section, } 类型：Props；默认值：无；是否必填：必填
 * @returns 类型：Element
 */
export default function UserEditPanel({
  uid,
  roles,
  organizations,
  onChanged,
  section,
}: Props) {
  const t = useT()
  const { message } = AntdApp.useApp()
  const [form] = Form.useForm<ProfileFormValues>()

  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)

  const hiddenRoleIds = new Set(roles.filter((role) => !isVisibleUserRole(role)).map((role) => role.id))
  const [roleIds, setRoleIds] = useState<number[]>([])
  const [savingRoles, setSavingRoles] = useState(false)
  const [initialRoleIds, setInitialRoleIds] = useState<number[]>([])

  const [orgRelations, setOrgRelations] = useState<UserOrganization[]>([])
  const [newOrgId, setNewOrgId] = useState<number | null>(null)
  const [newPosition, setNewPosition] = useState('')
  const [newWorkplace, setNewWorkplace] = useState('')
  const [orgBusy, setOrgBusy] = useState<string | null>(null)

  const reportError = useErrorFeedback()
  // 职位编码 → 职位名称（任职接口只返回编码，展示时映射为名称，管理员附带编号）
  const positionLabel = usePositionLabel()
  const positionNameMap = usePositionNames()
  // 新增任职选中学生职位时，「工作地点」改称「宿舍」
  const newPositionIsStudent = isStudentPosition(positionNameMap.get(newPosition))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [d, orgs] = await Promise.all([getUser(uid), listUserOrganizations(uid)])
      setDetail(d)
      setOrgRelations(orgs)
      form.setFieldsValue({
        name: d.name ?? '',
        email: d.email ?? '',
        phone: d.phone ?? '',
        birthday: d.birthday ? dayjs(d.birthday) : null,
        gender: normalizeGender(d.gender) ?? undefined,
      })
    } catch (err) {
      if (!(axios.isAxiosError(err) && err.response?.status === 401)) reportError(err)
    } finally {
      setLoading(false)
    }
  }, [uid, form, reportError])

  // 当前用户的角色：GET /rbac/users/{uid}/role-relations 仅返回 role_id（走会话缓存）
  const loadRoleRelations = useCallback(async () => {
    try {
      const items = await queryUserRoleRelations(uid)
      const ids = items.map((i) => i.role_id)
      setRoleIds(ids)
      setInitialRoleIds(ids)
    } catch {
      // 忽略：无权限时保留空
    }
  }, [uid])

  // 只展示的区块（不传 section 时三块都展示）
  const showProfile = section === undefined || section === 'profile'
  const showRoles = section === undefined || section === 'roles'
  const showOrgs = section === undefined || section === 'organizations'

  useEffect(() => {
    void load()
    if (showRoles) void loadRoleRelations()
  }, [load, loadRoleRelations, showRoles])

  // 组织下拉只展示名称，不拼接组织编码；校园侧不展示「学院党委」及其下级组织
  const orgOptions = useMemo(
    () => excludePartyOrgTree(organizations).map((o) => ({ value: o.id, title: o.name })),
    [organizations],
  )

  const saveProfile = async () => {
    const values = await form.validateFields()
    setSavingProfile(true)
    try {
      await updateUser(uid, {
        name: values.name?.trim() || undefined,
        email: values.email?.trim() || undefined,
        phone: values.phone?.trim() || undefined,
        birthday: values.birthday ? values.birthday.format('YYYY-MM-DD') : undefined,
        gender: values.gender,
      })
      message.success(t('adminUsers.profileSaved'))
      onChanged()
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return
      reportError(err)
    } finally {
      setSavingProfile(false)
    }
  }

  const saveRoles = async () => {
    if (roleIds.length === 0) {
      message.warning(t('adminUsers.roleRequired'))
      return
    }
    setSavingRoles(true)
    try {
      await assignUserRoles(uid, roleIds)
      setInitialRoleIds(roleIds)
      message.success(t('adminUsers.roleSaved'))
      onChanged()
    } catch (err) {
      reportError(err)
    } finally {
      setSavingRoles(false)
    }
  }

  const addRelation = async () => {
    if (newOrgId === null || !newPosition.trim()) return
    setOrgBusy('add')
    try {
      await addOrgMember(newOrgId, {
        user_id: uid,
        position: newPosition.trim(),
        workplace: newWorkplace.trim() || null,
      })
      message.success(t('adminOrg.memberAddSuccess'))
      setNewOrgId(null)
      setNewPosition('')
      setNewWorkplace('')
      const orgs = await listUserOrganizations(uid)
      setOrgRelations(orgs)
      // 通知宿主刷新（成员详情页需更新「组织任职」区块的展示）
      onChanged()
    } catch (err) {
      reportError(err)
    } finally {
      setOrgBusy(null)
    }
  }

  const removeRelation = useCallback(async (rel: UserOrganization) => {
    setOrgBusy(`rel-${rel.id}`)
    try {
      await removeOrgMember(rel.organization_id, rel.id)
      message.success(t('adminOrg.memberRemoveSuccess'))
      setOrgRelations((list) => list.filter((x) => x.id !== rel.id))
      // 通知宿主刷新（成员详情页需更新「组织任职」区块的展示）
      onChanged()
    } catch (err) {
      reportError(err)
    } finally {
      setOrgBusy(null)
    }
  }, [message, onChanged, reportError, t])

  const relationColumns = useMemo<ColumnsType<UserOrganization>>(
    () => [
      {
        title: t('adminUsers.colOrg'),
        dataIndex: 'organization_name',
        key: 'organization_name',
        width: 240,
        render: (name: string, row) => <OrganizationName id={row.organization_id} fallbackName={name} code={organizations.find((org) => org.id === row.organization_id)?.code} />,
      },
      {
        title: t('adminOrg.colPosition'),
        dataIndex: 'position',
        key: 'position',
        width: 150,
        // 显示职位名称（名称缺失时显示未知），管理员附带编号便于核对
        render: (v: string) => (
          <Tooltip title={positionLabel(v)}>
            <Tag color="blue">{positionLabel(v)}</Tag>
          </Tooltip>
        ),
      },
      {
        title: t('adminOrg.colWorkplaceOrDormitory'),
        dataIndex: 'workplace',
        key: 'workplace',
        render: (v: string | null) => v || '—',
      },
      {
        title: t('approval.colAction'),
        key: 'action',
        width: 90,
        render: (_, record) => (
          <Popconfirm
            title={t('adminUsers.relationRemoveConfirm')}
            okText={t('adminOrg.remove')}
            cancelText={t('approval.cancel')}
            okButtonProps={{ danger: true, loading: orgBusy === `rel-${record.id}` }}
            onConfirm={() => void removeRelation(record)}
          >
            <Button type="link" size="small" danger>
              {t('adminOrg.remove')}
            </Button>
          </Popconfirm>
        ),
      },
    ],
    [t, orgBusy, positionLabel, organizations, removeRelation],
  )

  if (loading || !detail) {
    return <Empty description={t('common.loading')} />
  }

  return (
    <div className="user-edit-panel">
      {showProfile && (
        <Form form={form} layout="vertical">
          <div className="leave-form-grid">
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
            <Form.Item name="email" label={t('adminUsers.fieldEmail')}>
              <Input maxLength={128} />
            </Form.Item>
            <Form.Item name="phone" label={t('adminUsers.fieldPhone')}>
              <Input maxLength={32} />
            </Form.Item>
            <Form.Item name="birthday" label={t('adminUsers.fieldBirthday')}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="user-edit-actions">
            <Button type="primary" loading={savingProfile} onClick={() => void saveProfile()}>
              {t('adminUsers.saveProfile')}
            </Button>
          </div>
        </Form>
      )}

      {showProfile && showRoles && <Divider />}

      {showRoles && (
        <div className="user-edit-roles">
          <span className="user-edit-label">{t('adminUsers.fieldRoles')}</span>
          <Select
            mode="multiple"
            className="user-edit-roles-select"
            value={roleIds.filter((id) => !hiddenRoleIds.has(id))}
            options={roles.filter(isVisibleUserRole).map((r) => ({ value: r.id, label: `${r.name}（${r.code}）` }))}
            onChange={(v: number[]) => setRoleIds((current) => [
              ...current.filter((id) => hiddenRoleIds.has(id)), ...v,
            ])}
            optionFilterProp="label"
          />
          <Button
            type="primary"
            ghost
            loading={savingRoles}
            disabled={shallowEq(roleIds, initialRoleIds)}
            onClick={() => void saveRoles()}
          >
            {t('adminUsers.saveRoles')}
          </Button>
        </div>
      )}

      {(showProfile || showRoles) && showOrgs && <Divider />}

      {showOrgs && (
        <>
          <div className="user-edit-label">{t('adminUsers.orgRelations')}</div>
          {/* 新增任职使用两列：组织 / 身份各占一半，工作地点与添加按钮单独一行 */}
          <div className="org-add-member">
            <TreeSelect
              className="org-add-member-uid"
              treeData={orgOptions}
              value={newOrgId}
              onChange={(v: number | null) => { setNewOrgId(v); setNewPosition('') }}
              allowClear
              showSearch
              treeNodeFilterProp="title"
              placeholder={t('adminUsers.selectOrg')}
            />
            <UsablePositionSelect organizationId={newOrgId}
              className="org-add-member-pos"
              value={newPosition}
              onChange={(v: string) => setNewPosition(v ?? '')}
              placeholder={t('adminOrg.positionPlaceholder')}
              allowClear
              showCode={false}
            />
            <div className="org-add-member-row">
              <Input
                className="org-add-member-place"
                value={newWorkplace}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setNewWorkplace(e.target.value)}
                placeholder={
                  newPositionIsStudent
                    ? t('adminOrg.dormitoryPlaceholder')
                    : t('adminOrg.workplacePlaceholder')
                }
              />
              <Button
                type="primary"
                loading={orgBusy === 'add'}
                disabled={newOrgId === null || !newPosition.trim()}
                onClick={() => void addRelation()}
              >
                {t('adminUsers.addRelation')}
              </Button>
            </div>
          </div>
          <Table<UserOrganization>
            rowKey="id"
            size="small"
            columns={relationColumns}
            dataSource={orgRelations}
            locale={{ emptyText: t('common.noData') }}
            pagination={false}
          />
        </>
      )}
    </div>
  )
}

function shallowEq(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  const sb = new Set(b)
  return a.every((x) => sb.has(x))
}
