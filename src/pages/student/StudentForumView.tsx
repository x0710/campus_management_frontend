/**
 * 学生端「校园论坛」独立页面。
 *
 * 主页论坛区只展示最近 3 条帖子，点击「进入论坛」后进入本页浏览完整列表。
 * 数据来源：GET /api/happywall/posts（支持分类筛选与服务端分页）；
 * 评论数通过 GET /api/happywall/posts/comments/batch 批量读取，与回应数一起展示在列表项底部。
 * 有 happywall.post.create 权限时可点击「发布帖子」进入独立发布页（forum/new）。
 * 点击任意帖子进入帖子详情页查看正文与评论。
 */
import {
  ArrowLeftOutlined,
  MessageOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import {
  Button,
  Empty,
  Pagination,
  Skeleton,
  Tabs,
  Tag,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import { batchQueryHappywallComments, queryHappywallPosts } from '../../api/happywall'
import type {
  HappywallPostCategory,
  HappywallPostDto,
} from '../../api/types/happywall'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_CATEGORY_COLORS,
  HAPPYWALL_PERMISSIONS,
  HAPPYWALL_POST_CATEGORIES,
  STUDENT_FORUM_CREATE_ROUTE,
  STUDENT_FORUM_PAGE_SIZE,
  STUDENT_FORUM_ROUTE,
  STUDENT_HOME_MODULE_KEY,
} from '../../config/studentHome'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { formatDateTime } from '../../utils/datetime'
import { useSettingsStore } from '../../store/settings'
import ErrorState from '../../components/ErrorState'
import HappywallNicknameButton from '../../components/HappywallNicknameButton'

/** 分类筛选值：all 表示不筛选 */
type CategoryFilter = HappywallPostCategory | 'all'

/** StudentForumView 组件。
 * @returns 类型：Element
 */
export default function StudentForumView() {
  const t = useT()
  const navigate = useNavigate()
  const locale = useSettingsStore((s) => s.locale)
  const { portalKey } = usePortalParams<{ portalKey: string }>()
  const basePath = getPortalPath(portalKey)

  const [category, setCategory] = useState<CategoryFilter>('all')
  const [page, setPage] = useState(1)
  const [posts, setPosts] = useState<HappywallPostDto[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const forceRef = useRef(false)
  // 各帖子的评论数（批量评论接口返回的 total；读取失败时回退 0）
  const [commentTotals, setCommentTotals] = useState<Record<number, number>>({})

  const { can } = useUserPermissions()
  const canCreatePost = can(HAPPYWALL_PERMISSIONS.createPost)

  const load = useCallback(async () => {
    const force = forceRef.current
    forceRef.current = false
    setLoading(true)
    setError(null)
    try {
      const result = await queryHappywallPosts(
        {
          page,
          page_size: STUDENT_FORUM_PAGE_SIZE,
          ...(category === 'all' ? {} : { category }),
        },
        force,
      )
      setPosts(result.data ?? [])
      setTotal(result.total ?? 0)
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) return
      setError(extractErrorReason(err, t))
    } finally {
      setLoading(false)
    }
  }, [category, page, t])

  useEffect(() => {
    void load()
  }, [load, reloadKey])

  // 批量读取当前页帖子的评论总数（每帖取 1 条评论即可拿到 total），失败不影响帖子列表展示
  useEffect(() => {
    if (posts.length === 0) {
      setCommentTotals({})
      return
    }
    let cancelled = false
    void batchQueryHappywallComments(
      posts.map((post) => post.id),
      { page: 1, page_size: 1 },
    )
      .then((items) => {
        if (cancelled) return
        const totals: Record<number, number> = {}
        items.forEach((item, index) => {
          const postId = item.id ?? posts[item.index]?.id ?? posts[index]?.id
          if (postId !== undefined && item.data) totals[postId] = item.data.total
        })
        setCommentTotals(totals)
      })
      .catch(() => {
        if (!cancelled) setCommentTotals({})
      })
    return () => {
      cancelled = true
    }
  }, [posts])

  /** 切换分类时回到第一页 */
  const changeCategory = (next: string) => {
    setCategory(next as CategoryFilter)
    setPage(1)
  }

  /** 刷新当前分类（绕过会话缓存） */
  const refresh = () => {
    forceRef.current = true
    setReloadKey((key) => key + 1)
  }

  /** 进入独立发布页（不再使用弹窗） */
  const openComposer = () => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}/${STUDENT_FORUM_CREATE_ROUTE}`)
  }

  const backHome = () => {
    navigate(`${basePath}/${STUDENT_HOME_MODULE_KEY}`)
  }

  const openPost = (postId: number) => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}/${postId}`)
  }

  return (
    <div className="student-view student-forum-view">
      <section className="panel-card student-forum-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.forumTitle')}
          </h3>
          <div className="student-forum-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={backHome}>
              {t('studentHome.backHome')}
            </Button>
            {canCreatePost && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openComposer}>
                {t('studentHome.postCreate')}
              </Button>
            )}
            <HappywallNicknameButton />
            <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          <Tabs
            className="student-forum-tabs"
            activeKey={category}
            onChange={changeCategory}
            items={[
              { key: 'all', label: t('studentHome.forumAll') },
              ...HAPPYWALL_POST_CATEGORIES.map((value) => ({
                key: value,
                label: t(`studentHome.category_${value}`),
              })),
            ]}
          />

          {error ? (
            <ErrorState message={error} onRetry={refresh} />
          ) : loading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : posts.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.forumEmpty')}
            />
          ) : (
            <>
              <div className="student-forum-summary">
                {t('studentHome.forumPosts', { count: total })}
              </div>
              <ul className="student-forum-list">
                {posts.map((post) => (
                  <li key={post.id}>
                    <button
                      type="button"
                      className="student-forum-item"
                      onClick={() => openPost(post.id)}
                    >
                      <div className="student-forum-meta">
                        <Tag color={HAPPYWALL_CATEGORY_COLORS[post.category]}>
                          {t(`studentHome.category_${post.category}`)}
                        </Tag>
                        <span className="student-forum-author">
                          {post.nickname || t('studentHome.anonymous')}
                        </span>
                        <span className="student-forum-time">
                          {formatDateTime(post.created_at, locale)}
                        </span>
                        {post.resolved && (
                          <Tag color="green">{t('studentHome.resolved')}</Tag>
                        )}
                      </div>
                      <p className="student-forum-content">{post.content}</p>
                      <div className="student-forum-foot">
                        <span>
                          {t('studentHome.forumStats', {
                            comments: commentTotals[post.id] ?? 0,
                            reactions:
                              post.hugs + post.understands + post.cheers + post.sames,
                          })}
                        </span>
                        <span className="student-forum-detail">
                          {t('studentHome.viewDetail')}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              {total > STUDENT_FORUM_PAGE_SIZE && (
                <div className="student-forum-pagination">
                  <Pagination
                    current={page}
                    pageSize={STUDENT_FORUM_PAGE_SIZE}
                    total={total}
                    showSizeChanger={false}
                    showQuickJumper
                    showTotal={(count) =>
                      t('studentHome.forumTotal', { count })
                    }
                    onChange={(nextPage) => setPage(nextPage)}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
