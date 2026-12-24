import { SettingOutlined } from '@ant-design/icons'
import { Button, Checkbox, Grid, Popover, Segmented, Space } from 'antd'
import { useState } from 'react'
import { useT } from '../i18n'
import type { ListColumn } from './ResponsiveTable'

/** 仅改变桌面表格，固定列始终可见，移动端展示完整字段。 */
export function useTableDisplay<T extends object>(columns: ListColumn<T>[]) {
  const t = useT()
  const screens = Grid.useBreakpoint()
  const [size, setSize] = useState<'small' | 'middle' | 'large'>('middle')
  const [hidden, setHidden] = useState<string[]>([])
  const mobile = screens.md === false
  const visible = mobile ? columns : columns.filter(c => !hidden.includes(c.key))
  const content = (
    <Space orientation="vertical">
      <Segmented value={size} onChange={setSize} options={[
        { value: 'small', label: t('common.compact') },
        { value: 'middle', label: t('common.normal') },
        { value: 'large', label: t('common.spacious') },
      ]} />
      {columns.filter(c => !c.fixed).map(c => (
        <Checkbox key={c.key} checked={!hidden.includes(c.key)}
          onChange={e => setHidden(e.target.checked ? hidden.filter(key => key !== c.key) : [...hidden, c.key])}>
          {c.title}
        </Checkbox>
      ))}
      <Button size="small" onClick={() => { setHidden([]); setSize('middle') }}>{t('common.resetFilters')}</Button>
    </Space>
  )
  return {
    props: { columns: visible, size, scroll: { x: visible.reduce((sum, c) => sum + Number(c.width), 0) } },
    controls: mobile ? null : (
      <Popover title={t('common.tableSettings')} trigger="click" content={content} placement="bottomRight">
        <Button aria-label={t('common.tableSettings')} icon={<SettingOutlined />} />
      </Popover>
    ),
  }
}
