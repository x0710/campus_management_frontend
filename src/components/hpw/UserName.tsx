import { db } from '../../store/hpw/data'
import { visitProfile } from '../../composables/hpw/useSocial'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  userId: number
  nickname: string
  anonymous?: boolean
  anonymousLabel?: string
}
const UserName = observer(function UserName(props: Props) {
  const person = derived(() => db.people.find((p) => p.id === props.userId && p.enabled))

  return (
    <>
      {!props.anonymous && person.value ? (
        <button
          type="button"
          className="author-link"
          onClick={() => {
            visitProfile(person.value!.id)
          }}
        >
          {props.nickname}
        </button>
      ) : (
        <span>{props.anonymous ? props.anonymousLabel || '匿名同学' : props.nickname}</span>
      )}
    </>
  )
})

export default UserName
