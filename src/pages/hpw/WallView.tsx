import { Plus, EyeOff, Search, SlidersHorizontal, ChevronDown, RefreshCw } from 'lucide-react'
import PostCard from '../../components/hpw/PostCard'
import DailyCheckIn from '../../components/hpw/DailyCheckIn'
import UserAvatar from '../../components/hpw/UserAvatar'
import { db, categories, active, reactionsCount } from '../../store/hpw/data'
import { me, requireLogin, apiMode } from '../../composables/hpw/useSession'
import { savedIds, toggleSaved } from '../../composables/hpw/useSaved'
import {
  wall,
  loadPosts,
  setCategory,
  hasMorePosts,
  reactTo,
  clearReaction,
  readableError,
  ensureAllPosts,
  matchPosts,
  allPosts,
  allPostsLoaded,
  allPostsError,
} from '../../store/hpw/wall'
import { rememberReaction, reactionOf } from '../../store/hpw/reactions'
import { reactionTotal, type PostView } from '../../api/hpw/adapt'
import type { Category, Post, Reaction } from '../../types/hpw'
import { useRef, useEffect, useImperativeHandle } from 'react'
import { clsx } from 'clsx'
import { useChange, useField, derived, afterPaint } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  search: string
  category: Category | 'all'
  onCategoryChange: (value: Category | 'all') => void
  ref?: React.Ref<{ clearDraft(): void; focusInput(): void }>
  sort: string
  onSortChange: (value: string) => void
  pageSize: number
  onPageSizeChange: (value: number) => void
  onOpenPost?: (id: number) => void
  onCompose?: () => void
  onQuickPost?: (payload: { content: string; anonymous: boolean; commentsEnabled: boolean }) => void
  onClearSearch?: () => void
  onToast?: (message: string) => void
  onActivity?: () => void
}
const WallView = observer(function WallView(props: Props) {
  /* 发布框：直接在框里打字，点「发布动态」就发；复杂选项走弹窗 */
  const draft = useField('')
  const composerInput = useRef<HTMLTextAreaElement | null>(null)
  const publishing = useField(false)
  /* 直接发布时也能选匿名 / 允不允许评论，上次的选择记在本机 */
  function readComposerOption(key: string, fallback: boolean) {
    try {
      const raw = localStorage.getItem(`campus-wall-quick-${key}`)
      return raw === null ? fallback : raw === '1'
    } catch {
      return fallback
    }
  }
  const draftAnonymous = useField(readComposerOption('anonymous', true))
  const draftComments = useField(readComposerOption('comments', true))
  useChange([draftAnonymous.value, draftComments.value] as const, ([anonymous, comments]) => {
    try {
      localStorage.setItem('campus-wall-quick-anonymous', anonymous ? '1' : '0')
      localStorage.setItem('campus-wall-quick-comments', comments ? '1' : '0')
    } catch {
      /* 隐私模式忽略 */
    }
  })
  function autoGrow() {
    const el = composerInput.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 180) + 'px'
  }
  useChange(draft.value, () => {
    void afterPaint(autoGrow)
  })
  function quickPublish() {
    const text = draft.value.trim()
    if (!text || publishing.value) return
    if (!requireLogin()) return
    props.onQuickPost?.({
      content: text,
      anonymous: draftAnonymous.value,
      commentsEnabled: draftComments.value,
    })
  }
  function clearDraft() {
    draft.value = ''
    void afterPaint(autoGrow)
  }
  useImperativeHandle(props.ref, () => ({ clearDraft, focusInput: () => composerInput.current?.focus() }))
  // 本机演示模式：照旧从 db 里过滤、排序、分页。
  const localPosts = derived(() => {
    const keyword = props.search.trim().toLowerCase()
    return db.posts
      .filter((p) => active(p) && (props.category === 'all' || p.category === props.category))
      .filter(
        (p) => !keyword || `${p.content} ${p.anonymous ? '' : p.nickname}`.toLowerCase().includes(keyword),
      )
      .sort((a, b) =>
        props.sort === 'popular' ? reactionsCount(b) - reactionsCount(a) || b.id - a.id : b.id - a.id,
      )
  })
  const localVisible = derived(() => localPosts.value.slice(0, props.pageSize))
  // 真实模式：分类由服务端筛；搜索靠全量索引；「最多回应」也要全量才能全局排序。
  // 搜索/热门都改成 computed：allPosts 一到就自动重算，不再寄希望于某个 watcher
  // 恰好跑过一次（旧代码在「索引还在加载」时搜索会得到 0 条且永不恢复）。
  const searchHits = derived<PostView[]>(() => {
    if (!apiMode.value) return []
    const text = props.search.trim()
    return text ? matchPosts(text) : []
  })
  const popularAll = derived<PostView[]>(() => {
    if (!apiMode.value || props.sort !== 'popular' || props.search.trim()) return []
    return [...allPosts.value].sort((a, b) => reactionTotal(b) - reactionTotal(a) || b.id - a.id)
  })
  /** 需要索引时（搜索 / 热门）确保全量加载已发起；结果由上面的 computed 自动接管。 */
  function ensureIndex() {
    if (!apiMode.value) return
    if (props.search.trim() || props.sort === 'popular') void ensureAllPosts()
  }
  useChange([props.search, props.sort, apiMode.value] as const, ensureIndex, true)
  useChange(allPostsLoaded.value, (loaded) => {
    if (!loaded) ensureIndex()
  })
  const apiPosts = derived(() => {
    if (props.search.trim()) return searchHits.value
    if (props.sort === 'popular') return popularAll.value.slice(0, props.pageSize)
    return wall.posts
  })
  const list = derived<Array<Post | PostView>>(() => (apiMode.value ? apiPosts.value : localVisible.value))
  const totalLabel = derived(() =>
    apiMode.value
      ? props.search.trim()
        ? searchHits.value.length
        : props.sort === 'popular'
          ? popularAll.value.length
          : wall.total
      : localPosts.value.length,
  )
  // 热门排序是全量在前端排的，分页也放前端；最新序用服务端分页。
  const canLoadMore = derived(() =>
    apiMode.value
      ? props.sort === 'popular' && !props.search.trim()
        ? popularAll.value.length > props.pageSize
        : !props.search.trim() && hasMorePosts.value
      : localPosts.value.length > props.pageSize,
  )
  useChange([props.category, props.sort, props.search] as const, () => {
    props.onPageSizeChange(6)
  })
  useChange(props.category, (value) => {
    if (apiMode.value) void setCategory(value)
  })
  useChange(apiMode.value, (on) => {
    if (on) void loadPosts(true)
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
  function loadMore() {
    if (!apiMode.value) {
      props.onPageSizeChange(props.pageSize + 6)
      return
    }
    if (props.sort === 'popular' && !props.search.trim()) {
      props.onPageSizeChange(props.pageSize + 6)
      return
    }
    void loadPosts(false)
  }
  function retry() {
    // 搜索/热门失败的是全量索引，不是 feed：别拿 loadPosts(true) 糊弄
    if (apiMode.value && (props.search.trim() || props.sort === 'popular') && allPostsError.value) {
      void ensureAllPosts()
      return
    }
    void loadPosts(true)
  }
  function savePost(id: number) {
    props.onToast?.(toggleSaved(id) ? '已收藏到当前浏览器' : '已取消本机收藏')
  }
  useEffect(() => {
    if (apiMode.value) void loadPosts(true)
  }, [])

  return (
    <>
      <DailyCheckIn
        compact
        onActivity={() => {
          props.onActivity?.()
        }}
        className="wall-mobile-checkin"
      />
      <div className="composer">
        <UserAvatar userId={me.value?.id} nickname={me.value?.nickname} className="composer-avatar" />
        <textarea
          ref={composerInput}
          value={draft.value}
          onChange={(event) => {
            draft.value = event.currentTarget.value
          }}
          rows={1}
          maxLength={2000}
          placeholder="分享此刻的校园生活…"
          aria-label="写下想分享的内容"
          className="composer-trigger composer-input"
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
            event.preventDefault()
            quickPublish()
          }}
        />
        <button
          disabled={publishing.value || !draft.value.trim()}
          className="button primary"
          onClick={() => {
            quickPublish()
          }}
        >
          <Plus size={17} />
          <span>发布动态</span>
        </button>
        <div className="composer-bottom">
          <div className="composer-options">
            <label title={'匿名时，其他同学只会看到「匿名同学」'} className="composer-toggle">
              <input
                checked={draftAnonymous.value}
                onChange={(event) => {
                  draftAnonymous.value = event.currentTarget.checked
                }}
                type="checkbox"
              />
              <EyeOff size={13} />
              匿名发布
            </label>
            <label title="关掉后这条动态不接受评论" className="composer-toggle">
              <input
                checked={draftComments.value}
                onChange={(event) => {
                  draftComments.value = event.currentTarget.checked
                }}
                type="checkbox"
              />
              允许评论
            </label>
          </div>
          <button
            type="button"
            className="composer-more"
            onClick={() => {
              compose()
            }}
          >
            分类 · 更多选项
            <ChevronDown size={12} />
          </button>
        </div>
      </div>
      <div className="feed-toolbar">
        <div className="tabs">
          <button
            className={clsx({ active: props.sort === 'newest' })}
            onClick={() => {
              props.onSortChange('newest')
            }}
          >
            最新动态
          </button>
          <button
            className={clsx({ active: props.sort === 'popular' })}
            onClick={() => {
              props.onSortChange('popular')
            }}
          >
            最多回应
          </button>
        </div>
        <span>
          {totalLabel.value} 条动态 <SlidersHorizontal size={14} />
        </span>
      </div>
      <div className="mobile-categories">
        {categories.map((item) => (
          <button
            key={item.key}
            className={clsx({ active: props.category === item.key })}
            onClick={() => {
              props.onCategoryChange(item.key)
            }}
          >
            {item.name}
          </button>
        ))}
      </div>
      {apiMode.value && wall.loading && !list.value.length ? (
        <div className="post-feed">
          <p className="quiet-empty">正在从校园墙读取…</p>
        </div>
      ) : apiMode.value &&
        !list.value.length &&
        (wall.error || ((props.search.trim() || props.sort === 'popular') && allPostsError.value)) ? (
        <div className="post-feed">
          <div className="empty-state">
            <RefreshCw size={30} />
            <h2>读取失败</h2>
            <p>{wall.error || allPostsError.value}</p>
            <button
              className="button secondary"
              onClick={() => {
                retry()
              }}
            >
              重试
            </button>
          </div>
        </div>
      ) : (
        <div className="post-feed">
          {list.value.map((post) => (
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
          {!list.value.length ? (
            <div className="empty-state">
              <Search size={32} />
              <h2>{props.search ? '没有找到相关动态' : '这里还没有动态'}</h2>
              <p>
                {props.search
                  ? '搜索在已加载的全部帖子里匹配，换个关键词试试。'
                  : '写下第一条，和校园打个招呼吧。'}
              </p>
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
          {apiMode.value && wall.error && wall.posts.length ? (
            <p role="alert" className="feed-end">
              没能加载更多：{wall.error}{' '}
              <button
                className="text-button"
                onClick={() => {
                  loadMore()
                }}
              >
                重试
              </button>
            </p>
          ) : null}
          {canLoadMore.value ? (
            <button
              disabled={wall.loading}
              className="load-more"
              onClick={() => {
                loadMore()
              }}
            >
              {wall.loading ? '加载中…' : '加载更多动态'} <ChevronDown size={16} />
            </button>
          ) : list.value.length ? (
            <p className="feed-end">暂时看到这里，去创造一点新的故事吧。</p>
          ) : null}
        </div>
      )}
    </>
  )
})

export default WallView
