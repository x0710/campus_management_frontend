/** 学生端 - 个人信息页。 */

import { isVisibleUserRole } from '../../config/rbac'
import { usePositionLabel } from '../../composables/usePositionLabel'
/** 学生端个人信息：汇总用户基本资料、角色、组织任职。所有数据均来自会话级缓存，避免重复请求。 */

import {
  BankOutlined,
  EditOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Avatar, Button, Card, Descriptions, Skeleton, Space, Tabs, Tag, Typography } from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState } from 'react'
import ErrorState from '../../components/ErrorState'
import UserProfileEditModal from '../../components/UserProfileEditModal'
import MyWorkplaceField from '../../components/MyWorkplaceField'
import GradesTab from '../leader/member-detail/GradesTab'
import LeaveTab from '../leader/member-detail/LeaveTab'
import ProfileDetailTab from '../leader/member-detail/ProfileDetailTab'
import RewardingTab from '../leader/member-detail/RewardingTab'
import ViolationTab from '../leader/member-detail/ViolationTab'
import { getCurrentUser } from '../../api/auth'
import { getRole, queryUserRoleRelations } from '../../api/rbac'
import type { RoleInfo } from '../../api/types/rbac'
import { listUserOrganizations } from '../../api/organizations'
import type { UserOrganization } from '../../api/types/organizations'
import { getPosition } from '../../api/positions'
import type { PositionDetail } from '../../api/types/positions'
import { getUser } from '../../api/users'
import type { UserDetail } from '../../api/types/users'
import { extractErrorReason } from '../../api/common'
import { isStudentPosition } from '../../config/positions'
import { useT } from '../../i18n'
import { useSettingsStore } from '../../store/settings'
import { formatDateOnly, formatDateTime } from '../../utils/datetime'
import { normalizeGender } from '../../utils/gender'

const { Text } = Typography

/** 角色详情含查询失败标记，便于在 UI 中区分「无角色」与「加载失败」 */
interface RoleItem extends RoleInfo {
  loadError?: string
}

/** 组织任职项含职位详情（职位接口可能异常，保留原始 code 兜底） */
interface OrgItem extends UserOrganization {
  positionDetail?: PositionDetail
  positionError?: string
}

/**
 * 学生端个人信息：汇总用户基本资料、角色、组织任职。所有数据均来自会话级缓存，避免重复请求。
 * @returns 类型：Element
 */
