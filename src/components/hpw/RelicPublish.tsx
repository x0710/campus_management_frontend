import { observer } from 'mobx-react-lite'

interface Props {
  onCompose?: () => void
}
const RelicPublish = observer(function RelicPublish(props: Props) {
  return (
    <>
      <button
        aria-label="发布校园动态"
        className="relic-publish"
        onClick={() => {
          props.onCompose?.()
        }}
      >
        <span className="relic-publish-copy">
          <strong>分享此刻</strong>
          <span>
            把校园里的故事，
            <br />
            说给愿意倾听的人。
          </span>
          <b>
            发布动态 <span aria-hidden="true">→</span>
          </b>
        </span>
        <span aria-hidden="true" className="relic-publish-medallion" />
      </button>
    </>
  )
})

export default RelicPublish
