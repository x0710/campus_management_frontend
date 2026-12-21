import { db } from '../../store/hpw/data'
import { visitProfile } from '../../composables/hpw/useSocial'
import { apiMode } from '../../composables/hpw/useSession'
import { currentUser } from '../../api/hpw/session'
import { myAvatar } from '../../store/hpw/profile'
import { clsx } from 'clsx'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  userId?: number
  nickname?: string
  anonymous?: boolean
  link?: boolean
  source?: string
  className?: string
}
const UserAvatar = observer(function UserAvatar(props: Props) {
  const person = derived(() => db.people.find((p) => p.id === props.userId && p.enabled))
  const image = derived(() => {
    if (props.anonymous) return ''
    if (props.source !== undefined) return props.source
    // 真实模式：自己的头像来自后端账号资料
    if (apiMode.value && props.userId === currentUser.value?.uid) return myAvatar.value
    return person.value?.avatar ?? ''
  })
  const safeImage = derived(() =>
    /^data:image\/(png|jpeg|webp);base64,/.test(image.value) ? image.value : '',
  )
  const letter = derived(() =>
    props.anonymous ? '匿' : Array.from(props.nickname || person.value?.nickname || '你')[0],
  )

  return (
    <>
      {props.link && !props.anonymous && person.value ? (
        <button
          type="button"
          aria-label={`查看${person.value.nickname}的主页`}
          className={clsx('avatar avatar-link', props.className)}
          onClick={() => {
            visitProfile(person.value!.id)
          }}
        >
          {safeImage.value ? <img src={safeImage.value} alt="" /> : <span>{letter.value}</span>}
        </button>
      ) : (
        <span className={clsx('avatar', props.className)}>
          {safeImage.value ? <img src={safeImage.value} alt="" /> : <span>{letter.value}</span>}
        </span>
      )}
    </>
  )
})

export default UserAvatar
