/** 门户模块配置, 提供门户模块的定义和状态管理，包括图标、颜色、模块列表等 */

import { resolveDefaultPartyPortalKey, getAccessiblePartyPortalKeys } from './partyPortalPositions'
import { PROJECT } from '../projects'
/**
 * 每个工作端（学生端、教师端、产品层门户、管理员端）对应一个门户模块。
 * 模块包含图标、主色渐变、主色、规划功能列表（i18n key 后缀 + 状态）。
 *
 * 学生端 / 教师端 / 领导端等门户的模块定义全部保留（同一份代码被两个项目复用），
 * 但只有当前项目 portals 列表里的门户会被注册成路由，见 src/projects/。
 */

import {
  ApartmentOutlined,
  AuditOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CrownOutlined,
  DollarOutlined,
  FileDoneOutlined,
  FlagOutlined,
  FolderOpenOutlined,
  FormOutlined,
  HeartOutlined,
  HomeOutlined,
  IdcardOutlined,
  LineChartOutlined,
  MessageOutlined,
  NotificationOutlined,
  ProfileOutlined,
  ReadOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  StarOutlined,
  TeamOutlined,
  ToolOutlined,
  TrophyOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import type { ReactNode } from 'react'

/**
 * 工作端标识（与后端角色 student/teacher/admin 对齐，leader 为产品层门户）。
 * party 为党员端门户、branch 为支部端门户、academy 为党委学院端门户、school 为党委学校端门户：
 * 后端暂无对应角色与接口，前端全部使用虚拟数据。
 */
export type PortalKey =
  | 'party'
  | 'branch'
  | 'academy'
  | 'school'
  | 'student'
  | 'teacher'
  // 资料端：承接教师端「规划中」的教务/学工资料类功能，奖学金及补助已接入真实接口
  | 'archive'
  | 'leader'
  | 'admin'

/**
 * 模块就绪状态：
 * - ready：已接入真实后端接口
 * - preview：前端页面已完成，使用模拟数据可预览，后端接口就绪后替换数据源并改为 ready
 * - pending-api：功能已排期，但后端接口尚不存在（如学生端课表/成绩），接口就绪后直接接入
 * - planned：仅在规划中
 */
export type ModuleStatus = 'ready' | 'preview' | 'pending-api' | 'planned'

export interface PortalModule {
  /** i18n key 后缀，对应 portal.${key} 文案 */
  key: string
  status: ModuleStatus
  /** 菜单图标（@ant-design/icons），侧栏展开/收起态均使用 */
  icon: ReactNode
  /**
   * 不在侧栏菜单中展示（模块仍可通过路由访问）。
   * 用于「我的」这类改由顶栏头像菜单进入的页面。
   */
  hiddenFromMenu?: boolean
}

export interface PortalDef {
  key: PortalKey
  /** 卡片图标 */
  icon: ReactNode
  /** 卡片主色渐变（CSS background） */
  gradient: string
  /** 主色（用于边框 hover 光效等） */
  accent: string
  /** 规划功能列表（i18n key 后缀 + 状态） */
  modules: PortalModule[]
}

export const PORTALS: PortalDef[] = [
  {
    // 党员端门户：首页近期记录接真实成绩申报接口（先锋指数仍为模拟数据，页面内有说明）；
    // 成绩申报接真实接口；我的已开通并复用真实档案/成绩记录/消息通知页面
    key: 'party',
    icon: <FlagOutlined />,
    gradient: 'linear-gradient(135deg, #8f1821 0%, #c93435 100%)',
    accent: '#a61f27',
    modules: [
      { key: 'party_m1', status: 'ready', icon: <HomeOutlined /> },
      { key: 'party_m2', status: 'ready', icon: <FormOutlined /> },
      { key: 'party_m4', status: 'ready', icon: <UserOutlined /> },
      { key: 'party_m5', status: 'ready', icon: <AuditOutlined />, hiddenFromMenu: true },
    ],
  },
  {
    // 支部端门户：工作台（党员总数、平均分、待审核申报接真实接口，等级分布由前端计算）、
    // 我的使用虚拟数据预览；审核管理接入党建活动加分审批接口
    // （审批步骤由 GET /api/party-scores + /api/approvals 前端合成，
    //   审核动作走 PUT /api/party-scores/approvals/{id}/approve|reject|transfer），
    // 支部管理按组织树深度判定所属支部并展示其成员（有下级支部则展示组织树），均接真实接口
    key: 'branch',
    icon: <ApartmentOutlined />,
    gradient: 'linear-gradient(135deg, #9b1d24 0%, #cf4940 100%)',
    accent: '#ad252c',
    modules: [
      { key: 'branch_m1', status: 'ready', icon: <LineChartOutlined /> },
      { key: 'branch_m3', status: 'ready', icon: <AuditOutlined /> },
      // 我的：不再占用侧栏入口，改由顶栏头像菜单进入
      { key: 'branch_m4', status: 'preview', icon: <UserOutlined />, hiddenFromMenu: true },
      { key: 'branch_m5', status: 'ready', icon: <ApartmentOutlined /> },
    ],
  },
  {
    // 党委学院端门户：工作台（党员总数、平均分、各支部排名均接真实接口）、我的使用虚拟数据预览；
    // 指标与审批模板管理为同一功能，接真实审批模板接口；
    // 审核管理接入党建活动加分审批接口（加分审批步骤 / 通过 / 驳回 / 转交），
    // 学院支部管理与支部端同一套支部判定逻辑，均接真实接口
    key: 'academy',
    icon: <BookOutlined />,
    gradient: 'linear-gradient(135deg, #831923 0%, #bd3438 100%)',
    accent: '#991f28',
    modules: [
      { key: 'academy_m1', status: 'ready', icon: <HomeOutlined /> },
      { key: 'academy_m2', status: 'ready', icon: <ProfileOutlined /> },
      { key: 'academy_m3', status: 'ready', icon: <AuditOutlined /> },
      // 我的：不再占用侧栏入口，改由顶栏头像菜单进入
      { key: 'academy_m4', status: 'preview', icon: <UserOutlined />, hiddenFromMenu: true },
      { key: 'academy_m5', status: 'ready', icon: <ApartmentOutlined /> },
    ],
  },
  {
    // 党委学校端门户：菜单顺序为 总览 → 组织成员管理 → 岗位管理 → 系统权限管理；
    // 总览包含全校驾驶舱统计与组织概览（组织树 + 下级组织统计），均接真实接口；
    // 组织成员管理复用管理端「组织架构」页面，系统权限管理复用管理端「角色权限」页面，
    // 岗位管理复用管理端「岗位管理」页面，均接真实接口
    key: 'school',
    icon: <SafetyCertificateOutlined />,
    gradient: 'linear-gradient(135deg, #7b161f 0%, #b82e34 100%)',
    accent: '#8f1d26',
    modules: [
      { key: 'school_m1', status: 'ready', icon: <LineChartOutlined /> },
      { key: 'school_m2', status: 'ready', icon: <ApartmentOutlined /> },
      { key: 'school_m5', status: 'ready', icon: <IdcardOutlined /> },
      { key: 'school_m6', status: 'ready', icon: <AuditOutlined /> },
      { key: 'school_m3', status: 'ready', icon: <SafetyCertificateOutlined /> },
      // 我的：不占用侧栏入口，改由顶栏头像菜单进入
      { key: 'school_m4', status: 'preview', icon: <UserOutlined />, hiddenFromMenu: true },
    ],
  },
  {
    key: 'student',
    icon: <ReadOutlined />,
    gradient: 'linear-gradient(135deg, #2f54eb 0%, #597ef7 100%)',
    accent: '#2f54eb',
    modules: [
      // 主页固定在菜单第一行：常用功能、每日话题与校园论坛的聚合入口
      { key: 'student_home', status: 'ready', icon: <HomeOutlined /> },
      { key: 'student_m1', status: 'ready', icon: <ScheduleOutlined /> },
      // 申请中心：请假申请与其他申请（审批模板 + 事由 + 附件）合并为一个入口，页内用页签切换；
      // 其他申请为过渡实现，暂借成绩申报通道且不启用加分，见 config/studentApplication.ts
      { key: 'student_m2', status: 'ready', icon: <FormOutlined /> },
      // 审批指南：查看已启用的审批模板及审批流程（与党员端「我的-审批指南」同一面板）
      { key: 'student_guide', status: 'ready', icon: <AuditOutlined /> },
      { key: 'student_m3', status: 'ready', icon: <TrophyOutlined /> },
      { key: 'student_m4', status: 'ready', icon: <BellOutlined /> },
      // 选课中心：教学班查询、选课/退选/换班、余位提醒
      { key: 'student_course', status: 'ready', icon: <ScheduleOutlined /> },
      // 学习中心：学分进度、学习任务与课程作业
      { key: 'student_learning', status: 'ready', icon: <BookOutlined /> },
      // 宿舍报修：本人提交、补充说明与进度查看
      { key: 'student_repair', status: 'ready', icon: <ToolOutlined /> },
      { key: 'student_m8', status: 'ready', icon: <CalendarOutlined /> },
      { key: 'student_m9', status: 'ready', icon: <WarningOutlined /> },
      { key: 'student_m10', status: 'ready', icon: <MessageOutlined /> },
      { key: 'student_m5', status: 'ready', icon: <UserOutlined /> },
      { key: 'student_m6', status: 'preview', icon: <HeartOutlined /> },
      { key: 'student_m7', status: 'preview', icon: <StarOutlined /> },
    ],
  },
  {
    key: 'teacher',
    icon: <ProfileOutlined />,
    gradient: 'linear-gradient(135deg, #0fa968 0%, #36cfc9 100%)',
    accent: '#0fa968',
    // 老师端：工作台（当前班级切换 + 班级人数 + 待处理审批）与请假审批接真实接口，
    // 班级管理 / 学生成绩沿用原有页面；教务资料类功能在资料端门户
    modules: [
      { key: 'teacher_m1', status: 'ready', icon: <HomeOutlined /> },
      { key: 'teacher_m2', status: 'ready', icon: <CheckCircleOutlined /> },
      { key: 'teacher_m3', status: 'ready', icon: <TeamOutlined /> },
      { key: 'teacher_m5', status: 'ready', icon: <TrophyOutlined /> },
      // 教学班管理：教学班、授课课表与课程作业
      { key: 'teacher_offering', status: 'ready', icon: <ReadOutlined /> },
      // 课堂考勤：按授课时段与教学周点名、登记出勤
      { key: 'teacher_attendance', status: 'ready', icon: <CheckCircleOutlined /> },
    ],
  },
  {
    // 资料端门户：承接教师端原「规划中」的教务/学工资料功能（多为规划中），
    // 奖学金及补助已接入真实奖励接口（GET/POST/PATCH/DELETE /api/rewardings），故为已开通
    key: 'archive',
    icon: <FolderOpenOutlined />,
    gradient: 'linear-gradient(135deg, #08979c 0%, #36cfc9 100%)',
    accent: '#08979c',
    modules: [
      { key: 'workbench', status: 'ready', icon: <HomeOutlined /> },
      { key: 'archive_m1', status: 'ready', icon: <DollarOutlined /> },
      { key: 'archive_m2', status: 'planned', icon: <BookOutlined /> },
      // 学业成绩管理（学生档案 academic 记录）
      { key: 'archive_m4', status: 'ready', icon: <FormOutlined /> },
      // 学生处分管理（违纪记录）
      { key: 'archive_m5', status: 'ready', icon: <BellOutlined /> },
      { key: 'archive_m6', status: 'planned', icon: <CalendarOutlined /> },
      // 综合查询：学生信息与日常记录
      { key: 'archive_m7', status: 'ready', icon: <ReadOutlined /> },
      // 宿舍管理：报修受理队列
      { key: 'archive_m8', status: 'ready', icon: <ToolOutlined /> },
      { key: 'archive_m9', status: 'planned', icon: <CheckCircleOutlined /> },
      { key: 'archive_m10', status: 'planned', icon: <CalendarOutlined /> },
      { key: 'archive_m11', status: 'planned', icon: <CheckCircleOutlined /> },
      { key: 'archive_m12', status: 'planned', icon: <CalendarOutlined /> },
      { key: 'archive_m13', status: 'planned', icon: <CheckCircleOutlined /> },
      // 学生资助工作（资助发放）
      { key: 'archive_m14', status: 'ready', icon: <CalendarOutlined /> },
      { key: 'archive_m15', status: 'planned', icon: <CalendarOutlined /> },
      // 学生获奖评优（获奖记录）
      { key: 'archive_m16', status: 'ready', icon: <CheckCircleOutlined /> },
      // 以下为从学生档案综合导入/综合查询拆出的独立管理页面
      { key: 'archive_m17', status: 'ready', icon: <IdcardOutlined /> },
      { key: 'archive_m19', status: 'ready', icon: <UserOutlined /> },
      { key: 'archive_m20', status: 'ready', icon: <LineChartOutlined /> },
      { key: 'archive_m22', status: 'ready', icon: <HeartOutlined /> },
      { key: 'archive_m23', status: 'ready', icon: <StarOutlined /> },
      { key: 'archive_m24', status: 'ready', icon: <CheckCircleOutlined /> },
      { key: 'archive_m25', status: 'ready', icon: <TeamOutlined /> },
      { key: 'archive_m26', status: 'ready', icon: <ToolOutlined /> },
    ],
  },
  {
    key: 'leader',
    icon: <CrownOutlined />,
    gradient: 'linear-gradient(135deg, #722ed1 0%, #b37feb 100%)',
    accent: '#722ed1',
    modules: [
      { key: 'workbench', status: 'ready', icon: <HomeOutlined /> },
      { key: 'leader_m2', status: 'planned', icon: <LineChartOutlined /> },
      { key: 'leader_m3', status: 'ready', icon: <ApartmentOutlined /> },
      { key: 'leader_m4', status: 'ready', icon: <BellOutlined /> },
      { key: 'leader_m5', status: 'ready', icon: <CalendarOutlined /> },
      { key: 'leader_m6', status: 'ready', icon: <ReadOutlined /> },
      { key: 'leader_m7', status: 'ready', icon: <NotificationOutlined /> },
      { key: 'leader_m8', status: 'ready', icon: <FileDoneOutlined /> },
      { key: 'leader_m1', status: 'ready', icon: <AuditOutlined /> },
      { key: 'leader_m9', status: 'ready', icon: <DollarOutlined /> },
    ],
  },
  {
    key: 'admin',
    icon: <SettingOutlined />,
    gradient: 'linear-gradient(135deg, #6f1820 0%, #a93435 100%)',
    accent: '#821c24',
    modules: [
      { key: 'workbench', status: 'ready', icon: <HomeOutlined /> },
      { key: 'admin_m1', status: 'ready', icon: <TeamOutlined /> },
      { key: 'admin_m2', status: 'ready', icon: <SafetyCertificateOutlined /> },
      { key: 'admin_m3', status: 'ready', icon: <ApartmentOutlined /> },
      { key: 'admin_m4', status: 'ready', icon: <ApartmentOutlined /> },
      { key: 'admin_m5', status: 'ready', icon: <AuditOutlined /> },
    ],
  },
]

/**
 * getPortal 的参数与返回值说明。
 * @param key 类型：string | undefined；默认值：无；是否必填：必填
 * @returns 类型：PortalDef | undefined
 */
export function getPortal(key: string | undefined): PortalDef | undefined {
  return PORTALS.find((p) => p.key === key)
}

/**
 * 当前项目对外提供的门户。
 * 门户定义（图标、模块）全部保留在 PORTALS 中供所有项目复用，
 * 但只有这里列出的门户会在当前项目里被注册成路由、出现在入口里；
 * 「哪些门户属于哪个项目」由 src/projects/ 决定，不再写死在本文件。
 */
export const ENABLED_PORTAL_KEYS: readonly PortalKey[] = PROJECT.portals

/**
 * 判断门户是否不属于当前项目（因此不可访问）。
 * 代码与模块定义仍然保留，只是当前项目不对外开放。
 * @param key 门户 key（可为 undefined，例如 URL 参数缺失时）
 * @returns true 表示该门户不属于当前项目
 */
export function isPortalDisabled(key: string | undefined): boolean {
  return !PROJECT.portals.includes(key as PortalKey)
}

/**
 * 后端角色 code -> 前端门户 key。
 * 后端 code 统一按小写比较；教师端由 DEPARTMENT_HEAD / COUNSELOR / TECHNICIAN 共用。
 */
const ROLE_TO_PORTAL: Record<string, PortalKey> = {
  super_admin: 'admin',
  admin: 'admin',
  leader: 'leader',
  department_head: 'teacher',
  counselor: 'teacher',
  technician: 'teacher',
  student: 'student',
}

/** 登录自动跳转时按此顺序选择唯一门户，排在前面的优先 */
const ROLE_PORTAL_PRIORITY = Object.keys(ROLE_TO_PORTAL)

/**
 * 根据角色代码获取登录后应进入的门户端。
 * 如果多个角色代码匹配，返回优先级最高的门户端；已停用的门户（学生端 / 教师端 / 领导端）返回 undefined。
 * @param roleCodes 当前用户的角色 code 列表（必填）
 * @returns 对应的 PortalKey；无匹配角色或门户已停用时返回 undefined
 */
export function getPortalKeyByRoleCodes(roleCodes: string[]): PortalKey | undefined {
  const normalized = new Set(roleCodes.map((code) => code.trim().toLowerCase()))
  const matchedRole = ROLE_PORTAL_PRIORITY.find((role) => normalized.has(role))
  const portalKey = matchedRole ? ROLE_TO_PORTAL[matchedRole] : undefined
  return portalKey && !isPortalDisabled(portalKey) ? portalKey : undefined
}

/**
 * 根据角色代码获取当前用户可访问的全部门户 key。
 * 返回顺序与 PORTALS 定义顺序一致，便于下拉菜单按学生/教师/领导/管理排列；
 * 已停用的门户（学生端 / 教师端 / 领导端）会被过滤，不再出现在可访问列表中。
 * @param roleCodes 当前用户的角色 code 列表（必填）
 * @returns 可访问的 PortalKey 数组；无匹配角色时返回空数组
 */
export function getPortalKeysByRoleCodes(roleCodes: string[]): PortalKey[] {
  const normalized = new Set(roleCodes.map((code) => code.trim().toLowerCase()))
  const allowedPortals = new Set<PortalKey>()
  for (const role of ROLE_PORTAL_PRIORITY) {
    if (normalized.has(role)) {
      allowedPortals.add(ROLE_TO_PORTAL[role])
    }
  }
  return PORTALS.filter(
    (portal) => allowedPortals.has(portal.key) && !isPortalDisabled(portal.key),
  ).map((portal) => portal.key)
}

/** 角色信息最小字段：门户可访问性判定只需角色 code 与名称（必填） */
export interface PortalRole {
  code: string
  name: string
}

/** 超级管理员按系统角色编码精确识别，避免名称变更影响门户访问。 */
export function isSuperAdminRole(role: PortalRole): boolean {
  return role.code.trim().toLowerCase() === 'super_admin'
}

/** 默认门户：当前项目的 defaultPortal（党建项目为党员端，校园平台为学生端） */
export const DEFAULT_PORTAL_KEY: PortalKey = PROJECT.defaultPortal

/** 党员端门户 key（党建项目的默认门户；校园平台不提供该门户，见 src/projects/） */
export const PARTY_PORTAL_KEY: PortalKey = 'party'

/** 党委支部端门户 key：仅支部书记（party_branch）职位可访问 */
export const BRANCH_PORTAL_KEY: PortalKey = 'branch'

/** 党委学院端门户 key：仅党委委员（party_committee）职位可访问 */
export const ACADEMY_PORTAL_KEY: PortalKey = 'academy'

/** 党委学校端门户 key：仅校级党委（party_sch）职位可访问 */
export const SCHOOL_PORTAL_KEY: PortalKey = 'school'

/** 全部党建门户：校园平台不提供，普通用户与超级管理员均不可进入 */
export const PARTY_PORTAL_KEYS: readonly PortalKey[] = [
  PARTY_PORTAL_KEY,
  BRANCH_PORTAL_KEY,
  ACADEMY_PORTAL_KEY,
  SCHOOL_PORTAL_KEY,
]

/**
 * 暂不限制角色即可访问的门户：资料端用于沉淀教务/学工资料，访问权限待后期规划，
 * 当前所有登录用户都可进入（仍受「当前项目是否提供该门户」限制）。
 */
export const OPEN_PORTAL_KEYS: readonly PortalKey[] = ['archive']

/**
 * 各门户「我的」模块 key。
 * 党员端「我的」保留在左侧菜单；学生端、支部端 / 学院端 / 学校端由顶栏头像菜单进入。
 */
export const PORTAL_PROFILE_MODULE_KEYS: Partial<Record<PortalKey, string>> = {
  student: 'student_m5',
  [BRANCH_PORTAL_KEY]: 'branch_m4',
  [ACADEMY_PORTAL_KEY]: 'academy_m4',
  [SCHOOL_PORTAL_KEY]: 'school_m4',
}

/**
 * 登录后默认门户：当前项目不含党建门户时直接使用 defaultPortal；
 * 否则按任职职位分流：支部职位（party_branch）→ 党委支部端；
 * 学院职位（party_committee）→ 党委学院端；学校职位（party_sch）→ 党委学校端；其余 → 党员端。
 * 多个职位同时命中时按支部、学院、学校的顺序优先。
 * @param positions 当前用户的任职职位编码（必填）
 * @returns 默认进入的 PortalKey（必返回）
 */
export function resolveDefaultPortalKey(positions: { code: string }[]): PortalKey {
  const partyDefault = resolveDefaultPartyPortalKey(positions)
  // 当前项目未提供党建门户时（校园平台），按任职分流没有意义，落到项目默认门户
  return isPortalDisabled(partyDefault) ? DEFAULT_PORTAL_KEY : partyDefault
}

/**
 * 根据系统角色和组织任职获取当前用户可访问的全部门户（只含当前项目提供的门户）：
 *   项目默认门户：所有登录用户可访问（党建项目为党员端，校园平台为学生端）；
 *   党委支部端：支部职位及学院、学校上级职位（仅党建项目自动授予）；
 *   党委学院端：学院职位及学校上级职位（仅党建项目自动授予）；
 *   党委学校端：仅校级党委职位（party_sch，仅党建项目自动授予）；
 *   其余门户（管理端 / 学生端 / 教师端 / 领导端 / 资料端）按原有角色 code 映射；
 *   校园平台暂取消门户限制：除党建门户外，其余已启用门户对所有登录用户开放。
 * 返回顺序为项目默认门户、党建各端在前，其余按 PORTALS 定义顺序。
 * @param roles 当前用户的角色列表（必填）
 * @param positions 当前用户的组织任职职位（可选，默认空数组）
 * @returns 非空的 PortalKey 数组（必返回；至少包含项目默认门户）
 */
export function getAccessiblePortalKeys(roles: PortalRole[], positions: { code: string }[] = []): PortalKey[] {
  // 校园平台暂时取消门户限制：党建门户外的已启用门户对所有登录用户开放
  const openForAll =
    PROJECT.key === 'campus'
      ? ENABLED_PORTAL_KEYS.filter((key) => !PARTY_PORTAL_KEYS.includes(key))
      : []
  const allowed = new Set<PortalKey>([
    DEFAULT_PORTAL_KEY,
    // 资料端等暂不限制角色的门户：所有登录用户可访问（门户是否属于当前项目由后面统一过滤）
    ...OPEN_PORTAL_KEYS,
    ...openForAll,
    ...getPortalKeysByRoleCodes(roles.map((role) => role.code)),
  ])
  // 党建门户需党建任职，且当前项目不提供时统一过滤（校园平台不提供党建门户）
  const partyKeys: PortalKey[] = getAccessiblePartyPortalKeys(positions).filter(
    (key) => !isPortalDisabled(key),
  )
  const restKeys = PORTALS.filter(
    (portal) =>
      allowed.has(portal.key) && !partyKeys.includes(portal.key) && !isPortalDisabled(portal.key),
  ).map((portal) => portal.key)
  return [...partyKeys, ...restKeys]
}
