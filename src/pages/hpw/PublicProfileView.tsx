import { UserRound } from 'lucide-react'
import ProfileSummary from '../../components/hpw/ProfileSummary'
import PostCard from '../../components/hpw/PostCard'
import { db, active } from '../../store/hpw/data'
import { me, requireLogin } from '../../composables/hpw/useSession'
import { savedIds, toggleSaved } from '../../composables/hpw/useSaved'
import type { Post, Reaction } from '../../types/hpw'
import { Fragment } from 'react'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  userId: number | null
  onOpenPost?: (id: number) => void
  onToast?: (message: string) => void
}
const PublicProfileView = observer(function PublicProfileView(props: Props) {
  const person = derived(() => db.people.find((p) => p.id === props.userId && p.enabled))
  const posts = derived(() =>
    db.posts
      .filter((p) => p.user_id === person.value?.id && !p.anonymous && active(p))
      .sort((a, b) => b.id - a.id),
  )
  function react(post: Post, kind: Reaction) {
    if (!requireLogin() || !active(post)) return
    const id = me.value!.id
    if (post.reactions[id] === kind) delete post.reactions[id]
    else post.reactions[id] = kind
  }

  return (
    <>
      {person.value ? (
        <Fragment>
          <ProfileSummary
            person={person.value}
            onToast={(event) => {
              props.onToast?.(event)
            }}
          />
          <div className="public-post-heading">
            <h2>公开发布</h2>
            <span>{posts.value.length} 条动态</span>
          </div>
          <div className="post-feed">
            {posts.value.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                userId={me.value?.id || null}
                saved={savedIds.value.includes(post.id)}
                onOpen={(event) => {
                  props.onOpenPost?.(event)
                }}
                onReact={react}
                onSave={(event) => {
                  props.onToast?.(toggleSaved(event) ? '已收藏到当前浏览器' : '已取消本机收藏')
                }}
              />
            ))}
            {!posts.value.length ? (
              <div className="empty-state">
                <UserRound size={30} />
                <h2>还没有公开发布</h2>
                <p>有新的校园故事时，会在这里与你见面。</p>
              </div>
            ) : null}
          </div>
        </Fragment>
      ) : (
        <section className="empty-state">
          <UserRound size={30} />
          <h2>这个主页暂不可用</h2>
          <p>账号可能已停用或删除。</p>
        </section>
      )}
    </>
  )
})

export default PublicProfileView
