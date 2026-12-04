/**
 * 学生端「校园论坛」帖子详情页。
 *
 * 从论坛列表点击任意帖子进入，展示完整正文、情绪回应汇总与评论列表。
 * 数据来源：
 * - GET /api/happywall/posts/{id} 帖子详情；
 * - GET /api/happywall/posts/{id}/comments 评论（分页，置顶评论优先）；
 * - PUT /api/happywall/posts/{id}/reaction 设置/取消本人情绪回应（需 happywall.reaction.set）；
 * - POST /api/happywall/posts/{id}/comments 发表评论（需 happywall.comment.create）。
 */
import {
  ArrowLeftOutlined,
  MessageOutlined,
  ReloadOutlined,
  SendOutlined,
} from '@ant-design/icons'
import {
  Alert,
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Input,
  Pagination,
  Skeleton,
  Tag,
} from 'antd'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { extractErrorReason } from '../../api/common'
import {
  createHappywallComment,
  getHappywallPost,
  queryHappywallComments,
  setHappywallReaction,
} from '../../api/happywall'
import type {
  HappywallCommentDto,
  HappywallPostDto,
  HappywallReactionKind,
} from '../../api/types/happywall'
import { getPortalPath } from '../../config/routes'
import {
  HAPPYWALL_CATEGORY_COLORS,
  HAPPYWALL_COMMENT_MAX,
  HAPPYWALL_NICKNAME_MAX,
  HAPPYWALL_PERMISSIONS,
  HAPPYWALL_REACTIONS,
  STUDENT_FORUM_COMMENT_PAGE_SIZE,
  STUDENT_FORUM_ROUTE,
} from '../../config/studentHome'
import { useErrorFeedback } from '../../composables/useErrorFeedback'
import { useHappywallNickname } from '../../composables/useHappywallNickname'
import { useUserPermissions } from '../../composables/useUserPermissions'
import { usePortalParams } from '../../hooks/usePortalParams'
import { useT } from '../../i18n'
import { formatDateTime } from '../../utils/datetime'
import { useSettingsStore } from '../../store/settings'
import ErrorState from '../../components/ErrorState'
import HappywallNicknameButton from '../../components/HappywallNicknameButton'

/** 读取帖子某一类情绪回应的汇总数量 */
function reactionCount(post: HappywallPostDto, kind: HappywallReactionKind): number {
  switch (kind) {
    case 'hug':
      return post.hugs
    case 'understand':
      return post.understands
    case 'cheer':
      return post.cheers
    case 'same':
      return post.sames
  }
}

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

  const { message } = AntdApp.useApp()
  const reportError = useErrorFeedback()
  const { can } = useUserPermissions()
  // 未设置校园墙昵称时，后端要求提交昵称
  const { requiresNickname } = useHappywallNickname()
  const canComment = can(HAPPYWALL_PERMISSIONS.createComment)
  const canReact = can(HAPPYWALL_PERMISSIONS.setReaction)

  // 评论表单：默认匿名（后端 anonymous 默认 true）
  const [commentDraft, setCommentDraft] = useState('')
  const [commentNickname, setCommentNickname] = useState('')
  const [commentAnonymous, setCommentAnonymous] = useState(true)
  const [commentSubmitting, setCommentSubmitting] = useState(false)
  // 正在提交的回应类型，避免重复点击
  const [reacting, setReacting] = useState<HappywallReactionKind | null>(null)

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
        setComments(result.data ?? [])
        setCommentTotal(result.total ?? 0)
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

  /**
   * 设置/取消本人情绪回应：再次点击同一种回应即取消。
   * 写操作后重新拉取帖子详情，展示服务端最新汇总数量。
   */
  const react = async (kind: HappywallReactionKind) => {
    if (!post || reacting) return
    setReacting(kind)
    try {
      await setHappywallReaction(post.id, {
        kind: post.my_reaction === kind ? null : kind,
      })
      await loadPost(true)
      message.success(t('studentHome.reactionUpdated'))
    } catch (err) {
      reportError(err)
    } finally {
      setReacting(null)
    }
  }

  /** 发表评论：成功后清空输入并强制刷新评论列表（回到第一页查看最新数据） */
  const submitComment = async () => {
    if (!post || commentSubmitting) return
    const content = commentDraft.trim()
    const nickname = commentNickname.trim()
    if (!content) {
      message.warning(t('studentHome.commentRequired'))
      return
    }
    if (requiresNickname && !nickname) {
      message.warning(t('studentHome.nicknameRequired'))
      return
    }
    setCommentSubmitting(true)
    try {
      await createHappywallComment(post.id, {
        content,
        anonymous: commentAnonymous,
        ...(nickname ? { nickname } : {}),
      })
      message.success(t('studentHome.commentSuccess'))
      setCommentDraft('')
      setPage(1)
      forceCommentsRef.current = true
      setReloadKey((key) => key + 1)
    } catch (err) {
      reportError(err)
    } finally {
      setCommentSubmitting(false)
    }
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
            <HappywallNicknameButton />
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
                  {HAPPYWALL_REACTIONS.map((kind) => {
                    const active = post.my_reaction === kind
                    const label = t(`studentHome.reaction_${kind}`)
                    const count = reactionCount(post, kind)
                    return canReact ? (
                      <button
                        type="button"
                        key={kind}
                        className={active ? 'is-active' : undefined}
                        aria-pressed={active}
                        aria-busy={reacting === kind}
                        title={t('studentHome.reactionHint')}
                        disabled={reacting !== null}
                        onClick={() => void react(kind)}
                      >
                        {label} {count}
                      </button>
                    ) : (
                      <span key={kind}>
                        {label} {count}
                      </span>
                    )
                  })}
                </div>
              </article>

              <div className="student-forum-comments">
                <h4 className="student-forum-comments-title">
                  {t('studentHome.forumComments')}
                  <span>{t('studentHome.forumCommentCount', { count: commentTotal })}</span>
                </h4>
                {post.comments_enabled ? (
                  canComment ? (
                    <div className="student-forum-comment-composer">
                      {requiresNickname && (
                        <Input
                          value={commentNickname}
                          onChange={(event) => setCommentNickname(event.target.value)}
                          maxLength={HAPPYWALL_NICKNAME_MAX}
                          placeholder={t('studentHome.nicknamePlaceholder')}
                          aria-label={t('studentHome.nicknameLabel')}
                        />
                      )}
                      <Input.TextArea
                        value={commentDraft}
                        onChange={(event) => setCommentDraft(event.target.value)}
                        maxLength={HAPPYWALL_COMMENT_MAX}
                        showCount
                        rows={3}
                        placeholder={t('studentHome.commentPlaceholder')}
                      />
                      <div className="student-composer-foot">
                        <Checkbox
                          checked={commentAnonymous}
                          onChange={(event) => setCommentAnonymous(event.target.checked)}
                        >
                          {t('studentHome.anonymousComment')}
                        </Checkbox>
                        <Button
                          type="primary"
                          icon={<SendOutlined />}
                          loading={commentSubmitting}
                          disabled={!commentDraft.trim()}
                          onClick={() => void submitComment()}
                        >
                          {t('studentHome.commentSubmit')}
                        </Button>
                      </div>
                    </div>
                  ) : null
                ) : (
                  <Alert
                    className="student-forum-comments-disabled"
                    type="info"
                    showIcon
                    message={t('studentHome.commentsDisabled')}
                  />
                )}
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
