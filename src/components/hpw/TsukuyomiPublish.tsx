import { ArrowUpRight } from 'lucide-react'
import { observer } from 'mobx-react-lite'

interface Props {
  onCompose?: () => void
}
const TsukuyomiPublish = observer(function TsukuyomiPublish(props: Props) {
  return (
    <>
      <button
        aria-label="发布校园动态"
        className="tsukuyomi-publish"
        onClick={() => {
          props.onCompose?.()
        }}
      >
        <span className="ts-publish-copy">
          <strong>
            让此刻
            <br />
            被听见。
          </strong>
          <span className="ts-publish-action">
            发布动态 <ArrowUpRight size={15} />
          </span>
        </span>
        <svg viewBox="0 0 180 200" aria-hidden="true" className="ts-signal-mark">
          <g fill="none" stroke="currentColor">
            <ellipse cx="90" cy="99" rx="70" ry="27" transform="rotate(-38 90 99)" strokeWidth="1" />
            <circle cx="90" cy="99" r="54" strokeWidth="1" strokeDasharray="77 16 21 10" />
            <path d="M110 54a44 44 0 1 0 20 73 35 35 0 0 1-20-73Z" strokeWidth="2" />
            <path d="M34 156v-13m10 20v-27m10 34v-40m10 30v-20m10 14v-8" strokeWidth="3" />
          </g>
          <circle cx="145" cy="65" r="5" fill="#ef91ba" />
          <circle cx="36" cy="134" r="3" fill="currentColor" />
          <path d="m132 31 3 6 7 1-5 4 1 7-6-4-6 4 2-7-5-4 7-1Z" fill="currentColor" />
        </svg>
      </button>
    </>
  )
})

export default TsukuyomiPublish
