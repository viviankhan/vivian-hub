// src/components/InboxTasksPanel.jsx
// Where unscheduled tasks live: a dropdown on the Thoughts page. Open it to see
// every task with no date; tap one to give it a day, put it on today in one
// tap, or tick it off. Hold a task to show a × on every task; × deletes it
// without opening it (Undo brings it back).
import { useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { InboxTaskEditor } from './AddItemModal.jsx'
import { InboxTaskRow, InboxEmpty } from './InboxTasksSheet.jsx'
import { PickerRemoveBar, usePickerRemoveMode } from './PickerRemove.jsx'
import { useInboxTasks, inboxActions } from '../lib/inboxTasks.js'
import { bloomBurst } from '../lib/bloom.js'

const OPEN_KEY = 'bloom_inbox_tasks_open'
const readOpen = () => { try { return localStorage.getItem(OPEN_KEY) === '1' } catch { return false } }
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }

const smallBtn = { fontSize:11, padding:'6px 10px', borderRadius:16, border:'1px solid var(--border)', background:'white', color:'var(--text)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, flexShrink:0 }

export default function InboxTasksPanel({ categories = [], routines = [], labelModel = null, addRecurringTask = null, glass = false }) {
  const tasks = useInboxTasks()
  const [open, setOpenState] = useState(readOpen)
  const [editing, setEditing] = useState(null)
  // A task taken off today already has its own ✕ (clear it from here).
  const removing = usePickerRemoveMode(open ? tasks.filter(t => !t.takenOff).length : 0)
  const setOpen = (v) => { setOpenState(v); try { localStorage.setItem(OPEN_KEY, v ? '1' : '0') } catch {} }

  return <>
    <div data-testid="inbox-tasks-panel" className={glass ? 'th-glass' : ''} style={{ ...(glass ? {} : { background:'white', border:'1px solid var(--border)' }), borderRadius:22, marginBottom:14, overflow:'hidden' }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        style={{ width:'100%', display:'flex', alignItems:'center', gap:9, padding:'12px 14px', border:'none', background:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', textAlign:'left' }}>
        <InlineIcon id="inbox" size={15} />
        <span style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>Inbox tasks</span>
        <span style={{ fontSize:11, fontWeight:700, padding:'2px 8px', borderRadius:10, background:'color-mix(in srgb, var(--teal) 16%, var(--cream))', color:'var(--forest)' }}>{tasks.length}</span>
        <span style={{ flex:1, minWidth:0, fontSize:11.5, color:'var(--muted)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>tasks with no date</span>
        <span aria-hidden="true" style={{ color:'var(--muted)', fontSize:12, transform: open ? 'rotate(180deg)' : 'none', transition:'transform .15s' }}>▾</span>
      </button>
      {open && (
        <div style={{ padding:'0 14px 10px' }}>
          <PickerRemoveBar mode={removing} />
          {tasks.length === 0 ? <InboxEmpty /> : tasks.map(t => (
            <InboxTaskRow key={t.id} t={t} categories={categories} onOpen={setEditing} openVerb="Open" mode={removing} quiet
              onRemove={t.takenOff ? null : () => inboxActions().removeFromPicker(t.id)}
              actions={t.takenOff ? <>
                <button type="button" style={smallBtn} data-testid="off-put-back" title="Put it back on today"
                  onClick={() => inboxActions().putBack?.(t)}>Put back</button>
                <button type="button" style={smallBtn} title="Mark done" aria-label={`Mark ${t.text || 'task'} done`}
                  onClick={e => { bloomBurst(e.currentTarget); inboxActions().done?.(t) }}>✓</button>
                <button type="button" style={smallBtn} data-testid="off-dismiss" title="Clear it from Inbox tasks" aria-label={`Clear ${t.text || 'task'} from Inbox tasks`}
                  onClick={() => inboxActions().remove?.(t.id)}>✕</button>
              </> : <>
                <button type="button" style={smallBtn} title="Put it on today"
                  onClick={() => inboxActions().schedule?.(t.id, { date: todayStr() })}>Today</button>
                <button type="button" style={smallBtn} title="Mark done" aria-label={`Mark ${t.text || 'task'} done`}
                  onClick={e => { bloomBurst(e.currentTarget); inboxActions().done?.(t) }}>✓</button>
              </>} />
          ))}
        </div>
      )}
    </div>
    {/* Not inside the card: its frosted glass would hold the sheet to the card's own edges and cut off the top. */}
    {editing && (
      <InboxTaskEditor task={editing} categories={categories} routines={routines} labelModel={labelModel}
        onSaveRecurring={editing.takenOff ? null : addRecurringTask}
        onClose={() => setEditing(null)} />
    )}
  </>
}
