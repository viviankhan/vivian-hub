// src/components/InboxTasksSheet.jsx
// One Inbox task (no date yet) as a row, and what an empty Inbox says. Used by the
// Inbox on the Thoughts page and by a block's parts. The + sheet's own list of
// Inbox tasks is SavedTasks.jsx.
import { Icon, InlineIcon } from './IconPicker.jsx'
import { iconColorOn, shownIconFor } from '../lib/glyphs.jsx'
import { taskPhoto } from '../lib/photoFace.js'
import { durationLabel } from '../lib/durations.js'
import { PickerRemoveButton, usePickerRemove } from './PickerRemove.jsx'

const FALLBACK = '#8899AA'

// One task row. `actions` is whatever sits at its right-hand end. With
// `onRemove`, holding the row shows a × that deletes it (PickerRemove.jsx);
// `mode` makes that every row of the list at once, and `quiet` hides the ⋯
// until then. The color is the task's own, else its first label's that has one.
export function InboxTaskRow({ t, categories = [], onOpen, openVerb = 'Schedule', actions = null, onRemove = null, mode = null, quiet = false }) {
  const control = usePickerRemove(!!onRemove, mode)
  const ids = (Array.isArray(t.cats) && t.cats.length) ? t.cats : (t.cat ? [t.cat] : t.tag ? [t.tag] : [])
  const labels = ids.map(id => categories.find(c => c.id === id)).filter(Boolean)
  const accent = t.color || labels.find(c => c.color)?.color || FALLBACK
  const icon = shownIconFor(t.text || t.title || '', t.icon, labels[0]?.icon || '', taskPhoto(t))
  const subCount = Array.isArray(t.subtasks) ? t.subtasks.length : 0
  const meta = [
    t.takenOff ? 'Needs a new time today' : '',
    t.durationMins ? durationLabel(t.durationMins) : '',
    subCount ? `${subCount} subtask${subCount > 1 ? 's' : ''}` : '',
    ...labels.map(c => c.label),
    t.person ? `for ${t.person}` : '',
  ].filter(Boolean).join(' · ')
  return (
    <div className="inbox-row" data-testid="inbox-task" data-taken-off={t.takenOff ? 'true' : undefined} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 0', borderTop:'1px solid #F1EDF2' }}>
      <button type="button" {...control.buttonProps} onClick={e => { if (control.allow(e)) onOpen(t) }} aria-label={`${openVerb} ${t.text || 'task'}`}
        style={{ flex:1, minWidth:0, display:'flex', alignItems:'center', gap:10, border:'none', background:'none', padding:0, cursor:'pointer', textAlign:'left', fontFamily:'DM Sans,sans-serif' }}>
        <span style={{ width:32, height:32, borderRadius:10, flexShrink:0, background:accent, display:'flex', alignItems:'center', justifyContent:'center' }}>
          {icon
            ? <Icon value={icon} size={17} color={iconColorOn(accent)} />
            : <span style={{ color:iconColorOn(accent), fontSize:14, fontWeight:700 }}>{((t.text || '').trim()[0] || '?').toUpperCase()}</span>}
        </span>
        <span style={{ flex:1, minWidth:0 }}>
          <span style={{ display:'block', fontSize:14, fontWeight:600, color:'var(--text)', overflowWrap:'anywhere' }}>{t.text || 'Untitled task'}</span>
          {meta && <span style={{ display:'block', fontSize:11, color:'var(--muted)', marginTop:1 }}>{meta}</span>}
        </span>
      </button>
      {onRemove && <PickerRemoveButton control={control} label={t.text || 'task'} onRemove={onRemove} verb={t.takenOff ? 'Clear' : 'Remove'} quiet={quiet} />}
      {actions}
    </div>
  )
}

export function InboxEmpty() {
  return (
    <div style={{ fontSize:12.5, color:'var(--muted)', lineHeight:1.5, padding:'10px 0 4px' }}>
      No tasks waiting. When you clear a task’s date, or add one without a date, it waits here until you give it a day.
    </div>
  )
}
