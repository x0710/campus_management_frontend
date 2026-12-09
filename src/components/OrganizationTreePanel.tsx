import { Spin, Tree, type TreeProps } from 'antd'
import type { ReactNode } from 'react'
import ErrorState from './ErrorState'
import OrgTreeSearchBox from './OrgTreeSearchBox'

interface Props extends Pick<TreeProps, 'treeData' | 'expandedKeys' | 'onExpand' | 'onSelect'> {
  title: string
  actions: ReactNode
  loading: boolean
  error: string | null
  onRetry?: () => void
  search: string
  onSearch: (value: string) => void
  selectedId: number | null
  emptyState?: ReactNode
}

export default function OrganizationTreePanel({
  title, actions, loading, error, onRetry, search, onSearch, emptyState,
  selectedId, treeData, expandedKeys, onExpand, onSelect,
}: Props) {
  return (
    <section className="panel-card org-tree-card">
      <header className="panel-card-header">
        <h3 className="panel-card-title">{title}</h3>
        {actions}
      </header>
      <div className="panel-card-body">
        {error ? <ErrorState message={error} onRetry={onRetry} /> : (
          <>
            <OrgTreeSearchBox value={search} onChange={onSearch} />
            <Spin spinning={loading}>
              {(!loading && emptyState) || (
                <Tree
                  key={treeData?.length ? 'tree-loaded' : 'tree-empty'}
                  treeData={treeData}
                  expandedKeys={expandedKeys}
                  selectedKeys={selectedId === null ? [] : [selectedId]}
                  onExpand={onExpand}
                  onSelect={onSelect}
                  showLine
                  blockNode
                />
              )}
            </Spin>
          </>
        )}
      </div>
    </section>
  )
}
