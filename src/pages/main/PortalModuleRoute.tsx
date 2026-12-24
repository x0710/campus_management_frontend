/**
 * 门户模块路由：作为 PortalWorkspace 布局的子路由出口，
 * 根据 URL 中的 portalKey 与 moduleKey 渲染对应已开通模块的视图。
 * - 无 moduleKey 或 moduleKey 非法时跳转到该门户的第一个已开通模块，避免历史栈残留无效地址；
 * - 该门户没有任何已开通模块时渲染占位页（WorkspacePlaceholder）。
 * 顶栏 + 侧栏由父布局 PortalWorkspace 提供，本组件只负责内容区。
 */

import { getPortalPath, CAMPUS_PATH } from '../../config/routes'
import { usePortalParams } from '../../hooks/usePortalParams'
import { ApiOutlined, AppstoreAddOutlined, LockOutlined } from '@ant-design/icons'
import { Navigate } from 'react-router'
import { lazy, type ComponentType } from 'react'
import { Tag } from 'antd'
import {
  DEFAULT_PORTAL_KEY,
  getPortal,
  type PortalKey,
  type PortalModule,
} from '../../config/portals'
import PageLoading from '../../components/PageLoading'
import { usePortalAccess } from '../../hooks/usePortalAccess'
import {
  ACADEMY_ANCESTOR_DEPTHS,
  ACADEMY_BRANCH_MODULE_KEY,
  BRANCH_ANCESTOR_DEPTHS,
  SCHOOL_COLLEGE_PARENT_ORG_ID,
} from '../../config/organization'
import { useT } from '../../i18n'
const Workbench = lazy(() => import('./Workbench'))
const AnnouncementsView = lazy(() => import('./AnnouncementsView'))
const StudentApplyCenterView = lazy(() => import('../student/StudentApplyCenterView'))
const StudentProfileView = lazy(() => import('../student/StudentProfileView'))
const SchoolCalendarView = lazy(() => import('../student/SchoolCalendarView'))
const ScheduleView = lazy(() => import('../student/ScheduleView'))
const GradesView = lazy(() => import('../student/GradesView'))
const CounselingBookingView = lazy(() => import('../student/CounselingBookingView'))
const SecondClassCreditsView = lazy(() => import('../student/SecondClassCreditsView'))
const ViolationQueryView = lazy(() => import('../student/ViolationQueryView'))
const FeedbackView = lazy(() => import('../student/FeedbackView'))
const StudentHomeView = lazy(() => import('../student/StudentHomeView'))
const StudentApprovalGuideView = lazy(() => import('../student/StudentApprovalGuideView'))
const CourseSelectionView = lazy(() => import('../student/CourseSelectionView'))
const LearningCenterView = lazy(() => import('../student/LearningCenterView'))
const RepairRequestView = lazy(() => import('../student/RepairRequestView'))
const StudentRecordsView = lazy(() => import('../archive/StudentRecordsView'))
const StudentArchiveSectionView = lazy(() => import('../archive/StudentArchiveSectionView'))
const ProfileArchiveView = lazy(() => import('../archive/ProfileArchiveView'))
const OrgMembershipView = lazy(() => import('../archive/OrgMembershipView'))
const ViolationArchiveView = lazy(() => import('../archive/ViolationArchiveView'))
const AidArchiveView = lazy(() => import('../archive/AidArchiveView'))
const HardshipArchiveView = lazy(() => import('../archive/HardshipArchiveView'))
const RepairQueueView = lazy(() => import('../archive/RepairQueueView'))
const TeachingOfferingView = lazy(() => import('../teacher/TeachingOfferingView'))
const CourseAttendanceView = lazy(() => import('../teacher/CourseAttendanceView'))
const TeacherWorkbenchView = lazy(() => import('../teacher/TeacherWorkbenchView'))
const LeaveApprovalView = lazy(() => import('../teacher/LeaveApprovalView'))
const StudentScoresView = lazy(() => import('../teacher/StudentScoresView'))
const ClassManageView = lazy(() => import('../teacher/ClassManageView'))
const PublishAnnouncementView = lazy(() => import('../leader/PublishAnnouncementView'))
const CalendarManageView = lazy(() => import('../leader/CalendarManageView'))
const CourseManageView = lazy(() => import('../leader/CourseManageView'))
const ApprovalTemplateManageView = lazy(() => import('../leader/ApprovalTemplateManageView'))
const LeaderOrgView = lazy(() => import('../leader/LeaderOrgView'))
const RewardingManageView = lazy(() => import('../leader/RewardingManageView'))
const UsersAdminView = lazy(() => import('../admin/UsersAdminView'))
const OrgAdminView = lazy(() => import('../admin/OrgAdminView'))
const RolesAdminView = lazy(() => import('../admin/RolesAdminView'))
const PositionsAdminView = lazy(() => import('../admin/PositionsAdminView'))
const PartyHomeView = lazy(() => import('../party/PartyHomeView'))
const PartyDeclarationView = lazy(() => import('../party/PartyDeclarationView'))
const PartyProfileView = lazy(() => import('../party/PartyProfileView'))
const PartyScoreApprovalView = lazy(() => import('../party/PartyScoreApprovalView'))
const BranchWorkbenchView = lazy(() => import('../branch/BranchWorkbenchView'))
const BranchManageView = lazy(() => import('../branch/BranchManageView'))
const AcademyWorkbenchView = lazy(() => import('../academy/AcademyWorkbenchView'))
const ApprovalInstancesView = lazy(() => import('../school/ApprovalInstancesView'))
const SchoolOverviewView = lazy(() => import('../school/SchoolOverviewView'))

