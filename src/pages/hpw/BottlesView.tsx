import { ChevronRight, FlaskConical, Trash2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { db, active, bottleName, dateTime } from '../../store/hpw/data'
import { me, requireLogin, apiMode } from '../../composables/hpw/useSession'
import { askConfirm } from '../../composables/hpw/useModal'
import { wall, loadMyBottles, removeBottle as apiRemoveBottle, readableError } from '../../store/hpw/wall'
import { bottleMode, demoThrownBottles } from '../../api/hpw/bottles'
import { useEffect } from 'react'
import { clsx } from 'clsx'
import { useChange, derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

const BottleRoom = lazy(() => import('../../components/hpw/bottles/BottleRoom'))

interface Props {
  bottleTab: string
  onBottleTabChange: (value: string) => void
  onOpenBottle?: (id: number) => void
  onCatchBottle?: () => void
  onToast?: (message: string) => void
}
const BottlesView = observer(function BottlesView(props: Props) {
  const ownBottles = derived(() =>
    apiMode.value
      ? wall.bottles
      : db.bottles.filter((b) => b.user_id === me.value?.id).sort((a, b) => b.id - a.id),
  )
  /** 刚捞到、还没被投进「我的瓶子」的别人的瓶子：给它一个稳定入口，切标签页也不丢 */
  const caughtBottles = derived(() => (apiMode.value && wall.caughtBottle ? [wall.caughtBottle] : []))
  const replyCount = (id: number) =>
    apiMode.value ? null : db.replies.filter((r) => r.bottle_id === id).length
  /* 河道里投出去的瓶子（演示模式才有，真实接口时由后端返回） */
  const riverThrown = derived(() =>
    bottleMode.value === 'demo' ? [...demoThrownBottles.value].reverse() : [],
  )
  useChange(apiMode.value, (on) => {
    if (on) void loadMyBottles()
  })
  function removeBottle(id: number) {
    askConfirm('删除后，这只瓶子及其回复入口将不再显示。', async () => {
      if (apiMode.value) {
        try {
          await apiRemoveBottle(id)
          props.onToast?.('瓶子已删除')
        } catch (error) {
          props.onToast?.(readableError(error))
        }
        return
      }
      db.bottles = db.bottles.filter((b) => b.id !== id)
      props.onToast?.('瓶子已删除')
    })
  }
  useEffect(() => {
    if (apiMode.value) void loadMyBottles()
  }, [])

  return (
    <>
      <div className="feed-toolbar">
        <div className="tabs">
          <button
            className={clsx({ active: props.bottleTab === 'catch' })}
            onClick={() => {
              props.onBottleTabChange('catch')
            }}
          >
            河道漂流
          </button>
          <button
            className={clsx({ active: props.bottleTab === 'mine' })}
            onClick={() => {
              props.onBottleTabChange('mine')
            }}
          >
            我的瓶子
          </button>
        </div>
        <span>
          捞到才看得到{' '}
          <button
            className="text-button"
            onClick={() => {
              props.onCatchBottle?.()
            }}
          >
            捞一只瓶子
          </button>
        </span>
      </div>
      {caughtBottles.value.length ? (
        <div className="item-list">
          {caughtBottles.value.map((bottle) => (
            <article key={`caught-${bottle.id}`} className="panel bottle-list-item">
              <div className="section-heading">
                <span className="category-label">{bottleName(bottle.kind)}</span>
                <span className="status-text">捞到的瓶子</span>
              </div>
              <p>{bottle.content}</p>
              <div className="item-footer">
                <small>{dateTime(bottle.created_at)} 投放</small>
                <button
                  className="text-button"
                  onClick={() => {
                    props.onOpenBottle?.(bottle.id)
                  }}
                >
                  查看回声 <ChevronRight size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {props.bottleTab === 'catch' ? (
        <Suspense fallback={<p role="status">正在加载漂流瓶…</p>}>
          <BottleRoom />
        </Suspense>
      ) : (
        <div className="item-list">
          {riverThrown.value.map((bottle) => (
            <article key={bottle.id} className="panel bottle-list-item">
              <div className="section-heading">
                <span className="category-label">河道投放</span>
                <span className="status-text">漂流中</span>
              </div>
              <p>{bottle.content}</p>
              <div className="item-footer">
                <small>{dateTime(new Date(bottle.createdAt).toISOString())} 投放</small>
              </div>
            </article>
          ))}
          {ownBottles.value.map((bottle) => (
            <article key={bottle.id} className="panel bottle-list-item">
              <div className="section-heading">
                <span className="category-label">{bottleName(bottle.kind)}</span>
                <span className="status-text">{active(bottle) ? '漂流中' : '已到期'}</span>
              </div>
              <p>{bottle.content}</p>
              <div className="item-footer">
                <small>{dateTime(bottle.created_at)} 投放</small>
                <button
                  className="text-button"
                  onClick={() => {
                    props.onOpenBottle?.(bottle.id)
                  }}
                >
                  {replyCount(bottle.id) === null ? '查看回声' : `${replyCount(bottle.id)} 条回声`}{' '}
                  <ChevronRight size={15} />
                </button>
                <button
                  aria-label="删除瓶子"
                  className="icon-button"
                  onClick={() => {
                    removeBottle(bottle.id)
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
          {!ownBottles.value.length && !riverThrown.value.length ? (
            <div className="empty-state">
              <FlaskConical size={32} />
              <h2>{me.value ? '还没有投放过瓶子' : '登录后查看你的瓶子'}</h2>
              <p>写下一段话，让它遇见愿意倾听的人。</p>
              <button
                className="button secondary"
                onClick={() => {
                  if (requireLogin()) props.onBottleTabChange('catch')
                }}
              >
                去河边投一只
              </button>
            </div>
          ) : null}
        </div>
      )}
    </>
  )
})

export default BottlesView
