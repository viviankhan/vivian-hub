// src/components/Commitments.jsx
import { useState } from 'react'
import TaskSchedule from './TaskSchedule.jsx'
import { addClockMinutes } from '../lib/clockSpan.js'
import { Icon, InlineIcon } from './IconPicker.jsx'
import { shownIconFor } from '../lib/glyphs.jsx'
import { photoOfDay } from '../lib/photoFace.js'
import { snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { bloomBurst } from '../lib/bloom.js'
import AddItemModal from './AddItemModal.jsx'
import { setItemReminders } from '../lib/notifications.js'
import { addThought } from '../lib/storage.js'

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr + 'T12:00:00')
  const today = new Date(); today.setHours(12,0,0,0)
  const diff = Math.round((d - today) / 86400000)
  const dayName = DAYS[d.getDay()]
  const monthDay = `${MONTHS[d.getMonth()]} ${d.getDate()}`
  if (diff === 0) return `Today · ${monthDay}`
  if (diff === 1) return `Tomorrow · ${monthDay}`
  if (diff === -1) return `Yesterday · ${monthDay}`
  if (diff > 0 && diff < 7) return `${dayName} · ${monthDay}`
  if (diff < 0) return `${monthDay} (past)`
  return `${dayName} · ${monthDay}`
}

