// src/components/SavedTasks.jsx
// ─────────────────────────────────────────────────────────────
// Your saved tasks, one tap from the day. The 📋 button in the corner opens
// the list: every premade task (the ones you saved from the add sheet), and
// anything on today that has no time yet. Tap one and choose:
//
//   Start now        it goes onto the day at this minute
//   Different time   pick the time, and it goes there
//   Cancel           nothing happens
//
// A premade task is copied onto the day each time (the saved one stays for
// next time); an unscheduled task is simply given its time.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Icon } from './IconPicker.jsx'

const pad = (n) => String(n).padStart(2, '0')
const nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const nice = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}` }
const durText = (m) => (!m ? '' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`)

export default function SavedTasks({ templates = [], unscheduled = [], onPlaceTemplate, onSchedule, onClose }) {
  const [pick, setPick] = useState(null)        // { kind: 'tpl'|'task', item }
  const [other, setOther] = useState(false)     // choosing a different time
  const [time, setTime] = useState(nowHHMM())
  const place = (hhmm) => { if (!pick) return; if (pick.kind === 'tpl') onPlaceTemplate(pick.item, hhmm); else onSchedule(pick.item, hhmm); onClose() }
  const name = pick ? (pick.item.text || pick.item.title || 'Task') : ''
  const Row = ({ kind, item }) => (
    <button type="button" className="saved-row" data-testid="saved-row" onClick={() => { setPick({ kind, item }); setOther(false); setTime(nowHHMM()) }}>
      <span className="saved-ico" style={{ background: item.color || '#C9D3DE' }}>{item.icon ? <Icon value={item.icon} size={16} color="#fff" /> : (item.text || item.title || '?').slice(0, 1).toUpperCase()}</span>
      <span className="saved-name">{item.text || item.title}</span>
      {(item.durationMins || item._dur) ? <span className="saved-dur">{durText(item.durationMins || item._dur)}</span> : null}
    </button>
  )
  return (
    <div className="mind-scrim" onClick={onClose} data-testid="saved-tasks">
      <div className="mind-sheet song-sheet" role="dialog" aria-label="Saved tasks" onClick={e => e.stopPropagation()}>
        {!pick ? (<>
          <div className="mind-ask">Saved tasks</div>
          <div className="mind-sub">Tap one to put it on your day.</div>
          <div className="song-rows">
            {templates.length === 0 && unscheduled.length === 0 && <div className="mind-sub">Nothing saved yet. In the add sheet, “Save as a task for later” keeps one here.</div>}
            {templates.map(t => <Row key={t.id} kind="tpl" item={t} />)}
            {unscheduled.length > 0 && <div className="app-sep">On today, no time yet</div>}
            {unscheduled.map(t => <Row key={t.id} kind="task" item={t} />)}
          </div>
          <div className="mind-links"><button type="button" className="rail-log" onClick={onClose}>Close</button></div>
        </>) : (<>
          <div className="mind-ask">{name}</div>
          <div className="mind-sub">{pick.item.durationMins || pick.item._dur ? `${durText(pick.item.durationMins || pick.item._dur)}. ` : ''}When does it start?</div>
          {other && (
            <input type="time" className="rail-emo-input" data-testid="saved-time" value={time} onChange={e => setTime(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', margin: '10px 0 2px', fontSize: 16 }} />
          )}
          <div className="saved-actions">
            {!other
              ? <button type="button" className="rail-log" data-testid="saved-now" onClick={() => place(nowHHMM())}>Start now</button>
              : <button type="button" className="rail-log" data-testid="saved-at" disabled={!time} onClick={() => place(time)}>Put it at {time ? nice(time) : '…'}</button>}
            {!other && <button type="button" className="saved-alt" data-testid="saved-other" onClick={() => setOther(true)}>Different time</button>}
            <button type="button" className="saved-alt" data-testid="saved-cancel" onClick={() => (other ? setOther(false) : setPick(null))}>{other ? 'Back' : 'Cancel'}</button>
          </div>
        </>)}
      </div>
    </div>
  )
}
