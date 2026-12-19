// src/components/InboxTasksSheet.jsx
// The inbox, as a list: every task with no date that isn't done. Used two ways
// — as the menu behind the add sheet's "Inbox tasks" bubble (tap a task to
// schedule it), and as the body of the Inbox dropdown on the Thoughts page.
import { Icon, InlineIcon } from './IconPicker.jsx'
import { iconColorOn, shownIconFor } from '../lib/glyphs.jsx'
import { durationLabel } from '../lib/durations.js'
import { PickerRemoveBar, PickerRemoveButton, usePickerRemove, usePickerRemoveMode } from './PickerRemove.jsx'
import { inboxActions } from '../lib/inboxTasks.js'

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
  const icon = shownIconFor(t.text || t.title || '', t.icon, labels[0]?.icon || '')
  const subCount = Array.isArray(t.subtasks) ? t.subtasks.length : 0
  const meta = [
    t.takenOff ? 'Needs a new time today' : '',
    t.durationMins ? durationLabel(t.durationMins) : '',
    subCount ? `${subCount} subtask${subCount > 1 ? 's' : ''}` : '',
    ...labels.map(c => c.label),
    t.person ? `for ${t.person}` : '',
  ].filter(Boolean).join(' · ')
  return (
    <div data-testid="inbox-task" data-taken-off={t.takenOff ? 'true' : undefined} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 0', borderTop:'1px solid #F1EDF2' }}>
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

// The menu behind the "Inbox tasks" bubble.
export default function InboxTasksSheet({ tasks = [], categories = [], onPick, onClose }) {
  const removing = usePickerRemoveMode(tasks.length)
  return (
    <div onClick={onClose}
      style={{ position:'fixed', inset:0, background:'rgba(20,28,38,.5)', zIndex:1300, display:'flex', alignItems:'flex-end', justifyContent:'center' }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Inbox tasks"
        style={{ background:'white', borderRadius:'22px 22px 0 0', width:'100%', maxWidth:480, maxHeight:'80vh', overflowY:'auto', padding:'16px 16px calc(18px + env(safe-area-inset-bottom))', boxShadow:'0 -10px 44px rgba(20,40,60,.28)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
          <span style={{ fontSize:16, fontWeight:700, color:'var(--text)', fontFamily:'DM Sans,sans-serif' }}><InlineIcon id="inbox" /> Inbox tasks</span>
          <span style={{ fontSize:12, color:'var(--muted)' }}>{tasks.length ? `${tasks.length} unscheduled` : ''}</span>
          <button type="button" onClick={onClose} aria-label="Close"
            style={{ marginLeft:'auto', width:30, height:30, borderRadius:'50%', border:'none', background:'#F1F2F5', color:'var(--muted)', fontSize:14, cursor:'pointer' }}>✕</button>
        </div>
        <div style={{ fontSize:12, color:'var(--muted)', marginBottom:8 }}>
          {tasks.length ? 'Tap a task to open it. Hold for removal options.' : ''}
        </div>
        <PickerRemoveBar mode={removing} />
        {tasks.length === 0 ? <InboxEmpty /> : tasks.map(t => (
          <InboxTaskRow key={t.id} t={t} categories={categories} onOpen={onPick} openVerb="Open" mode={removing}
            onRemove={() => inboxActions().removeFromPicker(t.id)} />
        ))}
      </div>
    </div>
  )
}