function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`
}

// Start/end clock math lives in lib/clockSpan.js: an end earlier than the
// start runs past midnight into the next day.
function addMinutes(time, mins) { return mins ? addClockMinutes(time, mins) : '' }
// End time for a commitment given its start time + duration.
function endOf(c) {
  if (!c.time || !c.durationMins) return ''
  return addMinutes(c.time, c.durationMins)
}

function isPast(dateStr) {
  if (!dateStr) return false
  return new Date(dateStr + 'T23:59:00') < new Date()
}

function isSoon(dateStr) {
  if (!dateStr) return false
  const d = new Date(dateStr + 'T12:00:00')
  const today = new Date(); today.setHours(0,0,0,0)
  const diff = Math.round((d - today) / 86400000)
  return diff >= 0 && diff <= 2
}

// Fallback used only for the brief window before the shared categories load,
// or if the list is somehow empty. The real list comes from Settings →
// Categories via the `categories` prop.
const DEFAULT_CATEGORIES = [
  { id:'other', label:'Other', color:'#8899AA' },
]

function hexToBg(hex) {
  // Lighten hex color for background by mixing with white
  if (!hex || hex[0] !== '#' || hex.length < 7) return '#EEF1F4'
  const r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16)
  const lr=Math.round(r+(.85*(255-r))), lg=Math.round(g+(.85*(255-g))), lb=Math.round(b+(.85*(255-b)))
  return `rgb(${lr},${lg},${lb})`
}

// Resolve a category id to a {label, color, bg} used for rendering. Categories
// from the shared table have no bg field, so it's derived from color here.
function getCat(id, categories) {
  const list = (categories && categories.length) ? categories : DEFAULT_CATEGORIES
  const found = list.find(c => c.id === id) || list[list.length - 1]
  return { ...found, bg: found.bg || hexToBg(found.color) }
}

function CommitCard({ c, todos, weekState, syncToggle, onDelete, onSchedule, onEdit, categories }) {
  const [showScheduler, setShowScheduler] = useState(false)
  const subs = Array.isArray(c.subtasks) ? c.subtasks : []
  const subsDone = subs.filter(s => s.done).length
  const toggleSub = (sid) => onSchedule(c.id, { subtasks: subs.map(s => s.id === sid ? { ...s, done: !s.done } : s) })
  const cat = getCat(c.cat, categories)
  // All labels on this commitment (primary first). Falls back to the single
  // `cat` for items saved before multi-label existed.
  const catList = ((c.cats && c.cats.length) ? c.cats : [c.cat]).map(id => getCat(id, categories))
  // The item's own color (if picked) wins over the primary label's color for
  // the completion circle accent.
  const accent = c.color || cat.color
  const done = !!(todos[c.id] || weekState[c.id] || c.done)
  const past = isPast(c.date) && !done
  const today = c.date === todayStr()
  const soon = isSoon(c.date) && !past
  const needsTime = c.date && !c.time  // has a date but no time yet
  const unscheduled = !c.date
  const end = endOf(c)

  let borderColor = 'var(--border)', bg = 'white'
  if (done)         { bg = '#F8F6F8'; borderColor = '#E0D4DC' }
  else if (past)    { bg = '#FDF4F6'; borderColor = '#F0C4CC' }
  else if (today)   { bg = '#EAF5F8'; borderColor = '#A8D8E4' }
  else if (soon)    { bg = '#FAF5EC'; borderColor = '#E4D0A8' }
  else if (unscheduled) { borderColor = '#E0D4DC' }

  const handlePickSlot = ({ date, time, durationMins }) => {
    const changes = { date, time }
    if (durationMins) changes.durationMins = durationMins
    onSchedule(c.id, changes)
    setShowScheduler(false)
  }

  return (
    <div style={{ background:bg, borderRadius:12, border:`1px solid ${borderColor}`, padding:'14px 16px', marginBottom:8, opacity: done ? .55 : 1 }}>
      <div style={{ display:'flex', gap:10, alignItems:'flex-start' }}>
        <div onClick={e => { if (!done) bloomBurst(e.currentTarget); syncToggle(c.id, c.text, c.cat) }}
          style={{ width:20, height:20, borderRadius:'50%', flexShrink:0, marginTop:2, cursor:'pointer', border: done ? 'none' : `2px solid ${accent}`, background: done ? accent : 'transparent', display:'flex', alignItems:'center', justifyContent:'center' }}>
          {done && <span style={{ color:'white', fontSize:11, fontWeight:700 }}>✓</span>}
        </div>

        <div style={{ flex:1, cursor:'pointer' }} onClick={() => syncToggle(c.id, c.text, c.cat)}>
          <div style={{ display:'flex', alignItems:'center', gap:7, marginBottom:4 }}>
            {shownIconFor(c.text, c.icon, cat.icon, photoOfDay(c, c.date, lifelogSnapshot().dayNotes)) && <Icon value={shownIconFor(c.text, c.icon, cat.icon, photoOfDay(c, c.date, lifelogSnapshot().dayNotes))} size={16} />}
            <span style={{ fontSize:14, fontWeight:600, color: done ? 'var(--muted)' : 'var(--text)', textDecoration: done ? 'line-through' : 'none', lineHeight:1.4 }}>
              {c.text}
            </span>
          </div>
          {c.person && <div style={{ fontSize:11, color:'var(--muted)', marginBottom:4 }}>With: {c.person}</div>}
          <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>
            {c.date && (
              <span style={{ fontSize:11, color: past ? '#B44A6A' : today ? '#2A7A90' : 'var(--muted)', fontWeight: (today||past) ? 600 : 400 }}>
                {formatDate(c.date)}{c.time ? ` @ ${fmt12(c.time)}${end ? '–'+fmt12(end) : ''}` : ''}
              </span>
            )}
            {c.durationMins && !end && <span style={{ fontSize:11, color:'var(--muted)' }}>~{c.durationMins < 60 ? c.durationMins+'min' : (c.durationMins/60 % 1 === 0 ? c.durationMins/60+'h' : (c.durationMins/60).toFixed(1)+'h')}</span>}
            {c.prepMin && <span style={{ fontSize:11, color:'var(--muted)' }}>Leave {c.prepMin} min early</span>}
            {catList.map((ct, i) => (
              <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:3, fontSize:10, padding:'2px 8px', borderRadius:10, background:ct.bg, color:ct.color, fontWeight:500 }}>{ct.icon && <Icon value={ct.icon} size={11} />}{ct.label}</span>
            ))}
            {past  && !done && <span style={{ fontSize:10, padding:'2px 8px', borderRadius:10, background:'#FBF0F4', color:'#B44A6A', fontWeight:600 }}>PAST DUE</span>}
            {today && !done && <span style={{ fontSize:10, padding:'2px 8px', borderRadius:10, background:'#D4EEF4', color:'#2A7A90', fontWeight:600 }}>TODAY</span>}
            {unscheduled && !done && <span style={{ fontSize:10, padding:'2px 8px', borderRadius:10, background:'#F3F4F6', color:'#6B7280' }}>Unscheduled</span>}
            {needsTime && !done && <span style={{ fontSize:10, padding:'2px 8px', borderRadius:10, background:'#FAF3EC', color:'#8A6030', fontWeight:500 }}><InlineIcon id="alarm" /> No time set</span>}
          </div>
        </div>

        <div style={{ display:'flex', gap:6, flexShrink:0, alignItems:'flex-start' }}>
          {(past || needsTime || unscheduled) && !done && (
            <button type="button" className="saved-chip" onClick={() => setShowScheduler(true)}>
              <InlineIcon id="calendar" /> {past ? 'Reschedule' : 'Schedule'}
            </button>
          )}
          <button onClick={e => { e.stopPropagation(); onEdit(c) }} title="Edit"
            style={{ background:'none', border:'none', cursor:'pointer', color:'#9CA3AF', fontSize:14, padding:'0 2px' }}>✎</button>
          <button onClick={() => onDelete(c.id)}
            style={{ background:'none', border:'none', cursor:'pointer', color:'#D1D5DB', fontSize:16, padding:'0 2px' }}>✕</button>
        </div>
      </div>

      {/* Description + sub-checkboxes */}
      {(c.description || subs.length > 0) && (
        <div style={{ marginTop:10, paddingLeft:30 }}>
          {c.description && (
            <div style={{ fontSize:12, color:'var(--muted)', lineHeight:1.5, whiteSpace:'pre-wrap', marginBottom: subs.length ? 8 : 0 }}>{c.description}</div>
          )}
          {subs.length > 0 && (
            <div>
              <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:.5, marginBottom:5 }}>{subsDone}/{subs.length} done</div>
              {subs.map(s => (
                <div key={s.id} onClick={() => toggleSub(s.id)}
                  style={{ display:'flex', alignItems:'center', gap:8, marginBottom:5, cursor:'pointer' }}>
                  <div style={{ width:16, height:16, borderRadius:5, flexShrink:0, border: s.done ? 'none' : '2px solid var(--teal)', background: s.done ? 'var(--teal)' : 'transparent', display:'flex', alignItems:'center', justifyContent:'center' }}>
                    {s.done && <span style={{ color:'white', fontSize:10, fontWeight:700 }}>✓</span>}
                  </div>
                  <span style={{ fontSize:13, color: s.done ? 'var(--muted)' : 'var(--text)', textDecoration: s.done ? 'line-through' : 'none' }}>{s.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showScheduler && (
        <TaskSchedule title={c.text} moving={past} initialDate={c.date} initialTime={c.time}
          durationMins={c.durationMins} onSave={handlePickSlot} onClose={() => setShowScheduler(false)} />
      )}
    </div>
  )
}

// ── Main ───────────────────────────────────────────────────────
export default function Commitments({ commitments, addCommitment, updateCommitment, deleteCommitment, todos, weekState, syncToggle, categories, addRecurringTask, taskTemplates = [], labelModel = null }) {
  const [filter, setFilter] = useState('toschedule')
  const [confirmClear, setConfirmClear] = useState(false)
  const [editing, setEditing] = useState(null)
  const [adding, setAdding] = useState(false)

  const handleSaveEdit = (commitment, reminderMins) => {
    const { id, ...changes } = commitment
    updateCommitment(id, changes, { backfillPast: true })
    setItemReminders(id, reminderMins)
    setEditing(null)
  }
  const handleAddNew = (commitment, reminderMins) => {
    addCommitment(commitment)
    setItemReminders(commitment.id, reminderMins)
    setAdding(false)
  }

  const isDone = c => !!(todos[c.id] || weekState[c.id] || c.done)
  const doneCount = (commitments || []).filter(isDone).length

  // A commitment is "fully scheduled" once it has both a date and a start
  // time and isn't past. Those live on the Calendar + Week now, so they leave
  // the default "To schedule" view (that's the depopulate-on-schedule behavior).
  const isFullyScheduled = c => !isDone(c) && c.date && c.time && !isPast(c.date)
  const isPastDue     = c => !isDone(c) && isPast(c.date)
  const isUnscheduled = c => !isDone(c) && !c.date
  const needsTime     = c => !isDone(c) && c.date && !c.time && !isPast(c.date)
  // Still needs your attention to land on the calendar.
  const needsAction   = c => isUnscheduled(c) || needsTime(c)

  const handleClearCompleted = () => {
    (commitments || []).filter(isDone).forEach(c => deleteCommitment(c.id))
    setConfirmClear(false)
  }

  const sorted = [...(commitments || [])].sort((a, b) => {
    const aDone = isDone(a), bDone = isDone(b)
    if (aDone !== bDone) return aDone ? 1 : -1
    if (!a.date && !b.date) return 0
    if (!a.date) return 1; if (!b.date) return -1
    const dateCmp = a.date.localeCompare(b.date)
    if (dateCmp !== 0) return dateCmp
    return (a.time || '99:99').localeCompare(b.time || '99:99')
  })

  const visible = sorted.filter(c => {
    if (filter === 'toschedule') return needsAction(c)
    if (filter === 'pastdue')    return isPastDue(c)
    if (filter === 'unscheduled')return isUnscheduled(c)
    if (filter === 'scheduled')  return isFullyScheduled(c)
    if (filter === 'done')       return isDone(c)
    return true // 'all'
  })

  const pastCount      = (commitments||[]).filter(isPastDue).length
  const unscheduled    = (commitments||[]).filter(isUnscheduled).length
  const toScheduleCount= (commitments||[]).filter(needsAction).length
  const scheduledCount = (commitments||[]).filter(isFullyScheduled).length

  const handleSchedule = (id, changes) => {
    updateCommitment(id, changes, { backfillPast: true })
  }

  // Filter tabs: label, id, count, and an accent color when active.
  const TABS = [
    { id:'toschedule',  label:'To schedule', count:toScheduleCount, active:'linear-gradient(135deg, #7BBFD4, #C8BFDF)', activeText:'#1A3A4E' },
    { id:'pastdue',     label:'Past due',    count:pastCount,        active:'#FEE2E2', activeText:'#DC2626' },
    { id:'unscheduled', label:'Unscheduled', count:unscheduled,      active:'#E4F5F8', activeText:'#2A7A90' },
    { id:'scheduled',   label:'Scheduled',   count:scheduledCount,   active:'#DDF0E4', activeText:'#2F6B4F' },
    { id:'done',        label:'Done',        count:doneCount,        active:'#EFE6F4', activeText:'#6B2A8A' },
    { id:'all',         label:'All',         count:null,             active:'#EEF1F4', activeText:'var(--text)' },
  ]

  const emptyMessage = {
    toschedule:  'Nothing waiting to be scheduled — everything with a date & time is on your Calendar and Week.',
    pastdue:     'No past-due commitments. Nicely kept up.',
    unscheduled: 'No unscheduled commitments — every item has a date.',
    scheduled:   'Nothing fully scheduled yet. Give an item a date and time and it\'ll show here, on your Calendar, and in your Week.',
    done:        'Nothing marked done yet.',
    all:         'No commitments. Use the button above to add one.',
  }

  return (
    <div>
      <div className="page-title">Commitments</div>
      <div className="page-sub">Things you said yes to. Give one a date + time (a start and end) and it moves onto your Calendar and Week.</div>

      <button onClick={() => setAdding(true)}
        style={{ width:'100%', background:'linear-gradient(135deg, #7BBFD4, #C8BFDF)', border:'none', borderRadius:14, padding:'14px 18px', cursor:'pointer', display:'flex', alignItems:'center', gap:10, marginBottom:16 }}>
        <span style={{ fontSize:20, color:'#1A3A4E' }}>+</span>
        <span style={{ fontFamily:'DM Sans, sans-serif', fontSize:13, color:'#1A3A4E', fontWeight:600 }}>Add a commitment</span>
      </button>
      {adding && (
        <AddItemModal categories={categories} templates={taskTemplates} labelModel={labelModel} onSave={handleAddNew} onClose={() => setAdding(false)} title="Add a commitment" />
      )}

      {(commitments||[]).length > 0 && (
        <>
          <div style={{ display:'flex', gap:8, marginBottom:12, flexWrap:'wrap', alignItems:'center' }}>
            {TABS.map(t => {
              const on = filter === t.id
              return (
                <button key={t.id} onClick={() => setFilter(t.id)}
                  style={{ fontSize:11, padding:'5px 13px', borderRadius:20, border:'none', cursor:'pointer', fontFamily:'DM Sans, sans-serif', fontWeight:600,
                    background: on ? t.active : '#F1F1F4', color: on ? t.activeText : 'var(--muted)',
                    display:'inline-flex', alignItems:'center', gap:6 }}>
                  {t.label}
                  {t.count != null && t.count > 0 && (
                    <span style={{ fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:10, background: on ? 'rgba(0,0,0,.12)' : '#E2E2E6', color:'inherit' }}>{t.count}</span>
                  )}
                </button>
              )
            })}
          </div>

          {doneCount > 0 && (
            <div style={{ marginBottom:14 }}>
              {confirmClear ? (
                <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}>
                  <span style={{ fontSize:11, color:'#991B1B' }}>Delete {doneCount} completed?</span>
                  <button onClick={handleClearCompleted} style={{ fontSize:11, padding:'5px 10px', borderRadius:20, border:'none', background:'#EF4444', color:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>Yes, clear</button>
                  <button onClick={() => setConfirmClear(false)} style={{ fontSize:11, padding:'5px 10px', borderRadius:20, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>Cancel</button>
                </span>
              ) : (
                <button onClick={() => setConfirmClear(true)} style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border:'1px solid #FECACA', background:'#FFF5F5', color:'#991B1B', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
                  <InlineIcon id="bin" /> Clear completed ({doneCount})
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* A gentle explainer when viewing the Scheduled bucket. */}
      {filter === 'scheduled' && visible.length > 0 && (
        <div style={{ fontSize:11.5, color:'#2F6B4F', background:'#EDF7F0', border:'1px solid #CDE8D6', borderRadius:10, padding:'8px 12px', marginBottom:10 }}>
          ✓ These are booked — find them on your Calendar and in the matching day of your Week.
        </div>
      )}

      {visible.length === 0 ? (
        <div style={{ background:'white', borderRadius:12, border:'1px solid var(--border)', padding:24, textAlign:'center' }}>
          <div style={{ marginBottom:8, color:'var(--muted)' }}><InlineIcon id="handshake" size={28} /></div>
          <div style={{ fontSize:13, color:'var(--muted)' }}>{emptyMessage[filter]}</div>
        </div>
      ) : visible.map(c => (
        <CommitCard
          key={c.id} c={c} todos={todos} weekState={weekState}
          syncToggle={syncToggle} onDelete={deleteCommitment}
          onSchedule={handleSchedule} onEdit={setEditing}
          categories={categories}
        />
      ))}

      {editing && (
        <AddItemModal
          existing={editing}
          categories={categories}
          onSave={handleSaveEdit}
          onSaveRecurring={addRecurringTask}
          onDelete={c => deleteCommitment(c.id)}
          onDuplicate={c => addCommitment({ ...c, id:'c-'+Date.now(), text:(c.text||'')+' (copy)', done:false, createdAt:new Date().toISOString() })}
          onMoveToThoughts={c => { addThought(c.text || ''); deleteCommitment(c.id) }}
          onClose={() => setEditing(null)}
          title="Edit commitment" />
      )}
    </div>
  )
}
