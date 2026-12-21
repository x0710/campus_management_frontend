import { BookOpen, ChevronRight, Hourglass, LockKeyhole } from 'lucide-react'
import { db, time, dateTime } from '../../store/hpw/data'
import { me, apiMode } from '../../composables/hpw/useSession'
import { wall, loadCapsules } from '../../store/hpw/wall'
import type { Capsule } from '../../types/hpw'
import type { CapsuleView } from '../../api/hpw/adapt'
import { useEffect } from 'react'
import { clsx } from 'clsx'
import { useChange, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  onOpenCapsule?: (id: number) => void
  onNewCapsule?: () => void
}
const CapsulesView = observer(function CapsulesView(props: Props) {
  const ownCapsules = derived<(Capsule | CapsuleView)[]>(() =>
    apiMode.value
      ? wall.capsules
      : db.capsules.filter((c) => c.user_id === me.value?.id).sort((a, b) => b.id - a.id),
  )
  // API 模式用后端判定，本机模式按时间戳判断。
  const unlocked = (capsule: Capsule | CapsuleView) =>
    'unlocked' in capsule ? capsule.unlocked : Date.parse(capsule.unlock_at) <= time.value
  useChange(apiMode.value, (on) => {
    if (on) void loadCapsules()
  })
  useEffect(() => {
    if (apiMode.value) void loadCapsules()
  }, [])

  return (
    <>
      <p className="privacy-note">
        <LockKeyhole size={15} />
        仅本人可见 · {apiMode.value ? '内容由后端在到期前不返回正文' : '本地演示不提供真实加密封存'}
      </p>
      <div className="capsule-list">
        {ownCapsules.value.map((capsule) => (
          <article key={capsule.id} className="panel capsule-card">
            <span className="capsule-icon">
              {unlocked(capsule) ? <BookOpen size={25} /> : <LockKeyhole size={25} />}
            </span>
            <div>
              <span className={clsx('status-text', { unlocked: unlocked(capsule) })}>
                {unlocked(capsule) ? '已开启' : '等待开启'}
              </span>
              <h2>{capsule.title}</h2>
              <p>{dateTime(capsule.unlock_at)} 开启</p>
              <small>{dateTime(capsule.created_at)} 封存</small>
            </div>
            <button
              className="button secondary compact"
              onClick={() => {
                props.onOpenCapsule?.(capsule.id)
              }}
            >
              {unlocked(capsule) ? '读一读' : '查看'}
              <ChevronRight size={15} />
            </button>
          </article>
        ))}
      </div>
      {!ownCapsules.value.length ? (
        <div className="empty-state">
          <Hourglass size={32} />
          <h2>未来，等着你的来信</h2>
          <p>把此刻的想法存下来，约定一个重逢的时间。</p>
          <button
            className="button primary"
            onClick={() => {
              props.onNewCapsule?.()
            }}
          >
            写第一枚胶囊
          </button>
        </div>
      ) : null}
    </>
  )
})

export default CapsulesView
