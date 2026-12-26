// Settings → Look → Done icon: what a done circle is filled in with, for the
// theme that's on (lib/doneIcon.js). The last one opens every icon.
import { useState, useSyncExternalStore } from 'react'
import IconSearchSheet from './IconSearchSheet.jsx'
import { Icon } from './IconPicker.jsx'
import { DONE_ICONS, DONE_ICON_EVENT, doneIcon, setDoneIcon } from '../lib/doneIcon.js'

const watch = (fn) => { window.addEventListener(DONE_ICON_EVENT, fn); return () => window.removeEventListener(DONE_ICON_EVENT, fn) }

export default function DoneIconPick({ theme, onChange }) {
  const now = useSyncExternalStore(watch, () => doneIcon(theme.id))
  const [more, setMore] = useState(false)
  const pick = (v) => { setDoneIcon(v || '', theme.id); onChange?.() }
  const own = now && !DONE_ICONS.some(([v]) => v === now)
  const face = (v) => (v ? <Icon value={v} size={20} color="var(--on-accent, #fff)" /> : <span style={{ fontSize:19, fontWeight:700, lineHeight:1 }}>✓</span>)
  return (
    <div className="done-picks" data-testid="done-picks">
      {DONE_ICONS.map(([v, label]) => <button key={v || 'check'} type="button" aria-label={label} aria-pressed={now === v} onClick={() => pick(v)}>{face(v)}</button>)}
      <button type="button" className={own ? '' : 'more'} aria-label="Choose another icon" aria-pressed={!!own} onClick={() => setMore(true)}>{own ? face(now) : 'More'}</button>
      {more && <IconSearchSheet icon={now} onPick={v => { pick(v); setMore(false) }} onClose={() => setMore(false)} />}
    </div>
  )
}
