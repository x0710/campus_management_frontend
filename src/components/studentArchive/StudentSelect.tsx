/**
 * 学生选择下拉框（可复用）。
 *
 * 用途：在新增/编辑弹窗内直接输入学号或姓名筛选学生并选中，
 * 替代「先点击选择学生按钮、再在弹出的列表里筛选」的两步操作。
 * 接口：GET /api/students（keyword 按姓名或学号模糊匹配，走会话缓存）。
 * 交互：关键词输入防抖 300ms 后再请求，避免逐字触发（代码要求 26）；
 *       下拉选项最多 20 条，编辑回填时用已选学生或用户姓名兜底展示。
 */
import { Select, Spin } from 'antd'
import type { CSSProperties } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { queryStudents } from '../../api/students'
import type { StudentInfo } from '../../api/types/students'
import { useUserNames } from '../../composables/useUserNames'
import { useT } from '../../i18n'

/** 输入防抖时长（毫秒） */
const SEARCH_DEBOUNCE_MS = 300
/** 下拉选项条数上限 */
const OPTION_LIMIT = 20

/**
 * 学生选择下拉框。
 * @param props 类型：{ value?: number | null; onChange?: (uid: number | null, student?: StudentInfo | null) => void; initialStudent?: StudentInfo | null; placeholder?: string; disabled?: boolean; style?: CSSProperties }；默认值：无；是否必填：无
 * @returns 类型：Element
 */
export default function StudentSelect({
  value,
  onChange,
  initialStudent,
  placeholder,
  disabled,
  style,
}: {
  /** 当前选中的用户 ID（可为空） */
  value?: number | null
  /** 选中回调：回传用户 ID 与学生信息（清空时为 null） */
  onChange?: (uid: number | null, student?: StudentInfo | null) => void
  /** 已选学生（编辑回填时用于直接展示姓名与学号） */
  initialStudent?: StudentInfo | null
  /** 占位文案 */
  placeholder?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 容器样式 */
  style?: CSSProperties
}) {
  const t = useT()
  const [students, setStudents] = useState<StudentInfo[]>([])
  const [loading, setLoading] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requests = useRef(0)
  // 编辑回填时按用户 ID 解析姓名，避免直接展示裸 ID
  const names = useUserNames(value ? [value] : [])

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  /**
   * 按关键词查询学生（空关键词返回首批学生，便于直接展开选择）。
   * @param keyword 类型：string；默认值：无；是否必填：必填
   * @returns 类型：Promise<void>
   */
  const load = async (keyword: string) => {
    const seq = ++requests.current
    setLoading(true)
    try {
      const result = await queryStudents({
        page: 1,
        page_size: OPTION_LIMIT,
        ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
      })
      if (seq === requests.current) setStudents(result.data)
    } catch {
      if (seq === requests.current) setStudents([])
    } finally {
      if (seq === requests.current) setLoading(false)
    }
  }

  /**
   * 输入关键词：防抖后再请求，避免逐字触发（代码要求 26）。
   * @param keyword 类型：string；默认值：无；是否必填：必填
   * @returns 类型：void
   */
  const handleSearch = (keyword: string) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      void load(keyword)
    }, SEARCH_DEBOUNCE_MS)
  }

  /** 下拉选项：查询结果 + 当前已选但不在结果中的兜底项 */
  const options = useMemo(() => {
    const items = students.map((student) => ({
      value: student.user_id,
      label: `${student.name?.trim() || t('common.unknown')}（${student.student_no}）`,
    }))
    if (value != null && !items.some((item) => item.value === value)) {
      const label =
        initialStudent && initialStudent.user_id === value
          ? `${initialStudent.name?.trim() || t('common.unknown')}（${initialStudent.student_no}）`
          : names.get(value)
            ? `${names.get(value)}（ID：${value}）`
            : `ID：${value}`
      items.unshift({ value, label })
    }
    return items
  }, [students, value, initialStudent, names, t])

  return (
    <Select<number>
      showSearch
      allowClear
      filterOption={false}
      value={value ?? undefined}
      options={options}
      disabled={disabled}
      placeholder={placeholder ?? t('studentArchiveManage.studentSearchPlaceholder')}
      notFoundContent={loading ? <Spin size="small" /> : undefined}
      onSearch={handleSearch}
      onOpenChange={(open) => {
        if (open && students.length === 0) void load('')
      }}
      onChange={(uid) => {
        const picked =
          students.find((student) => student.user_id === uid) ??
          (initialStudent && initialStudent.user_id === uid ? initialStudent : null)
        onChange?.(uid ?? null, picked)
      }}
      style={{ width: '100%', ...style }}
    />
  )
}
