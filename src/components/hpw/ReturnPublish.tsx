import { observer } from 'mobx-react-lite'

interface Props {
  onCompose?: () => void
}
const ReturnPublish = observer(function ReturnPublish(props: Props) {
  return (
    <>
      <button
        aria-label="发布校园动态"
        className="r99-forum-publish"
        onClick={() => {
          props.onCompose?.()
        }}
      >
        <span aria-hidden="true" className="r99-publish-art" />
        <span aria-hidden="true" className="r99-publish-latin">
          FLOWING
          <br />
          <b>VOICES</b>
        </span>
        <strong>分享校园生活</strong>
        <span className="r99-publish-ticket">
          <em aria-hidden="true">Your Voice</em>
          <span>
            发布<small>SHARE</small>
          </span>
        </span>
      </button>
    </>
  )
})

export default ReturnPublish
