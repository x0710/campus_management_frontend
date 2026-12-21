import { ArrowUpRight, ChevronDown, Bookmark, Search, Trash2, MessageCircle } from 'lucide-react'
import PostCard from '../../components/hpw/PostCard'
import ActivityHeatmap from '../../components/hpw/ActivityHeatmap'
import DailyCheckIn from '../../components/hpw/DailyCheckIn'
import ProfileSummary from '../../components/hpw/ProfileSummary'
import { db, dateTime, active, reactionsCount } from '../../store/hpw/data'
import { me, requireLogin, apiMode } from '../../composables/hpw/useSession'
import { savedIds, toggleSaved } from '../../composables/hpw/useSaved'
import { askConfirm } from '../../composables/hpw/useModal'
import { wall, loadMyPosts, reactTo, clearReaction, readableError } from '../../store/hpw/wall'
import { rememberReaction, reactionOf } from '../../store/hpw/reactions'
import type { Post, Reaction } from '../../types/hpw'
import { reactionTotal, type PostView } from '../../api/hpw/adapt'
import { useEffect, Fragment } from 'react'
import { clsx } from 'clsx'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  sort: string
  search: string
  mineFilter: string
  onMineFilterChange: (value: string) => void
  pageSize: number
  onPageSizeChange: (value: number) => void
  onOpenPost?: (id: number) => void
  onCompose?: () => void
  onClearSearch?: () => void
  onGo?: (view: 'wall' | 'settings') => void
  onToast?: (message: string) => void
}
const MineView = observer(function MineView(props: Props) {
  const filteredPosts = derived(() => {
    const keyword = props.search.trim().toLowerCase()
    if (apiMode.value) {
      return wall.myPosts
        .filter((p) => !keyword || `${p.content} ${p.nickname}`.toLowerCase().includes(keyword))
        .sort((a, b) =>
          props.sort === 'popular' ? reactionTotal(b) - reactionTotal(a) || b.id - a.id : b.id - a.id,
        )
    }
    return db.posts
      .filter(
        (p) =>
          active(p) &&
          p.user_id === me.value?.id &&
          (!keyword || `${p.content} ${p.anonymous ? '' : p.nickname}`.toLowerCase().includes(keyword)),
      )
      .sort((a, b) =>
        props.sort === 'popular' ? reactionsCount(b) - reactionsCount(a) || b.id - a.id : b.id - a.id,
      )
  })
  const visiblePosts = derived(() =>
    apiMode.value ? filteredPosts.value : filteredPosts.value.slice(0, props.pageSize),
  )
  // 后端没有「我的评论」接口，API 模式下不显示任何本机评论。
  const ownComments = derived(() =>
    apiMode.value ? [] : db.comments.filter((c) => c.user_id === me.value?.id),
  )
  // 收藏只存了 ID，API 模式下从已加载的帖子/我的帖子里找对应数据。
  const savedPosts = derived<(Post | PostView)[]>(() => {
    if (apiMode.value) {
      const pool = [...wall.myPosts, ...wall.posts]
      return savedIds.value.map((id) => pool.find((p) => p.id === id)).filter((p): p is PostView => !!p)
    }
    return db.posts.filter((p) => active(p) && savedIds.value.includes(p.id))
  })
  function compose() {
    if (!requireLogin()) return
    props.onCompose?.()
  }
  async function reactToPost(post: Post | PostView, kind: Reaction) {
    if (!requireLogin()) return
    if (!active(post)) return props.onToast?.('这条帖子已过期')
    if (!apiMode.value) {
      const id = me.value!.id
      if (post.reactions[id] === kind) delete post.reactions[id]
      else post.reactions[id] = kind
      return
    }
    try {
      if (reactionOf(post.id) === kind) {
        await clearReaction(post.id)
        rememberReaction(post.id, null)
      } else {
        await reactTo(post.id, kind)
        rememberReaction(post.id, kind)
      }
    } catch (error) {
      props.onToast?.(readableError(error))
    }
  }
  function savePost(id: number) {
    props.onToast?.(toggleSaved(id) ? '已收藏到当前浏览器' : '已取消本机收藏')
  }
  function removeComment(id: number) {
    askConfirm('删除这条评论吗？', () => {
      db.comments = db.comments.filter((c) => c.id !== id)
      db.posts.forEach((p) => {
        if (p.pinned_comment_id === id) p.pinned_comment_id = null
      })
      props.onToast?.('评论已删除')
    })
  }
  useEffect(() => {
    if (apiMode.value) void loadMyPosts()
  }, [])

  return (
    <>
      {me.value ? (
        <ProfileSummary
          person={me.value}
          own
          onEdit={() => {
            props.onGo?.('settings')
          }}
          onToast={(event) => {
            props.onToast?.(event)
          }}
        />
      ) : null}
      <div className="my-activity">
        <DailyCheckIn compact showActivityLink={false} className="mine-mobile-checkin" />
        <ActivityHeatmap />
      </div>
      <div className="feed-toolbar">
        <div className="tabs">
          {[
            { key: 'posts', name: '我的发布' },
            { key: 'comments', name: '我的评论' },
            { key: 'saved', name: '本机收藏' },
          ].map((tab) => (
            <button
              key={tab.key}
              className={clsx({ active: props.mineFilter === tab.key })}
              onClick={() => {
                props.onMineFilterChange(tab.key)
              }}
            >
              {tab.name}
            </button>
          ))}
        </div>
      </div>
      {props.mineFilter === 'posts' ? (
        <div className="post-feed">
          {visiblePosts.value.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              userId={me.value?.id || null}
              saved={savedIds.value.includes(post.id)}
              onOpen={(id) => props.onOpenPost?.(id)}
              onReact={reactToPost}
              onSave={savePost}
            />
          ))}
          {!filteredPosts.value.length && !(apiMode.value && wall.loading) ? (
            <div className="empty-state">
              <Search size={32} />
              <h2>{props.search ? '没有找到相关动态' : '这里还没有动态'}</h2>
              <p>{props.search ? '换个关键词，或者看看其他分类。' : '写下第一条，和校园打个招呼吧。'}</p>
              <button
                className="button secondary"
                onClick={() => {
                  if (props.search) props.onClearSearch?.()
                  else compose()
                }}
              >
                {props.search ? '清除搜索' : '发布动态'}
              </button>
            </div>
          ) : null}
          {!apiMode.value && filteredPosts.value.length > props.pageSize ? (
            <button
              className="load-more"
              onClick={() => {
                props.onPageSizeChange(props.pageSize + 6)
              }}
            >
              加载更多动态 <ChevronDown size={16} />
            </button>
          ) : filteredPosts.value.length ? (
            <p className="feed-end">暂时看到这里，去创造一点新的故事吧。</p>
          ) : null}
        </div>
      ) : props.mineFilter === 'comments' ? (
        <div className="list-panel">
          {apiMode.value ? (
            <Fragment>
              <div className="empty-state">
                <MessageCircle size={30} />
                <h2>后端没有「我的评论」接口</h2>
                <p>现在只能从帖子详情里看到评论。要不要让后端加一个按用户查评论的接口？</p>
                <button
                  className="button secondary"
                  onClick={() => {
                    props.onGo?.('wall')
                  }}
                >
                  去校园广场
                </button>
              </div>
            </Fragment>
          ) : (
            <Fragment>
              {ownComments.value.map((comment) => (
                <article key={comment.id} className="answer-row">
                  <div>
                    <span className="muted">{dateTime(comment.created_at)}</span>
                    <p>{comment.content}</p>
                    {db.posts.some((p) => p.id === comment.post_id && active(p)) ? (
                      <button
                        className="text-button"
                        onClick={() => {
                          props.onOpenPost?.(comment.post_id)
                        }}
                      >
                        查看原帖 <ArrowUpRight size={14} />
                      </button>
                    ) : (
                      <small className="deleted-post-note">原帖已删除或到期</small>
                    )}
                  </div>
                  <button
                    aria-label="删除我的评论"
                    className="icon-button"
                    onClick={() => {
                      removeComment(comment.id)
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </article>
              ))}
              {!ownComments.value.length ? (
                <div className="empty-state">
                  <MessageCircle size={30} />
                  <h2>还没有留下评论</h2>
                  <p>去广场看看，给喜欢的动态一个回应。</p>
                  <button
                    className="button secondary"
                    onClick={() => {
                      props.onGo?.('wall')
                    }}
                  >
                    去校园广场
                  </button>
                </div>
              ) : null}
            </Fragment>
          )}
        </div>
      ) : (
        <div className="post-feed">
          {savedPosts.value.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              userId={me.value?.id || null}
              saved={true}
              onOpen={(id) => props.onOpenPost?.(id)}
              onReact={reactToPost}
              onSave={savePost}
            />
          ))}
          {!savedPosts.value.length ? (
            <div className="empty-state">
              <Bookmark size={30} />
              <h2>还没有收藏动态</h2>
              <p>收藏只存在本机，且只能收藏已经加载过的帖子。</p>
            </div>
          ) : null}
        </div>
      )}
    </>
  )
})

export default MineView
