import { PhotoStrip } from './PhotoAttach.jsx'
import { isCommitmentIdConflict } from '../lib/storage.js'
// src/components/AddItemModal.jsx
// A shared "add something to the calendar" sheet used by both the Today tab
// (locked to today) and the Calendar tab (any date). It creates a commitment
// — which shows on the Calendar + Week and feeds reminders — and lets you set
// a start time and end time (with quick-duration buttons that fill the end
// from the start), plus optional custom reminder lead times that override the
// global defaults just for this item.
import { useState, useEffect, useRef, useLayoutEffect, Fragment } from 'react'
import DateField from './DateField.jsx'
import TimeField from './TimeField.jsx'
import { TaskTimeFields } from './TaskSchedule.jsx'
import { currentOpenTimer, finishOpenTimer, newOpenTimer } from '../lib/openEndedTask.js'
import MiniCalendar from './MiniCalendar.jsx'
import { nowProgress, taskProgress, splitTimePrefix, detachedOccurrenceId } from '../lib/occurrences.js'
import { Icon, IconPicker, InlineIcon } from './IconPicker.jsx'
import { venueFromNotes } from '../lib/assistantDetails.js'
import ColorIconPicker from './ColorIconPicker.jsx'
import ColorSwatchRow, { TASK_COLORS } from './ColorSwatchRow.jsx'
import { suggestGlyph, iconColorOn, shownIconFor } from '../lib/glyphs.jsx'
import { isPhotoIcon, photoOfDay, taskPhoto } from '../lib/photoFace.js'
import { snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { CANCEL_TASK, MISSED_TASK } from '../lib/notDone.js'
import { useLifelogVersion } from './DayNote.jsx'
import { LEAD_OPTIONS, getItemReminders, getItemSound, setItemSound, setItemReminders, defaultLeadsLabel, leadsPhrase, getDefaultLeads } from '../lib/notifications.js'
import { AlertPicker, alertName } from './AlertPicker.jsx'
import { SOUNDS, playSound } from '../lib/sounds.js'
import { addClockMinutes, spanMinutes, sameDayMinutes, endsNextDay, startBefore, dayBefore } from '../lib/clockSpan.js'
import { getDurationPresets, setDurationPresets, resetDurationPresets, parseDuration, durationLabel } from '../lib/durations.js'
import { predictLabel } from '../lib/predictLabel.js'
import { geolocationSupported, getCurrentLocation, searchPlaces, reverseGeocode, RADIUS_OPTIONS, radiusLabel } from '../lib/geofence.js'
import { getSavedPlaces, getRecentPlaces, rememberPlace } from '../lib/places.js'
import { isFixed } from '../lib/fixed.js'
import { cleanDuring } from '../lib/during.js'
import { activeAccent } from '../lib/appearance.js'
import { fieldType, fieldsForCats, recordLinksForCats, hasValue, recordFolders, labelMetaFor } from '../lib/labels.js'
import { reorderLabels, canReorderLabels, addLabel, canAddLabels, canEditLabels, updateLabel, removeLabel, nextSortOrder } from '../lib/labelOrder.js'
import { useDragReorder } from '../lib/reorder.js'
import { useSwipeClose } from '../lib/swipeClose.js'
import SubtaskReorder from './SubtaskReorder.jsx'
import { stepInUse, stepDates } from '../lib/stepList.js'
import { NestedStepEntry } from './NestedStepControls.jsx'
import { Glyph } from '../lib/glyphs.jsx'
import { compressImage } from '../lib/trackers.js'
import { getTaskMenu, taskMenuRow, TASK_MENU_EVENT } from '../lib/taskMenuPrefs.js'
import { useInboxTasks, inboxActions, takenOffCopyId } from '../lib/inboxTasks.js'
import SavedTasks, { SearchGlyph } from './SavedTasks.jsx'
import DayNote from './DayNote.jsx'
import { isMedSync, getMedIds, setMedTask } from '../lib/lifelog.js'

const DEFAULT_CATEGORIES = [{ id:'other', label:'Other', color:'#8899AA' }]

// A one-line-looking text field that WRAPS long text onto more lines and grows
// to fit, instead of the old <input> that let a long subtask run off the edge
// of its container. Used for subtask rows.
function GrowField({ value, onChange, placeholder, style, onKeyDown }) {
  const ref = useRef(null)
  // Re-measure after every render (before paint, so no flicker): collapse to 0
  // then grow to the content's scroll height. minHeight:0 is essential — the
  // global `textarea { min-height:160px }` rule would otherwise pin every
  // subtask field to a giant 160px box. With both, the field sits at one line
  // and grows only as the text wraps.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = el.scrollHeight + 'px'
  })
  return (
    <textarea ref={ref} rows={1} value={value} placeholder={placeholder} onKeyDown={onKeyDown}
      onChange={onChange}
      style={{ ...style, boxSizing:'border-box', resize:'none', overflow:'hidden', lineHeight:1.4, minHeight:0 }} />
  )
}

// The task's notes. It grows to show every line, so a room or a join link
// further down is never hidden behind a small scrolling box.
function NotesField({ value, onChange, placeholder, style }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = Math.max(el.scrollHeight, 66) + 'px'
  })
  return <textarea ref={ref} data-testid="task-notes" rows={3} value={value} onChange={onChange} placeholder={placeholder}
    style={{ ...style, boxSizing:'border-box', resize:'none', overflow:'hidden', minHeight:0 }} />
}

