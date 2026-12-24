import { Empty, Grid, Pagination, Spin, Table } from 'antd'
import type { ColumnType, TableProps } from 'antd/es/table'
import type { Key, ReactNode } from 'react'
import { useT } from '../i18n'
import './ResponsiveTable.css'

// 卡片和表格共享同一组扁平字段及操作。嵌套列、合并单元格和本地分页使用原生 Table。
export type ListColumn<T extends object> = Omit<ColumnType<T>, 'title' | 'dataIndex' | 'render'> & {
  key: string
  title: string
  dataIndex?: Extract<keyof T, string>
  render?: (...args: Parameters<NonNullable<ColumnType<T>['render']>>) => ReactNode
}

interface Props<T extends object> extends Pick<TableProps<T>, 'onRow' | 'size' | 'scroll' | 'sticky'> {
  rowKey: Extract<keyof T, string>
  dataSource: readonly T[]
  columns: ListColumn<T>[]
  loading: boolean
  locale: { emptyText: string }
  pagination: NonNullable<TableProps<T>['pagination']>
  onDetail?: (row: T) => void
}

export default function ResponsiveTable<T extends object>({ onDetail, ...props }: Props<T>) {
  const screens = Grid.useBreakpoint()
  const t = useT()
  if (screens.md !== false) return <Table<T> {...props} />
  const { columns, dataSource, loading, pagination, rowKey, locale } = props
  return (
    <Spin spinning={loading}>
      <div className="record-cards">
        {!loading && !dataSource.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={locale.emptyText} />}
        {dataSource.map((row, index) => (
          <article key={row[rowKey] as Key} className="record-card">
            <dl>
              {columns.map(column => {
                const value = column.dataIndex ? row[column.dataIndex] : undefined
                return (
                  <div key={column.key}>
                    <dt>{column.title}</dt>
                    <dd>{column.render ? column.render(value, row, index) : String(value ?? '—')}</dd>
                  </div>
                )
              })}
            </dl>
            {onDetail && <button className="record-detail" onClick={() => onDetail(row)} type="button">
              {t('common.viewDetails')}
            </button>}
          </article>
        ))}
        {pagination && !!pagination.total && (
          <Pagination {...pagination} size="small" showLessItems showQuickJumper={false} />
        )}
      </div>
    </Spin>
  )
}
