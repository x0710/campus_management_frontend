import { apiMode } from '../../composables/hpw/useSession'
import { orbisVariant } from '../../config/hpw/themes'
import { derived } from '../../store/hpw/state'
import { observer } from 'mobx-react-lite'

interface Props {
  posts: number
  replies: number
}
const TsukuyomiMasthead = observer(function TsukuyomiMasthead(props: Props) {
  // 月读的四套样式各有自己的名字，标题跟着换
  const STYLE_NAME: Record<string, { zh: string; en: string }> = {
    space: { zh: '月读', en: 'Tsukuyomi Campus Community' },
    matsuri: { zh: '夜祭', en: 'Matsuri Campus Community' },
    // 样式在设置里叫「恶魔」，进站后的社区名是「烟火」
    devil: { zh: '烟火', en: 'Hanabi Campus Community' },
    // 样式在设置里叫「168」，进站后的社区名是「茶绘」
    k168: { zh: '茶绘', en: 'Chahui Campus Community' },
  }
  const style = derived(() => STYLE_NAME[orbisVariant.value] || STYLE_NAME.space)

  return (
    <>
      <section aria-label={`${style.value.zh}校园社区`} className="ts-community-intro">
        <div className="ts-community-name">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth=".7" />
            <path d="M65 19a34 34 0 1 0 17 54A29 29 0 0 1 65 19Z" fill="currentColor" />
            <ellipse
              cx="50"
              cy="50"
              rx="49"
              ry="16"
              transform="rotate(-34 50 50)"
              fill="none"
              stroke="currentColor"
            />
            <circle cx="85" cy="26" r="4" fill="#ce739e" />
          </svg>
          <div>
            <strong>
              {style.value.zh}
              <span>校园空间</span>
            </strong>
            <small>{style.value.en}</small>
          </div>
        </div>
        <div className="ts-community-greeting">
          <p>在这里，自由发生。</p>
          <span>
            日常、灵感，和还没说出口的话。
            <br />
            把你的声音，留在校园的这一面。
          </span>
        </div>
        <div className="ts-community-counts">
          <span>
            <strong>{props.posts}</strong> 条校园动态
          </span>
          <span>
            <strong>{props.replies}</strong> 次对话回应
          </span>
          <small>{apiMode.value ? style.value.zh + '校园社区' : '本机演示社区'}</small>
        </div>
      </section>
    </>
  )
})

export default TsukuyomiMasthead