/**
 * （可查看全部公告、删除任意公告，编辑仅限本人发布的公告）。
 * 提取为模块级常量，保证组件引用稳定，避免每次渲染都重新挂载列表。
 */
const LeaderAnnouncementManageView = () => <AnnouncementsView manage />

// 学生档案各分类独立管理页（从综合导入/综合查询中拆出，保留综合入口）
// 学籍信息管理与学籍状态变更合并为同一页（状态变更作为页面内操作）
const EnrollmentManageView = () => <StudentArchiveSectionView category="enrollment" />
const AcademicManageView = () => <StudentArchiveSectionView category="academic" />
const AssessmentManageView = () => <StudentArchiveSectionView category="assessment" />
const VolunteerManageView = () => <StudentArchiveSectionView category="volunteer" />
const RewardRecordManageView = () => <StudentArchiveSectionView category="reward" />
const ReleaseManageView = () => <StudentArchiveSectionView category="release" />
const RoomManageView = () => <StudentArchiveSectionView category="room" />
const OrganizationCreateManageView = () => <StudentArchiveSectionView category="organization" />

/**
 * 管理端「组织架构」：组织树 + 组织 CRUD + 成员任职管理，接真实组织/成员接口。
 * 成员表面板支持「导出表格」：党员信息 + 成绩信息两个工作表，与支部端口径一致。
 */
const AdminOrgAdminView = () => <OrgAdminView exportMemberInfo />

/**
 * 党委学校端「组织成员管理」：复用管理端组织架构页面（组织树 + 组织 CRUD + 成员任职管理），
 * 接真实组织/成员接口；用独立 uiKey 隔离选中态，避免与管理端串用。
 * 成员列表以「先锋指数」「先锋等级」列代替「工作地点」，操作列额外提供「重置密码」（与管理端用户与账户一致）。
 * 成员表面板支持「导出表格」：党员信息 + 成绩信息两个工作表，与支部端导出口径一致。
 * showCodes={false}：组织树、面板标题与「身份」列只显示名称，不显示「护理学院党委（HLXY）」「副书记（FSJ）」这类编码。
 */
const SchoolOrgAdminView = () => (
  <OrgAdminView
    uiKey="school_m2"
    rootOrgId={SCHOOL_COLLEGE_PARENT_ORG_ID}
    partyScoreColumns
    showResetPassword
    showBulkAdd
    exportMemberInfo
    showCreatedDateFilter={false}
    showCodes={false}
  />
)

/** 党委身份管理只显示学院党委根组织及其全部下级的身份和组织选项。 */
const SchoolPositionsAdminView = () => (
  <PositionsAdminView rootOrgId={SCHOOL_COLLEGE_PARENT_ORG_ID} />
)

/**
 * 支部端「支部管理」：按组织树深度判定当前用户所属支部后展示其成员
 * （支部还有下级支部时展示「支部 + 全部下级」组织树）。
 */
const BranchManageModule = () => (
  <BranchManageView fromModuleKey="branch_m5" ancestorDepths={BRANCH_ANCESTOR_DEPTHS} />
)

/**
 * 党委学院端「学院支部管理」：按学院层级（深度 1）定位所属学院党委，
 * 展示「学院党委 + 下属全部支部」的组织树；未命中学院深度时回退第一个任职组织。
 */
const AcademyBranchManageModule = () => (
  <BranchManageView
    fromModuleKey={ACADEMY_BRANCH_MODULE_KEY}
    ancestorDepths={ACADEMY_ANCESTOR_DEPTHS}
  />
)

/**
 * 模块视图注册表。
 * key 形如 `${portalKey}:${moduleKey}`；
 * ready 模块接真实接口，preview 模块为模拟数据预览页，接口就绪后替换数据源即可。
 */
