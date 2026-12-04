/**
 * 界面壳顶栏「消息通知」按钮：
 * - 挂载与弹层关闭时查询未读数量 GET /api/notices/unread-count（直连不缓存，展示最新值）；
 * - 点击展开 Popover 时先拉取未读通知（单页 20 条）用于展示，再将全部未读通知标记已读；
 *   因此关闭后再次打开时，已读通知不再出现在弹层中；
 * - 点击未读通知调用 PUT /api/notices/{id}/read 标记已读，并本地同步未读徽标；
 * - 失败静默降级（保留原值 / 展示加载失败文案），401 由全局拦截器统一处理登录态。
 */
import { BellOutlined } from '@ant-design/icons'
import { App as AntdApp, Badge, Button, Empty, List, Popover, Spin, Tag, Tooltip } from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { extractErrorReason } from '../api/common'
import { getUnreadNoticeCount, getUnreadNoticeSummary, markNoticesReadThrough, markNoticeRead, queryNotices } from '../api/notices'
import { useRequestSequence } from '../composables/useRequestSequence'
import type { Notice, UnreadNoticeSummary } from '../api/types/notices'
import { NOTICE_CATEGORY_LABEL_KEYS } from '../config/notices'
import { useT } from '../i18n'
import { useSettingsStore } from '../store/settings'
import { formatDateTime } from '../utils/datetime'
import { useApprovalNoticeNavigation } from '../composables/useApprovalNoticeNavigation'

/** 顶栏通知弹层单页条数（代码要求 12：单页最多 100 行） */
const NOTICE_POPOVER_PAGE_SIZE = 20

/** PortalNoticeBell 组件。
 * @returns 类型：Element
 */
