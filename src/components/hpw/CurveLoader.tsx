import { observer } from 'mobx-react-lite'
import './CurveLoader.css'

const CurveLoader = observer(function CurveLoader() {
  const path = Array.from({ length: 121 }, (_, i) => {
    const t = (i / 120) * Math.PI * 2
    return `${i === 0 ? 'M' : 'L'}${(16 + 11 * Math.sin(3 * t + Math.PI / 2)).toFixed(2)},${(16 + 11 * Math.sin(2 * t)).toFixed(2)}`
  }).join(' ')

  return (
    <>
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true" className="curve-loader">
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" pathLength="100" />
      </svg>
    </>
  )
})

export default CurveLoader
