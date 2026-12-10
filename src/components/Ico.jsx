// src/components/Ico.jsx
// One of Bloom's own icons, in the app's filled Material style, sized to the
// text around it and drawn in its colour — what Bloom's buttons, headings and
// badges use instead of colour emoji. The names are UI_ICONS in
// src/lib/iconset.js (made by scripts/build-iconset.mjs).
//
//   <Ico name="inbox" /> Inbox
import { UI_ICONS } from '../lib/iconset.js'

export default function Ico({ name, size = '1.15em', className = '', style, title }) {
  const d = UI_ICONS[name]
  if (!d) return null
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={'ico ' + className} role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'} aria-label={title}
      style={{ display: 'inline-block', verticalAlign: '-0.18em', flexShrink: 0, ...style }}>
      <path fill="currentColor" d={d} />
    </svg>
  )
}