export default function PortalNoticeBell() {
  const openApproval = useApprovalNoticeNavigation()
  const t = useT()
  const locale = useSettingsStore((s) => s.locale)
  const { message } = AntdApp.useApp()
  /** 未读数量（直连接口；查询失败保留原值） */
  const [unread, setUnread] = useState(0)
  /** 弹层内的通知列表 */
  const [notices, setNotices] = useState<Notice[]>([])
  /** 各分类未读统计（用于弹层标题下的分类数量） */
  const [summary, setSummary] = useState<UnreadNoticeSummary | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const unreadRequests = useRequestSequence()
  const panelRequests = useRequestSequence()

  /** 查询未读数量；失败静默保留原值，不打断顶栏使用 */
  const refreshUnread = useCallback(async () => {
    const isCurrent = unreadRequests.begin()
    try {
      const count = await getUnreadNoticeCount()
      if (isCurrent()) setUnread(count)
    } catch {
      // 未读数获取失败保留原值（401 由全局拦截器处理登录态）
    }
  }, [unreadRequests])

  useEffect(() => {
    void refreshUnread()
    return () => {
      unreadRequests.invalidate()
    }
  }, [refreshUnread, unreadRequests])

  /** 展开弹层：先拉取未读通知用于展示，再将全部未读通知标记已读 */
  const openPanel = async () => {
    const isCurrent = panelRequests.begin()
    unreadRequests.invalidate()
    setOpen(true)
    setLoading(true)
    setLoadFailed(false)
    let unreadSummary: UnreadNoticeSummary | null = null
    try {
      const [res, summaryResult] = await Promise.all([
        queryNotices(
          { page: 1, page_size: NOTICE_POPOVER_PAGE_SIZE, is_read: false },
          true,
        ),
        // 分类统计仅用于展示，接口不可用时静默降级，不影响通知列表
        getUnreadNoticeSummary().catch(() => null),
      ])
      if (!isCurrent()) return
      unreadSummary = summaryResult
      setSummary(summaryResult)
      setNotices(res.data)
    } catch {
      if (isCurrent()) setLoadFailed(true)
      return
    } finally {
      if (isCurrent()) setLoading(false)
    }
    try {
      // 优先使用 read-through：按统计接口给出的最大未读编号一次性标记，
      // 避免未读数量较多时逐条分页查询与批量 PUT。
      if (unreadSummary?.through_id != null) {
        await markNoticesReadThrough({ through_id: unreadSummary.through_id })
      }
      if (isCurrent()) setNotices((prev) => prev.map((item) => ({ ...item, is_read: true })))
    } catch (err) {
      if (isCurrent() && !axios.isCancel(err) && !(axios.isAxiosError(err) && err.response?.status === 401)) {
        message.error(extractErrorReason(err, t))
      }
    }
    if (!isCurrent()) return
    void refreshUnread()
  }

  /** 关闭弹层：刷新未读数量，让弹层内标记已读后的徽标与后端一致 */
  const closePanel = () => {
    panelRequests.invalidate()
    setOpen(false)
    void refreshUnread()
  }

  /** 点击未读通知标记已读，并同步本地列表与徽标 */
  const handleRead = async (notice: Notice) => {
    if (notice.is_read) return
    const isCurrent = unreadRequests.begin()
    try {
      await markNoticeRead(notice.id)
      if (!isCurrent()) return
      setNotices((prev) =>
        prev.map((item) => (item.id === notice.id ? { ...item, is_read: true } : item)),
      )
      setUnread((prev) => Math.max(0, prev - 1))
    } catch {
      // 标记失败保持现状，关闭弹层时刷新未读数兜底
    }
  }

  const popoverContent = (
    <div className="notice-popover">
      <div className="notice-popover-title">{t('notice.title')}</div>
      {summary && summary.total > 0 && !loading && (
        <div className="notice-summary">
          {(['system', 'approval', 'announcement'] as const).map((category) =>
            summary[category] > 0 ? (
              <Tag key={category} color="blue">
                {t(NOTICE_CATEGORY_LABEL_KEYS[category])} {summary[category]}
              </Tag>
            ) : null,
          )}
        </div>
      )}
      {loading ? (
        <div className="notice-popover-state">
          <Spin size="small" />
        </div>
      ) : loadFailed ? (
        <div className="notice-popover-state">{t('common.loadFailed')}</div>
      ) : notices.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('notice.empty')} />
      ) : (
        <List
          size="small"
          className="notice-list"
          dataSource={notices}
          renderItem={(item) => (
            <List.Item
              className={item.is_read ? '' : 'notice-item-unread'}
              title={item.is_read ? undefined : t('notice.readHint')}
              onClick={() => {
                void handleRead(item)
                if (item.category === 'approval') {
                  closePanel()
                  void openApproval(item)
                }
              }}
            >
              <div className="notice-item-body">
                <div className="notice-item-content">{item.content}</div>
                <div className="notice-item-meta">
                  <Tag color="blue">{t(NOTICE_CATEGORY_LABEL_KEYS[item.category])}</Tag>
                  <span className="notice-item-time">{formatDateTime(item.created_at, locale)}</span>
                </div>
                <div className="notice-item-actions">
                  {item.category === 'approval' && <Button type="link" size="small" onClick={(e) => {
                    e.stopPropagation()
                    void handleRead(item)
                    closePanel()
                    void openApproval(item)
                  }}>{t('portal.party_m5')}</Button>}
                </div>
              </div>
              {!item.is_read ? <span className="notice-item-dot" /> : null}
            </List.Item>
          )}
        />
      )}
    </div>
  )

  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={(next) => {
        if (next) void openPanel()
        else closePanel()
      }}
      placement="bottomRight"
      content={popoverContent}
    >
      <Badge count={unread} size="small" offset={[-4, 4]}>
        <Tooltip title={t('notice.title')}>
          <Button type="text" className="header-icon-btn" aria-label={t('notice.title')} icon={<BellOutlined />} />
        </Tooltip>
      </Badge>
    </Popover>
  )
}
