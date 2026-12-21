import { Bookmark, CheckCheck, HandHeart, Heart, Pin, Sparkles, Trash2 } from 'lucide-react'
import {
  db,
  active,
  categoryName,
  chars,
  dateTime,
  now,
  nextId,
  reactions,
  relativeTime,
  addComment,
} from '../../store/hpw/data'
import { me, admin, requireLogin, apiMode } from '../../composables/hpw/useSession'
import { savedIds, toggleSaved } from '../../composables/hpw/useSaved'
import { modalError, askConfirm, closeModal } from '../../composables/hpw/useModal'
import {
  wall,
  loadPostDetail,
  sendComment as apiSendComment,
  deletePost as apiDeletePost,
  deleteComment as apiDeleteComment,
  pinComment as apiPinComment,
  resolvePost as apiResolvePost,
  reactTo as apiReact,
  clearReaction as apiClearReaction,
  readableError,
} from '../../store/hpw/wall'
import { rememberReaction, reactionOf } from '../../store/hpw/reactions'
import type { Reaction } from '../../types/hpw'
import type { PostView } from '../../api/hpw/adapt'
import UserAvatar from '../../components/hpw/UserAvatar'
import UserName from '../../components/hpw/UserName'
import { createElement } from 'react'
import { clsx } from 'clsx'
import { useChange, useField, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  postId: number
  onToast?: (message: string) => void
}
const PostDetailView = observer(function PostDetailView(props: Props) {
  const commentText = useField('')
  const commentAnonymous = useField(true)
  const busy = useField(false)
  useChange(
    props.postId,
    (id) => {
      commentText.value = ''
      if (apiMode.value) void loadPostDetail(id)
    },
    true,
  )
  useChange(apiMode.value, (on) => {
    if (on) void loadPostDetail(props.postId)
  })
  const localPost = derived(() => db.posts.find((p) => p.id === props.postId) || null)
  const post = derived<PostView | (typeof db.posts)[number] | null>(() =>
    apiMode.value ? wall.detail : localPost.value,
  )
  const isMine = derived(() => {
    const p = post.value
    if (!p) return false
    return 'is_mine' in p ? p.is_mine : p.user_id === me.value?.id
  })
  const counts = derived<Record<Reaction, number>>(() => {
    const p = post.value
    if (!p) return { hug: 0, understand: 0, cheer: 0, same: 0 }
    if ('counts' in p && p.counts) return p.counts
    const local = { hug: 0, understand: 0, cheer: 0, same: 0 } as Record<Reaction, number>
    for (const kind of Object.values(p.reactions)) local[kind] = (local[kind] || 0) + 1
    return local
  })
  const myReaction = derived<Reaction | null>(() => {
    const p = post.value
    if (!p) return null
    return apiMode.value ? reactionOf(p.id) : me.value ? (p.reactions[me.value.id] ?? null) : null
  })
  const comments = derived(() => {
    if (apiMode.value)
      return [...wall.comments].sort((a, b) =>
        a.id === post.value?.pinned_comment_id
          ? -1
          : b.id === post.value?.pinned_comment_id
            ? 1
            : a.id - b.id,
      )
    return db.comments
      .filter((c) => c.post_id === post.value?.id)
      .sort((a, b) =>
        a.id === post.value?.pinned_comment_id
          ? -1
          : b.id === post.value?.pinned_comment_id
            ? 1
            : a.id - b.id,
      )
  })
  // 后端已经给出展示名（「匿名同学」「匿名用户 159」），不再由前端拼编号。
  const commentLabel = (comment: { user_id: number; nickname: string; anonymous: boolean }) =>
    comment.nickname
  // API 模式用 is_mine 判断能否删除；本机模式仍按 user_id 或管理员。
  const canDeleteComment = (comment: { user_id: number } & Partial<{ is_mine: boolean }>) =>
    apiMode.value ? !!comment.is_mine || admin.value : comment.user_id === me.value?.id || !!admin.value
  async function reactToPost(kind: Reaction) {
    if (!post.value || !requireLogin()) return
    if (!active(post.value)) return props.onToast?.('这条帖子已过期')
    if (!apiMode.value) {
      const id = me.value!.id
      if (post.value.reactions[id] === kind) delete post.value.reactions[id]
      else post.value.reactions[id] = kind
      return
    }
    if (busy.value) return
    busy.value = true
    try {
      if (reactionOf(post.value.id) === kind) {
        await apiClearReaction(post.value.id)
        rememberReaction(post.value.id, null)
      } else {
        await apiReact(post.value.id, kind)
        rememberReaction(post.value.id, kind)
      }
    } catch (error) {
      props.onToast?.(readableError(error))
    } finally {
      busy.value = false
    }
  }
  function savePost() {
    if (!post.value) return
    props.onToast?.(toggleSaved(post.value.id) ? '已收藏到当前浏览器' : '已取消本机收藏')
  }
  function removePost() {
    if (!post.value) return
    const id = post.value.id
    askConfirm('删除这条帖子后，它和评论将不再显示。确认删除吗？', async () => {
      if (apiMode.value) {
        try {
          await apiDeletePost(id)
          props.onToast?.('帖子已删除')
          await closeModal()
        } catch (error) {
          props.onToast?.(readableError(error))
        }
        return
      }
      db.posts = db.posts.filter((p) => p.id !== id)
      props.onToast?.('帖子已删除')
    })
  }
  async function pinComment(id: number) {
    if (!post.value || !isMine.value) return
    const next = post.value.pinned_comment_id === id ? null : id
    if (apiMode.value) {
      try {
        await apiPinComment(post.value.id, next)
        props.onToast?.(next ? '已置顶' : '已取消置顶')
      } catch (error) {
        props.onToast?.(readableError(error))
      }
      return
    }
    post.value.pinned_comment_id = next
  }
  async function removeComment(id: number) {
    if (apiMode.value) {
      try {
        await apiDeleteComment(id)
        props.onToast?.('评论已删除')
      } catch (error) {
        props.onToast?.(readableError(error))
      }
      return
    }
    db.comments = db.comments.filter((c) => c.id !== id)
    db.posts.forEach((p) => {
      if (p.pinned_comment_id === id) p.pinned_comment_id = null
    })
    props.onToast?.('评论已删除')
  }
  async function toggleResolved() {
    if (!post.value || !isMine.value) return
    if (apiMode.value) {
      try {
        await apiResolvePost(post.value.id, !post.value.resolved)
        props.onToast?.(post.value.resolved ? '已标记解决' : '已取消解决标记')
      } catch (error) {
        props.onToast?.(readableError(error))
      }
      return
    }
    post.value.resolved = !post.value.resolved
  }
  async function sendComment() {
    if (!requireLogin() || !post.value) return
    if (!post.value.comments_enabled || !active(post.value)) return props.onToast?.('这条帖子目前不能评论')
    if (!chars(commentText.value) || chars(commentText.value) > 500) {
      modalError.value = '评论需要 1–500 个字'
      return
    }
    if (apiMode.value) {
      if (busy.value) return
      busy.value = true
      try {
        await apiSendComment(post.value.id, commentText.value.trim(), commentAnonymous.value)
        commentText.value = ''
        modalError.value = ''
        props.onToast?.('评论已发布')
      } catch (error) {
        modalError.value = readableError(error)
      } finally {
        busy.value = false
      }
      return
    }
    addComment({
      id: nextId(),
      post_id: post.value.id,
      user_id: me.value!.id,
      nickname: me.value!.nickname,
      content: commentText.value.trim(),
      anonymous: commentAnonymous.value,
      created_at: now(),
    })
    commentText.value = ''
    modalError.value = ''
    props.onToast?.('评论已发布')
  }

  return (
    <>
      {apiMode.value && wall.detailLoading ? (
        <div>
          <p className="quiet-empty">正在读取这条帖子…</p>
        </div>
      ) : apiMode.value && wall.detailError ? (
        <div>
          <p role="alert" className="form-error">
            {wall.detailError}
          </p>
        </div>
      ) : post.value ? (
        <div>
          <div className="detail-meta">
            <UserAvatar
              userId={post.value!.user_id}
              nickname={post.value!.nickname}
              anonymous={post.value!.anonymous}
              link
            />
            <div>
              <strong>
                <UserName
                  userId={post.value!.user_id}
                  nickname={post.value!.nickname}
                  anonymous={post.value!.anonymous}
                  anonymousLabel="匿名作者"
                />
              </strong>
              <small>{dateTime(post.value!.created_at)}</small>
            </div>
            <span className="category-label">{categoryName(post.value!.category)}</span>
          </div>
          <p className="detail-content">{post.value!.content}</p>
          <div className="detail-tools">
            <button
              aria-pressed={savedIds.value.includes(post.value!.id)}
              className="text-button"
              onClick={() => {
                savePost()
              }}
            >
              <Bookmark size={15} />
              {savedIds.value.includes(post.value!.id) ? '取消本机收藏' : '收藏到本机'}
            </button>
          </div>
          <div className="detail-reactions">
            {reactions.map((reaction, index) => (
              <button
                key={reaction.key}
                className={clsx({ selected: myReaction.value === reaction.key })}
                onClick={() => {
                  reactToPost(reaction.key)
                }}
              >
                {createElement([Heart, HandHeart, Sparkles, CheckCheck][index], { size: 15 })}
                {reaction.name} <span>{counts.value[reaction.key] || 0}</span>
              </button>
            ))}
          </div>
          {isMine.value || admin.value ? (
            <div className="owner-actions">
              {isMine.value && ['question', 'lost_found'].includes(post.value!.category) ? (
                <button
                  onClick={() => {
                    toggleResolved()
                  }}
                >
                  <CheckCheck size={15} />
                  {post.value!.resolved ? '取消已解决' : '标记已解决'}
                </button>
              ) : null}
              <button
                className="danger"
                onClick={() => {
                  removePost()
                }}
              >
                <Trash2 size={15} />
                {isMine.value ? '删除我的帖子' : '管理删除'}
              </button>
            </div>
          ) : null}
          <div className="section-heading comments-heading">
            <h3>
              评论 <span>{comments.value.length}</span>
            </h3>
            {post.value!.resolved ? (
              <span className="resolved">
                <CheckCheck size={14} />
                已解决
              </span>
            ) : null}
          </div>
          <div className="comment-list">
            {comments.value.map((comment) => (
              <article key={comment.id} className="comment-row">
                <UserAvatar
                  userId={comment.user_id}
                  nickname={comment.nickname}
                  anonymous={comment.anonymous}
                  link
                  className="avatar-small"
                />
                <div>
                  <strong>
                    <UserName
                      userId={comment.user_id}
                      nickname={comment.nickname}
                      anonymous={comment.anonymous}
                      anonymousLabel={commentLabel(comment)}
                    />
                    {!apiMode.value && comment.user_id === post.value!.user_id ? (
                      <span className="mine-mark">作者</span>
                    ) : null}
                  </strong>
                  {comment.id === post.value!.pinned_comment_id ? (
                    <span className="pin-label">
                      <Pin size={11} />
                      置顶
                    </span>
                  ) : null}
                  <p>{comment.content}</p>
                  <div className="comment-meta">
                    <small>{relativeTime(comment.created_at)}</small>
                    {isMine.value ? (
                      <button
                        onClick={() => {
                          pinComment(comment.id)
                        }}
                      >
                        {comment.id === post.value!.pinned_comment_id ? '取消置顶' : '置顶'}
                      </button>
                    ) : null}
                    {canDeleteComment(comment) ? (
                      <button
                        onClick={() => {
                          removeComment(comment.id)
                        }}
                      >
                        删除
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
            {!comments.value.length ? <p className="quiet-empty">还没有评论，来聊聊你的想法。</p> : null}
          </div>
          {post.value!.comments_enabled && active(post.value) ? (
            <form
              className="comment-compose"
              onSubmit={(event) => {
                event.preventDefault()
                sendComment()
              }}
            >
              {
                <label htmlFor="comment-text" className="sr-only">
                  评论内容
                </label>
              }
              <textarea
                id="comment-text"
                value={commentText.value}
                onChange={(event) => {
                  commentText.value = event.currentTarget.value
                }}
                placeholder="友善交流，认真回应…"
                rows={3}
                maxLength={1000}
              />
              <div className="form-inline">
                <label className="check-label">
                  <input
                    checked={commentAnonymous.value}
                    onChange={(event) => {
                      commentAnonymous.value = event.currentTarget.checked
                    }}
                    type="checkbox"
                  />
                  匿名评论
                </label>
                <small>{chars(commentText.value)}/500</small>
                <button
                  disabled={chars(commentText.value) > 500 || busy.value}
                  className="button primary compact"
                >
                  发表评论
                </button>
              </div>
              {modalError.value ? (
                <p role="alert" className="form-error">
                  {modalError.value}
                </p>
              ) : null}
            </form>
          ) : (
            <p className="inline-note">作者关闭了评论，或这条帖子已经到期。</p>
          )}
        </div>
      ) : null}
    </>
  )
})

export default PostDetailView
