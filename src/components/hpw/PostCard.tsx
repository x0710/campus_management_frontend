import {
  MessageCircle,
  Bookmark as BookmarkIcon,
  Heart,
  Sparkles,
  HandHeart,
  CheckCheck,
  BookmarkCheck,
} from 'lucide-react'
import type { Post, Reaction } from '../../types/hpw'
import { db, categoryName, relativeTime, reactions } from '../../store/hpw/data'
import { apiMode, me } from '../../composables/hpw/useSession'
import { reactionOf } from '../../store/hpw/reactions'
import { ensureCommentCount, wall } from '../../store/hpw/wall'
import type { PostView } from '../../api/hpw/adapt'
import UserAvatar from './UserAvatar'
import UserName from './UserName'
import { collegeArt, collegeShort } from '../../config/hpw/colleges'
import { useEffect, createElement } from 'react'
import { clsx } from 'clsx'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  post: Post | PostView
  userId: number | null
  saved: boolean
  onOpen?: (id: number) => void
  onReact?: (post: Post | PostView, kind: Reaction) => void
  onSave?: (id: number) => void
}
const PostCard = observer(function PostCard(props: Props) {
  const demoCount = derived(() => db.comments.filter((c) => c.post_id === props.post.id).length)
  /** 评论数：后端列表不带这个字段，用「详情里拿到过的总数」兜底，再不行按演示数据算 */
  const comments = derived(() => {
    const fromServer = (props.post as unknown as { comment_count?: number }).comment_count
    if (typeof fromServer === 'number') return fromServer
    const cached = wall.commentCounts[props.post.id]
    if (typeof cached === 'number') return cached
    return demoCount.value
  })
  /** 已经知道确切数字（含 0）时才显示「N 条评论」，否则只写「评论」 */
  const commentsKnown = derived(
    () =>
      typeof wall.commentCounts[props.post.id] === 'number' ||
      typeof (props.post as unknown as { comment_count?: number }).comment_count === 'number' ||
      demoCount.value > 0,
  )
  const author = derived(() => (props.post.anonymous ? '匿名同学' : props.post.nickname))
  const headline = derived(() => props.post.content.split('\n')[0])
  const excerpt = derived(() => props.post.content.split('\n').slice(1).join('\n').trim())
  // 本机模式：从逐人回应里数；API 模式：用后端返回的总数。
  const counts = derived<Record<Reaction, number>>(() => {
    const p = props.post as PostView
    if ('counts' in p && p.counts) return p.counts
    const local = { hug: 0, understand: 0, cheer: 0, same: 0 } as Record<Reaction, number>
    for (const kind of Object.values(props.post.reactions)) local[kind] = (local[kind] || 0) + 1
    return local
  })
  const count = (kind: Reaction) => counts.value[kind] || 0
  const mine = derived(() =>
    apiMode.value ? reactionOf(props.post.id) : props.userId ? props.post.reactions[props.userId] : null,
  )
  const isMine = derived(() =>
    'is_mine' in props.post ? (props.post as PostView).is_mine : props.post.user_id === props.userId,
  )
  /* 作者学院：匿名帖不显示；真实模式优先用后端返回的字段 */
  /* 接口不返回 anonymous 字段，匿名帖只能靠展示名判断 */
  const isAnonymous = derived(() => props.post.anonymous || /^匿名/.test(props.post.nickname || ''))
  const college = derived(() => {
    if (isAnonymous.value) return ''
    // 后端暂时没有 author_id/college：优先用接口字段，其次自己的本机资料，最后演示数据
    const fromPost = (props.post as PostView & { college?: string }).college
    if (fromPost) return fromPost
    if (isMine.value) return me.value?.college || ''
    return db.people.find((person) => person.id === props.post.user_id)?.college || ''
  })
  useEffect(() => {
    void (async () => {
      if (!apiMode.value) return
      if (typeof wall.commentCounts[props.post.id] === 'number') return
      try {
        await ensureCommentCount(props.post.id)
      } catch {
        /* 拿不到就维持「评论」 */
      }
    })()
  }, [props.post.id])

  return (
    <>
      <article data-category={props.post.category} className="post-card">
        <div className="post-meta">
          <UserAvatar
            userId={props.post.user_id}
            nickname={author.value}
            anonymous={props.post.anonymous}
            link
            className={clsx(props.post.anonymous ? '' : `avatar-${props.post.user_id % 4}`)}
          />
          <div className="author-meta">
            <strong>
              <UserName
                userId={props.post.user_id}
                nickname={props.post.nickname}
                anonymous={props.post.anonymous}
              />
              {isMine.value ? <span className="mine-mark">我</span> : null}
            </strong>
            <span>{relativeTime(props.post.created_at)}</span>
          </div>
          <span className="post-tags">
            {college.value ? (
              <span title={college.value} className="college-badge">
                {collegeArt(college.value) ? (
                  <img src={collegeArt(college.value)} alt="" loading="lazy" />
                ) : null}
                {collegeShort(college.value)}
              </span>
            ) : null}
            <span className="category-label">{categoryName(props.post.category)}</span>
          </span>
        </div>
        <button
          className="post-content-link"
          onClick={() => {
            props.onOpen?.(props.post.id)
          }}
        >
          <h2>{headline.value}</h2>
          {excerpt.value ? <p className="post-excerpt">{excerpt.value}</p> : null}
        </button>
        {props.post.resolved ? (
          <div className="resolved">
            <CheckCheck size={14} /> 已解决
          </div>
        ) : null}
        <footer className="post-actions">
          <div className="reaction-group">
            {reactions.map((item, index) => (
              <button
                key={item.key}
                aria-label={`${item.name}，${count(item.key)} 个回应`}
                aria-pressed={mine.value === item.key}
                className={clsx('reaction', { selected: mine.value === item.key })}
                onClick={() => {
                  props.onReact?.(props.post, item.key)
                }}
              >
                {createElement([Heart, HandHeart, Sparkles, CheckCheck][index], { size: 15 })}
                <span>{item.name}</span>
                {count(item.key) ? <span className="num">{count(item.key)}</span> : null}
              </button>
            ))}
          </div>
          <button
            aria-label={commentsKnown.value ? `${comments.value} 条评论，打开查看` : '评论'}
            className="comment-action"
            onClick={() => {
              props.onOpen?.(props.post.id)
            }}
          >
            <MessageCircle size={15} />
            <span>{commentsKnown.value ? `${comments.value} 条评论` : '评论'}</span>
          </button>
          <button
            aria-label={props.saved ? '取消本机收藏' : '收藏到本机'}
            aria-pressed={props.saved}
            className={clsx('icon-button save-button', { selected: props.saved })}
            onClick={() => {
              props.onSave?.(props.post.id)
            }}
          >
            {props.saved ? <BookmarkCheck size={16} /> : <BookmarkIcon size={16} />}
          </button>
        </footer>
      </article>
    </>
  )
})

export default PostCard