const inp = { width:'100%', fontSize:14, padding:'10px 12px', borderRadius:10, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none', boxSizing:'border-box' }
const fieldLabel = { fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', marginBottom:4 }

function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`
}
function prettyDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })
}
// Start/end clock math lives in lib/clockSpan.js: an end earlier than the
// start runs past midnight into the next day.
const addMinutes = addClockMinutes
const diffMinutes = spanMinutes
function prettyDur(mins) {
  if (!mins) return ''
  if (mins < 60) return `${mins} min`
  return mins % 60 === 0 ? `${mins/60} h` : `${(mins/60).toFixed(1)} h`
}

// ── Grouped detail-sheet building blocks (Structured-style) ────────
const ROW_ACCENT = '#3E9C86'  // calm green for the row icons

function IconCircle({ children, color = ROW_ACCENT }) {
  return (
    <span style={{ width:30, height:30, borderRadius:'50%', flexShrink:0, background:`${color}20`, color, display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
      {children}
    </span>
  )
}
function Chevron({ open }) {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#C2C7D0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
      style={{ transform: open ? 'rotate(90deg)' : 'none', transition:'transform .2s' }} aria-hidden="true">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  )
}
const CalIcon   = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4.5" width="18" height="16" rx="3"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="8" y1="2.5" x2="8" y2="6"/><line x1="16" y1="2.5" x2="16" y2="6"/></svg>)
const RepeatIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>)
const ClockIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7.5 12 12 15.5 14"/></svg>)
const TagIcon   = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.5 13.3 12.7 21a2 2 0 0 1-2.8 0l-6.9-6.9a2 2 0 0 1-.6-1.4V4.5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.6Z"/><circle cx="7.6" cy="7.6" r="1.3"/></svg>)
const BellIcon  = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 5.5 2.3 6.8 2.3 6.8H3.7S6 14.5 6 9Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>)
const PinIcon   = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s6-5.6 6-10.2A6 6 0 0 0 6 10.8C6 15.4 12 21 12 21Z"/><circle cx="12" cy="10.8" r="2.2"/></svg>)
const PersonIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>)
const StartAlertIcon = () => (<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" stroke="none" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>)
const EndAlertIcon   = () => (<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="none" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>)
const LeadAlertIcon  = () => (<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 3h6"/></svg>)
const MoreIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="17" r="2"/></svg>)
const BlockIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9.5h18"/></svg>)
const CheckIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.2 11 14.7 15.7 9.5"/></svg>)

// A tappable grouped-list row: [icon] main text … [hint] [chevron], with an
// optional expanded body underneath.
function DetailRow({ icon, iconColor, text, textMuted, hint, open, onClick, children }) {
  return (
    <div data-no-swipe={open ? '' : undefined}>
      <div onClick={onClick} {...(onClick ? { role:'button', tabIndex:0, 'aria-expanded':!!open,
        onKeyDown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick() } } } : {})}
        style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px', cursor: onClick ? 'pointer' : 'default', userSelect:'none' }}>
        <IconCircle color={iconColor}>{icon}</IconCircle>
        <span style={{ fontSize:15, fontWeight:500, color: textMuted ? 'var(--muted)' : 'var(--text)', minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{text}</span>
        <span style={{ marginLeft:'auto', display:'inline-flex', alignItems:'center', gap:7, flexShrink:0 }}>
          {hint && <span style={{ fontSize:13, color:'var(--muted)' }}>{hint}</span>}
          {onClick && <Chevron open={open} />}
        </span>
      </div>
      {open && <div style={{ padding:'2px 15px 15px 15px' }}>{children}</div>}
    </div>
  )
}
const RowDivider = () => <div style={{ height:1, background:'#EEEAF1', marginLeft:57 }} />

// ── Weekday helpers for the Repeat row ─────────────────────────
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const WEEKDAY_SHORT = { sunday:'Su', monday:'Mo', tuesday:'Tu', wednesday:'We', thursday:'Th', friday:'Fr', saturday:'Sa' }
const WEEKDAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
function weekdayOf(dateStr) {
  if (!dateStr) return null
  return WEEKDAYS[new Date(dateStr + 'T12:00:00').getDay()]
}
function daysSummary(days) {
  if (!days || !days.length) return 'Pick days'
  const set = new Set(days)
  if (set.size === 7) return 'Every day'
  const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
  if (weekdays.every(d => set.has(d)) && set.size === 5) return 'Weekdays'
  return WEEKDAY_ORDER.filter(d => set.has(d)).map(d => WEEKDAY_SHORT[d]).join(' · ')
}
function localTodayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
// Current wall-clock time as "HH:MM" (to the minute) — for the "End now" button.
function nowHHMM() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}
function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

// The add button names the day it will land on, so adding to another day is
// never a surprise: "Add to today", "Add to tomorrow", a weekday this week
// ("Add to Friday"), a date later this month ("Add to the 18th"), month/day in
// another month ("Add to 12/3"), and month/day/year in another year.
function addToDayLabel(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr + 'T12:00:00')
  if (isNaN(d)) return null
  const t = new Date(localTodayStr() + 'T12:00:00')
  const diff = Math.round((d - t) / 86400000)
  if (diff === 0) return 'Add to today'
  if (diff === 1) return 'Add to tomorrow'
  if (d.getFullYear() !== t.getFullYear()) return `Add to ${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()}`
  if (d.getMonth() !== t.getMonth()) return `Add to ${d.getMonth()+1}/${d.getDate()}`
  if (diff > 1 && diff < 7) return `Add to ${d.toLocaleDateString('en-US', { weekday:'long' })}`
  return `Add to the ${ordinal(d.getDate())}`
}

// Short relative label for the date row ("Today", "Tomorrow", weekday).
function relativeDay(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr + 'T12:00:00')
  const t = new Date(); t.setHours(12,0,0,0)
  const diff = Math.round((d - t) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff < 7) return d.toLocaleDateString('en-US', { weekday:'long' })
  return null
}


// A ledger — the Record details row, where a record label's own fields live.
const LedgerIcon = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h13v18H6.5A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3Z"/><path d="M9 3v18M12.5 8.5h3.5M12.5 12.5h3.5"/></svg>)

// ── One field a record label asks for ──────────────────────────
// The label decides the field's type; the type decides both the input you get
// here and where the value lands on the folder's record. A dot in the label
// color shows which label asked for it, so a task carrying two record labels
// still reads clearly.
function RecordField({ field, value, onChange, currency = '$' }) {
  const t = fieldType(field.type)
  const head = (
    <div style={{ ...fieldLabel, display:'flex', alignItems:'center', gap:6, marginBottom:5 }}>
      <span style={{ width:8, height:8, borderRadius:'50%', background: field.labelColor || ROW_ACCENT, flexShrink:0 }} />
      <span style={{ minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{field.name}</span>
    </div>
  )
  const wrap = (child, note) => (
    <div style={{ marginBottom:13 }}>
      {head}{child}
      {note && <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:5 }}>{note}</div>}
    </div>
  )
  const chipStyle = (on) => ({ fontSize:11.5, padding:'6px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
    border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--muted)' })

  switch (field.type) {
    case 'money':
      return wrap(
        <div style={{ position:'relative' }}>
          <span style={{ position:'absolute', left:11, top:10, color:'var(--muted)', fontSize:14 }}>{currency}</span>
          <input type="number" min="0" step="0.01" value={value ?? ''} onChange={e => onChange(e.target.value)}
            placeholder="0.00" style={{ ...inp, paddingLeft:26 }} />
        </div>,
        'Money in or out — the folder category on this label decides which.')
    case 'hours': {
      const m = Number(value) || 0
      return wrap(
        <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}>
          <input type="number" min="0" value={Math.floor(m / 60) || ''} onChange={e => onChange(Math.max(0, +e.target.value || 0) * 60 + (m % 60))}
            style={{ ...inp, width:72, textAlign:'center' }} />
          <span style={{ fontSize:12.5, color:'var(--muted)' }}>h</span>
          <input type="number" min="0" max="59" value={m % 60 || ''} onChange={e => onChange(Math.floor(m / 60) * 60 + Math.min(59, Math.max(0, +e.target.value || 0)))}
            style={{ ...inp, width:72, textAlign:'center' }} />
          <span style={{ fontSize:12.5, color:'var(--muted)' }}>m</span>
        </span>,
        'Leave it blank to record the task’s own scheduled length.')
    }
    case 'miles':
    case 'number':
      return wrap(<input type="number" min="0" step="0.1" value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder="0" style={inp} />)
    case 'note':
      return wrap(<textarea value={value ?? ''} onChange={e => onChange(e.target.value)} rows={3}
        placeholder="What this was for…" style={{ ...inp, minHeight:0, resize:'vertical', lineHeight:1.5 }} />)
    case 'choice':
      return wrap(
        (field.options || []).length
          ? <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
              {field.options.map(o => {
                const on = value === o
                return <button key={o} type="button" onClick={() => onChange(on ? '' : o)} style={chipStyle(on)}>{on ? '✓ ' : ''}{o}</button>
              })}
            </div>
          : <div style={{ fontSize:11.5, color:'var(--muted)' }}>No options on this field yet — add some in that folder in Records, under Labels.</div>)
    case 'date':
    case 'startDate':
    case 'endDate':
      return wrap(<DateField value={value || ''} onChange={onChange} style={inp} />)
    case 'check':
      return (
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:13 }}>
          <span style={{ flex:1, minWidth:0, fontSize:14, color:'var(--text)' }}>{field.name}</span>
          <button type="button" onClick={() => onChange(!value)} aria-pressed={!!value}
            style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: value ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: value ? 'flex-end' : 'flex-start' }}>
            <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
          </button>
        </div>
      )
    case 'photo':
      return wrap(
        <>
          <input type="file" accept="image/*" id={`rf-${field.id}`} style={{ display:'none' }}
            onChange={async e => {
              const file = e.target.files?.[0]; e.target.value = ''
              if (!file) return
              try { onChange(await compressImage(file, { maxDim: 900, quality: 0.6 })) } catch {}
            }} />
          <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
            <label htmlFor={`rf-${field.id}`}
              style={{ fontSize:12, padding:'8px 14px', borderRadius:10, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, border:'1px solid var(--border)', background:'white', color:'var(--teal)' }}>
              <InlineIcon id="camera" /> {value ? 'Replace photo' : 'Attach a photo'}
            </label>
            {value && <img src={value} alt="" style={{ height:44, borderRadius:8, border:'1px solid var(--border)' }} />}
            {value && <button type="button" onClick={() => onChange('')}
              style={{ fontSize:11, padding:'6px 11px', borderRadius:16, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>Remove</button>}
          </div>
        </>)
    default:
      return wrap(<input value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={t.name} style={inp} />)
  }
}

// A row in the header ⋯ menu, the one place for what can be done to a task
// besides changing its details.
function MenuRow({ icon, label, danger, testId, onClick }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId}
      style={{ display:'flex', alignItems:'center', gap:12, width:'100%', minHeight:44, padding:'12px 16px', border:'none', background:'transparent', cursor:'pointer',
        fontFamily:'DM Sans,sans-serif', fontSize:15, color: danger ? '#DC2626' : 'var(--text)', textAlign:'left' }}>
      <span style={{ display:'inline-flex', width:18, justifyContent:'center', flexShrink:0, color: danger ? '#DC2626' : 'var(--text)' }}>{icon}</span>{label}
    </button>
  )
}
const DupIcon = () => (<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>)
const SkipDayIcon = () => (<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/></svg>)
// A sticky-note with a folded corner — for "Move to Thoughts".
const NoteIcon2 = () => (<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v11l-5 5H4Z"/><path d="M20 15h-5v5"/></svg>)
// A clipboard, like the 📋 Saved tasks button — for "Save to Saved tasks".
const SaveIcon = () => (<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.5h6v1M9 11h6M9 15h4"/></svg>)
const TrashIcon2 = () => (<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 7h15M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7M6.5 7l1 12.5h9L17.5 7"/></svg>)
const TargetIcon = () => (<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>)

function AddItemSheet({ startSaved = false, onFocus = null, savedList = {}, savedTemplate = null, onSaveTemplate = null, templateFolders = [], newTemplate = false, requireDate = false, onPutBack = null, saveLabel = null, hidden = false, components = null, componentOnly = false, protectLayout = false, saveBusy = false, openTime = false, nestedSteps = {}, onSaveNested = null, onToggleNested = null, onRemoveNested = null, onPickInbox = null, existing = null, existingRecurring = null, occurrenceDate = null, onSaveOccurrence = null, onSaveFuture = null, onDeleteOccurrence = null, onDeleteFuture = null, presetDate = null, presetText = '', presetTime = '', presetDur = null, presetIcon = null, presetColor = null, presetCat = '', presetCats = null, presetDescription = '', presetSubtasks = null, presetReminders = null, lockDate = false, defaultRepeat = false, categories = [], routines = [], templates = [], onDeleteTemplate = null, labelModel = null, onSave, onSaveRecurring = null, onDelete = null, onDuplicate = null, onMoveToThoughts = null, onSaveToSaved = null, onNotDone = null, onCancelTask = null, onMoveToInbox = null, onDeleteWhy = null, onMarkDone = null, notDoneOn = false, clashCheck = null, onClose, title = 'Add to calendar' }) {
  const cats = (categories && categories.length) ? categories : DEFAULT_CATEGORIES
  const isEdit = !!existing
  const editingTemplate = !!savedTemplate
  const [templateFolder, setTemplateFolder] = useState(savedTemplate?.folder || '')
  // Editing an existing recurring task: it comes in the Recurring-tab row shape
  // (label with a time prefix, days, freq/interval/monthDay/durationMins). Split
  // it into the same fields the sheet uses so one editor serves both.
  const rec = existingRecurring
  const isRecEdit = !!rec
  // Editing one occurrence of a series: offer "just this event" vs "whole
  // series". Only possible when the parent supplied the occurrence's date and a
  // handler for detaching it. Default to this-event so a one-off tweak never
  // silently rewrites every day.
  const canEditOccurrence = isRecEdit && !!occurrenceDate && !!onSaveOccurrence
  // Splitting the series at this occurrence — apply the edits to this day and
  // every future one, leaving past occurrences on the old definition.
  const canEditFuture = isRecEdit && !!occurrenceDate && !!onSaveFuture
  const canScopedDelete = isRecEdit && !!occurrenceDate && (!!onDeleteOccurrence || !!onDeleteFuture)
  const [savingOccurrence, setSavingOccurrence] = useState(false)
  const primarySavePending = useRef(false)
  const [primarySaveError, setPrimarySaveError] = useState('')
  const [scopePrompt, setScopePrompt] = useState(false)   // save-time "this event / all events" chooser
  const recSplit = rec ? splitTimePrefix(rec.label ?? rec.text ?? '') : { time:null, title:'' }
  const [label, setLabel]         = useState(existing?.text ?? (rec ? recSplit.title : presetText) ?? '')
  // For a recurring-occurrence edit (opened from Today/Calendar) the date shows
  // the day you tapped — the occurrence — not the template's start date, so the
  // picker doesn't mysteriously jump back to when the series began. When editing
  // the template itself (Recurring tab, no occurrenceDate) it's the start date.
  const [date, setDate]           = useState(existing?.date ?? (occurrenceDate || rec?.startDate) ?? presetDate ?? '')
  const [time, setTime]           = useState(existing?.time ?? (rec ? (recSplit.time || '') : (presetTime || '')) ?? '')  // start
  const [endTime, setEndTime]     = useState(() => {
    if (existing?.time && existing?.durationMins) return addMinutes(existing.time, existing.durationMins)
    if (rec && recSplit.time && rec.durationMins) return addMinutes(recSplit.time, rec.durationMins)
    // A gap-fill preset arrives with a start time + a duration to occupy — derive
    // the end so the sheet opens already sized to the break.
    if (presetTime && presetDur) return addMinutes(presetTime, presetDur)
    return ''
  })
  // One or more category labels. The first stays the "primary" — it drives the
  // color dot, scheduling behavior, and everything that still reads a single
  // `cat`. Extra labels are purely additional tags. A brand-new task starts
  // with NO label — we only ever fill one in when it can be predicted from
  // past tasks (see `predictedCat` below), never a blind default.
  const [selectedCats, setSelectedCats] = useState(() => {
    if (Array.isArray(existing?.cats) && existing.cats.length) return existing.cats
    if (Array.isArray(presetCats) && presetCats.length) return presetCats
    const explicit = existing?.cat || rec?.cat || rec?.tag || presetCat
    return explicit ? [explicit] : []
  })
  // Once you touch the labels yourself, stop auto-predicting from the title.
  // (Editing something that already carries a label counts as chosen. A block's
  // preset category counts as chosen too.)
  const [catsTouched, setCatsTouched] = useState(!!(editingTemplate || existing?.cat || rec?.cat || rec?.tag || presetCat || (existing?.cats && existing.cats.length) || (Array.isArray(presetCats) && presetCats.length)))
  // A prediction from history — only offered for a still-untouched, unlabeled
  // task, and only when the model is confident. Otherwise null (stays unlabeled).
  const validCatIds = new Set(cats.map(c => c.id))
  const predictedCat = (!catsTouched && !selectedCats.length && labelModel)
    ? predictLabel(label, labelModel, validCatIds) : null
  // What the task actually gets: your explicit picks, else the live prediction.
  const effectiveCats = selectedCats.length ? selectedCats : (predictedCat ? [predictedCat] : [])
  const usingPrediction = !selectedCats.length && !!predictedCat
  const toggleCat = (id) => {
    setCatsTouched(true)
    setSelectedCats(prev => {
      const base = prev.length ? prev : effectiveCats
      return base.includes(id) ? base.filter(c => c !== id) : [...base, id]
    })
  }
  // The label chain is rearrangeable right here, where you actually notice
  // which labels you reach for: press and hold a chip and drag it up or down
  // its list. The new order is saved against the labels themselves (App
  // registers the save — see lib/labelOrder.js), so it holds on
  // every other sheet. A plain tap is untouched: the drag only arms after a
  // short hold. A chip stays inside the section it's shown in — a folder's
  // labels rearrange among themselves, and so do the ones under "Other labels".
  const labelSection = (id) => labelMetaFor(id).folders.length ? 'records' : 'plain'
  const labelDrag = useDragReorder({
    ids: cats.map(c => c.id),
    onReorder: reorderLabels,
    groupOf: labelSection,
    disabled: !canReorderLabels() || !(categories || []).length || cats.length < 2,
  })
  const chainCats = labelDrag.order.map(id => cats.find(c => c.id === id)).filter(Boolean)
  // Make a new label without leaving the sheet: it lands at the end of the chain
  // and is picked for this task.
  const [addingLabel, setAddingLabel]     = useState(false)
  const [newLabelText, setNewLabelText]   = useState('')
  const [newLabelColor, setNewLabelColor] = useState('#4A9EB5')
  const [newLabelBusy, setNewLabelBusy] = useState(false)
  const [newLabelError, setNewLabelError] = useState('')
  const newLabelPending = useRef(false)
  const commitNewLabel = async () => {
    const text = newLabelText.trim()
    if (!text || !canAddLabels() || newLabelPending.current) return
    setNewLabelError('')
    const existingCats = categories || []
    const same = existingCats.find(c => (c.label || '').toLowerCase() === text.toLowerCase())
    let id = same?.id
    if (!id) {
      newLabelPending.current = true
      setNewLabelBusy(true)
      try {
        const created = await addLabel({ label: text, color: newLabelColor, icon: '', sortOrder: nextSortOrder(existingCats) })
        if (!created?.id) throw new Error('Missing saved label')
        id = created.id
      } catch {
        setNewLabelError('Couldn’t add this label. Your draft is still here. Try again.')
        return
      } finally {
        newLabelPending.current = false
        setNewLabelBusy(false)
      }
    }
    setCatsTouched(true)
    setSelectedCats(prev => {
      const base = prev.length ? prev : effectiveCats
      return base.includes(id) ? base : [...base, id]
    })
    setNewLabelText(''); setAddingLabel(false)
  }
  // Edit labels: while it's on, tapping a label opens its name, color and icon
  // instead of picking it. This row is the only place labels are managed.
  const [editingLabels, setEditingLabels] = useState(false)
  const [labelDraft, setLabelDraft] = useState(null)   // { id, label, color, icon, sure }
  const labelsEditable = canEditLabels() && (categories || []).length > 0
  const saveLabelDraft = () => {
    const { id, color, icon } = labelDraft, label = labelDraft.label.trim()
    const was = (categories || []).find(c => c.id === id)
    if (!label) return
    if (was && (was.label !== label || was.color !== color || (was.icon || '') !== icon)) updateLabel(id, { label, color, icon })
    setLabelDraft(null)
  }
  const deleteLabelDraft = () => {
    removeLabel(labelDraft.id)
    setSelectedCats(prev => prev.filter(c => c !== labelDraft.id))
    setLabelDraft(null)
  }
  const [description, setDescription] = useState(existing?.description ?? rec?.note ?? presetDescription ?? '')
  const [subtasks, setSubtasks]   = useState(() =>
    // A repeating task's checklist is its template (meds, each maybe limited
    // to some weekdays); it's ticked per day on Today, not here.
    rec && Array.isArray(rec.subtasks) ? rec.subtasks.map(s => ({ ...stepDates(s), id: s.id, text: s.text || '', days: Array.isArray(s.days) && s.days.length ? s.days : null, done: false }))
    : Array.isArray(existing?.subtasks) ? existing.subtasks
    : Array.isArray(savedTemplate?.subtasks) ? savedTemplate.subtasks.map((t, i) => ({
        ...(typeof t === 'object' && t ? t : {}), id: t?.id || 'preset-step-' + i,
        text: typeof t === 'string' ? t : (t?.text || ''),
      })).filter(s => s.text.trim())
    : Array.isArray(presetSubtasks) ? presetSubtasks.map((t, i) => ({ id: 'st-' + Date.now() + '-' + i, text: (typeof t === 'string' ? t : (t?.text || '')).trim(), done: false })).filter(s => s.text)
    : [])
  const [nestedDraft, setNestedDraft] = useState({})
  const stageNested = (parent, text) => {
    const id = 'ss-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
    setNestedDraft(p => ({ ...p, [parent]: [...(p[parent] || []), { id, text }] }))
  }
  const saveNested = (id, day, scope) => onSaveNested?.({
    id, day, scope, parents: subtasks.filter(s => s.text.trim()).map(s => s.id), draft: nestedDraft,
  })
  const [newSub, setNewSub]       = useState('')
  // A step for one other day, that starts later, or that you took off: kept, but not shown here.
  const hiddenStep = (s) => { const day = occurrenceDate || localTodayStr(); return !!rec && !stepInUse(s, day) }
  // Who this commitment is to — "I told Sam I'd…". A one-off commitment field
  // (recurring templates don't carry a person). Shown under More options.
  const [person, setPerson]       = useState(existing?.person ?? savedTemplate?.person ?? '')
  // The secondary settings (time block, alerts, person, location) collapse under
  // a "More options" button so the sheet stays short. Auto-open when editing
  // something that already uses one of them, so nothing set is hidden.
  const [moreOpen, setMoreOpen]   = useState(() => {
    const it = existing || rec || savedTemplate
    return !!(it && (it.block || it.person || it.location || getItemReminders(it.id))) ||
      (!isEdit && Array.isArray(presetReminders) && presetReminders.length > 0)
  })
  const [alertPickerOpen, setAlertPickerOpen] = useState(false)

  // ── Record keeping ───────────────────────────────────────────
  // Values for the fields the picked record labels ask for, keyed by field id.
  // They ride along on the saved task, and App turns them into a real entry in
  // each linked folder — so the task lands on the day AND in the books, once.
  const [recordValues, setRecordValues] = useState(() =>
    (existing?.recordValues && typeof existing.recordValues === 'object') ? { ...existing.recordValues } : {})
  const setRecordValue = (id, v) => setRecordValues(prev => ({ ...prev, [id]: v }))
  // Which record folder is open in the label menu (see the Labels row below).
  // Opening the row with a record label already picked shows that folder open,
  // so what the task is being recorded under is never hidden behind a button.
  const [openFolder, setOpenFolder] = useState(null)
  const [folderTouched, setFolderTouched] = useState(false)
  const chooseFolder = (id) => { setFolderTouched(true); setOpenFolder(id) }

  // ── Your own editor rows ───────────────────────────────────────
  // Which rows show first and which tuck under "More options" is a setting
  // (Settings → Task editor rows); re-read it when another device changes it.
  const [menu, setMenu] = useState(getTaskMenu)
  useEffect(() => {
    const h = () => setMenu(getTaskMenu())
    window.addEventListener(TASK_MENU_EVENT, h)
    return () => window.removeEventListener(TASK_MENU_EVENT, h)
  }, [])

  // ── Duration ─────────────────────────────────────────────────
  // A task's length can come from an end time, a tapped preset, or a typed
  // duration. `manualDur` holds the length when there's no end time to derive
  // it from (e.g. a duration with no fixed start). The quick presets are
  // user-editable and stored per-device.
  const [lengthPicked, setLengthPicked] = useState(false)   // a length chosen since the start was last set
  const [manualDur, setManualDur] = useState(existing?.durationMins ?? rec?.durationMins ?? presetDur ?? null)
  const [durText, setDurText]     = useState('')
  // More time frames on the same day — the same task done in pieces (9–10 and
  // 11–1). The Start/End above is the first piece; each extra one is its own
  // start/end pair, and the task shows on the timeline once per piece while
  // staying one task (one checkbox, one set of subtasks).
  const [extraSlots, setExtraSlots] = useState(() =>
    (Array.isArray(existing?.extraSlots) ? existing.extraSlots : [])
      .filter(x => x && x.time)
      .map((x, i) => ({ key: 'sl-' + i, start: x.time, end: x.durationMins ? addMinutes(x.time, x.durationMins) : '' })))
  const [presets, setPresets]     = useState(() => getDurationPresets())
  const [editingPresets, setEditingPresets] = useState(false)
  const [newPreset, setNewPreset] = useState('')

  // ── Location ─────────────────────────────────────────────────
  // An optional place. When the device arrives within its radius, the task's
  // progress auto-starts regardless of the time it's set for (see App wiring).
  const [location, setLocation] = useState(existing?.location ?? rec?.location ?? null)
  const [locBusy, setLocBusy]   = useState(false)
  const [locErr, setLocErr]     = useState('')
  // Type-to-search a place (geocoded), so a location can be set without being there.
  const [locQuery, setLocQuery]   = useState('')
  const [locResults, setLocResults] = useState([])
  const [locSearching, setLocSearching] = useState(false)
  // One-tap suggestions: the user's saved default places + recently-used ones.
  const [savedPlaces]  = useState(() => getSavedPlaces())
  const [recentPlaces] = useState(() => getRecentPlaces())
  // Arrival radius is opt-in — this reveals the scrolling radius menu.
  const [radiusMenuOpen, setRadiusMenuOpen] = useState(false)
  useEffect(() => {
    const q = locQuery.trim()
    if (q.length < 3) { setLocResults([]); setLocSearching(false); return }
    setLocSearching(true)
    let cancelled = false
    const t = setTimeout(async () => {
      const results = await searchPlaces(q)
      if (!cancelled) { setLocResults(results); setLocSearching(false) }
    }, 450)
    return () => { cancelled = true; clearTimeout(t) }
  }, [locQuery])

  // ── Time block (container) ───────────────────────────────────
  // When on, this item isn't a task — it's a labeled window (e.g. "Work") that
  // draws a soft film behind the day's timeline for its time span; tasks
  // scheduled inside it stay normal. Can be one-off or repeat (e.g. weekdays).
  const [block, setBlock] = useState(existing?.block ?? rec?.block ?? false)
  // Reminders: default (use global) unless the user customizes. When editing,
  // prefill from the item's saved override; for a brand-new task the AI paste
  // flow can seed reminder leads (minutes before the start).
  const presetRem = (!isEdit && Array.isArray(presetReminders) && presetReminders.length)
    ? [...new Set(presetReminders.filter(n => Number.isFinite(n)))].sort((a, b) => b - a)
    : null
  const existingReminders = isEdit ? getItemReminders(existing.id) : presetRem
  const [useDefault, setUseDefault] = useState(!existingReminders)
  const [reminders, setReminders]   = useState(existingReminders || [])

  // ── Sub-checkbox helpers ─────────────────────────────────────
  const addSub = () => {
    if (!newSub.trim()) return
    setSubtasks(prev => [...prev, { id: 'st-' + Date.now(), text: newSub.trim(), done: false }])
    setNewSub('')
  }
  const toggleSub = (id) => setSubtasks(prev => prev.map(s => s.id === id ? { ...s, done: !s.done } : s))
  const editSub   = (id, text) => setSubtasks(prev => prev.map(s => s.id === id ? { ...s, text } : s))
  const removeSub = (id) => setSubtasks(prev => prev.filter(s => s.id !== id))
  // Which checklist item's weekday picker is open (a repeating task's items
  // can be limited to some days — zentrol on Fridays).
  const [daysFor, setDaysFor] = useState(null)
  const setSubDays = (id, day) => setSubtasks(prev => prev.map(s => {
    if (s.id !== id) return s
    const cur = s.days || []
    const next = cur.includes(day) ? cur.filter(d => d !== day) : [...cur, day]
    return { ...s, days: next.length ? next : null }
  }))
  // Reorder a subtask up/down (dir -1 / +1). Swap-with-neighbour keeps it simple
  // and works the same on touch and desktop — no drag library needed.
  const moveSub   = (id, dir) => setSubtasks(prev => {
    const i = prev.findIndex(s => s.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= prev.length) return prev
    const next = [...prev]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })

  // Optional per-task color. Empty = inherit the primary label's color.
  const [color, setColor] = useState(existing?.color ?? rec?.color ?? presetColor ?? '')
  // Optional per-task icon (glyph / emoji / uploaded image). Empty = auto:
  // suggest one from the title, then inherit the label's icon, then a letter.
  const [icon, setIcon] = useState(existing?.icon ?? rec?.icon ?? presetIcon ?? '')
  const [showColorIcon, setShowColorIcon] = useState(false)
  // Once you pick or clear an icon yourself, stop auto-suggesting from the
  // title. (Editing a task that already has an icon counts as "chosen".)
  const [iconTouched, setIconTouched] = useState(!!(existing?.icon || rec?.icon))
  const chooseIcon = (v) => { setIcon(v); setIconTouched(true) }
  // The icon actually shown/saved: your explicit pick if any, otherwise a
  // live suggestion matched from the title until you touch it.
  const autoIcon = (!iconTouched && !icon) ? suggestGlyph(label) : null
  const effectiveIcon = icon || autoIcon || ''
  // In-app alert sound for this item's reminders (device-local).
  const [sound, setSound] = useState(() => getItemSound(existing?.id) || 'chime')

  // ── Repeat ───────────────────────────────────────────────────
  // Turning this on makes the item a recurring task instead of a one-off — it
  // then shows on every matching day across Today, Week and Calendar, and is
  // editable in the Recurring tab. Offered for new items, when editing a
  // recurring template, and when editing a one-off (so you can convert an
  // existing task into a series) — anywhere the parent handed us onSaveRecurring.
  const canRepeat = !!onSaveRecurring || isRecEdit
  const [repeatFreq, setRepeatFreq] = useState(rec ? (rec.freq || 'weekly') : (defaultRepeat ? 'weekly' : 'once'))   // once | daily | weekly | monthly | yearly
  const [repeatInterval, setRepeatInterval] = useState(rec?.interval && rec.interval > 1 ? rec.interval : 1)
  const [repeatDays, setRepeatDays] = useState(() => {
    if (rec && Array.isArray(rec.days) && rec.days.length) return rec.days
    const wd = weekdayOf(existing?.date || rec?.startDate || presetDate || '')
    return wd ? [wd] : ['monday']
  })
  const [repeatEnd, setRepeatEnd] = useState(rec?.endDate || '')
  const repeatOn = repeatFreq !== 'once'
  const toggleRepeatDay = (d) => setRepeatDays(prev =>
    prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])
  const pickFreq = (f) => {
    setRepeatFreq(f)
    setRepeatInterval(1)
    if (f === 'weekly' && repeatDays.length === 0) {
      const wd = weekdayOf(date); if (wd) setRepeatDays([wd])
    }
  }
  const intervalUnit = repeatFreq === 'daily' ? 'day' : repeatFreq === 'monthly' ? 'month' : repeatFreq === 'yearly' ? 'year' : 'week'
  const bumpInterval = (d) => setRepeatInterval(n => Math.max(1, Math.min(99, n + d)))
  // Routine group this recurring task belongs to ('' = none). Files it under a
  // Morning/Night (or custom) group in the Recurring tab + tints its timeline
  // block with that group's film.
  const [routine, setRoutine] = useState(existing?.routine ?? rec?.routine ?? '')
  // Auto-complete: when on, the recurring task ticks itself off once its
  // window has passed — works for any task, not just those in a routine.
  const [autoComplete, setAutoComplete] = useState(!!(existing?.autoComplete ?? rec?.autoComplete))
  // Fixed time: stays put when the day is shifted (lib/fixed.js). Unset until
  // you touch it, so class and meeting labels keep counting as fixed.
  const [fixed, setFixed] = useState(existing?.fixed ?? rec?.fixed ?? null)
  // Happens during this (lib/during.js): names of things that sit inside this
  // task and last as long as it does (the MCAT session inside the walk).
  const [during, setDuring] = useState(() => cleanDuring(existing?.during ?? rec?.during))
  const [duringDraft, setDuringDraft] = useState('')
  const addDuring = () => { const next = cleanDuring([...during, duringDraft]); setDuring(next); setDuringDraft('') }
  // Medication: kept in its own synced list (lifelog.js) rather than on the
  // task, and assumed taken unless un-ticked — so turning it on turns on
  // auto-complete too.
  const medId = existing?.id || rec?.id || null
  const [isMed, setIsMed] = useState(() => isMedSync(medId))
  const medTouched = useRef(false)
  useEffect(() => {
    if (!medId) return
    getMedIds().then(m => { if (!medTouched.current) setIsMed(!!m[medId]) }).catch(() => {})
  }, [medId])
  const toggleMed = () => { medTouched.current = true; setIsMed(v => { if (!v) setAutoComplete(true); return !v }) }
  const saveMed = (id) => { if (id && (medTouched.current || isMed)) setMedTask(id, isMed).catch(() => {}) }

  // Which grouped row is expanded for editing (only one open at a time). On the
  // recurring page the Repeat row opens by default so the days are right there.
  const [expanded, setExpanded] = useState(openTime ? 'time' : (defaultRepeat || isRecEdit) ? 'repeat' : null)
  const toggleRow = (k) => setExpanded(e => (e === k ? null : k))
  // Header ⋯ menu (edit mode only). `why` is the reason being typed for
  // “Delete & log why”, which takes the menu's place while it is open.
  const [menuOpen, setMenuShown] = useState(false)
  const [why, setWhy] = useState(null)
  const setMenuOpen = (open) => { setWhy(null); setMenuShown(open) }
  // ── Saved tasks and Inbox tasks ──────────────────────────────
  // For a new task: one row opens the list of either (SavedTasks.jsx). A saved
  // task fills this sheet in, so only the time is left. An Inbox task swaps the
  // sheet over to that task, so saving schedules the task itself, not a copy.
  // `savedList` is what only the day knows: the tasks waiting on it.
  const canUseTemplates = !isEdit && !isRecEdit && Array.isArray(templates) && templates.length > 0
  const inboxTasks = useInboxTasks()
  const canUseInbox = !isEdit && !isRecEdit && !!onPickInbox
  const [picker, setPicker] = useState(startSaved ? { list:'saved', search:false } : null)   // { list: 'saved'|'inbox', search }
  // Opened from a link to Saved tasks: the list comes first with no new task
  // behind it. Tapping a saved task starts one; closing the list closes it all.
  const [listOnly, setListOnly] = useState(startSaved)
  // It names the task and sets its length. Notes, steps, labels and looks you
  // already put in stay; only what an earlier pick filled in is replaced.
  const filled = useRef(null)
  const newTaskId = useRef(null)   // one id for every try, so a retry after a failed save can't add it twice
  const applyTemplate = (t) => {
    const was = filled.current || {}
    const free = (now, before) => !now || (before != null && now === before)
    const next = { color: t.color || '', icon: t.icon || '', description: t.description || '', person: t.person || '',
      cats: (Array.isArray(t.cats) && t.cats.length) ? t.cats : (t.cat ? [t.cat] : []) }
    filled.current = next
    setLabel(t.text || '')
    if (t.durationMins) { setManualDur(t.durationMins); setLengthPicked(true); setDurText(''); if (time) setEndTime(addMinutes(time, t.durationMins)) }
    if (!selectedCats.length || selectedCats === was.cats) { setSelectedCats(next.cats); setCatsTouched(true) }
    if (free(color, was.color)) setColor(next.color)
    if (free(icon, was.icon) || !iconTouched) { setIcon(next.icon); setIconTouched(true) }
    if (free(description, was.description)) setDescription(next.description)
    if (free(person, was.person)) setPerson(next.person)
    // Fresh step ids + all unchecked, so each task made from the saved one is
    // its own independent copy.
    setSubtasks(mine => [...mine.filter(s => !String(s.id).startsWith('st-saved-')),
      ...(t.subtasks || []).map((s, i) => ({ id: 'st-saved-' + Date.now() + '-' + i, text: typeof s === 'string' ? s : s.text, done: false }))])
  }
  const hasMenu = (isEdit || isRecEdit || editingTemplate) && (onDuplicate || onMoveToThoughts || onSaveToSaved || onDelete || onDeleteWhy || onNotDone || onMoveToInbox || onMarkDone || onPutBack)
  // "Save to Saved tasks" keeps the sheet open and says what happened under
  // the header: added, or already there under that name.
  const [savedNote, setSavedNote] = useState('')
  // It saves the name and length as this sheet shows them now, so a length
  // fixed here a moment ago (and not yet saved) is the one kept, not the old one.
  const saveToSaved = () => {
    setMenuOpen(false)
    const shown = { ...(existing || rec), text: label.trim() || (existing || rec)?.text, durationMins: durationMins || null, _dur: null }
    const r = onSaveToSaved(shown)
    setSavedNote(r === 'already' ? 'Already in Saved tasks' : 'Added to Saved tasks')
  }
  // Opening a task moves the keyboard into its sheet, and closing it goes back
  // to the task. Escape closes what is on top: the ⋯ menu, then the sheet. In a
  // field, or with a step's own menu open, the first Escape only leaves that.
  const root = useRef(null), sheet = useRef(null), moreBtn = useRef(null)
  const onEscape = useRef(null)
  onEscape.current = (e) => {
    const at = e.target
    if (hidden || e.defaultPrevented || (at !== document.body && !root.current?.contains(at))) return
    if (menuOpen) { setMenuOpen(false); moreBtn.current?.focus() }
    else if (scopePrompt) setScopePrompt(false)
    else if (showColorIcon) setShowColorIcon(false)
    else if (alertPickerOpen) setAlertPickerOpen(false)
    else if (picker || document.querySelector('.photo-lightbox') || sheet.current?.querySelector('.step-menu')) return
    else if (at.matches?.('input, textarea, select')) sheet.current?.focus({ preventScroll: true })
    else onClose()
  }
  useEffect(() => {
    if (!isEdit && !isRecEdit) return
    const from = document.activeElement
    const key = e => { if (e.key === 'Escape') onEscape.current(e) }
    sheet.current?.focus({ preventScroll: true })
    window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('keydown', key, true); if (from?.isConnected) from.focus?.({ preventScroll: true }) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const runMenu = (fn) => { setMenuOpen(false); onClose(); fn(existing || rec) }

  // Live "happening now" state — re-tick so the remaining-time and shade update.
  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!isEdit) return
    const t = setInterval(() => forceTick(x => x + 1), 15000)
    return () => clearInterval(t)
  }, [isEdit])
  // Time window drives "Xm remaining" + Focus Now (canFocus); the icon fill reflects the
  // combined progress (time elapsed and/or live subtask completion).
  const timeProg = isEdit ? nowProgress(existing?.date, existing?.time, existing?.durationMins, existing?.startedAt) : null
  const fill = isEdit ? taskProgress({ date: existing?.date, time: existing?.time, durationMins: existing?.durationMins, subDone: subtasks.filter(s => s.done).length, subCount: subtasks.length, startedAt: existing?.startedAt }) : null

  const spanDur = diffMinutes(time, endTime)               // from start→end; an earlier end is the next day
  const endInvalid = !!(time && endTime && !spanDur)       // end set to the same time as the start
  const overnight = !endInvalid && endsNextDay(time, endTime)
  // "Start now" / "End now" snap a time to the current wall clock. They make
  // sense for something happening today (a one-off dated today, or an
  // unscheduled task), and for a recurring task — which lands every day, so
  // "now" always applies to its next run (the edit then saves via the usual
  // this-event / all-events choice).
  const nowInScope = date === localTodayStr() || isRecEdit || !date
  // "Start now": begin this at the current time, keeping its length (the end
  // slides along, like moving the block).
  const canStartNow = nowInScope
  const startNow = () => onStartChange(nowHHMM())
  // The effective length: a valid start→end span wins; otherwise a typed/tapped
  // duration (which also works with no start time set).
  const existingTimer = currentOpenTimer({ ...existing, date, time })
  const durationMins = endInvalid ? null : (spanDur || manualDur)
  // "End now" sets the end to the current time. If you picked a length since
  // you last set the start (or there is no start), the length is what you know:
  // it stays, and the start is worked out from it. Otherwise the start stays,
  // and the length grows if it ran over or shrinks if it wrapped up early,
  // which only makes sense once the start has passed.
  const lengthFirst = (lengthPicked || !time) && durationMins > 0
  const backTo = startBefore(nowHHMM(), durationMins)
  // Begun before midnight: that is yesterday's task, if this sheet may move it.
  const canEndNow = nowInScope && (lengthFirst ? (!backTo?.dayBefore || (!isRecEdit && !lockDate && !repeatOn)) : !!time && sameDayMinutes(time, nowHHMM()) !== null)
  const endNow = () => {
    if (!lengthFirst) { setEndTime(nowHHMM()); return }
    const start = startBefore(nowHHMM(), durationMins)
    setManualDur(durationMins); setTime(start.time); setEndTime(nowHHMM()); setLengthPicked(true)
    if (start.dayBefore) setDate(dayBefore(date || localTodayStr()))
  }
  // A dated, flexible one-off task with an empty End is already open-ended.
  // Keep fixed appointments, medications, and old records as point events.
  const timerEnabled = !!onSave && !repeatOn && !isRecEdit && !block && !isMed && !existing?.done
    && !isFixed({ fixed, tag: effectiveCats[0] }) && !!date && !!time && !endTime && !durationMins
    && !extraSlots.some(x => x.start) && (date >= localTodayStr() || !!existingTimer)
    && (!existing || !!existingTimer || existing.date !== date || existing.time?.slice(0,5) !== time.slice(0,5) || existing.durationMins > 0)
  const onEndChange = value => { setEndTime(value); setLengthPicked(false); if (!value) setManualDur(null) }
  // Date is optional — a task with no date is a valid "unscheduled" commitment
  // (used by the Commitments tab). Today/Calendar preset or lock the date.
  // A weekly repeat needs at least one weekday chosen.
  const repeatInvalid = repeatFreq === 'weekly' && repeatDays.length === 0
  // Extra time frames only apply to a one-off task with a start time (a series
  // keeps a single time per occurrence).
  const slotsAllowed = !!onSave && !repeatOn && !!time
  const slotInvalid = (sl) => !!(sl.start && sl.end && !diffMinutes(sl.start, sl.end))
  const anySlotInvalid = slotsAllowed && extraSlots.some(slotInvalid)
  const addSlot = () => setExtraSlots(prev => {
    // Start the new piece right after the latest one ends, with the same length.
    const len = durationMins || 60
    const lastEnd = [endTime || time, ...prev.map(x => x.end || x.start)].filter(Boolean).sort().pop() || time
    const start = addMinutes(lastEnd, 0)
    return [...prev, { key: 'sl-' + Date.now(), start, end: addMinutes(start, len) }]
  })
  const updateSlot = (key, field, v) => setExtraSlots(prev => prev.map(x => {
    if (x.key !== key) return x
    if (field === 'start') {
      // Moving a piece's start keeps its length, like the main Start field.
      const len = diffMinutes(x.start, x.end)
      return { ...x, start: v, end: (v && len) ? addMinutes(v, len) : x.end }
    }
    return { ...x, end: v }
  }))
  const removeSlot = (key) => setExtraSlots(prev => prev.filter(x => x.key !== key))
  // What gets saved: valid pieces only, earliest first, as { time, durationMins }.
  const savedSlots = () => slotsAllowed
    ? extraSlots.filter(x => x.start && !slotInvalid(x))
        .map(x => ({ time: x.start, durationMins: diffMinutes(x.start, x.end) || null }))
        .sort((a, b) => a.time.localeCompare(b.time))
    : []
  const originalLayout = existing || rec
  const layoutMoved = protectLayout && (
    time.slice(0,5) !== (existing?.time || recSplit.time || '').slice(0,5) ||
    date !== (existing?.date || occurrenceDate || rec?.startDate || '') ||
    (durationMins || null) !== (originalLayout?.durationMins || null) ||
    block !== Boolean(originalLayout?.block) || fixed !== (originalLayout?.fixed ?? null) ||
    routine !== (originalLayout?.routine || '') || person.trim() !== (existing?.person || '') ||
    location !== (originalLayout?.location ?? null) || timerEnabled ||
    isFixed({fixed, tag:effectiveCats[0]}) !== isFixed(originalLayout) ||
    (isRecEdit ? repeatFreq !== (rec.freq || 'weekly') || repeatInterval !== Math.max(1, rec.interval || 1) ||
      repeatEnd !== (rec.endDate || '') || (repeatFreq === 'weekly' && [...repeatDays].sort().join() !== [...(rec.days || [])].sort().join())
      : repeatOn) ||
    JSON.stringify(savedSlots()) !== JSON.stringify((existing?.extraSlots || []).map(({time, durationMins})=>({time, durationMins})))
  )
  const canSave = !saveBusy && !layoutMoved && (!componentOnly || durationMins > 0) && !savingOccurrence && !!label.trim() && !endInvalid && !repeatInvalid && !anySlotInvalid && (!requireDate || !!date)

  // Quick-set / manual: record the length. When there's a start time we also
  // fill the end from it; with no start we just remember the duration.
  const applyDuration = (mins) => {
    if (!mins) return
    setManualDur(mins)
    setLengthPicked(true)
    setDurText('')
    if (time) setEndTime(addMinutes(time, mins))
  }
  const onDurTextChange = (v) => {
    setDurText(v)
    const mins = parseDuration(v)
    if (mins) { setManualDur(mins); setLengthPicked(true); if (time) setEndTime(addMinutes(time, mins)) }
    else if (!v.trim()) setManualDur(spanDur || null)
  }
  const commitDurText = () => {
    if (parseDuration(durText)) setDurText('')   // parsed already applied it
  }
  // If they set/adjust the start after choosing a length, keep it by shifting
  // the end along with it (feels like "move the block").
  const onStartChange = (v) => {
    const keep = durationMins
    setTime(v)
    setLengthPicked(false)
    if (v && keep) setEndTime(addMinutes(v, keep))
  }

  // ── Duration-preset editing (persisted per-device) ───────────
  const addPreset = () => {
    const mins = parseDuration(newPreset)
    if (!mins) return
    setPresets(setDurationPresets([...presets, mins]))
    setNewPreset('')
  }
  const removePreset = (mins) => setPresets(setDurationPresets(presets.filter(p => p !== mins)))
  const resetPresets = () => setPresets(resetDurationPresets())

  // ── Location helpers ─────────────────────────────────────────
  const useCurrentLocation = async () => {
    setLocErr(''); setLocBusy(true)
    try {
      const { lat, lng } = await getCurrentLocation()
      // Radius stays whatever it was (absent = vicinity default).
      setLocation(prev => ({ ...(prev || {}), name: prev?.name || '', lat, lng }))
      // Suggest a name from the address if the field is still blank, so tagging
      // "here" doesn't leave an unnamed pin.
      const suggestion = await reverseGeocode(lat, lng)
      if (suggestion) setLocation(prev => (prev && !(prev.name || '').trim()) ? { ...prev, name: suggestion } : prev)
    } catch (e) {
      setLocErr(e && e.code === 1 ? 'Location permission denied. Allow it to tag a place.' : 'Couldn’t get your location. Try again.')
    } finally { setLocBusy(false) }
  }
  // Adopt a saved / recent / searched place wholesale (its name + coords, and
  // its radius if it pinned one — otherwise keep the current radius choice).
  const pickPlace = (p) => {
    setLocation(prev => ({ name: p.name || '', lat: p.lat, lng: p.lng, radius: p.radius ?? prev?.radius, autoStart: prev?.autoStart, remindOnArrival: prev?.remindOnArrival, notBefore: prev?.notBefore }))
    setLocQuery(''); setLocResults([]); setLocErr('')
  }
  const setLocName   = (name) => setLocation(prev => ({ ...(prev || {}), name }))
  const setLocRadius = (radius) => { setLocation(prev => prev ? { ...prev, radius: radius || undefined } : prev); setRadiusMenuOpen(false) }
  const setLocAutoStart = (on) => setLocation(prev => prev ? { ...prev, autoStart: on } : prev)
  const setLocRemind = (on) => setLocation(prev => prev ? { ...prev, remindOnArrival: on } : prev)
  const setLocNotBefore = (t) => setLocation(prev => prev ? { ...prev, notBefore: t || null } : prev)
  const clearLocation = () => { setLocation(null); setLocErr(''); setRadiusMenuOpen(false) }
  const locHasCoords = !!(location && typeof location.lat === 'number' && typeof location.lng === 'number')
  // The location object as persisted on a task: an explicit radius only when one
  // was chosen (absent = vicinity), plus the arrival auto-start opt-in.
  const buildLocation = () => locHasCoords
    ? { name: (location.name || '').trim(), lat: location.lat, lng: location.lng, radius: location.radius || null, autoStart: !!location.autoStart,
        ...(location.remindOnArrival ? { remindOnArrival: true, notBefore: location.notBefore || null } : {}) }
    : null

  const toggleLead = (val) => {
    // Choosing a specific alert switches this item off the global defaults. The
    // 'end' value is the end-of-task alert; numeric values are leads before the
    // start. Numeric leads stay sorted (soonest last); 'end' always trails.
    const norm = (arr) => {
      const nums = arr.filter(x => x !== 'end').sort((a,b)=>b-a)
      return arr.includes('end') ? [...nums, 'end'] : nums
    }
    if (useDefault) { setUseDefault(false); setReminders(norm([val])); return }
    setReminders(prev => norm(prev.includes(val) ? prev.filter(m => m !== val) : [...prev, val]))
  }
  // Add a lead without toggling it off if it's already there — used by the
  // Add-Alert picker, where "Add" should never mean "remove".
  const addLead = (val) => {
    const norm = (arr) => {
      const nums = arr.filter(x => x !== 'end').sort((a,b)=>b-a)
      return arr.includes('end') ? [...nums, 'end'] : nums
    }
    if (useDefault) { setUseDefault(false); setReminders(norm([val])); return }
    setReminders(prev => prev.includes(val) ? prev : norm([...prev, val]))
  }
  const chooseDefault = () => { setUseDefault(true); setReminders([]) }

  // Build a recurring template row (the Recurring-tab shape) from the current
  // editor state, for a given id + start date. Shared by "all events" and the
  // "this & future" split so the two paths can never drift apart.
  const buildRecurringTask = (id, startDate) => {
    const primaryCatId = effectiveCats[0] || null
    return {
      id,
      freq: repeatFreq,
      interval: Math.max(1, repeatInterval),
      days: repeatFreq === 'weekly' ? WEEKDAY_ORDER.filter(d => repeatDays.includes(d)) : [],
      monthDay: (repeatFreq === 'monthly' || repeatFreq === 'yearly') ? parseInt(startDate.slice(8, 10), 10) : null,
      cat: primaryCatId,
      tag: primaryCatId,
      label: time ? `${fmt12(time)} — ${label.trim()}` : label.trim(),
      note: description.trim() || '',
      durationMins: durationMins || null,
      routine: routine || null,
      icon: effectiveIcon || null,
      color: color || null,
      block: block || false,
      location: buildLocation(),
      startDate,
      endDate: repeatEnd || null,
      autoComplete,
      ...(typeof fixed === 'boolean' ? { fixed } : {}),
      during: cleanDuring([...during, duringDraft]),
      // The checklist, as a template: each item's text and the weekdays it
      // shows on (none = every day). `subtasksComplete` tells App this is the
      // whole list, so a removed item really goes.
      subtasks: subtasks.filter(s => (s.text || '').trim()).map(({ id, text, days, ...x }) => ({ ...stepDates(x), id, text: text.trim(), ...(days && days.length ? { days } : {}) })),
      subtasksComplete: true,
    }
  }

  // What a saved task holds, as this sheet shows it now.
  const templateDraft = () => {
    const entered = templateFolder.trim()
    return {
      text: label.trim(), description: description.trim(), durationMins: manualDur || null,
      cat: effectiveCats[0] || null, cats: effectiveCats, color: color || null,
      // A guessed icon goes on a new one only; an old one keeps having none.
      icon: (newTemplate ? effectiveIcon : icon) || null,
      subtasks, person: person.trim() || null,
      folder: templateFolders.find(f => f.toLowerCase() === entered.toLowerCase()) || entered || null,
    }
  }
  const templateOpened = useRef(null)
  if (editingTemplate && !templateOpened.current) templateOpened.current = templateDraft()

  const submit = async (scope) => {
    if (!canSave || primarySavePending.current) return
    if (editingTemplate) {
      primarySavePending.current = true
      setSavingOccurrence(true)
      setPrimarySaveError('')
      // Saving an existing one sends only what you changed here, so everything
      // else about it stays exactly as it was stored.
      const draft = templateDraft()
      const changes = newTemplate ? draft : Object.fromEntries(Object.entries(draft)
        .filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(templateOpened.current[k])))
      try {
        const saved = Object.keys(changes).length ? await onSaveTemplate(changes) : true
        if (saved === false) { setPrimarySaveError('retry'); return }
        onClose()
      } catch { setPrimarySaveError('retry') }
      finally { primarySavePending.current = false; setSavingOccurrence(false) }
      return
    }
    // Remember a tagged place so it's a one-tap suggestion next time.
    if (locHasCoords) rememberPlace(buildLocation())
    // Editing just THIS occurrence of a series → detach it: the parent hides the
    // series on this date and drops in a one-off commitment with the edits. The
    // other days of the series are untouched.
    if (canEditOccurrence && scope === 'occurrence') {
      const primaryCatId = effectiveCats[0] || null
      // The detached one-off lands on whatever day the date picker now shows —
      // so moving a single occurrence to a different day actually moves it there,
      // while the series is skipped on its original day (the parent handles that
      // with the occurrenceDate we pass alongside).
      const targetDate = date || occurrenceDate
      const occ = {
        id: detachedOccurrenceId(rec.id, occurrenceDate),
        text: label.trim(),
        date: targetDate,
        time: time || null,
        durationMins: durationMins || null,
        cat: primaryCatId,
        cats: effectiveCats,
        color: color || null,
        icon: effectiveIcon || null,
        description: description.trim() || '',
        subtasks: subtasks.filter(s => !hiddenStep(s)).map(({ from, only, gone, off, ...s }) => s),
        recordValues,
        done: false,
        block: block || false,
        routine: routine || null,
        autoComplete,
        ...(typeof fixed === 'boolean' ? { fixed } : {}),
        location: buildLocation(),
        during: cleanDuring([...during, duringDraft]),
        createdAt: new Date().toISOString(),
      }
      primarySavePending.current = true
      setSavingOccurrence(true)
      setPrimarySaveError('')
      try {
        const savedId = await onSaveOccurrence(occurrenceDate, occ, useDefault ? null : reminders, { labelGuessed: usingPrediction })
        if (savedId === false) { setPrimarySaveError('retry'); return }
        if (!savedId || savedId === occ.id) setItemSound(occ.id, sound)
        saveNested(savedId || occ.id, targetDate, 'once')
        onClose()
      } catch (error) {
        setPrimarySaveError(isCommitmentIdConflict(error) ? 'occurrence-conflict' : 'retry')
      } finally {
        primarySavePending.current = false
        setSavingOccurrence(false)
      }
      return
    }
    // Applying to this occurrence and every future one → split the series: cap
    // the old template the day before this occurrence and start a fresh one, with
    // the edits, from here on. Past occurrences keep the old definition. The
    // parent does the capping (it has the original row); we hand it the new
    // series plus the pivot date.
    if (canEditFuture && scope === 'future') {
      const startDate = date || occurrenceDate || localTodayStr()
      const newSeries = { ...buildRecurringTask('r-' + Date.now(), startDate) }
      saveMed(newSeries.id)
      onSaveFuture(occurrenceDate, newSeries, useDefault ? null : reminders)
      saveNested(newSeries.id, startDate, 'future')
      onClose()
      return
    }
    // Repeating → create a recurring template (Recurring tab format) rather than
    // a single commitment. It carries its time in the label prefix ('today'
    // type) so it lands on the timeline; category, note, start/end date and the
    // repeat rule (freq/interval/day-of-month) come along too. Duration and
    // subtasks aren't part of the recurring schema.
    if (repeatOn && onSaveRecurring) {
      // "Apply to all events" on an existing series keeps the template's original
      // start date — the date field now shows the occurrence you opened, so we
      // must not let that quietly truncate when the series began. A brand-new
      // series (or a Recurring-tab edit, where the date field IS the start) uses
      // the field.
      const startDate = (isRecEdit && occurrenceDate)
        ? (rec.startDate || date || localTodayStr())
        : (date || localTodayStr())
      const recurringTask = buildRecurringTask(isRecEdit ? rec.id : ('r-' + Date.now()), startDate)
      saveMed(recurringTask.id)
      onSaveRecurring(recurringTask)
      saveNested(recurringTask.id, startDate, 'task')
      // Converting an existing one-off into a series → remove the original
      // single task so it isn't duplicated alongside the new recurring one.
      if (isEdit && !isRecEdit && existing && onDelete) onDelete(existing)
      onClose()
      return
    }
    // A recurring-edit modal only provides onSaveRecurring. If we reach here
    // with no onSave (e.g. the user cleared the repeat rule in a rec-edit),
    // there's nothing to commit — just close.
    if (!onSave) { onClose(); return }
    const base = existing
      ? { ...existing }
      : { id: newTaskId.current ||= 'c-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)), prepMin: null, person: null, done: false, createdAt: new Date().toISOString() }
    const finishAt = existingTimer?.endAt == null && existingTimer && endTime && spanDur
      ? Date.parse(date + 'T' + time.slice(0,5) + ':00') + spanDur * 60000
      : null
    const finishedTimer = finishAt != null && finishAt <= Date.now()
      ? finishOpenTimer({ ...existing, date, time }, finishAt) : null
    const commitment = {
      ...base,
      text: label.trim(),
      date: date || null,
      time: time || null,
      durationMins: durationMins || null,
      person: person.trim() || null,
      cat: effectiveCats[0] || null,
      cats: effectiveCats,
      color: color || null,
      icon: effectiveIcon || null,
      description: description.trim() || '',
      subtasks: editingTemplate ? subtasks.filter(step => step.text.trim()).map((step, i) => ({ ...step, id: base.id + '-st-' + i, done: false })) : subtasks,
      // What a record label asked for. App files these into every folder the
      // task's labels link to, so the task lands on the day and in the books.
      recordValues,
      // An arrival location, if tagged. Preserve any prior startedAt so editing
      // the task doesn't wipe an in-progress arrival.
      location: buildLocation(),
      startedAt: existing?.startedAt ?? null,
      block,
      // Routine grouping + auto-complete apply to any task now, not just
      // recurring ones — a one-off can sit inside a routine (tinted + grouped)
      // for its day, and tick itself off once its window passes.
      routine: routine || null,
      autoComplete,
      ...(typeof fixed === 'boolean' ? { fixed } : {}),
      during: cleanDuring([...during, duringDraft]),
      extraSlots: savedSlots(),
      openEndedTimer: timerEnabled
        ? existingTimer ?? newOpenTimer({ date, time })
        : existing?.openEndedTimer?.endAt != null ? undefined : existing?.openEndedTimer ? null : undefined,
      ...(finishedTimer || {}),
    }
    primarySavePending.current = true
    setSavingOccurrence(true)
    setPrimarySaveError('')
    try {
      let saved
      try { saved = await onSave(commitment, useDefault ? null : reminders, isEdit) }
      catch { saved = false }
      if (saved === false) { setPrimarySaveError('retry'); return }
      setItemSound(commitment.id, sound)
      saveMed(commitment.id)
      saveNested(commitment.id, commitment.date, 'task')
      onClose()
      return true
    } finally {
      primarySavePending.current = false
      setSavingOccurrence(false)
    }
  }

  // ── Focus Now ────────────────────────────────────────────────
  // Only from Today, whose own focus screen it opens (`onFocus`), and only
  // while the task, as this sheet shows it, is happening now. Anything you
  // changed here is saved first, the way Save changes does it. If it can't be
  // saved, the sheet stays open with your edits in it.
  const draft = JSON.stringify([label, date, time, endTime, manualDur, selectedCats, description, subtasks, nestedDraft, newSub.trim(),
    person, location, block, useDefault, reminders, color, icon, sound, repeatFreq, routine, autoComplete, fixed, during, duringDraft.trim(),
    medTouched.current && isMed, recordValues, extraSlots])
  const opened = useRef(draft)
  const edited = draft !== opened.current
  const canFocus = !!onFocus && !!timeProg && !repeatOn && !block && !!nowProgress(date, time, durationMins, existing?.startedAt)
  const [focusing, setFocusing] = useState(false)
  const typedInside = useRef({})   // a step being typed inside another, by that step's id
  // Flicking a new task's sheet down closes it with the X's own `onClose`. A
  // flick is easier to do by accident than a tap on X, so once something has
  // been filled in it asks first.
  useSwipeClose(sheet, {
    enabled: !isEdit && !isRecEdit && !editingTemplate && !hidden && !listOnly,
    onClose: () => {
      const filled = edited || !!newLabelText.trim() || Object.values(typedInside.current).some(t => t.trim())
      if (!filled || window.confirm('Close without adding this task?')) onClose()
    },
  })
  // A step typed but not yet added goes in with the rest, so the effect runs
  // once the sheet has it.
  const focusNow = () => {
    addSub()
    for (const [parent, text] of Object.entries(typedInside.current)) if (text.trim() && subtasks.some(s => s.id === parent)) stageNested(parent, text.trim())
    setFocusing(true)
  }
  useEffect(() => {
    if (!focusing) return
    setFocusing(false)
    if (!edited) { onClose(); onFocus(); return }
    submit().then(saved => { if (saved) onFocus() })
  }, [focusing])   // eslint-disable-line react-hooks/exhaustive-deps

  // Primary label drives the header color + icon. With no label (and no
  // prediction), fall back to the active theme's accent — the app's own default
  // color — rather than a fixed slate, so the sheet matches the chosen theme
  // instead of borrowing a real category's color.
  const primaryCat = cats.find(c => c.id === effectiveCats[0]) || null
  const headerColor = color || primaryCat?.color || activeAccent()
  // The routine this task is filed under, if any — lets the Color row offer a
  // one-tap "match the routine's color" shortcut.
  const activeRoutine = routine ? routines.find(r => r.id === routine) : null
  // Foreground that stays readable on the header band — dark on light colors,
  // light on dark ones — with matching muted/hairline/button tints.
  const headerFg   = iconColorOn(headerColor)
  const onLight    = headerFg !== '#FFFFFF'
  const headerSub  = onLight ? 'rgba(0,0,0,.6)'  : 'rgba(255,255,255,.9)'
  const headerHair = onLight ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.45)'
  const headerBtnBg= onLight ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.26)'
  // The task's shown icon: explicit/suggested, else the label's, else a letter.
  // Its photo, as on the timeline: this day's, or the one its thought came with.
  // Only that one is offered in Color & Icon; a day's photo is moved beside it.
  useLifelogVersion()
  const shownIcon = shownIconFor(label, effectiveIcon, primaryCat?.icon || '', existing && medId ? photoOfDay({ ...existing, id: medId }, isRecEdit ? occurrenceDate : existing.date, lifelogSnapshot().dayNotes) : '')
  const ownIcon = shownIconFor(label, effectiveIcon, '', taskPhoto(existing, null))
  const isCustomColor = !!color && !TASK_COLORS.includes(color)
  const labelNames = effectiveCats.map(id => (cats.find(c => c.id === id)?.label) || id)
  const card = { background:'white', borderRadius:16, boxShadow:'0 1px 4px rgba(60,72,88,.06)', marginBottom:16, overflow:'hidden' }
  // Spell out the actual lead times so the row tells you when you'll be
  // reminded — "1 day & 1 hour before" — instead of an opaque "Default".
  // A task reminded on arrival doesn't use lead alerts at all — say what it does.
  const arrivalPlace = location?.remindOnArrival && locHasCoords ? String(location.name || 'its place').split(',')[0] : null
  const baseRemind = arrivalPlace
    ? `When you get to ${arrivalPlace}, or at its time if you’re there`
    : useDefault
    ? defaultLeadsLabel()
    : (reminders.length ? leadsPhrase(reminders, ', ') : 'No alerts')
  const soundLabel = (SOUNDS.find(s => s.id === sound) || {}).label || 'Chime'
  const remindText = sound === 'none' ? baseRemind : `${baseRemind} · ${soundLabel}`
  // One-line summary for the collapsed Repeat row.
  const repeatRowSummary = (() => {
    if (!repeatOn) return 'Does not repeat'
    const every = repeatInterval > 1
    if (repeatFreq === 'daily')   return every ? `Every ${repeatInterval} days` : 'Daily'
    if (repeatFreq === 'monthly') {
      const d = date ? parseInt(date.slice(8, 10), 10) : new Date().getDate()
      return `Monthly on the ${ordinal(d)}${every ? ` · every ${repeatInterval} mo` : ''}`
    }
    if (repeatFreq === 'yearly') {
      const on = date ? new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'this date'
      return `${every ? `Every ${repeatInterval} years` : 'Yearly'} on ${on}`
    }
    const base = every ? `Every ${repeatInterval} weeks` : 'Weekly'
    return `${base} · ${daysSummary(repeatDays)}`
  })()


  // ── Record keeping, derived ──────────────────────────────────
  // Which folders the chosen labels file into, and the fields those labels ask
  // for. Recurring templates have no single day to record, so the row is only
  // offered for a real one-off task.
  // ── The label menu, grouped by record folder ─────────────────
  // Your record folders come first, as buttons: tap one and it opens the
  // labels that keep its books, so choosing "the Rental one" starts from the
  // folder you think in rather than a flat list of every tag you own.
  const labelFolderGroups = recordFolders()
    .map(f => ({ folder: f, labels: chainCats.filter(c => labelMetaFor(c.id).folders.some(l => l.folderId === f.id)) }))
    .filter(g => g.labels.length > 0)
  const groupedLabelIds = new Set(labelFolderGroups.flatMap(g => g.labels.map(c => c.id)))
  const plainCats = chainCats.filter(c => !groupedLabelIds.has(c.id))
  const autoFolder = labelFolderGroups.find(g => g.labels.some(c => effectiveCats.includes(c.id)))?.folder.id ?? null
  const shownFolder = folderTouched ? openFolder : (openFolder ?? autoFolder)
  const openGroup = labelFolderGroups.find(g => g.folder.id === shownFolder) || null
  // One label chip, shared by the folder groups and the plain list below them.
  const labelChip = (c) => {
    const on = effectiveCats.includes(c.id)
    const primary = effectiveCats[0] === c.id
    const lifted = labelDrag.dragId === c.id
    const dragProps = labelDrag.disabled ? {} : labelDrag.itemProps(c.id)
    return (
      <button key={c.id} {...dragProps}
        aria-label={editingLabels ? `Edit ${c.label}` : undefined}
        onClick={() => editingLabels ? setLabelDraft({ id:c.id, label:c.label || '', color:c.color, icon:c.icon || '', sure:false }) : toggleCat(c.id)}
        style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border: editingLabels ? `1.5px solid ${labelDraft?.id === c.id ? 'var(--teal)' : c.color}` : on ? 'none' : '1px solid var(--border)', background: on ? c.color : 'white', color: on ? 'white' : 'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight: on ? 600 : 400,
          boxShadow: lifted ? '0 4px 14px rgba(26,58,78,.28)' : (primary ? '0 0 0 2px rgba(0,0,0,.16)' : 'none'),
          opacity: labelDrag.dragging && !lifted ? .6 : 1,
          ...(dragProps.style || {}) }}>
        {on ? '✓ ' : ''}{c.label}
      </button>
    )
  }

  const recordLinks  = (!!onSave && !repeatOn) ? recordLinksForCats(effectiveCats) : []
  const recordFields = recordLinks.length ? fieldsForCats(effectiveCats, cats) : []
  const recordFolderNames = [...new Set(recordLinks.map(l => l.folder.name))]
  const recordCurrency = recordLinks[0]?.folder?.currency || '$'
  const recordFilledCount = recordFields.filter(f => hasValue(f, recordValues[f.id])).length
  const recordRowText = recordLinks.length
    ? (recordFilledCount
        ? `${recordFilledCount} of ${recordFields.length} recorded · ${recordFolderNames.join(', ')}`
        : `Records into ${recordFolderNames.join(', ')}`)
    : 'Record details'

  // ── The sheet's rows ─────────────────────────────────────────
  // Every arrangeable row, built once. Your order (Settings → Task editor rows)
  // decides the order and which ones tuck under "More options"; a row that
  // doesn't apply to what's being edited is null and simply skipped.
  const rowNodes = {
    // Labels — no blind default: unlabeled until you pick one or the
    // title matches your past tasks well enough to predict one.
    labels: (
      <DetailRow icon={<TagIcon />} iconColor={effectiveCats.length ? headerColor : '#B7BEC8'}
        text={labelNames.length ? labelNames.join(', ') : 'No label'} textMuted={!labelNames.length}
        hint={usingPrediction ? 'Predicted' : (effectiveCats.length > 1 ? `${effectiveCats.length}` : null)}
        open={expanded==='labels'} onClick={() => toggleRow('labels')}>
        {/* Record folders first — a button each, opening the labels that keep
            that folder's books. */}
        {labelFolderGroups.length > 0 && <>
          <div style={{ ...fieldLabel, marginBottom:6 }}>Record folders</div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {labelFolderGroups.map(g => {
              const picked = g.labels.filter(c => effectiveCats.includes(c.id)).length
              const isOpen = shownFolder === g.folder.id
              const tint = g.folder.color || ROW_ACCENT
              return (
                <button key={g.folder.id} onClick={() => chooseFolder(isOpen ? null : g.folder.id)}
                  style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11.5, padding:'6px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight: (isOpen || picked) ? 700 : 600,
                    border: (isOpen || picked) ? 'none' : `1px solid ${tint}66`,
                    background: isOpen ? tint : (picked ? `${tint}22` : 'white'),
                    color: isOpen ? iconColorOn(tint) : tint }}>
                  <Glyph id={g.folder.icon || 'briefcase'} size={13} color="currentColor" />
                  {g.folder.name}
                  {picked > 0 && <span style={{ opacity:.85 }}>· {picked}</span>}
                  <span style={{ fontSize:9, opacity:.8 }}>{isOpen ? '▲' : '▼'}</span>
                </button>
              )
            })}
          </div>
          {openGroup && (
            <div style={{ marginTop:9, padding:'11px 12px', borderRadius:12, background:`${openGroup.folder.color || ROW_ACCENT}12`, border:`1px solid ${openGroup.folder.color || ROW_ACCENT}33` }}>
              <div style={{ fontSize:10.5, color:'var(--muted)', marginBottom:8, lineHeight:1.5 }}>
                Labels that keep <b style={{ color:'var(--text)' }}>{openGroup.folder.name}</b>’s books. Pick one and this task is recorded in there — the fields it asks for appear below.
              </div>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>{openGroup.labels.map(labelChip)}</div>
            </div>
          )}
          {(plainCats.length > 0 || canAddLabels()) && <div style={{ ...fieldLabel, margin:'14px 0 6px' }}>Other labels</div>}
        </>}
        {(plainCats.length > 0 || canAddLabels()) && (
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {plainCats.map(labelChip)}
            {canAddLabels() && !addingLabel && !editingLabels && (
              <button type="button" onClick={() => setAddingLabel(true)}
                style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border:'1px dashed var(--teal)', background:'white', color:'var(--teal)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
                ＋ New label
              </button>
            )}
            {labelsEditable && !addingLabel && (
              <button type="button" data-testid="labels-edit" aria-pressed={editingLabels} onClick={() => { setLabelDraft(null); setEditingLabels(v => !v) }}
                style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border:'1px solid transparent', background:'none', color:'var(--teal)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700 }}>
                {editingLabels ? 'Done editing' : 'Edit labels'}
              </button>
            )}
          </div>
        )}
        {editingLabels && !labelDraft && (
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>Tap a label to rename, recolor or delete it.</div>
        )}
        {editingLabels && labelDraft && (
          <div data-testid="label-editor" style={{ marginTop:10, paddingTop:10, borderTop:'1px solid var(--border)' }}>
            <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:9 }}>
              <IconPicker value={labelDraft.icon} onChange={icon => setLabelDraft(d => ({ ...d, icon: icon || '' }))} allowClear size={32} />
              <span style={{ width:24, height:24, borderRadius:7, background:labelDraft.color, flexShrink:0, boxShadow:'0 0 0 1px rgba(0,0,0,.12)' }} />
              <input aria-label="Label name" value={labelDraft.label} onChange={e => setLabelDraft(d => ({ ...d, label: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveLabelDraft() } if (e.key === 'Escape') { e.stopPropagation(); setLabelDraft(null) } }}
                style={{ ...inp, flex:1, minWidth:0, fontSize:12.5 }} />
            </div>
            <ColorSwatchRow value={labelDraft.color} onChange={color => setLabelDraft(d => ({ ...d, color }))} size={24} />
            <div style={{ display:'flex', gap:8, marginTop:10, alignItems:'center' }}>
              <button type="button" onClick={saveLabelDraft} disabled={!labelDraft.label.trim()}
                style={{ fontSize:12, padding:'8px 16px', borderRadius:10, border:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, background:ROW_ACCENT, color:'white', opacity: labelDraft.label.trim() ? 1 : .5 }}>Save label</button>
              <button type="button" onClick={() => setLabelDraft(null)}
                style={{ fontSize:12, padding:'8px 10px', border:'none', background:'none', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>Cancel</button>
              <button type="button" onClick={() => labelDraft.sure ? deleteLabelDraft() : setLabelDraft(d => ({ ...d, sure:true }))}
                style={{ marginLeft:'auto', fontSize:12, padding:'8px 10px', border:'none', background:'none', color:'var(--coral)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700 }}>{labelDraft.sure ? 'Yes, delete it' : 'Delete'}</button>
            </div>
          </div>
        )}
        {addingLabel && (
          <div style={{ marginTop:10, paddingTop:10, borderTop:'1px solid #F1EDF2' }}>
            <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:9 }}>
              <span style={{ width:24, height:24, borderRadius:7, background:newLabelColor, flexShrink:0, boxShadow:'0 0 0 1px rgba(0,0,0,.12)' }} />
              <input value={newLabelText} onChange={e => { setNewLabelText(e.target.value); setNewLabelError('') }} disabled={newLabelBusy} autoFocus
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitNewLabel() } if (e.key === 'Escape') { e.stopPropagation(); if (!newLabelBusy) { setAddingLabel(false); setNewLabelText(''); setNewLabelError('') } } }}
                placeholder="Name the label — e.g. Rental, Study…"
                style={{ ...inp, flex:1, fontSize:12.5 }} />
            </div>
            <ColorSwatchRow value={newLabelColor} onChange={setNewLabelColor} size={24} />
            {newLabelError && <p role="alert" style={{ fontSize:12, color:'var(--text)' }}>{newLabelError}</p>}
            <div style={{ display:'flex', gap:8, marginTop:10 }}>
              <button type="button" onClick={commitNewLabel} disabled={!newLabelText.trim() || newLabelBusy}
                style={{ fontSize:12, padding:'8px 16px', borderRadius:10, border:'none', cursor: newLabelText.trim() ? 'pointer' : 'default', fontFamily:'DM Sans,sans-serif', fontWeight:700, background: newLabelText.trim() ? ROW_ACCENT : '#E1E1E6', color: newLabelText.trim() ? 'white' : '#9CA3AF' }}>{newLabelBusy ? 'Adding…' : 'Add label'}</button>
              <button type="button" disabled={newLabelBusy} onClick={() => { setAddingLabel(false); setNewLabelText(''); setNewLabelError('') }}
                style={{ fontSize:12, padding:'8px 14px', borderRadius:10, border:'none', background:'none', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>Cancel</button>
            </div>
          </div>
        )}
        {usingPrediction && (
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>Predicted from your past tasks — tap to change, or tap it again to leave this task unlabeled.</div>
        )}
        {!effectiveCats.length && !usingPrediction && !editingLabels && (
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>Optional — leave it unlabeled, or pick a label above.</div>
        )}
        {effectiveCats.length > 1 && (
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>The outlined label is the primary — it sets the color and scheduling.</div>
        )}
        {!labelDrag.disabled && (
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>Press and hold a label to drag it up or down its list — the ones you use most can sit first, here and everywhere else.</div>
        )}
      </DetailRow>
    ),
    // Date
    date: (
      <DetailRow icon={<CalIcon />} text={date ? prettyDate(date) : 'Add a date'} textMuted={!date}
        hint={relativeDay(date)} open={expanded==='date'}
        onClick={lockDate ? undefined : () => toggleRow('date')}>
        <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', marginBottom:4 }}>Type it</div>
        <DateField value={date} onChange={setDate} style={inp} />
        <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'12px 0 0' }}>Or pick a day</div>
        <MiniCalendar value={date} onChange={setDate} />
        {date && (
          <button onClick={() => setDate('')}
            style={{ marginTop:10, fontSize:11, padding:'5px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)' }}>
            Clear date
          </button>
        )}
        {!date && !isRecEdit && (
          <div style={{ marginTop:10, fontSize:11, color:'var(--muted)', lineHeight:1.5 }}>
            {editingTemplate || requireDate ? 'Choose a date for this task.' : 'No date: it waits in Inbox tasks until you give it a day.'}
          </div>
        )}
      </DetailRow>
    ),
    // Time
    time: (
      <DetailRow icon={<ClockIcon />}
        text={componentOnly || editingTemplate ? (durationMins ? prettyDur(durationMins) : 'Add duration') : time ? [`${fmt12(time)}${timerEnabled ? ' · No end time' : endTime && durationMins ? ' – '+fmt12(endTime) : ''}`, ...(slotsAllowed ? extraSlots.filter(x => x.start).map(x => `${fmt12(x.start)}${x.end && !slotInvalid(x) ? ' – '+fmt12(x.end) : ''}`) : [])].join(', ') : (durationMins ? `${prettyDur(durationMins)} · no start time` : 'Add a time')}
        textMuted={!time && !durationMins}
        open={expanded==='time'} onClick={() => toggleRow('time')}>
        {!componentOnly && !editingTemplate && <TaskTimeFields start={time} end={endTime} onStart={onStartChange} onEnd={onEndChange}
          endInvalid={endInvalid} endOptional={!!onSave && !repeatOn && !isRecEdit && !block && !isMed && !isFixed({ fixed, tag: effectiveCats[0] })} input={inp}
          startAction={canStartNow && <button type="button" className="task-clock-action" onClick={startNow}>Start now</button>}
          endAction={canEndNow && <button type="button" className="task-clock-action" onClick={endNow}>End now</button>} />}
        {/* More time frames — the same task, done again later in the day. */}
        {slotsAllowed && extraSlots.map((sl, i) => (
          <div key={sl.key} data-extra-slot style={{ display:'flex', gap:8, marginBottom:8, alignItems:'flex-end' }}>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={fieldLabel}>Start {i + 2}</div>
              <TimeField value={sl.start} onChange={v => updateSlot(sl.key, 'start', v)} style={inp} />
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={fieldLabel}>End {i + 2}</div>
              <TimeField value={sl.end} onChange={v => updateSlot(sl.key, 'end', v)} style={{ ...inp, borderColor: slotInvalid(sl) ? '#DC2626' : 'var(--border)' }} />
            </div>
            <button type="button" onClick={() => removeSlot(sl.key)} aria-label={`Remove time ${i + 2}`} title="Remove this time"
              style={{ flexShrink:0, width:34, height:40, border:'none', background:'none', cursor:'pointer', color:'var(--muted)', fontSize:16 }}>✕</button>
          </div>
        ))}
        {slotsAllowed && extraSlots.some(slotInvalid) && (
          <div style={{ fontSize:11, color:'#DC2626', marginBottom:8 }}>An end time is the same as its start time.</div>
        )}
        {slotsAllowed && (
          <button type="button" onClick={addSlot}
            style={{ marginBottom:12, fontSize:11.5, padding:'6px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, border:'1px dashed var(--border)', background:'white', color:'var(--teal)' }}>
            + Add another time
          </button>
        )}
        {timerEnabled && <div style={{ fontSize:11, color:'var(--muted)', marginTop:8 }}>
          Leave End empty to keep the task running. Set an end time or tap End now to finish.
        </div>}
        {/* Duration presets + a manual entry. Presets fill the length (and
            the end time, when a start is set); the field takes anything
            like "90", "1h30", "45 min". Both work with or without a start. */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
          <div style={fieldLabel}>Duration</div>
          <button type="button" onClick={() => setEditingPresets(e => !e)}
            style={{ fontSize:10.5, fontWeight:700, letterSpacing:.4, border:'none', background:'none', cursor:'pointer', color:'var(--teal)', padding:0 }}>
            {editingPresets ? 'Done' : 'Edit'}
          </button>
        </div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
          {presets.map(mins => {
            const on = durationMins === mins
            return (
              <span key={mins} style={{ position:'relative', display:'inline-flex' }}>
                <button onClick={() => editingPresets ? removePreset(mins) : applyDuration(mins)}
                  style={{ fontSize:11, padding:'4px 11px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
                    border: on && !editingPresets ? 'none' : '1px solid var(--border)',
                    background: editingPresets ? '#FDECEC' : (on ? 'var(--teal)' : 'white'),
                    color: editingPresets ? '#DC2626' : (on ? 'white' : 'var(--muted)') }}>
                  {editingPresets ? '✕ ' : ''}{durationLabel(mins)}
                </button>
              </span>
            )
          })}
          {editingPresets && (
            <button onClick={resetPresets} style={{ fontSize:10.5, padding:'4px 10px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px dashed var(--border)', background:'white', color:'var(--muted)' }}>
              Reset
            </button>
          )}
        </div>
        {editingPresets ? (
          <div style={{ display:'flex', gap:6, marginTop:8 }}>
            <input value={newPreset} onChange={e => setNewPreset(e.target.value)} placeholder="Add preset, e.g. 25m or 1h30"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPreset() } }}
              style={{ ...inp, flex:1, fontSize:12.5 }} />
            <button onClick={addPreset} disabled={!parseDuration(newPreset)}
              style={{ fontSize:12, padding:'0 14px', borderRadius:10, border:'none', cursor: parseDuration(newPreset) ? 'pointer' : 'default', fontFamily:'DM Sans,sans-serif', fontWeight:700, background: parseDuration(newPreset) ? ROW_ACCENT : '#E1E1E6', color: parseDuration(newPreset) ? 'white' : '#9CA3AF' }}>Add</button>
          </div>
        ) : (
          <div style={{ display:'flex', gap:6, marginTop:8, alignItems:'center' }}>
            <input value={durText} onChange={e => onDurTextChange(e.target.value)} onBlur={commitDurText}
              placeholder="Or type a duration — 90, 1h30, 45 min"
              style={{ ...inp, flex:1, fontSize:12.5 }} />
            {durationMins > 0 && (
              <button onClick={() => { setManualDur(null); setLengthPicked(false); setDurText(''); setEndTime('') }}
                style={{ fontSize:11, padding:'0 12px', borderRadius:10, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, whiteSpace:'nowrap' }}>Clear</button>
            )}
          </div>
        )}
        <div style={{ fontSize:11, color: endInvalid ? '#DC2626' : 'var(--muted)', marginTop:8 }}>
          {endInvalid ? 'End time is the same as the start time.'
            : durationMins ? `${prettyDur(durationMins)} long${overnight ? ` · ends ${fmt12(endTime)} the next day` : ''}${!time && !componentOnly ? ' · add a start time to place it on the timeline' : ''}${savedSlots().length ? ` · ${prettyDur(durationMins + savedSlots().reduce((n, x) => n + (x.durationMins || 0), 0))} across all times` : ''}`
            : componentOnly ? 'Tap a preset or type a length. The block supplies the start time.' : 'Tap a preset or type a length. Add a start time to also set the end.'}
        </div>
      </DetailRow>
    ),
    // Record details — the fields a record label asks for. Tag a task with a
    // label that's linked to a Records folder and this row becomes that
    // folder's own form, so everything your book-keeping needs is captured
    // once, here, and the task files itself into the folder on save.
    record: recordLinks.length ? (
      <DetailRow icon={<LedgerIcon />} iconColor={recordLinks.length ? ROW_ACCENT : '#B7BEC8'}
        text={recordRowText} textMuted={!recordFilledCount}
        hint={recordFolderNames.length > 1 ? `${recordFolderNames.length} folders` : 'Records'}
        open={expanded==='record'} onClick={() => toggleRow('record')}>
        <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5, marginBottom:12 }}>
          Saving writes this into <b style={{ color:'var(--text)' }}>{recordFolderNames.join(' and ')}</b>, where it counts toward that folder’s totals, charts and exports. Change what a label asks for in that folder, under Labels.
        </div>
        {recordFields.length === 0
          ? <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
              This label doesn’t ask for anything extra — the task’s date, name and length go on the record as they are.
            </div>
          : recordFields.map(f => (
              <RecordField key={f.id} field={f} value={recordValues[f.id]}
                onChange={v => setRecordValue(f.id, v)} currency={recordCurrency} />
            ))}
      </DetailRow>
    ) : null,
    // Repeat — turns this into a recurring task shown on every matching day
    repeat: canRepeat ? (
      <DetailRow icon={<RepeatIcon />} text={repeatRowSummary} textMuted={!repeatOn}
        hint={repeatOn ? 'On' : null} open={expanded==='repeat'} onClick={() => toggleRow('repeat')}>
        {/* Once / Daily / Weekly / Monthly */}
        <div style={{ display:'flex', gap:4, padding:4, borderRadius:12, background:'#EAE7EE', marginBottom: repeatOn ? 14 : 0 }}>
          {((defaultRepeat || isRecEdit) ? [['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']] : [['once','Once'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']]).map(([v,l]) => {
            const on = repeatFreq === v
            return (
              <button key={v} onClick={() => pickFreq(v)}
                style={{ flex:1, padding:'8px 4px', borderRadius:9, border:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:12.5, fontWeight:600,
                  background: on ? 'var(--forest)' : 'transparent', color: on ? 'var(--green-light)' : 'var(--muted)' }}>{l}</button>
            )
          })}
        </div>
        {repeatOn && <>
          {/* Interval stepper */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, marginBottom:14 }}>
            <span style={{ fontSize:13.5, color:'var(--text)' }}>Every {repeatInterval > 1 ? repeatInterval : ''} {intervalUnit}{repeatInterval > 1 ? 's' : ''}</span>
            <div style={{ display:'flex', alignItems:'center', gap:0, border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
              <button onClick={() => bumpInterval(-1)} disabled={repeatInterval <= 1}
                style={{ width:38, height:34, border:'none', background:'white', cursor: repeatInterval<=1?'default':'pointer', fontSize:18, color: repeatInterval<=1?'#CBD2DA':'var(--text)' }}>−</button>
              <span style={{ width:34, textAlign:'center', fontSize:14, fontWeight:600, color:'var(--text)' }}>{repeatInterval}</span>
              <button onClick={() => bumpInterval(1)}
                style={{ width:38, height:34, border:'none', borderLeft:'1px solid var(--border)', background:'white', cursor:'pointer', fontSize:18, color:'var(--text)' }}>+</button>
            </div>
          </div>
          {/* Weekday picker (weekly) */}
          {repeatFreq === 'weekly' && (
            <>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:6 }}>
                {WEEKDAY_ORDER.map(d => {
                  const on = repeatDays.includes(d)
                  return (
                    <button key={d} onClick={() => toggleRepeatDay(d)}
                      style={{ width:38, height:38, borderRadius:'50%', border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, fontSize:11.5 }}>
                      {WEEKDAY_SHORT[d]}
                    </button>
                  )
                })}
              </div>
              {repeatInvalid && <div style={{ fontSize:10.5, color:'#DC2626', marginBottom:6 }}>Pick at least one day.</div>}
            </>
          )}
          {/* Monthly note */}
          {repeatFreq === 'monthly' && (
            <div style={{ fontSize:12.5, color:'var(--muted)', marginBottom:12 }}>
              Repeats on the <b style={{ color:'var(--text)' }}>{ordinal(date ? parseInt(date.slice(8,10), 10) : new Date().getDate())}</b> of each month{date ? '' : ' (from today)'}.
            </div>
          )}
          {repeatFreq === 'yearly' && (
            <div style={{ fontSize:12.5, color:'var(--muted)', marginBottom:12 }}>
              Repeats every year on <b style={{ color:'var(--text)' }}>{new Date((date || new Date().toISOString().slice(0, 10)) + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</b>{date ? '' : ' (from today)'} — set the start date to the day it falls on.
            </div>
          )}
          {/* Start date — the first day it can appear. Independent of the
              end date, so it can be set (or changed) even when it repeats
              indefinitely. Bound to the same `date` the top row uses. */}
          <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'6px 0 6px' }}>Starts</div>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <DateField value={date} onChange={setDate} style={{ ...inp, flex:1 }} />
            {date && (
              <button onClick={() => setDate('')}
                style={{ fontSize:11, padding:'8px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)', whiteSpace:'nowrap' }}>Clear</button>
            )}
          </div>
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:8 }}>
            {date ? 'First day this can appear.' : 'Starts today if left blank.'}
          </div>
          {/* End date */}
          <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'16px 0 6px' }}>Ends</div>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <DateField value={repeatEnd} onChange={setRepeatEnd} style={{ ...inp, flex:1 }} />
            {repeatEnd && (
              <button onClick={() => setRepeatEnd('')}
                style={{ fontSize:11, padding:'8px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)', whiteSpace:'nowrap' }}>Clear</button>
            )}
          </div>
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:8 }}>
            {repeatEnd ? 'Stops repeating after this date.' : 'No end date — repeats indefinitely. Shows on Today, Week & Calendar; every repeating task is listed in Settings → Recurring.'}
          </div>
        </>}
      </DetailRow>
    ) : null,
    // Routine — any task can be filed under a routine group (not just
    // recurring ones): it groups in the Recurring tab and washes the
    // routine's film behind the task on the timeline, one-off or not.
    routine: routines.length > 0 ? (
        <DetailRow icon={<span style={{ width:15, height:15, borderRadius:'50%', background: activeRoutine ? activeRoutine.tint : 'transparent', border: activeRoutine ? 'none' : '2px solid #C3C9D2' }} />}
          text={activeRoutine ? activeRoutine.name : 'No routine'} textMuted={!activeRoutine}
          hint={activeRoutine ? 'On' : null} open={expanded==='routine'} onClick={() => toggleRow('routine')}>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            <button onClick={() => setRoutine('')}
              style={{ fontSize:12, padding:'7px 13px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
                border: routine ? '1px solid var(--border)' : '1.5px solid var(--forest)',
                background: routine ? 'white' : 'var(--forest)', color: routine ? 'var(--muted)' : 'var(--green-light)' }}>None</button>
            {routines.map(r => {
              const on = routine === r.id
              return (
                <button key={r.id} onClick={() => setRoutine(r.id)}
                  style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:12, padding:'7px 13px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
                    border: on ? `1.5px solid ${r.tint}` : '1px solid var(--border)',
                    background: on ? r.tint : 'white', color: on ? '#3A3A3A' : 'var(--muted)' }}>
                  <span style={{ width:10, height:10, borderRadius:'50%', background:r.tint, boxShadow: on ? 'inset 0 0 0 1px rgba(0,0,0,.15)' : 'none', flexShrink:0 }} />
                  {r.name}
                </button>
              )
            })}
          </div>
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:9 }}>
            Files this task under the routine and tints it with that group's film — even a single day's one-off task.
          </div>
        </DetailRow>

    ) : null,
    // Color
    color: (
      <DetailRow icon={<span style={{ width:15, height:15, borderRadius:'50%', background:headerColor }} />} iconColor={headerColor}
        text="Color" hint={color ? 'Custom' : 'From label'} open={expanded==='color'} onClick={() => toggleRow('color')}>
        <ColorSwatchRow value={color} onChange={setColor} size={28} />
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:11 }}>
          <button onClick={() => setColor('')}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
              border: color ? '1px solid var(--border)' : 'none', background: color ? 'white' : 'var(--forest)', color: color ? 'var(--muted)' : 'var(--green-light)' }}>
            {color ? 'Match label color' : '✓ Matching label color'}
          </button>
          {/* When this task belongs to a routine, offer to paint it the
              routine's film color so it reads as part of that group. */}
          {activeRoutine && (
            <button onClick={() => setColor(activeRoutine.tint)}
              style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11, padding:'5px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
                border: color === activeRoutine.tint ? 'none' : '1px solid var(--border)',
                background: color === activeRoutine.tint ? activeRoutine.tint : 'white',
                color: color === activeRoutine.tint ? '#3A3A3A' : 'var(--muted)' }}>
              <span style={{ width:11, height:11, borderRadius:'50%', background:activeRoutine.tint, boxShadow:'inset 0 0 0 1px rgba(0,0,0,.15)', flexShrink:0 }} />
              {color === activeRoutine.tint ? 'Routine color' : 'Use routine color'}
            </button>
          )}
        </div>
      </DetailRow>
    ),
    // Time block toggle — turns this into a labeled background container
    block: (!!onSave || !!onSaveRecurring) ? (
        <div style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px' }}>
          <IconCircle color={ROW_ACCENT}><BlockIcon /></IconCircle>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:15, fontWeight:500, color:'var(--text)' }}>Time block</div>
            <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>A labeled band behind the day (e.g. Work). Tasks scheduled inside its time stay normal.</div>
          </div>
          <button type="button" onClick={() => setBlock(b => !b)} aria-pressed={block}
            style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: block ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: block ? 'flex-end' : 'flex-start' }}>
            <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
          </button>
        </div>
    ) : null,
    // Auto-complete — available for any task, not just recurring
    // ones: it ticks itself off once its scheduled window passes.
    // Fixed time: it keeps its place when the day is shifted (lib/fixed.js).
    fixedtime: (!!onSave || !!onSaveRecurring) ? (
      <div data-testid="fixed-row" style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px' }}>
        <IconCircle color={ROW_ACCENT}><InlineIcon id="pushpin" size={15} /></IconCircle>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:15, fontWeight:500, color:'var(--text)' }}>Fixed time</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Stays where it is when you shift your day. Everything without this moves along.</div>
        </div>
        <button type="button" data-testid="fixed-toggle" onClick={() => setFixed(!isFixed({ fixed, tag: selectedCats[0] }))} aria-pressed={isFixed({ fixed, tag: selectedCats[0] })}
          style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: isFixed({ fixed, tag: selectedCats[0] }) ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: isFixed({ fixed, tag: selectedCats[0] }) ? 'flex-end' : 'flex-start' }}>
          <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
        </button>
      </div>
    ) : null,
    // Show a matching task inside this one on the timeline (lib/during.js).
    during: ((!!onSave || !!onSaveRecurring) && !block) ? (
      <DetailRow icon={<InlineIcon id="subdirectory" size={15} />}
        text={during.length ? `Shown inside: ${during.join(', ')}` : 'Show another task inside this one'} textMuted={!during.length}
        open={expanded==='during'} onClick={() => toggleRow('during')}>
        <div data-testid="during-row">
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5, marginBottom:8 }}>
            Show a nearby task inside this one instead of in a separate timeline row. For example, show “Study session” inside “Walk”. Bloom matches the first words of the other task’s name on the same day.
          </div>
          {during.length > 0 && (
            <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:8 }}>
              {during.map(n => (
                <span key={n} data-testid="during-chip" style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'5px 10px', borderRadius:999, background:'var(--card, #fff)', border:'1px solid var(--border)', fontSize:13, color:'var(--text)' }}>
                  {n}
                  <button type="button" aria-label={`Remove ${n}`} onClick={() => setDuring(during.filter(x => x !== n))}
                    style={{ border:'none', background:'none', padding:0, cursor:'pointer', color:'var(--muted)', fontSize:13, lineHeight:1 }}>✕</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display:'flex', gap:8 }}>
            <input data-testid="during-input" value={duringDraft} onChange={e => setDuringDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDuring() } }}
              aria-label="Other task’s name or first few words" placeholder="e.g. Study session" style={{ ...inp, flex:1, minWidth:0 }} />
            <button type="button" data-testid="during-add" aria-label="Add task name" onClick={addDuring} disabled={!duringDraft.trim()}
              style={{ border:'none', borderRadius:12, padding:'0 14px', cursor: duringDraft.trim() ? 'pointer' : 'default', background: duringDraft.trim() ? 'var(--forest)' : '#CBD2DA', color:'#fff', fontWeight:600, fontSize:13 }}>Add</button>
          </div>
        </div>
      </DetailRow>
    ) : null,
    autodone: (!!onSave || !!onSaveRecurring) ? (
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px' }}>
        <IconCircle color={ROW_ACCENT}><CheckIcon /></IconCircle>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:15, fontWeight:500, color:'var(--text)' }}>Auto-complete when it's over</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Ticks itself off once its time has passed — good for things you'd rather not check by hand. You can still tap to undo.</div>
        </div>
        <button type="button" onClick={() => setAutoComplete(v => !v)} aria-pressed={autoComplete}
          style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: autoComplete ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: autoComplete ? 'flex-end' : 'flex-start' }}>
          <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
        </button>
      </div>
    ) : null,
    // Medication — a daily med you want kept track of especially carefully.
    med: (!!onSave || !!onSaveRecurring) ? (
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px' }}>
        <IconCircle color={ROW_ACCENT}><InlineIcon id="capsule" size={15} /></IconCircle>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:15, fontWeight:500, color:'var(--text)' }}>Medication</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Not ticked a little after its time, Bloom asks “Did you take it?”. If you un-tick it, Bloom asks whether you missed it, and notes like “ran out” stay on Today until you clear them. List each med as a checklist item below.</div>
        </div>
        <button type="button" onClick={toggleMed} aria-pressed={isMed} data-testid="med-toggle"
          style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: isMed ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: isMed ? 'flex-end' : 'flex-start' }}>
          <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
        </button>
      </div>
    ) : null,
    // Reminders
    remind: (
      <DetailRow icon={<BellIcon />} text="Remind me" hint={remindText}
        open={expanded==='remind'} onClick={() => toggleRow('remind')}>
        {/* Alerts list — the ones set for this item, each removable, like
            the phone's Alerts sheet. Only shown when this item has its own
            alerts (i.e. not riding the global default). */}
        {!useDefault && reminders.length > 0 && (
          <div style={{ marginBottom:12 }}>
            {reminders.map(val => (
              <div key={String(val)} style={{ display:'flex', alignItems:'center', gap:11, padding:'9px 2px', borderBottom:'1px solid #F1EDF2' }}>
                <span style={{ display:'inline-flex', color: val==='end' ? '#C77A4A' : ROW_ACCENT }}>
                  {val==='end' ? <EndAlertIcon /> : val===0 ? <StartAlertIcon /> : <LeadAlertIcon />}
                </span>
                <span style={{ flex:1, minWidth:0, fontSize:14, color:'var(--text)' }}>{alertName(val)}</span>
                <button onClick={() => toggleLead(val)} aria-label={`Remove ${alertName(val)}`}
                  style={{ border:'none', background:'none', cursor:'pointer', color:'#B4BEC8', fontSize:17, lineHeight:1, padding:'0 4px' }}>✕</button>
              </div>
            ))}
          </div>
        )}
        {/* Add an alert — Default (the global set), a lead before the start,
            at the start, or when the task ends. */}
        <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', marginBottom:6 }}>Add an alert</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          <button onClick={chooseDefault}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border: useDefault ? 'none' : '1px solid var(--border)', background: useDefault ? 'var(--forest)' : 'white', color: useDefault ? 'var(--green-light)' : 'var(--muted)' }}>
            {useDefault ? '✓ ' : ''}Default
          </button>
          {LEAD_OPTIONS.map(opt => {
            const on = !useDefault && reminders.includes(opt.mins)
            // While on "Default", outline the chips that the default
            // actually uses, so you can see what Default means at a glance.
            const isDef = useDefault && getDefaultLeads().includes(opt.mins)
            return (
              <button key={opt.mins} onClick={() => toggleLead(opt.mins)}
                style={{ fontSize:11, padding:'5px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif',
                  fontWeight: (on || isDef) ? 700 : 600,
                  border: on ? 'none' : isDef ? '1.5px solid var(--forest)' : '1px solid var(--border)',
                  background: on ? 'var(--forest)' : isDef ? 'rgba(56,110,90,.12)' : 'white',
                  color: on ? 'var(--green-light)' : isDef ? 'var(--forest)' : 'var(--muted)' }}>
                {on ? '✓ ' : isDef ? '★ ' : ''}{opt.label}
              </button>
            )
          })}
          {/* End-of-task alert — fires when the task's window closes. */}
          {(() => {
            const on = !useDefault && reminders.includes('end')
            // Star it too when 'when it ends' is part of the default set,
            // matching the numeric chips above.
            const isDef = useDefault && getDefaultLeads().includes('end')
            return (
              <button onClick={() => toggleLead('end')}
                style={{ fontSize:11, padding:'5px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif',
                  fontWeight: (on || isDef) ? 700 : 600,
                  border: on ? 'none' : isDef ? '1.5px solid var(--forest)' : '1px solid var(--border)',
                  background: on ? 'var(--forest)' : isDef ? 'rgba(56,110,90,.12)' : 'white',
                  color: on ? 'var(--green-light)' : isDef ? 'var(--forest)' : 'var(--muted)' }}>
                {on ? '✓ ' : isDef ? '★ ' : ''}When it ends
              </button>
            )
          })()}
          {/* Custom lead — opens the scroll-wheel picker for any hr/min. */}
          <button onClick={() => setAlertPickerOpen(true)}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px dashed var(--teal)', background:'white', color:'var(--teal)' }}>
            ＋ Custom…
          </button>
        </div>
        <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:7 }}>
          {useDefault ? `Default reminders: ${defaultLeadsLabel()} (change in Settings → Reminders).`
            : reminders.length ? `This item only: ${leadsPhrase(reminders, ', ')}.`
            : 'No reminders for this item.'}
          {!useDefault && reminders.includes('end') && !durationMins && ' · Set a duration so the end alert has a time.'}
        </div>
        {/* Sound — tap to choose + preview */}
        <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'14px 0 6px' }}>Sound</div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          {SOUNDS.map(s => {
            const on = sound === s.id
            return (
              <button key={s.id} onClick={() => { setSound(s.id); if (s.id !== 'none') playSound(s.id) }}
                style={{ fontSize:11, padding:'5px 12px', borderRadius:20, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--muted)' }}>
                {on ? '♪ ' : ''}{s.label}
              </button>
            )
          })}
        </div>
        <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:6 }}>Plays in-app when a reminder fires. Your phone controls the system notification sound.</div>
      </DetailRow>
    ),
    // Who you committed to — a one-off commitment field (not part of a
    // recurring template). "I told Sam I'd send it."
    person: ((!!onSave || editingTemplate) && !isRecEdit) ? (
        <DetailRow icon={<PersonIcon />}
          text={person.trim() ? `With ${person.trim()}` : 'Who you committed to'} textMuted={!person.trim()}
          open={expanded==='person'} onClick={() => toggleRow('person')}>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5, marginBottom:8 }}>
            Optional — the person you made this commitment to. Shows on the card so you remember who's counting on it.
          </div>
          <input value={person} onChange={e => setPerson(e.target.value)} placeholder="e.g. Sam, Mom, my manager…"
            style={{ ...inp }} />
        </DetailRow>

    ) : null,
    // Location — a place that auto-starts this task when you arrive.
    // Offered for one-off commitments (not recurring templates).
    location: ((!!onSave || !!onSaveRecurring) && geolocationSupported()) ? (
        <DetailRow icon={<PinIcon />}
          text={locHasCoords ? (location.name?.trim() || 'Location set') : 'Add a location'} textMuted={!locHasCoords}
          hint={locHasCoords ? (location.remindOnArrival ? 'Remind on arrival' : location.autoStart ? 'Auto-start' : 'Set') : null} open={expanded==='location'} onClick={() => toggleRow('location')}>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5, marginBottom:10 }}>
            Tag where this happens. It's just a note by default — turn on auto-start below to have Bloom begin the task's progress the moment you arrive, no matter the time it's set for.
          </div>
          {/* One-tap suggestions: saved defaults + recently-used places. */}
          {(savedPlaces.length > 0 || recentPlaces.length > 0) && (
            <div style={{ marginBottom:10 }}>
              <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', marginBottom:6 }}>Suggestions</div>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                {[...savedPlaces.map(p => ({ ...p, saved:true })), ...recentPlaces.map(p => ({ ...p, saved:false }))].map((p, i) => {
                  const on = locHasCoords && Math.abs(location.lat - p.lat) < 0.0004 && Math.abs(location.lng - p.lng) < 0.0004
                  return (
                    <button key={p.id || i} type="button" onClick={() => pickPlace(p)}
                      style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11.5, padding:'6px 11px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, maxWidth:'100%',
                        border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--muted)' }}>
                      <span style={{ opacity:.85, display:'inline-flex' }}><InlineIcon id={p.saved ? 'star' : 'clock'} /></span>
                      <span style={{ minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{p.name || 'Unnamed place'}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {/* Type-to-search a place — set a location without being there. */}
          <input value={locQuery} onChange={e => setLocQuery(e.target.value)} placeholder="Search a place or address…"
            style={{ ...inp, fontSize:13, marginBottom: (locResults.length || locSearching) ? 6 : 10 }} />
          {locSearching && <div style={{ fontSize:11, color:'var(--muted)', padding:'2px 2px 8px' }}>Searching…</div>}
          {locResults.length > 0 && (
            <div style={{ border:'1px solid var(--border)', borderRadius:10, overflow:'hidden', marginBottom:10 }}>
              {locResults.map((p, i) => (
                <button key={i} type="button" onClick={() => pickPlace(p)}
                  style={{ display:'flex', alignItems:'center', gap:8, width:'100%', textAlign:'left', padding:'9px 11px', border:'none', borderTop: i ? '1px solid #F1EDF2' : 'none', background:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:12.5, color:'var(--text)' }}>
                  <PinIcon /><span style={{ flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{p.name}</span>
                </button>
              ))}
            </div>
          )}
          <div style={{ fontSize:10, color:'var(--muted)', textAlign:'center', margin:'0 0 8px' }}>or</div>
          <button type="button" onClick={useCurrentLocation} disabled={locBusy}
            style={{ width:'100%', padding:'10px', borderRadius:10, border: locHasCoords ? '1px solid var(--border)' : 'none', background: locHasCoords ? 'white' : 'var(--forest)', color: locHasCoords ? 'var(--text)' : 'var(--green-light)', fontWeight:600, fontSize:13, cursor: locBusy ? 'default' : 'pointer', fontFamily:'DM Sans,sans-serif', display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
            <PinIcon />{locBusy ? 'Getting location…' : (locHasCoords ? 'Update to my current location' : 'Use my current location')}
          </button>
          {locErr && <div style={{ fontSize:10.5, color:'#DC2626', marginTop:8 }}>{locErr}</div>}
          {locHasCoords && <>
            <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'14px 0 4px' }}>Name</div>
            <input value={location.name || ''} onChange={e => setLocName(e.target.value)} placeholder="e.g. Gym, Office, Library"
              style={{ ...inp, fontSize:13 }} />
            <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:6 }}>
              Pinned at {location.lat.toFixed(4)}, {location.lng.toFixed(4)}.
            </div>
            {/* Arrival radius is opt-in. By default arrival fires when you
                reach the vicinity (like "Arriving" in a maps app); tap to
                open a scrolling menu and pin an exact distance if wanted. */}
            <div style={{ display:'flex', alignItems:'center', gap:8, margin:'14px 0 0' }}>
              <span style={{ fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', flex:1 }}>Arrival radius</span>
              <button type="button" onClick={() => setRadiusMenuOpen(o => !o)}
                style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11.5, padding:'5px 11px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600,
                  border: location.radius ? 'none' : '1px solid var(--border)', background: location.radius ? 'var(--forest)' : 'white', color: location.radius ? 'var(--green-light)' : 'var(--muted)' }}>
                {radiusLabel(location.radius)}<span style={{ fontSize:9, opacity:.8 }}>{radiusMenuOpen ? '▲' : '▼'}</span>
              </button>
            </div>
            {radiusMenuOpen && (
              <div style={{ marginTop:8, border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
                <div style={{ maxHeight:150, overflowY:'auto', WebkitOverflowScrolling:'touch' }}>
                  {[null, ...RADIUS_OPTIONS].map((r, i) => {
                    const on = (location.radius || null) === r
                    return (
                      <button key={r ?? 'vicinity'} type="button" onClick={() => setLocRadius(r)}
                        style={{ display:'flex', alignItems:'center', gap:8, width:'100%', textAlign:'left', padding:'9px 12px', border:'none', borderTop: i ? '1px solid #F1EDF2' : 'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:12.5, fontWeight: on ? 700 : 500, background: on ? '#F1FBF5' : 'white', color: on ? 'var(--forest)' : 'var(--text)' }}>
                        <span style={{ width:14, color:'var(--forest)' }}>{on ? '✓' : ''}</span>
                        <span style={{ flex:1 }}>{r ? radiusLabel(r) : 'Vicinity'}</span>
                        {!r && <span style={{ fontSize:10.5, color:'var(--muted)' }}>Default · like “Arriving”</span>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            {/* Auto-start toggle — off by default (location is informative). */}
            <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:16, paddingTop:14, borderTop:'1px solid #F1EDF2' }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:500, color:'var(--text)' }}>Start on arrival</div>
                <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Begin the task's progress automatically when you get here. Off keeps it as just a location.</div>
              </div>
              <button type="button" onClick={() => setLocAutoStart(!location.autoStart)} aria-pressed={!!location.autoStart}
                style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: location.autoStart ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: location.autoStart ? 'flex-end' : 'flex-start' }}>
                <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
              </button>
            </div>
            {/* Remind on arrival — "when I get home, or at 8 PM if I'm already
                home". Delivered from the cloud when an iPhone check-in arrives. */}
            <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:14, paddingTop:14, borderTop:'1px solid #F1EDF2' }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight:500, color:'var(--text)' }}>Remind me when I get here</div>
                <div style={{ fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Instead of the usual alerts: a reminder when you arrive, or at its time if you’re already here. Needs location, set up in Settings → Connections.</div>
              </div>
              <button type="button" data-testid="remind-on-arrival" onClick={() => setLocRemind(!location.remindOnArrival)} aria-pressed={!!location.remindOnArrival}
                style={{ width:46, height:27, borderRadius:14, border:'none', cursor:'pointer', padding:3, flexShrink:0, background: location.remindOnArrival ? 'var(--forest)' : '#CBD2DA', transition:'background .2s', display:'flex', justifyContent: location.remindOnArrival ? 'flex-end' : 'flex-start' }}>
                <span style={{ width:21, height:21, borderRadius:'50%', background:'white', boxShadow:'0 1px 3px rgba(0,0,0,.28)' }} />
              </button>
            </div>
            {location.remindOnArrival && (
              <label style={{ display:'flex', alignItems:'center', gap:10, marginTop:10, fontSize:12.5, color:'var(--text)' }}>
                <span style={{ flex:1 }}>Not before <span style={{ color:'var(--muted)' }}>(blank = its time)</span></span>
                <input type="time" value={location.notBefore || ''} onChange={e => setLocNotBefore(e.target.value)}
                  style={{ padding:'6px 8px', borderRadius:10, border:'1px solid var(--border)', fontSize:13, fontFamily:'DM Sans,sans-serif' }} />
              </label>
            )}
            <button onClick={clearLocation}
              style={{ marginTop:12, fontSize:11, padding:'5px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)' }}>
              Remove location
            </button>
          </>}
        </DetailRow>

    ) : null,
  }
  // Pair each id with its node, dropping the ones that don't apply, so the
  // dividers land between rows that actually render.
  const rowPairs = (ids) => ids.filter(id => !componentOnly || ['time','labels','color'].includes(id)).filter(id => !editingTemplate || ['time','labels','color','person'].includes(id)).map(id => [id, rowNodes[id]]).filter(([, node]) => node)
  const renderRows = (pairs, leadDivider = false) => pairs.map(([id, node], i) => (
    <Fragment key={id}>{(i > 0 || leadDivider) && <RowDivider />}{node}</Fragment>
  ))
  // The header's round buttons: 44px to touch around a 34px circle.
  const headBtn = { width:44, height:44, margin:-5, padding:5, border:'none', background:'none', cursor:'pointer' }
  const headDot = { boxSizing:'border-box', width:34, height:34, borderRadius:'50%', background:headerBtnBg, color:headerFg, display:'flex', alignItems:'center', justifyContent:'center' }
  const primaryRows = rowPairs(menu.primary)
  const moreRows    = rowPairs(menu.more)
  const moreSummary = moreRows.map(([id]) => (taskMenuRow(id)?.label || id)).slice(0, 3).join(', ')

  return (
    <div ref={root} onClick={onClose} aria-hidden={hidden || undefined}
      style={{ position:'fixed', inset:0, background:'rgba(20,28,38,.5)', zIndex:600, display:hidden ? 'none' : 'flex', alignItems:'flex-end', justifyContent:'center' }}>
      <div ref={sheet} tabIndex={-1} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={componentOnly ? title : (isEdit || isRecEdit || editingTemplate) ? "Edit task" : title}
        style={{ outline:'none', display:listOnly ? 'none' : undefined, background:'#F3F2F6', borderRadius:'22px 22px 0 0', width:'100%', maxWidth:480, minWidth:0, maxHeight:'94vh', overflowY:'auto', overflowX:'hidden', boxShadow:'0 -10px 44px rgba(20,40,60,.28)' }}>

        {/* ── Colored header band ─────────────────────────────── */}
        <div style={{ background:headerColor, backgroundImage:'linear-gradient(158deg, rgba(255,255,255,.14), rgba(0,0,0,.20))', padding:'14px 16px 20px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14, position:'relative' }}>
            <button type="button" onClick={onClose} aria-label="Close" style={headBtn}>
              <span style={{ ...headDot, fontSize:16 }}>✕</span></button>
            <span style={{ fontSize:11, letterSpacing:1.5, textTransform:'uppercase', color:headerSub, fontWeight:600 }}>{(isEdit || isRecEdit) ? 'Edit' : editingTemplate ? (newTemplate ? 'New saved task' : 'Saved task') : title}</span>
            {hasMenu ? (
              <button ref={moreBtn} type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label="More actions" aria-expanded={menuOpen} style={headBtn}>
                <span style={{ ...headDot, fontSize:18, lineHeight:1, paddingBottom:4 }}>⋯</span></button>
            ) : <span style={{ width:34 }} />}
            {menuOpen && (
              <>
                <div onClick={() => setMenuOpen(false)} style={{ position:'fixed', inset:0, zIndex:5 }} />
                <div style={{ position:'absolute', top:42, right:0, zIndex:6, background:'white', borderRadius:14, boxShadow:'0 12px 40px rgba(20,30,45,.28)', overflow:'hidden', minWidth:196, maxWidth:'100%', paddingTop:4, paddingBottom:4 }} data-testid="task-menu">
                  {why !== null ? (
                    <div style={{ padding:'10px 14px 12px', width:260, maxWidth:'100%', boxSizing:'border-box' }}>
                      <textarea autoFocus value={why} onChange={e => setWhy(e.target.value)} placeholder="Reason (optional)…" aria-label="Reason for deleting"
                        style={{ width:'100%', height:84, minHeight:0, boxSizing:'border-box', fontSize:16, lineHeight:1.4, padding:'8px 10px', borderRadius:10, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', resize:'none', marginBottom:8 }} />
                      <div style={{ display:'flex', gap:8 }}>
                        <button type="button" onClick={() => runMenu(() => onDeleteWhy(why.trim()))}
                          style={{ flex:1, minHeight:44, border:'none', borderRadius:10, background:'#DC2626', color:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:14 }}>{isRecEdit ? 'Delete this event' : 'Delete'}</button>
                        <button type="button" onClick={() => setWhy(null)}
                          style={{ minHeight:44, padding:'0 14px', border:'1px solid var(--border)', borderRadius:10, background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:14 }}>Back</button>
                      </div>
                    </div>
                  ) : <>
                  {onPutBack && <MenuRow icon={<CalIcon />} label="Put back where it was" onClick={() => runMenu(onPutBack)} />}
                  {onMarkDone && <MenuRow icon={<CheckIcon />} label="Already done" onClick={() => runMenu(onMarkDone)} />}
                  {onDuplicate && <MenuRow icon={<DupIcon />} label="Duplicate" onClick={() => runMenu(onDuplicate)} />}
                  {onMoveToThoughts && <MenuRow icon={<NoteIcon2 />} label="Move to Thoughts" onClick={() => runMenu(onMoveToThoughts)} />}
                  {onSaveToSaved && <MenuRow icon={<SaveIcon />} label="Save to Saved tasks" onClick={saveToSaved} />}
                  {/* Missed or canceled, for this day (lib/notDone.js). */}
                  {onNotDone && <MenuRow testId="mark-not-done" icon={<SkipDayIcon />} label={notDoneOn ? `Take off “${notDoneOn}”` : MISSED_TASK} onClick={() => runMenu(onNotDone)} />}
                  {onCancelTask && <MenuRow testId="cancel-task" icon={<SkipDayIcon />} label={CANCEL_TASK} onClick={() => runMenu(onCancelTask)} />}
                  {/* Off the day, with no day or time: that is what Inbox tasks lists. */}
                  {onMoveToInbox && <MenuRow icon={<CalIcon />} label="Move to Inbox tasks" onClick={() => runMenu(onMoveToInbox)} />}
                  {(onDelete || canScopedDelete || onDeleteWhy) && <div style={{ height:1, background:'#EEEAF1', margin:'4px 0' }} />}
                  {/* For a recurring event the delete scope is chosen right here in
                      the menu — no intermediate popup. */}
                  {canScopedDelete ? <>
                    {onDeleteOccurrence && <MenuRow icon={<TrashIcon2 />} label="Delete this event" danger onClick={() => { setMenuOpen(false); onClose(); onDeleteOccurrence(occurrenceDate) }} />}
                    {onDeleteWhy && <MenuRow icon={<TrashIcon2 />} label="Delete this event & log why" danger onClick={() => setWhy('')} />}
                    {onDeleteFuture && <MenuRow icon={<TrashIcon2 />} label="Delete this & all future" danger onClick={() => { setMenuOpen(false); onClose(); onDeleteFuture(occurrenceDate) }} />}
                    {onDelete && <MenuRow icon={<TrashIcon2 />} label="Delete all events" danger onClick={() => { setMenuOpen(false); onClose(); onDelete(existing || rec) }} />}
                  </> : (onDelete && <MenuRow icon={<TrashIcon2 />} label={editingTemplate ? "Remove from saved tasks" : "Delete"} danger onClick={() => editingTemplate ? (setMenuOpen(false), onDelete()) : runMenu(onDelete)} />)}
                  {onDeleteWhy && !canScopedDelete && <MenuRow icon={<TrashIcon2 />} label="Delete & log why" danger onClick={() => setWhy('')} />}
                  </>}
                </div>
              </>
            )}
          </div>
          {savedNote && <div role="status" data-testid="saved-note" style={{ margin:'-4px 0 12px', fontSize:13, fontWeight:600, color:headerFg, textAlign:'center' }}>{savedNote}</div>}
          <div style={{ display:'flex', alignItems:'center', gap:13 }}>
            {/* Icon tile — tap the palette badge to pick a color + icon */}
            <div style={{ position:'relative', flexShrink:0 }}>
              <button type="button" onClick={() => setShowColorIcon(true)} aria-label="Choose color and icon"
                style={{ position:'relative', overflow:'hidden', width:52, height:52, borderRadius:16, background:'rgba(255,255,255,.22)', border:'2px solid rgba(255,255,255,.7)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', padding:0 }}>
                {fill && fill.show && (
                  <span style={{ position:'absolute', left:0, right:0, bottom:0, height:`${fill.frac * 100}%`, background: onLight ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.4)', transition:'height .5s ease' }} />
                )}
                <span style={{ position:'relative', display:'flex' }}>
                  {shownIcon
                    ? <Icon value={shownIcon} size={isPhotoIcon(shownIcon) ? 44 : 26} color={headerFg} />
                    : <span style={{ color:headerFg, fontSize:24, fontWeight:700 }}>{(label.trim()[0] || '?').toUpperCase()}</span>}
                </span>
              </button>
              <span onClick={() => setShowColorIcon(true)}
                style={{ position:'absolute', bottom:-5, left:-5, width:24, height:24, borderRadius:'50%', background:'white', boxShadow:'0 1px 4px rgba(0,0,0,.25)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer' }}>
                <InlineIcon id="palette" size={14} color="var(--text)" />
              </span>
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              {timeProg
                ? <div style={{ fontSize:12.5, color:headerSub, fontWeight:600, marginBottom:1 }}>{timeProg.remaining}m remaining</div>
                : (time && <div style={{ fontSize:12.5, color:headerSub, fontWeight:600, marginBottom:1 }}>{fmt12(time)}{endTime && durationMins ? ` – ${fmt12(endTime)}` : ''}</div>)}
              <input value={label} onChange={e => setLabel(e.target.value)} placeholder={newTemplate ? 'Name this task' : block ? 'Name this block (e.g. Work)' : "What's happening?"} autoFocus={!isEdit && (!editingTemplate || newTemplate)}
                onKeyDown={e => { if (e.key === 'Enter' && canSave) { if (canEditOccurrence) setScopePrompt(true); else submit() } }}
                className="add-title-input"
                style={{ width:'100%', background:'transparent', border:'none', borderBottom:`1px solid ${headerHair}`, color:headerFg, fontSize:21, fontWeight:700, fontFamily:'DM Sans,sans-serif', outline:'none', padding:'3px 0',
                  // A readable placeholder that matches the header's own foreground
                  // (light on dark accents, dark on light) instead of a stray tint.
                  '--title-ph': onLight ? 'rgba(0,0,0,.42)' : 'rgba(255,255,255,.72)' }} />
              {/* Where it is, read from the notes, right under the name. */}
              {(() => {
                const venue = venueFromNotes(description, label)
                if (!venue.place && !venue.join && !venue.registration && !venue.instructions) return null
                return (
                  <div data-testid="task-venue" style={{ marginTop:7, fontSize:13.5, lineHeight:1.4, color:headerFg, fontWeight:600, display:'flex', flexWrap:'wrap', gap:'4px 10px', alignItems:'baseline' }}>
                    {venue.place && <span>Where: {venue.place}</span>}
                    {venue.join && <a href={venue.join} target="_blank" rel="noreferrer" data-testid="task-join" style={{ color:headerFg, textDecoration:'underline' }}>Join online</a>}
                    {!venue.join && venue.instructions && <span>{venue.instructions}</span>}
                    {venue.registration && <a href={venue.registration} target="_blank" rel="noreferrer" data-testid="task-register" style={{ color:headerFg, textDecoration:'underline' }}>Register</a>}
                  </div>
                )
              })()}
            </div>
          </div>
          {canFocus && (
            <button type="button" disabled={edited && !canSave} onClick={focusNow}
              style={{ opacity: edited && !canSave ? .5 : 1, marginTop:16, width:'100%', padding:'13px', borderRadius:16, border:'none', background:headerBtnBg, color:headerFg, fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif', display:'flex', alignItems:'center', justifyContent:'center', gap:9 }}>
              <TargetIcon /> Focus Now
            </button>
          )}
        </div>

        <div style={{ padding:'16px 14px calc(20px + env(safe-area-inset-bottom))' }}>
          {(canUseTemplates || canUseInbox) && (
            <div className="saved-pick in-add" data-testid="add-from">
              <button type="button" className="saved-search-open" data-testid="saved-search-open" aria-label={canUseInbox ? 'Search saved and inbox tasks' : 'Search saved tasks'} onClick={() => setPicker({ list:'saved', search:true })}><SearchGlyph /></button>
              <button type="button" className="saved-list" data-testid="saved-open" onClick={() => setPicker({ list:'saved', search:false })}>Saved tasks</button>
              {canUseInbox && <button type="button" className="saved-list" data-testid="inbox-open" onClick={() => setPicker({ list:'inbox', search:false })}>Inbox tasks</button>}
            </div>
          )}
          {editingTemplate && (
            <label style={{ display:'block', marginBottom:12 }}>Folder (optional)
              <input aria-label="Saved task folder" type="text" list="saved-template-folders" value={templateFolder}
                onChange={e => setTemplateFolder(e.target.value)} placeholder="No folder" style={{ ...inp, display:'block', marginTop:4 }} />
              <datalist id="saved-template-folders">{templateFolders.map(f => <option key={f} value={f} />)}</datalist>
            </label>
          )}
          {/* ── The editor's rows ─────────────────────────────────── */}
          {/* Rows in your own order (Settings → Task editor rows). Labels lead by
              default: a record label reshapes the sheet around what it needs. */}
          <div style={card}>
            {renderRows(primaryRows)}
            {moreRows.length > 0 && <>
              {primaryRows.length > 0 && <RowDivider />}
              <div onClick={() => setMoreOpen(o => !o)}
                style={{ display:'flex', alignItems:'center', gap:12, padding:'13px 15px', cursor:'pointer', userSelect:'none' }}>
                <IconCircle color={ROW_ACCENT}><MoreIcon /></IconCircle>
                <span style={{ flex:1, minWidth:0, fontSize:15, fontWeight:500, color:'var(--text)' }}>More options</span>
                <span style={{ marginLeft:'auto', display:'inline-flex', alignItems:'center', gap:7, flexShrink:0, minWidth:0 }}>
                  <Chevron open={moreOpen} />
                </span>
              </div>
              {moreOpen && renderRows(moreRows, true)}
            </>}
          </div>

          {/* ── Subtasks + notes ──────────────────────────────── */}
          <div style={{ ...card, padding:'6px 15px 14px' }}>
            <div className={components ? 'routine-editor-columns' : undefined}>
            <div>
            {components && <h3 className="routine-editor-heading">Subtasks</h3>}
            {subtasks.map((s, i) => hiddenStep(s) ? null : (
              <Fragment key={s.id}>
              <div className={`subtask-editor-row${onSaveNested && !isMed ? ' subtask-with-nesting' : ''}`} style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 0', borderBottom:'1px solid #F1EDF2' }}>
                <div onClick={() => toggleSub(s.id)}
                  style={{ width:20, height:20, borderRadius:6, flexShrink:0, cursor:'pointer', border: s.done ? 'none' : '2px solid #CDD3DA', background: s.done ? ROW_ACCENT : 'transparent', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  {s.done && <span style={{ color:'white', fontSize:12, fontWeight:700 }}>✓</span>}
                </div>
                <GrowField value={s.text} onChange={e => editSub(s.id, e.target.value)}
                  style={{ flex:1, minWidth:0, fontSize:14, padding:'2px 0', border:'none', background:'transparent', fontFamily:'DM Sans,sans-serif', outline:'none', textDecoration: s.done ? 'line-through' : 'none', color: s.done ? 'var(--muted)' : 'var(--text)' }} />
                {repeatOn && (
                  <button type="button" data-testid="sub-days" onClick={() => setDaysFor(daysFor === s.id ? null : s.id)}
                    style={{ flexShrink:0, fontSize:11, fontWeight:700, padding:'3px 8px', borderRadius:10, border:'1px solid var(--border)', background: s.days?.length ? '#F1FBF5' : 'white', color: s.days?.length ? 'var(--forest)' : 'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                    {s.days?.length ? WEEKDAY_ORDER.filter(d => s.days.includes(d)).map(d => d.slice(0, 3)[0].toUpperCase() + d.slice(1, 3)).join(' ') : 'Every day'}
                  </button>
                )}
                <button onClick={() => removeSub(s.id)} aria-label="Remove subtask" style={{ background:'none', border:'none', cursor:'pointer', color:'#CBD0D8', fontSize:16, padding:'0 2px', flexShrink:0 }}>✕</button>
                {(!onSaveNested || isMed) && subtasks.length > 1 && <SubtaskReorder first={i === 0} last={i === subtasks.length - 1} onMove={dir => moveSub(s.id, dir)} />}
              {onSaveNested && !isMed && <div className="editor-nested" data-testid="editor-nested" aria-label={`Steps inside ${s.text}`}>
                {/* The steps inside this one, ticked for the day the editor is
                    open on (the same ticks as the checklist on Today). */}
                {(nestedSteps[s.id] || []).map(c => onToggleNested
                  ? <div key={c.id} style={{ display:'flex', alignItems:'center' }}><button type="button" className="editor-nested-item" data-testid="editor-nested-item" aria-pressed={!!c.done}
                      aria-label={`${c.text}, inside ${s.text}${c.done ? ', ticked' : ''}`} onClick={() => onToggleNested(s.id, c.id, !c.done)}
                      style={{ display:'flex', alignItems:'center', gap:6, width:'100%', textAlign:'left', background:'none', border:'none', padding:'4px 0', minHeight:36, cursor:'pointer', color:'inherit', font:'inherit' }}>
                      <span aria-hidden="true">{c.done ? '✓' : '□'}</span><span style={{ textDecoration:c.done ? 'line-through' : 'none' }}>{c.text}</span>
                    </button>
                    {onRemoveNested && <button type="button" aria-label={`Remove ${c.text} from ${s.text}`} onClick={() => onRemoveNested(s.id, c.id)}
                      style={{ width:44, minHeight:44, flexShrink:0, background:'none', border:'none', color:'var(--muted)', fontSize:15, cursor:'pointer' }}>✕</button>}</div>
                  : <div key={c.id} className="editor-nested-item" data-testid="editor-nested-item">
                      <span aria-hidden="true">{c.done ? '✓' : '↳'}</span><span style={{ textDecoration:c.done ? 'line-through' : 'none' }}>{c.text}</span>
                    </div>)}
                {(nestedDraft[s.id] || []).map(c => <div key={c.id} className="editor-nested-item" data-testid="editor-nested-item">
                  <span aria-hidden="true">↳</span><span>{c.text}</span>
                  <button type="button" aria-label={`Remove new step ${c.text}`} onClick={() => setNestedDraft(p=>({ ...p, [s.id]:p[s.id].filter(x=>x.id!==c.id) }))}>✕</button>
                </div>)}
                <div className="editor-step-actions">
                  <NestedStepEntry variant="editor" label={s.text} onDraft={text=>{ typedInside.current[s.id] = text }} onAdd={text=>stageNested(s.id,text)} />
                  {subtasks.length > 1 && <SubtaskReorder first={i === 0} last={i === subtasks.length - 1} onMove={dir => moveSub(s.id, dir)} />}
                </div>
              </div>}
              </div>
              {repeatOn && daysFor === s.id && (
                <div style={{ display:'flex', gap:5, flexWrap:'wrap', padding:'6px 0 8px 28px' }} data-testid="sub-day-picker">
                  {WEEKDAY_ORDER.map(d => {
                    const on = (s.days || []).includes(d)
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => setSubDays(s.id, d)}
                        style={{ width:34, height:30, borderRadius:9, fontSize:11.5, fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif',
                          border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--text)' }}>
                        {d.slice(0, 2)[0].toUpperCase() + d.slice(1, 2)}
                      </button>
                    )
                  })}
                  <span style={{ fontSize:11, color:'var(--muted)', alignSelf:'center', marginLeft:4 }}>none = every day</span>
                </div>
              )}
              </Fragment>
            ))}
            <div style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 0 6px' }}>
              <div style={{ width:20, height:20, borderRadius:6, flexShrink:0, border:'2px solid #DBDFE5' }} />
              <input value={newSub} onChange={e => setNewSub(e.target.value)} placeholder={isMed ? 'Add a med' : 'Add subtask'}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub() } }}
                style={{ flex:1, minWidth:0, fontSize:14, padding:'2px 0', border:'none', background:'transparent', fontFamily:'DM Sans,sans-serif', outline:'none', color:'var(--text)' }} />
              {newSub.trim() && (
                <button onClick={addSub} style={{ fontSize:12, padding:'5px 11px', borderRadius:14, border:'none', background:ROW_ACCENT, color:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, flexShrink:0 }}>Add</button>
              )}
            </div>
            </div>
            {components}
            </div>
            <div style={{ height:1, background:'#F1EDF2', margin:'6px 0 4px' }} />
            <NotesField value={description} onChange={e => setDescription(e.target.value)}
              placeholder="Add notes, details, anything to remember…"
              style={{ width:'100%', fontSize:14, padding:'8px 0 2px', border:'none', background:'transparent', lineHeight:1.5, fontFamily:'DM Sans,sans-serif', outline:'none', color:'var(--text)' }} />
            {existing?.thoughtPhotoIds?.length > 0 && (
              <section aria-label="Thought attachments">
                <div className="field-label">Thought attachments</div>
                <PhotoStrip ids={existing.thoughtPhotoIds} />
              </section>
            )}
            {/* This day's own note — how it went, mood, photos. A daily task
                gets a fresh one each day; it saves as you type. */}
            {(isRecEdit ? occurrenceDate : existing?.date) && medId && (
              <DayNote date={isRecEdit ? occurrenceDate : existing.date} taskId={medId}
                title={label.trim()} time={time || ''} durationMins={durationMins || null} isMed={isMed} />
            )}
          </div>

          {/* ── Runs into something already on the day ───────── */}
          {/* The day's own screen supplies the check (Today, lib/clashes.js).
              It only warns: saving still works. */}
          {(() => {
            const note = !componentOnly && clashCheck ? clashCheck({ id: existing?.id ?? rec?.id ?? null, date, time, durationMins, block }) : null
            return note ? (
              <div data-testid="clash-warning" role="status" style={{ margin:'0 0 10px', padding:'9px 12px', borderRadius:12, background:'#FFF6E4', border:'1px solid #E2B45A', color:'#6E450C', fontSize:12.5, fontWeight:600, lineHeight:1.4 }}>
                {note}
              </div>
            ) : null
          })()}

          {/* ── Save ──────────────────────────────────────────── */}
          {/* Editing one day of a series (including a repeating time block like
              "Work") asks whether to apply the change to just this event or the
              whole series, so a start/end tweak never silently rewrites every
              day without consent. For a block, "just this event" detaches that
              day into a one-off block (the parent handles it), which is the only
              way a per-day start/end change actually sticks. */}
          {protectLayout && <p role="status" style={{ margin:'0 0 10px', fontSize:13 }}>The schedule stays locked while this block has components. You can still save changes to its details.</p>}
          {componentOnly && !durationMins && <p style={{ margin:'0 0 10px', fontSize:13 }}>Set a duration to place this component.</p>}
          {primarySaveError && <p role="alert" style={{ margin:'0 0 10px', fontSize:13, color:'var(--text)' }}>{primarySaveError === 'occurrence-conflict'
            ? 'This occurrence already has a saved copy. Nothing was overwritten, and your edits are still here. To make changes, edit the saved copy instead of the repeating task.'
            : 'Couldn’t save this task. Your edits are still here. Try again.'}</p>}
          <button onClick={() => canEditOccurrence ? setScopePrompt(true) : submit()} disabled={!canSave}
            style={{ width:'100%', padding:'14px', borderRadius:14, border:'none', background: canSave ? headerColor : '#E1E1E6', color: canSave ? 'white' : '#9CA3AF', cursor: canSave ? 'pointer' : 'default', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:15, letterSpacing:.3 }}>
            {(date && saveLabel) || (editingTemplate ? (newTemplate ? 'Add to Saved tasks' : 'Save changes') : (isEdit || isRecEdit) ? 'Save changes' : (block ? 'Add time block' : (repeatOn ? 'Add recurring task' : (addToDayLabel(date) || title))))}
          </button>
        </div>
      </div>

      {/* Save-time chooser for a single occurrence of a recurring series. */}
      {scopePrompt && (
        <div onClick={() => setScopePrompt(false)}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:700, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background:'white', borderRadius:18, padding:20, maxWidth:330, width:'100%', boxShadow:'0 24px 64px rgba(0,0,0,.3)' }}>
            <div className="serif" style={{ fontSize:17, fontWeight:600, color:'var(--text)', marginBottom:6 }}>Save changes to…</div>
            <div style={{ fontSize:13, color:'var(--muted)', marginBottom:16, lineHeight:1.5 }}>{protectLayout ? 'This repeating block has saved components. Apply the task details to all events without moving their schedules?' : 'This is a repeating event. Update just this one, this one and everything after it, or every occurrence?'}</div>
            <div style={{ display:'flex', flexDirection:'column', gap:9 }}>
              {!protectLayout && <button type="button" onClick={() => { setScopePrompt(false); submit('occurrence') }}
                style={{ padding:'12px', borderRadius:12, border:'none', background: headerColor, color:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:14 }}>Just this event</button>}
              {canEditFuture && !protectLayout && (
                <button type="button" onClick={() => { setScopePrompt(false); submit('future') }}
                  style={{ padding:'12px', borderRadius:12, border:'1px solid var(--border)', background:'white', color:'var(--text)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:14 }}>This &amp; all future events</button>
              )}
              <button type="button" onClick={() => { setScopePrompt(false); submit('series') }}
                style={{ padding:'12px', borderRadius:12, border:'1px solid var(--border)', background:'white', color:'var(--text)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:14 }}>Apply to all events</button>
              <button type="button" onClick={() => setScopePrompt(false)}
                style={{ padding:'9px', borderRadius:12, border:'none', background:'none', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:13 }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showColorIcon && (
        <ColorIconPicker
          color={color} icon={isPhotoIcon(ownIcon) ? ownIcon : effectiveIcon} removable={!isPhotoIcon(ownIcon) || !!icon}
          onColor={setColor} onIcon={chooseIcon}
          onClose={() => setShowColorIcon(false)} />
      )}

      {alertPickerOpen && (
        <AlertPicker onClose={() => setAlertPickerOpen(false)} onAdd={(mins) => addLead(mins)} />
      )}

      {picker && (
        <div onClick={e => e.stopPropagation()}>
          <SavedTasks {...savedList} startList={picker.list} startSearch={picker.search} savedOnly={!canUseInbox}
            templates={templates} inbox={canUseInbox ? inboxTasks : []} categories={cats} onDelete={onDeleteTemplate} initialDate={date}
            onFill={t => { applyTemplate(t); setPicker(null); setListOnly(false) }}
            hidden={hidden} onPickInbox={onPickInbox}
            onOpenExisting={savedList.onOpenExisting && (t => { const opened = savedList.onOpenExisting(t); if (opened) onClose(); return opened })}
            onClose={listOnly ? onClose : () => setPicker(null)} />
        </div>
      )}
    </div>
  )
}

// The Inbox is another route to the same task editor. A detached repeating
// occurrence has a draft ID reserved for this one replacement; nothing is
// created until Save succeeds. Put back and Already done affect the original.
export function InboxTaskEditor({ task, initialDay = null, initialTime = null, lockDate = false, onSaved = null, onClose, ...editorProps }) {
  const off = !!task.takenOff
  const id = off ? takenOffCopyId(task) : task.id
  const existing = off ? {
    id, text: task.text, cat: task.cat, cats: task.cats, color: task.color, icon: task.icon,
    person: task.person, description: task.description, durationMins: task.durationMins,
    subtasks: task.subtasks, block: task.block, fixed: task.fixed,
    date: initialDay || task.takenOff.date, time: initialTime || null,
  } : { ...task, date: task.date || initialDay, time: task.time || initialTime }
  return <AddItemSheet key={task.id} {...editorProps} existing={existing} lockDate={lockDate} requireDate={off}
    saveLabel={off || (!task.date && initialDay) ? 'Add to day' : null}
    onSave={async (draft, reminderMins) => {
      const { id: _id, ...changes } = draft
      if (!await inboxActions().schedule(task.id, off ? { ...changes, editorPlacement: true } : changes)) return false
      setItemReminders(id, reminderMins)
      onSaved?.(draft)
      return true
    }}
    onPutBack={off ? () => inboxActions().putBack(task) : null}
    onMarkDone={!task.done ? () => inboxActions().done(task) : null}
    onDelete={off ? null : () => inboxActions().remove(task.id)}
    onClose={onClose} title="Edit task" />
}

// Picking an existing Inbox task from the creation sheet replaces the draft
// with that task's editor; closing goes back to the unsaved creation draft.
export default function AddItemModal(props) {
  const [adopted, setAdopted] = useState(null)
  const canAdopt = !props.componentOnly && !props.existing && !props.existingRecurring && !props.savedTemplate && !!props.onSave && !props.presetText
  return <>
    <AddItemSheet {...props} hidden={props.hidden || !!adopted} onPickInbox={canAdopt ? setAdopted : null} />
    {adopted && <InboxTaskEditor task={adopted} initialDay={props.presetDate || localTodayStr()}
      initialTime={props.presetTime} lockDate={props.lockDate} categories={props.categories}
      routines={props.routines} labelModel={props.labelModel} clashCheck={props.clashCheck}
      onSaved={draft => { props.onClose(); props.savedList?.onInboxSaved?.(draft) }} onClose={() => setAdopted(null)} />}
  </>
}
