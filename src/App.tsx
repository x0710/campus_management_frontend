/**
 * 应用路由定义与路由守卫。
 * LOGIN_PATH 为公开登录页；业务路由统一经过 RequireAuth 守卫。
 * 站点根路径是登录后的角色解析页，根据当前用户任职跳转到对应门户；
 * 所有门户路径由 APP_BASE 派生。
 */

import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation, Outlet } from 'react-router'
import ForcePasswordChangeModal from './components/ForcePasswordChangeModal'
import { CAS_CALLBACK_PATH } from './config/auth'
import { CAMPUS_PATH, ENABLED_PORTAL_PATHS, LOGIN_PATH, PORTAL_PATHS, migrateLegacyPath } from './config/routes'
import { BULK_ADD_MEMBERS_ROUTE } from './config/bulkMembers'
import { STUDENT_IMPORT_ROUTE } from './config/studentImport'
import LoginPage from './pages/LoginPage'
import CasCallbackPage from './pages/CasCallbackPage'
import PortalModuleRoute from './pages/main/PortalModuleRoute'
import PortalRedirect from './pages/main/PortalRedirect'
import PageLoading from './components/PageLoading'
import { useTokenExpiryLogout } from './hooks/useTokenExpiryLogout'
import { useAuthStore } from './store/auth'

const ApprovalInstanceDetailPage = lazy(() => import('./pages/main/ApprovalInstanceDetailPage'))
const PortalWorkspace = lazy(() => import('./pages/main/PortalWorkspace'))

const AnnouncementDetailPage = lazy(() => import('./pages/main/AnnouncementDetailPage'))
const PartyScoreApprovalDetailPage = lazy(
  () => import('./pages/party/PartyScoreApprovalDetailPage'),
)
const PartyScoreDetailPage = lazy(
  () => import('./pages/party/PartyScoreDetailPage'),
)
const AdminFeedbackView = lazy(() => import('./pages/admin/AdminFeedbackView'))
const FeedbackView = lazy(() => import('./pages/student/FeedbackView'))
const AnnouncementEditorPage = lazy(() => import('./pages/leader/AnnouncementEditorPage'))
const ApprovalTemplateDetailPage = lazy(
  () => import('./pages/leader/ApprovalTemplateDetailPage'),
)
const MemberDetailPage = lazy(() => import('./pages/leader/MemberDetailPage'))
const BulkAddMembersView = lazy(() => import('./pages/admin/BulkAddMembersView'))
const StudentImportView = lazy(() => import('./pages/archive/StudentImportView'))
const StudentDailyTopicView = lazy(() => import('./pages/student/StudentDailyTopicView'))
const StudentApplicationDetailPage = lazy(
  () => import('./pages/student/StudentApplicationDetailPage'),
)
const StudentForumView = lazy(() => import('./pages/student/StudentForumView'))
const StudentForumCreateView = lazy(() => import('./pages/student/StudentForumCreateView'))
const StudentForumPostView = lazy(() => import('./pages/student/StudentForumPostView'))
const LeaveDetailPage = lazy(() => import('./pages/leave/LeaveDetailPage'))


/**
 * 路由守卫组件。
 * 无入参；未登录时返回跳转 LOGIN_PATH 的 Navigate 元素，
 * 已登录时渲染子路由出口 Outlet。
 */
function RequireAuth() {
  const token = useAuthStore((s) => s.token)
  const location = useLocation()

  if (!token) {
    return <Navigate to={LOGIN_PATH} replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
  }
  return <Outlet key={token} />
}

/** 旧书签和持久化返回位置统一迁移，保留页面参数与路由状态。 */
function LegacyRouteRedirect() {
  const location = useLocation()
  const current = `${location.pathname}${location.search}${location.hash}`
  const to = migrateLegacyPath(current)
  return <Navigate to={to === current ? CAMPUS_PATH : to} replace state={location.state} />
}

/** App 组件。
 * @returns 类型：Element
 */
