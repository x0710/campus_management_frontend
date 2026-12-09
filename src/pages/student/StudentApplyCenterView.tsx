/**
 * 学生端「申请中心」：把请假申请与通用申请合并到同一个页面。
 *
 * 合并方式：
 *   - 「请假申请」页签直接复用 LeaveApplyView（请假接口、时间冲突预检、本人请假记录）；
 *   - 「其他申请」页签复用 StudentApplicationView（审批模板 + 事由 + 附件，不启用加分）；
 *   - 当前页签写入 URL（?tab=leave|general），刷新、从申请详情返回时仍停留在原页签。
 *
 * 两个子页面各自包含「提交表单 + 我的记录」，侧栏只保留一个入口，避免菜单里出现两条同类申请。
 */
import { Tabs } from 'antd'
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import {
  isStudentApplyTab,
  STUDENT_APPLY_DEFAULT_TAB,
  STUDENT_APPLY_TAB_GENERAL,
  STUDENT_APPLY_TAB_LEAVE,
  STUDENT_APPLY_TAB_QUERY_KEY,
} from '../../config/studentApplication'
import { useT } from '../../i18n'
import LeaveApplyView from './LeaveApplyView'
import StudentApplicationView from './StudentApplicationView'

/**
 * 学生端：申请中心（请假申请 / 其他申请）
 * @returns 类型：Element
 */
export default function StudentApplyCenterView() {
  const t = useT()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get(STUDENT_APPLY_TAB_QUERY_KEY)
  const activeTab = isStudentApplyTab(tabParam) ? tabParam : STUDENT_APPLY_DEFAULT_TAB

  /**
   * 切换页签：只更新 tab 查询参数，保留 URL 上的其他参数。
   * 使用 replace 避免每次切换都在浏览器历史中留下一条记录。
   * @param key 类型：string；默认值：无；是否必填：必填（antd Tabs 的页签 key）
   */
  const onTabChange = useCallback(
    (key: string) => {
      const next = new URLSearchParams(searchParams)
      next.set(STUDENT_APPLY_TAB_QUERY_KEY, key)
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  return (
    <div className="student-view">
      <Tabs
        activeKey={activeTab}
        onChange={onTabChange}
        items={[
          {
            key: STUDENT_APPLY_TAB_LEAVE,
            label: t('studentApply.tabLeave'),
            children: <LeaveApplyView />,
          },
          {
            key: STUDENT_APPLY_TAB_GENERAL,
            label: t('studentApply.tabGeneral'),
            children: <StudentApplicationView />,
          },
        ]}
      />
    </div>
  )
}