export default function StudentProfileView() {
  const t = useT()
  const positionLabel = usePositionLabel()
  const locale = useSettingsStore((s) => s.locale)

  const [user, setUser] = useState<UserDetail | null>(null)
  const [roles, setRoles] = useState<RoleItem[]>([])
  const visibleRoles = roles.filter(isVisibleUserRole)
  const [orgs, setOrgs] = useState<OrgItem[]>([])

  const [loading, setLoading] = useState(true)
  // 错误文案：extractErrorReason 生成的「状态码 + 中文原因」完整提示
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  // 当前 Tab：仅「个人信息」展示编辑资料入口（其它 Tab 不展示）
  const [activeTab, setActiveTab] = useState('basic')
  // 登录账户名：来自 /credentials/me，随用户详情一起刷新
  const [accountName, setAccountName] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // 1) 当前登录用户 uid / 账户名
      const me = await getCurrentUser()
      setAccountName(me.username?.trim() ?? '')

      // 2) 并行拉取用户详情、角色关联、组织任职
      const [detail, relations, userOrgs] = await Promise.all([
        getUser(me.uid),
        queryUserRoleRelations(me.uid),
        listUserOrganizations(me.uid),
      ])

      // 3) 并发补齐角色详情（单个失败不影响其它）
      const roleItems = await Promise.all(
        relations.map(async (rel) => {
          try {
            const role = await getRole(rel.role_id)
            return role
          } catch (err) {
            return {
              id: rel.role_id,
              code: '',
              name: '',
              description: '',
              created_at: '',
              updated_at: '',
              loadError: extractErrorReason(err, t),
            } as RoleItem
          }
        }),
      )

      // 4) 按任职记录中的职位编码补齐名称与说明，单项失败不阻塞其他任职。
      const orgItems = await Promise.all(userOrgs.map(async (uo): Promise<OrgItem> => {
        if (!uo.position) return { ...uo }
        try {
          return { ...uo, positionDetail: await getPosition(uo.position) }
        } catch (err) {
          return { ...uo, positionError: extractErrorReason(err, t) }
        }
      }))

      setUser(detail)
      setRoles(roleItems)
      setOrgs(orgItems)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      setError(extractErrorReason(err, t))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const genderLabel = useMemo(() => {
    if (!user) return null
    switch (normalizeGender(user.gender)) {
      case 'male':
        return t('profile.male')
      case 'female':
        return t('profile.female')
      default:
        return t('profile.unknown')
    }
  }, [user, t])

  return (
    <section className="panel-card" style={{width:'100%',maxWidth:'unset'}}>
      <header className="panel-card-header">
        <h3 className="panel-card-title">{t('portal.student_m5')}</h3>
      </header>
      <div className="panel-card-body">
        {loading ? (
          <Skeleton active paragraph={{ rows: 10 }} />
        ) : error ? (
          <ErrorState message={error} />
        ) : user ? (
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            // 编辑资料仅属于「个人信息」，入口放在该 Tab 栏右侧，切换 Tab 后隐藏
            tabBarExtraContent={
              activeTab === 'basic' ? (
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  disabled={!user}
                  onClick={() => setEditOpen(true)}
                >
                  {t('profile.edit')}
                </Button>
              ) : null
            }
            items={[
              {
                key: 'basic',
                label: t('profile.title'),
                children: (
                  <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            {/* 基本信息与头像并排：基本信息自适应占据剩余宽度，头像固定在右侧；窄屏自动换行 */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                alignItems: 'stretch',
                width: '100%',
              }}
            >
              {/* 基本信息 */}
              <Card
                size="small"
                title={
                  <Space>
                    <SolutionOutlined />
                    {t('profile.basicInfo')}
                  </Space>
                }
                style={{ flex: '1 1 480px', minWidth: 0 }}
              >
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label={t('profile.name')}>
                    {user.name ?? t('profile.noData')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.accountName')}>
                    {accountName || t('profile.noData')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.gender')}>
                    {genderLabel}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.email')}>
                    {user.email ?? t('profile.noData')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.phone')}>
                    {user.phone ?? t('profile.noData')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.birthday')}>
                    {user.birthday ? formatDateOnly(user.birthday) : t('profile.noData')}
                  </Descriptions.Item>
                  <Descriptions.Item label={t('profile.createdAt')}>
                    {formatDateTime(user.created_at, locale)}
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              {/* 头像（avatar 字段存储头像图片地址） */}
              <Card
                size="small"
                title={t('profile.avatar')}
                style={{ flex: '0 0 168px' }}
              >
                {user.avatar && user.avatar.trim() ? (
                  <Avatar shape="square" size={96} src={user.avatar} />
                ) : (
                  <Avatar shape="square" size={96} icon={<UserOutlined />} />
                )}
              </Card>
            </div>

            {/* 系统角色 */}
            <Card
              size="small"
              title={
                <Space>
                  <TeamOutlined />
                  {t('profile.rolesTitle')}
                </Space>
              }
            >
              {visibleRoles.length === 0 ? (
                <Text type="secondary">{t('profile.noData')}</Text>
              ) : (
                <Space size={[8, 8]} wrap>
                  {visibleRoles.map((role) =>
                    role.loadError ? (
                      <Tag key={role.id} color="error">
                        ID:{role.id} · {role.loadError}
                      </Tag>
                    ) : (
                      <Tag key={role.id} color="blue">
                        {role.name}
                        {role.description ? (
                          <Text type="secondary" style={{ marginLeft: 4 }}>
                            ({role.description})
                          </Text>
                        ) : null}
                      </Tag>
                    ),
                  )}
                </Space>
              )}
            </Card>

            {/* 组织任职 */}
            <Card
              size="small"
              title={
                <Space>
                  <BankOutlined />
                  {t('profile.orgsTitle')}
                </Space>
              }
            >
              {orgs.length === 0 ? (
                <Text type="secondary">{t('profile.noData')}</Text>
              ) : (
                <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                  {orgs.map((uo) => (
                    <Card
                      key={uo.id}
                      size="small"
                      variant="outlined"
                      style={{ background: 'transparent' }}
                    >
                      <Descriptions column={2} size="small">
                        <Descriptions.Item label={t('profile.organization')}>
                          {uo.organization_name}
                        </Descriptions.Item>
                        <Descriptions.Item label={t('profile.position')}>
                          {uo.positionDetail ? (
                            <Space>
                              <Tag color="geekblue">{positionLabel(uo.position, uo.positionDetail.name)}</Tag>
                              {uo.positionDetail.description ? (
                                <Text type="secondary" style={{ marginLeft: 4 }}>
                                  {uo.positionDetail.description}
                                </Text>
                              ) : null}
                            </Space>
                          ) : uo.position ? (
                            <Space>
                              <Tag color="default">{positionLabel(uo.position)}</Tag>
                              {uo.positionError ? (
                                <Text type="danger" style={{ fontSize: 12 }}>
                                  ({uo.positionError})
                                </Text>
                              ) : null}
                            </Space>
                          ) : (
                            t('profile.noData')
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item
                          label={
                            isStudentPosition(uo.positionDetail?.name)
                              ? t('profile.dormitory')
                              : t('profile.workplace')
                          }
                          span={2}
                        >
                          <MyWorkplaceField
                            memberId={uo.id}
                            workplace={uo.workplace}
                            dormitory={isStudentPosition(uo.positionDetail?.name)}
                            onSaved={(workplace) => setOrgs((items) => items.map((item) =>
                              item.id === uo.id ? { ...item, workplace } : item,
                            ))}
                          />
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  ))}
                </Space>
              )}
            </Card>
                  </Space>
                ),
              },
              {
                key: 'profile',
                label: t('memberDetail.tabProfile'),
                children: <ProfileDetailTab uid={user.id} locale={locale} t={t} readOnly />,
              },
              {
                key: 'grades',
                label: t('memberDetail.tabGrades'),
                children: <GradesTab uid={user.id} t={t} readOnly />,
              },
              {
                key: 'leave',
                label: t('memberDetail.tabLeave'),
                children: <LeaveTab uid={user.id} t={t} />,
              },
              {
                key: 'violation',
                label: t('memberDetail.tabViolation'),
                children: <ViolationTab uid={user.id} t={t} readOnly />,
              },
              {
                key: 'rewarding',
                label: t('memberDetail.tabRewarding'),
                children: <RewardingTab uid={user.id} t={t} locale={locale} readOnly />,
              },
            ]}
          />
        ) : null}
      </div>

      {user ? (
        <UserProfileEditModal
          open={editOpen}
          uid={user.id}
          onClose={() => setEditOpen(false)}
          onSaved={() => void load()}
        />
      ) : null}
    </section>
  )
}