export default function App() {
  const { pathname } = useLocation()
  const isCasCallback = pathname.replace(/\/+$/, '') === CAS_CALLBACK_PATH
  // 全局 Token 过期监听：到期直接退出登录（跳回登录页），不向后端发请求
  useTokenExpiryLogout()
  return (
    <>
      {/* 首次登录强制改密：根级常驻，只要登录态要求改密就覆盖全站且不可关闭 */}
      {!isCasCallback && <ForcePasswordChangeModal />}
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path={LOGIN_PATH} element={<LoginPage />} />
        <Route path={CAS_CALLBACK_PATH} element={<CasCallbackPage />} />
        {['/', '/login', '/home', '/campus', '/campus/login', '/portal/:portalKey/*']
          .filter((path) => ![CAMPUS_PATH, LOGIN_PATH, ...Object.values(PORTAL_PATHS)].includes(path))
          .map((path) => <Route key={path} path={path} element={<LegacyRouteRedirect />} />)}

        {/* 受保护路由：统一由 RequireAuth 守卫 */}
        <Route element={<RequireAuth />}>
          {/* 登录后默认入口：根据角色跳转对应门户 */}
          <Route path={CAMPUS_PATH} element={<PortalRedirect />} />

          {/* 工作端布局：以 PortalWorkspace 作为「界面壳」（顶栏 + 侧栏 + 内容区），
              其下子路由共享同一侧栏菜单——切换模块或进入公告详情时侧栏不变，
              仅内容区替换。不同 portalKey 渲染对应门户的菜单。
              只注册当前项目提供的门户：不属于本项目的门户连路由都不存在。 */}
          {ENABLED_PORTAL_PATHS.map((path) => (
            <Route key={path} path={path} element={<PortalWorkspace />}>
              {/* 门户入口跳转到首个已开通模块 */}
              <Route index element={<PortalModuleRoute />} />
              {/* 各门户共享模块与详情路由 */}
              <Route path=":moduleKey" element={<PortalModuleRoute />} />
              {/* 顶栏全局入口：问题上报（独立于门户模块列表，所有已登录用户可进入） */}
              <Route path="feedback" element={path === PORTAL_PATHS.admin ? <AdminFeedbackView /> : <FeedbackView />} />
              {/* 学生端主页派生页面：每日话题完整内容 / 校园论坛列表与帖子详情，
                  沿用同一界面壳与侧栏，仅内容区替换（侧栏继续高亮「主页」） */}
              <Route path="daily-topic" element={<StudentDailyTopicView />} />
              <Route path="forum" element={<StudentForumView />} />
              {/* 发布帖子独立页面：必须先于 forum/:postId 声明，避免 new 被当作帖子 ID */}
              <Route path="forum/new" element={<StudentForumCreateView />} />
              <Route path="forum/:postId" element={<StudentForumPostView />} />
              {/* 请假详情独立页面：学生查看/撤回/删除，教师审批（参照党建审批详情布局） */}
              <Route path="approval-instances/score/:scoreId" element={<ApprovalInstanceDetailPage />} />
              <Route path="approval-instances/:instanceId" element={<ApprovalInstanceDetailPage />} />
              <Route path="leaves/:leaveId" element={<LeaveDetailPage />} />
              <Route path="leave-approvals/:stepId" element={<LeaveDetailPage />} />
              {/* 学生端「我的申请」详情：列表双击或点「查看」进入，沿用同一界面壳与侧栏
                  （?from=<moduleKey>），展示申请内容、审批流转并可撤回审核中的申请 */}
              <Route path="applications/:applicationId" element={<StudentApplicationDetailPage />} />
              {/* 公告新建（必须先于 :id 声明，避免 /announcements/new 被当作 id="new" 匹配） */}
              <Route path="announcements/new" element={<AnnouncementEditorPage />} />
              {/* 公告编辑：带 id，走 GET/PATCH /api/announcements/{id} */}
              <Route path="announcements/:id/edit" element={<AnnouncementEditorPage />} />
              {/* 公告详情，沿用同一界面壳与侧栏 */}
              <Route path="announcements/:id" element={<AnnouncementDetailPage />} />
              {/* 党建活动加分审批详情：双击审核列表整行或操作列进入，
                  沿用同一界面壳与侧栏（?from=<moduleKey>&action=<动作>） */}
              <Route
                path="party-score-approvals/:stepId"
                element={<PartyScoreApprovalDetailPage />}
              />
              {/* 党员端成绩申报详情：首页「近期记录」点击进入，
                  沿用同一界面壳与侧栏（?from=<moduleKey>） */}
              <Route path="party-scores/:id" element={<PartyScoreDetailPage />} />
              {/* 审批指标（审批模板）详情：党委支部端「指标」列表双击进入，
                  沿用同一界面壳与侧栏（?from=<moduleKey>） */}
              <Route
                path="approval-templates/:id"
                element={<ApprovalTemplateDetailPage />}
              />
              {/* 成员详情：领导端组织概览/老师端班级管理/党委各端支部管理/管理端组织架构/
                  学校端组织管理点击成员进入，沿用同一界面壳与侧栏（?from=<moduleKey>） */}
              <Route path="organization-members/:uid" element={<MemberDetailPage />} />
              {/* 批量添加新成员：组织成员管理左侧组织树「新建组织」旁按钮进入，
                  页内同时查看组织 / 身份 / 系统角色三张对照表与样表（?from=<moduleKey>） */}
              <Route path={BULK_ADD_MEMBERS_ROUTE} element={<BulkAddMembersView />} />
              {/* 学生档案批量导入：从资料端「综合查询」的「批量导入」按钮进入，
                  页内查看填写说明 / 枚举对照、下载模板、上传分析、预检并提交（?from=<moduleKey>） */}
              <Route path={STUDENT_IMPORT_ROUTE} element={<StudentImportView />} />
              <Route path="*" element={<Navigate to={path} replace />} />
            </Route>
          ))}

          {/* 未匹配的已登录地址统一回到角色解析页 */}
          <Route path="*" element={<LegacyRouteRedirect />} />
        </Route>
      </Routes>
      </Suspense>
    </>
  )
}
