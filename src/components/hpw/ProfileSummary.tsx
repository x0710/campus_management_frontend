import { ArrowUpRight, UserPlus, UserCheck, GraduationCap } from 'lucide-react'
import UserAvatar from './UserAvatar'
import { db, active } from '../../store/hpw/data'
import { me, apiMode } from '../../composables/hpw/useSession'
import { wall } from '../../store/hpw/wall'
import { reactionTotal, type PostView } from '../../api/hpw/adapt'
import { fansOf, followsOf, isFollowing, toggleFollow, visitProfile } from '../../composables/hpw/useSocial'
import type { Person } from '../../types/hpw'
import { Fragment } from 'react'
import { clsx } from 'clsx'
import { useChange, useField, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  person: Person
  own?: boolean
  onEdit?: () => void
  onToast?: (message: string) => void
}
const ProfileSummary = observer(function ProfileSummary(props: Props) {
  const list = useField<'following' | 'fans' | null>(null)
  useChange(props.person.id, () => {
    list.value = null
  })
  // API 模式只有「我的发布」能拿到（is_mine），他人主页没有作者 ID 可用。
  const publicPosts = derived(() =>
    apiMode.value
      ? props.own
        ? wall.myPosts
        : []
      : db.posts.filter((p) => p.user_id === props.person.id && active(p) && !p.anonymous),
  )
  const received = derived(() =>
    publicPosts.value.reduce(
      (sum, p) =>
        sum + ('counts' in p && p.counts ? reactionTotal(p as PostView) : Object.keys(p.reactions).length),
      0,
    ),
  )
  const people = derived(() =>
    (list.value === 'following'
      ? followsOf(props.person.id).map((f) => f.following_id)
      : fansOf(props.person.id).map((f) => f.follower_id)
    )
      .map((id) => db.people.find((p) => p.id === id && p.enabled))
      .filter((p): p is Person => !!p),
  )
  // 后端没有学院/专业/简介字段，也没有关注关系；真实模式不展示这些，避免"看起来有其实没有"。
  const showSchool = derived(() => !apiMode.value)
  const showSocial = derived(() => !apiMode.value)
  function follow() {
    const message = toggleFollow(props.person.id)
    if (message) props.onToast?.(message)
  }

  return (
    <>
      <section className="social-profile-summary">
        <div className="social-profile-top">
          <UserAvatar userId={props.person.id} nickname={props.person.nickname} className="profile-avatar" />
          <div className="social-profile-intro">
            <h2>{props.person.nickname}</h2>
            {showSchool.value ? (
              <Fragment>
                {props.person.college || props.person.major || props.person.entry_year ? (
                  <p className="profile-school">
                    <GraduationCap size={16} />
                    <span>
                      {[
                        props.person.college,
                        props.person.major,
                        props.person.entry_year ? `${props.person.entry_year} 级` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                ) : (
                  <p className="profile-field-note">还没有填写校园资料</p>
                )}
                <p className="profile-bio">{props.person.bio || '还没有写下个人简介。'}</p>
              </Fragment>
            ) : null}
          </div>
          {props.own ? (
            <button
              type="button"
              className="button secondary profile-edit-link"
              onClick={() => {
                props.onEdit?.()
              }}
            >
              编辑资料 <ArrowUpRight size={15} />
            </button>
          ) : showSocial.value && props.person.id !== me.value?.id ? (
            <button
              type="button"
              aria-pressed={isFollowing(props.person.id)}
              className={clsx(
                'button profile-follow-button',
                isFollowing(props.person.id) ? 'secondary' : 'primary',
              )}
              onClick={() => {
                follow()
              }}
            >
              {isFollowing(props.person.id) ? <UserCheck size={16} /> : <UserPlus size={16} />}
              {isFollowing(props.person.id) ? '已关注' : '关注'}
            </button>
          ) : null}
        </div>
        <div className="profile-social-stats">
          <span>
            <strong>{publicPosts.value.length}</strong>公开发布
          </span>
          <span>
            <strong>{received.value}</strong>收到回应
          </span>
          {showSocial.value ? (
            <Fragment>
              <button
                type="button"
                aria-expanded={list.value === 'following'}
                onClick={() => {
                  list.value = list.value === 'following' ? null : 'following'
                }}
              >
                <strong>{followsOf(props.person.id).length}</strong>关注
              </button>
              <button
                type="button"
                aria-expanded={list.value === 'fans'}
                onClick={() => {
                  list.value = list.value === 'fans' ? null : 'fans'
                }}
              >
                <strong>{fansOf(props.person.id).length}</strong>粉丝
              </button>
            </Fragment>
          ) : null}
        </div>
        {list.value && showSocial.value ? (
          <section
            aria-label={list.value === 'following' ? '关注列表' : '粉丝列表'}
            className="profile-people-list"
          >
            <div className="section-heading">
              <h3>{list.value === 'following' ? '关注的人' : '粉丝'}</h3>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  list.value = null
                }}
              >
                收起
              </button>
            </div>
            {!people.value.length ? (
              <div className="quiet-empty">
                {list.value === 'following' ? '还没有关注任何人。' : '还没有粉丝。'}
              </div>
            ) : null}
            {people.value.map((p) => (
              <button
                key={p.id}
                type="button"
                className="profile-person-row"
                onClick={() => {
                  visitProfile(p.id)
                }}
              >
                <UserAvatar userId={p.id} nickname={p.nickname} />
                <span>
                  <strong>{p.nickname}</strong>
                  <small>{p.college || '校园同学'}</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </section>
        ) : null}
      </section>
    </>
  )
})

export default ProfileSummary