const MODULE_VIEWS: Partial<Record<`${PortalKey}:${string}`, ComponentType>> = {
  'party:party_m1': PartyHomeView,
  'party:party_m2': PartyDeclarationView,
  'party:party_m4': PartyProfileView,
  'branch:branch_m1': BranchWorkbenchView,
  // 支部端「审核管理」：党建活动加分审批（步骤列表前端合成 + PUT 通过/驳回/转交）
  'branch:branch_m3': PartyScoreApprovalView,
  'party:party_m5': PartyScoreApprovalView,
  // 支部端「我的」：与党员端「我的」复用同一页面
  'branch:branch_m4': PartyProfileView,
  // 支部端「支部管理」：判定所属支部后展示其成员（有下级支部则展示组织树）
  'branch:branch_m5': BranchManageModule,
  'academy:academy_m1': AcademyWorkbenchView,
  // 党委学院端「指标」：审批模板管理就是指标功能，直接复用领导端审批模板管理页面
  'academy:academy_m2': ApprovalTemplateManageView,
  // 党委学院端「审核管理」：党建活动加分审批
  'academy:academy_m3': PartyScoreApprovalView,
  // 党委学院端「我的」：与党员端「我的」复用同一页面
  'academy:academy_m4': PartyProfileView,
  // 党委学院端「学院支部管理」：与支部端同一支部判定逻辑（所属支部 + 下级组织成员）
  'academy:academy_m5': AcademyBranchManageModule,
  'school:school_m1': SchoolOverviewView,
  // 党委学校端「组织成员管理」：复用管理端「组织架构」页面（接真实组织/成员接口）
  'school:school_m2': SchoolOrgAdminView,
  // 党委学校端「系统权限管理」：与管理端「角色权限」复用同一页面（接真实 RBAC 接口）
  'school:school_m3': RolesAdminView,
  // 党委学校端「我的」：与党员端「我的」复用同一页面
  'school:school_m4': PartyProfileView,
  // 党委学校端「岗位管理」：复用管理端「岗位管理」页面（接真实职位接口）
  'school:school_m5': SchoolPositionsAdminView,
  'student:student_home': StudentHomeView,
  'student:student_course': CourseSelectionView,
  'student:student_learning': LearningCenterView,
  'student:student_repair': RepairRequestView,
  'student:student_m1': ScheduleView,
  // 学生端「申请中心」：请假申请与其他申请合并为同一入口，页内用页签切换
  'student:student_m2': StudentApplyCenterView,
  // 学生端「审批指南」：与党员端「我的-审批指南」共用同一面板
  'student:student_guide': StudentApprovalGuideView,
  'student:student_m3': GradesView,
  'student:student_m4': AnnouncementsView,
  'student:student_m5': StudentProfileView,
  'student:student_m6': CounselingBookingView,
  'student:student_m7': SecondClassCreditsView,
  'student:student_m8': SchoolCalendarView,
  'student:student_m9': ViolationQueryView,
  'student:student_m10': FeedbackView,
  // 老师端「工作台」：当前班级切换 + 班级人数 + 待处理审批
  'teacher:teacher_m1': TeacherWorkbenchView,
  // 老师端「请假审批」：原资料端规划中的请假审批迁回老师端，接真实审批接口
  'teacher:teacher_m2': LeaveApprovalView,
  'teacher:teacher_m3': ClassManageView,
  'teacher:teacher_m5': StudentScoresView,
  'teacher:teacher_offering': TeachingOfferingView,
  'teacher:teacher_attendance': CourseAttendanceView,
  // 资料端「综合查询」：学生信息与日常记录
  'archive:archive_m7': StudentRecordsView,
  // 学生档案各分类独立管理页
  'archive:archive_m4': AcademicManageView,
  'archive:archive_m5': ViolationArchiveView,
  'archive:archive_m14': AidArchiveView,
  'archive:archive_m16': RewardRecordManageView,
  'archive:archive_m17': EnrollmentManageView,
  'archive:archive_m18': EnrollmentManageView,
  'archive:archive_m19': ProfileArchiveView,
  'archive:archive_m20': AssessmentManageView,
  'archive:archive_m21': OrgMembershipView,
  'archive:archive_m22': HardshipArchiveView,
  'archive:archive_m23': VolunteerManageView,
  'archive:archive_m24': ReleaseManageView,
  'archive:archive_m25': OrgMembershipView,
  'archive:archive_m26': RoomManageView,
  // 资料端「宿舍管理」：报修受理队列
  'archive:archive_m8': RepairQueueView,
  // 资料端「奖学金及补助」：复用领导端同一页面，接口为真实的 /api/rewardings
  'archive:archive_m1': RewardingManageView,
  'leader:leader_m1': ApprovalInstancesView,
  'school:school_m6': ApprovalInstancesView,
  'leader:leader_m3': LeaderOrgView,
  'leader:leader_m4': PublishAnnouncementView,
  'leader:leader_m5': CalendarManageView,
  'leader:leader_m6': CourseManageView,
  'leader:leader_m7': LeaderAnnouncementManageView,
  'leader:leader_m8': ApprovalTemplateManageView,
  'leader:leader_m9': RewardingManageView,
  'admin:workbench': Workbench,
  'leader:workbench': Workbench,
  'archive:workbench': Workbench,
  'admin:admin_m1': UsersAdminView,
  'admin:admin_m2': RolesAdminView,
  'admin:admin_m3': AdminOrgAdminView,
  'admin:admin_m4': OrganizationCreateManageView,
  'admin:admin_m5': PositionsAdminView,
}

