/**
 * 学生端「校园论坛」帖子详情页。
 *
 * 从论坛列表点击任意帖子进入，展示完整正文、情绪回应汇总与评论列表。
 * 数据来源：
 * - GET /api/happywall/posts/{id} 帖子详情；
 * - GET /api/happywall/posts/{id}/comments 评论（分页，置顶评论优先）。
 */
import {
  ArrowLeftOutlined,
  MessageOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { Button, Empty, Pagination, Skeleton, Tag } from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import {
  getHappywallPost,
  queryHappywallComments,
} from '../../api/happywall'
import type {
  HappywallCommentDto,
  HappywallPostDto,
} from '../../api/types/happywall'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_CATEGORY_COLORS,
  STUDENT_FORUM_COMMENT_PAGE_SIZE,
  STUDENT_FORUM_ROUTE,
} from '../../config/studentHome'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { formatDateTime } from '../../utils/datetime'
import { useSettingsStore } from '../../store/settings'
import ErrorState from '../../components/ErrorState'

/** StudentForumPostView 组件。
 * @returns 类型：Element
 */
export default function StudentForumPostView() {
  const t = useT()
  const navigate = useNavigate()
  const locale = useSettingsStore((s) => s.locale)
  const { portalKey, postId } = usePortalParams<{
    portalKey: string
    postId?: string
  }>()
  const basePath = getPortalPath(portalKey)
  const numericId = Number(postId)
  const validId = Number.isInteger(numericId) && numericId > 0

  const [post, setPost] = useState<HappywallPostDto | null>(null)
  const [postLoading, setPostLoading] = useState(true)
  const [postError, setPostError] = useState<string | null>(null)

  const [comments, setComments] = useState<HappywallCommentDto[]>([])
  const [commentTotal, setCommentTotal] = useState(0)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const forceCommentsRef = useRef(false)

  /** 加载帖子详情 */
  const loadPost = useCallback(
    async (force = false) => {
      if (!validId) return
      setPostLoading(true)
      setPostError(null)
      try {
        setPost(await getHappywallPost(numericId, force))
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) return
        setPostError(extractErrorReason(err, t))
      } finally {
        setPostLoading(false)
      }
    },
    [numericId, t, validId],
  )

  useEffect(() => {
    void loadPost()
  }, [loadPost])

  // 评论分页加载
  useEffect(() => {
    if (!validId) return
    let cancelled = false
    const force = forceCommentsRef.current
    forceCommentsRef.current = false
    setCommentsLoading(true)
    setCommentsError(null)
    queryHappywallComments(
      numericId,
      { page, page_size: STUDENT_FORUM_COMMENT_PAGE_SIZE },
      force,
    )
      .then((result) => {
        if (cancelled) return
        setComments(result.data)
        setCommentTotal(result.total)
      })
      .catch((err: unknown) => {
        if (cancelled || (axios.isAxiosError(err) && err.response?.status === 401)) return
        setCommentsError(extractErrorReason(err, t))
      })
      .finally(() => {
        if (!cancelled) setCommentsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [numericId, page, reloadKey, t, validId])

  /** 刷新帖子与评论（绕过会话缓存） */
  const refresh = () => {
    forceCommentsRef.current = true
    setReloadKey((key) => key + 1)
    void loadPost(true)
  }

  const backForum = () => {
    navigate(`${basePath}/${STUDENT_FORUM_ROUTE}`)
  }

  // 非法帖子 ID 直接回到论坛列表
  if (!validId) {
    return <Navigate to={`${basePath}/${STUDENT_FORUM_ROUTE}`} replace />
  }

  return (
    <div className="student-view student-forum-post-view">
      <section className="panel-card student-forum-post-card">
        <header className="panel-card-header">
          <h3 className="panel-card-title">
            <MessageOutlined />
            {t('studentHome.forumPostTitle')}
          </h3>
          <div className="student-forum-actions">
            <Button icon={<ArrowLeftOutlined />} onClick={backForum}>
              {t('studentHome.forumBack')}
            </Button>
            <Button
              icon={<ReloadOutlined />}
              onClick={refresh}
              loading={postLoading || commentsLoading}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </header>
        <div className="panel-card-body">
          {postLoading ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : postError ? (
            <ErrorState message={postError} onRetry={() => void loadPost(true)} />
          ) : !post ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('studentHome.forumEmpty')}
            />
          ) : (
            <>
              <article className="student-forum-post">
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
                <p className="student-forum-post-content">{post.content}</p>
                <div className="student-forum-reaction-list">
                  <span>
                    {t('studentHome.reaction_hug')} {post.hugs}
                  </span>
                  <span>
                    {t('studentHome.reaction_understand')} {post.understands}
                  </span>
                  <span>
                    {t('studentHome.reaction_cheer')} {post.cheers}
                  </span>
                  <span>
                    {t('studentHome.reaction_same')} {post.sames}
                  </span>
                </div>
              </article>

              <div className="student-forum-comments">
                <h4 className="student-forum-comments-title">
                  {t('studentHome.forumComments')}
                  <span>{t('studentHome.forumCommentCount', { count: commentTotal })}</span>
                </h4>
                {commentsLoading ? (
                  <Skeleton active paragraph={{ rows: 4 }} title={false} />
                ) : commentsError ? (
                  <ErrorState
                    message={commentsError}
                    onRetry={() => {
                      forceCommentsRef.current = true
                      setReloadKey((key) => key + 1)
                    }}
                  />
                ) : comments.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('studentHome.forumCommentsEmpty')}
                  />
                ) : (
                  <ul className="student-forum-comment-list">
                    {comments.map((comment) => (
                      <li key={comment.id} className="student-forum-comment">
                        <div className="student-forum-comment-meta">
                          <span className="student-forum-comment-author">
                            {comment.nickname || t('studentHome.anonymous')}
                          </span>
                          {comment.is_pinned && (
                            <Tag color="gold">{t('studentHome.pinned')}</Tag>
                          )}
                          <span className="student-forum-comment-time">
                            {formatDateTime(comment.created_at, locale)}
                          </span>
                        </div>
                        <p className="student-forum-comment-content">{comment.content}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {commentTotal > STUDENT_FORUM_COMMENT_PAGE_SIZE && (
                  <div className="student-forum-pagination">
                    <Pagination
                      current={page}
                      pageSize={STUDENT_FORUM_COMMENT_PAGE_SIZE}
                      total={commentTotal}
                      showSizeChanger={false}
                      hideOnSinglePage
                      showTotal={(count) =>
                        t('studentHome.forumTotal', { count })
                      }
                      onChange={(nextPage) => setPage(nextPage)}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
