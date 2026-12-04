/**
 * 组织树搜索框（可复用组件，代码要求 1、26）：
 * 输入草稿保留在本组件内部，停顿 ORG_SEARCH_DEBOUNCE_MS 后才把关键词提交给宿主，
 * 避免「每敲一个字符就重建整棵组织树、重渲染整页」。
 */
import { SearchOutlined } from '@ant-design/icons'
import { Input } from 'antd'
import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { ORG_SEARCH_DEBOUNCE_MS } from '../config/organization'
import { useT } from '../i18n'

interface OrgTreeSearchBoxProps {
  /** 已提交的搜索词（必填，受控；外部清空或恢复状态时同步回输入框） */
  value: string
  /** 搜索词变化回调（必填，防抖后或回车/点击搜索时调用） */
  onChange: (value: string) => void
  /** 占位文案（可选，默认复用「搜索组织」提示） */
  placeholder?: string
  /** 尺寸（可选，默认 'small'，用于组织树顶部） */
  size?: 'small' | 'middle'
}

/**
 * 组织树搜索框：防抖提交关键词，回车 / 点击搜索按钮立即提交。
 * @param props 见 OrgTreeSearchBoxProps（value / onChange 必填）
 * @returns 组织树搜索输入框
 */
export default function OrgTreeSearchBox({
  value,
  onChange,
  placeholder,
  size = 'small',
}: OrgTreeSearchBoxProps) {
  const t = useT()
  const [draft, setDraft] = useState(value)

  // 外部重置关键词（如搜索定位后清空过滤）时同步输入框；用户输入过程中不覆盖草稿。
  useEffect(() => {
    setDraft(value)
  }, [value])

  useEffect(() => {
    const timer = window.setTimeout(() => onChange(draft), ORG_SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, onChange])

  return (
    <Input.Search
      allowClear
      size={size}
      style={{ marginBottom: 8 }}
      prefix={<SearchOutlined />}
      placeholder={placeholder ?? t('adminOrg.searchPlaceholder')}
      value={draft}
      onChange={(e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value)}
      onSearch={(v: string) => onChange(v)}
    />
  )
}