/** PortalModuleRoute 组件。
 * @returns 类型：Element
 */
export default function PortalModuleRoute() {
  const { portalKey, moduleKey } = usePortalParams<{
    portalKey: string
    moduleKey?: string
  }>()
  const portal = getPortal(portalKey)
  // 模块入口同样做角色校验，与 PortalWorkspace 形成双重兜底
  const portalAccess = usePortalAccess(portal?.key)

  if (!portal) {
    return <Navigate to={CAMPUS_PATH} replace />
  }
  if (portalAccess === null) {
    return <PageLoading />
  }
  if (!portalAccess) {
    return <Navigate to={getPortalPath(DEFAULT_PORTAL_KEY)} replace />
  }

  const readyModules = portal.modules.filter((m) => m.status === 'ready')
  const previewModules = portal.modules.filter((m) => m.status === 'preview')
  const pendingModules = portal.modules.filter((m) => m.status === 'pending-api')
  const plannedModules = portal.modules.filter((m) => m.status === 'planned')
  // 可访问模块 = 已开通（ready）+ 预览中（preview，模拟数据）
  const accessibleModules = [...readyModules, ...previewModules]
  const defaultModuleKey = accessibleModules[0]?.key

  // 缺省或非法 moduleKey 时 replace 到第一个可访问模块，避免历史栈残留无效地址
  if (
    defaultModuleKey &&
    (moduleKey === undefined || !accessibleModules.some((m) => m.key === moduleKey))
  ) {
    return <Navigate to={`${getPortalPath(portal.key)}/${defaultModuleKey}`} replace />
  }

  // 有效 moduleKey：渲染对应模块视图
  if (moduleKey && accessibleModules.some((m) => m.key === moduleKey)) {
    const ActiveView = MODULE_VIEWS[`${portal.key}:${moduleKey}`]
    if (ActiveView) {
      return <ActiveView />
    }
  }

  // 没有任何已开通模块：渲染占位页
  return (
    <WorkspacePlaceholder
      name={portal.key}
      pending={pendingModules}
      planned={plannedModules}
    />
  )
}

/** 没有任何已开通模块时的占位页（与原 PortalWorkspace 行为一致） */
function WorkspacePlaceholder({
  name,
  pending,
  planned,
}: {
  name: string
  pending: PortalModule[]
  planned: PortalModule[]
}) {
  const t = useT()
  const displayName = t(`portal.${name}_name`)

  return (
    <div className="workspace-placeholder">
      <div className="workspace-placeholder-icon">
        <AppstoreAddOutlined />
      </div>
      <div className="workspace-placeholder-title">{t('portal.emptyTitle')}</div>
      <p className="workspace-placeholder-desc">
        {t('portal.emptyDesc', { name: displayName })}
      </p>

      {pending.length > 0 && (
        <section className="workspace-module-group">
          <div className="workspace-module-group-title">
            <ApiOutlined />
            {t('portal.groupApiPending')}
          </div>
          <p className="workspace-module-group-hint">{t('portal.apiPendingDesc')}</p>
          <div className="workspace-placeholder-modules">
            {pending.map((m) => (
              <Tag key={m.key} color="orange" className="workspace-placeholder-tag">
                {t(`portal.${m.key}`)}
              </Tag>
            ))}
          </div>
        </section>
      )}

      {planned.length > 0 && (
        <section className="workspace-module-group">
          <div className="workspace-module-group-title">
            <LockOutlined />
            {t('portal.groupPlanned')}
          </div>
          <div className="workspace-placeholder-modules">
            {planned.map((m) => (
              <Tag key={m.key} className="workspace-placeholder-tag">
                {t(`portal.${m.key}`)}
              </Tag>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
