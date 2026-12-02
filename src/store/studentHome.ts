/**
 * 学生端主页个人偏好 store。
 *
 * 仅保存在浏览器 localStorage：记录学生从左侧菜单中挑选的常用功能 key（最多 4 个）。
 * 与业务数据无关，因此不随登录用户变化清理；页面会过滤掉当前门户不存在或已隐藏的模块。
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import {
  STUDENT_QUICK_MODULE_DEFAULTS,
  STUDENT_QUICK_MODULE_LIMIT,
} from '../config/studentHome'

interface StudentHomeState {
  /** 已选择的常用功能模块 key */
  quickModuleKeys: string[]
  /**
   * 保存常用功能选择（自动截断到上限）
   * @param keys 类型：string[]；默认值：无；是否必填：必填
   */
  setQuickModuleKeys: (keys: string[]) => void
}

/** 常用功能选择，持久化到 localStorage（key: campus-student-home） */
export const useStudentHomeStore = create<StudentHomeState>()(
  persist(
    (set) => ({
      quickModuleKeys: [...STUDENT_QUICK_MODULE_DEFAULTS],
      setQuickModuleKeys: (keys) =>
        set({ quickModuleKeys: keys.slice(0, STUDENT_QUICK_MODULE_LIMIT) }),
    }),
    {
      name: 'campus-student-home',
      version: 1,
    },
  ),
)
