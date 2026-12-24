/** 学习中心的四个页签分别加载，保留已打开页签的筛选和表单状态。 */
import { Tabs } from 'antd'
import { lazy, Suspense } from 'react'
import PageLoading from '../../components/PageLoading'
import { useT } from '../../i18n'

const CreditsPanel = lazy(() => import('./learning/CreditsPanel'))
const TasksPanel = lazy(() => import('./learning/TasksPanel'))
const AssignmentsPanel = lazy(() => import('./learning/AssignmentsPanel'))
const SchedulesPanel = lazy(() => import('./learning/SchedulesPanel'))

export default function LearningCenterView() {
  const t = useT()
  return (
    <div className="data-page-view learning-center-view">
      <section className="panel-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">{t('learningCenter.title')}</h3>
        </header>
        <div className="panel-card-body learning-center-body">
          <Tabs items={[
            { key: 'credits', label: t('learningCenter.tabCredits'), children: <CreditsPanel /> },
            { key: 'tasks', label: t('learningCenter.tabTasks'), children: <TasksPanel /> },
            { key: 'assignments', label: t('learningCenter.tabAssignments'), children: <AssignmentsPanel /> },
            { key: 'schedules', label: t('learningCenter.tabSchedules'), children: <SchedulesPanel /> },
          ].map(item => ({
            ...item,
            children: <Suspense fallback={<PageLoading />}>{item.children}</Suspense>,
          }))} />
        </div>
      </section>
    </div>
  )
}
