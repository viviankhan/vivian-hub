// src/components/SavedTasks.jsx
// ─────────────────────────────────────────────────────────────
// Your saved tasks, one tap from the day. The 📋 button in the corner opens
// the list: every saved (premade) task, and anything on today that has no time
// yet. Tap one and choose:
//
//   Start now        it goes onto the day at this minute
//   Different time   pick the time, and it goes there (an Inbox task:
//                    Schedule…, pick the day and the time)
//   Cancel           nothing happens
//
// A saved task is copied onto the day each time (the saved one stays for next
// time); an unscheduled task is simply given its time.
//
// The Inbox (tasks with no day yet) has a folder of its own here, there even
// when it's empty. Tap one to give it a day and a time and it leaves the Inbox;
// "Mark done today" checks it off on today. A day asked for when it was made
// ("For Thu, Dec 10." in its notes) shows under its name and is where
// Schedule… starts.
//
// A task on the day joins this list from its edit sheet: More actions → Save
// a reusable copy. Here a saved task can be put in a folder or removed. Once
// there are folders, a row of them sits above the list to show one at a time;
// a search box, there from the first saved task, looks in every folder.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Icon } from './IconPicker.jsx'
import { savedFolders, savedGroups, inboxShown, SEARCH_AT } from '../lib/savedTasks.js'

const pad = (n) => String(n).padStart(2, '0')
const nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
const nice = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}` }
// The day an Inbox task was asked for, from "For Thu, Dec 10." at the start of
// its notes (lib/parseEvent.js intoInbox writes it): { label, date } or null.
// The year is the next one that date falls in, from a week ago on.
const MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
export function askedDay(item, today = new Date()) {
  const m = /^For ((?:[A-Z][a-z]{2}, )?([A-Z][a-z]{2}) (\d{1,2}))\./.exec(String(item?.description || ''))
  if (!m) return null
  const mon = MONTHS.indexOf(m[2].toLowerCase()), day = Number(m[3])
  if (mon < 0 || !day) return null
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7)
  let d = new Date(today.getFullYear(), mon, day)
  if (d < from) d = new Date(today.getFullYear() + 1, mon, day)
  return { label: m[1], date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
}
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const durText = (m) => (!m ? '' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`)

// The two folders that aren't named by you: the Inbox, and saved tasks only.
const INBOX = '\u0000inbox', SAVED = '\u0000saved'

export default function SavedTasks({ templates = [], unscheduled = [], inbox = [], onPlaceTemplate, onSchedule, onScheduleInbox = null, onInboxDone = null, onUpdate = null, onDelete = null, onClose }) {
  const [pick, setPick] = useState(null)        // { kind: 'tpl'|'task'|'inbox', item }
  const [other, setOther] = useState(false)     // choosing a different time
  const [time, setTime] = useState(nowHHMM())
  const [day, setDay] = useState(todayISO())     // Schedule…: the day, for an Inbox task
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('')      // '' = every folder
  const [filing, setFiling] = useState(false)   // choosing a folder for `pick`
  const [newFolder, setNewFolder] = useState('')
  const folders = savedFolders(templates)
  // The Inbox folder is there whenever the Inbox can be used, even empty.
  const hasInbox = inbox.length > 0 || !!onScheduleInbox
  // A folder emptied since is gone (and so is the Inbox once it's empty).
  const shown = (folders.includes(folder) || (hasInbox && (folder === INBOX || folder === SAVED))) ? folder : ''
  const onlyInbox = !query && shown === INBOX
  const groups = onlyInbox ? [] : savedGroups(templates, { query, folder: shown === SAVED ? '' : shown })
  const inboxRows = (!shown || shown === INBOX || query) ? inboxShown(inbox, query) : []
  const showSearch = templates.length + inbox.length >= SEARCH_AT || !!query
  const showLoose = !query && !shown && unscheduled.length > 0
  const place = (hhmm, date = todayISO()) => {
    if (!pick) return
    if (pick.kind === 'tpl') onPlaceTemplate(pick.item, hhmm)
    else if (pick.kind === 'inbox') onScheduleInbox?.(pick.item, hhmm, date || todayISO())
    else onSchedule(pick.item, hhmm)
    onClose()
  }
  // Marked done: the sheet closes, so what it says next (the celebration, or
  // the Undo toast) is the only thing on screen.
  const finish = () => { if (pick?.kind === 'inbox' && onInboxDone) { onInboxDone(pick.item); onClose() } }
  const name = pick ? (pick.item.text || pick.item.title || 'Task') : ''
  const fileIn = (f) => {
    const typed = (f || '').trim()
    const clean = folders.find(x => x.toLowerCase() === typed.toLowerCase()) || typed   // "lab" joins "Lab"
    if (onUpdate) onUpdate(pick.item.id, { folder: clean || null })
    setPick({ ...pick, item: { ...pick.item, folder: clean || null } })
    setFiling(false); setNewFolder('')
  }
  const remove = () => {
    if (!onDelete || !window.confirm(`Remove ‘${name}’ from Saved tasks? Copies on your schedule will stay.`)) return
    onDelete(pick.item.id); setPick(null)
  }
  const asked = pick?.kind === 'inbox' ? askedDay(pick.item) : null
  const Row = ({ kind, item }) => {
    const hint = kind === 'inbox' ? askedDay(item) : null
    return (
    <button type="button" className="saved-row" data-testid="saved-row" onClick={() => { setPick({ kind, item }); setOther(false); setFiling(false); setTime(nowHHMM()); setDay(hint && hint.date >= todayISO() ? hint.date : todayISO()) }}>
      <span className="saved-ico" style={{ background: item.color || '#C9D3DE' }}>{item.icon ? <Icon value={item.icon} size={16} color="#fff" /> : (item.text || item.title || '?').slice(0, 1).toUpperCase()}</span>
      <span className="saved-name">{item.text || item.title}{hint && <span className="saved-for" data-testid="saved-for">For {hint.label}</span>}</span>
      {(item.durationMins || item._dur) ? <span className="saved-dur">{durText(item.durationMins || item._dur)}</span> : null}
    </button>
    )
  }
  // Folder headings show when the list mixes folders: everything, or a search.
  const headed = !shown || !!query
  return (
    <div className="mind-scrim" onClick={onClose} data-testid="saved-tasks">
      <div className="mind-sheet song-sheet" role="dialog" aria-label="Saved tasks" onClick={e => e.stopPropagation()}>
        {!pick ? (<>
          <div className="mind-ask">Saved tasks</div>
          <div className="mind-sub">Tap one to put it on your day.</div>
          {showSearch && (
            <input type="search" className="saved-search" data-testid="saved-search" placeholder="Search saved tasks"
              value={query} onChange={e => setQuery(e.target.value)} aria-label="Search saved tasks" />
          )}
          {query && folders.length > 0 && <div className="mind-sub" data-testid="saved-searching-all">Searching all folders</div>}
          {(folders.length > 0 || hasInbox) && !query && (
            <div className="saved-folders" role="tablist" aria-label="Folders">
              <button type="button" role="tab" aria-selected={!shown} className={'saved-chip' + (!shown ? ' on' : '')} onClick={() => setFolder('')}>All</button>
              {hasInbox && <button type="button" role="tab" aria-selected={shown === INBOX} data-testid="saved-inbox-chip" className={'saved-chip' + (shown === INBOX ? ' on' : '')} onClick={() => setFolder(INBOX)}>📥 Inbox{inbox.length ? ` ${inbox.length}` : ''}</button>}
              {hasInbox && templates.length > 0 && <button type="button" role="tab" aria-selected={shown === SAVED} data-testid="saved-only-chip" className={'saved-chip' + (shown === SAVED ? ' on' : '')} onClick={() => setFolder(SAVED)}>📋 Saved</button>}
              {folders.map(f => (
                <button key={f} type="button" role="tab" aria-selected={shown === f} data-testid="saved-folder" className={'saved-chip' + (shown === f ? ' on' : '')} onClick={() => setFolder(f)}>📁 {f}</button>
              ))}
            </div>
          )}
          <div className="song-rows">
            {templates.length === 0 && unscheduled.length === 0 && !hasInbox && <div className="mind-sub">To save a task for later, open it on your day, tap More actions, then choose Save a reusable copy.</div>}
            {query && groups.length === 0 && inboxRows.length === 0 && <div className="mind-sub">No tasks match ‘{query.trim()}’.</div>}
            {onlyInbox && inbox.length === 0 && <div className="mind-sub" data-testid="saved-inbox-empty">Your Inbox is empty. Tasks without a date will appear here.</div>}
            {groups.map(g => (
              <div key={g.folder || '-'} className="saved-group">
                {headed && g.folder && folders.length > 0 && <div className="app-sep">📁 {g.folder}</div>}
                {g.items.map(t => <Row key={t.id} kind="tpl" item={t} />)}
              </div>
            ))}
            {inboxRows.length > 0 && (
              <div className="saved-group" data-testid="saved-inbox">
                {!onlyInbox && <div className="app-sep">📥 Inbox · no day yet</div>}
                {onlyInbox && <div className="mind-sub" style={{ marginTop: 4 }}>When you schedule a task, it leaves the Inbox.</div>}
                {inboxRows.map(t => <Row key={t.id} kind="inbox" item={t} />)}
              </div>
            )}
            {showLoose && <div className="app-sep">On today, no time yet</div>}
            {showLoose && unscheduled.map(t => <Row key={t.id} kind="task" item={t} />)}
          </div>
          <div className="mind-links"><button type="button" className="rail-log" onClick={onClose}>Close</button></div>
        </>) : filing ? (<>
          <div className="mind-ask">{name}</div>
          <div className="mind-sub">Choose a folder</div>
          <div className="saved-actions">
            {folders.map(f => (
              <button key={f} type="button" className={'saved-alt' + ((pick.item.folder || '') === f ? ' on' : '')} onClick={() => fileIn(f)}>📁 {f}</button>
            ))}
            {pick.item.folder && <button type="button" className="saved-alt" onClick={() => fileIn('')}>No folder</button>}
            <div className="saved-new-folder">
              <input type="text" className="saved-search" data-testid="saved-new-folder" placeholder="New folder name" value={newFolder}
                onChange={e => setNewFolder(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newFolder.trim()) fileIn(newFolder) }} />
              <button type="button" className="rail-log" data-testid="saved-new-folder-add" disabled={!newFolder.trim()} onClick={() => fileIn(newFolder)}>Create folder</button>
            </div>
            <button type="button" className="saved-alt" onClick={() => setFiling(false)}>Back</button>
          </div>
        </>) : (<>
          <div className="mind-ask">{name}</div>
          <div className="mind-sub">{pick.item.durationMins || pick.item._dur ? `${durText(pick.item.durationMins || pick.item._dur)}. ` : ''}{asked ? `For ${asked.label}. ` : ''}When does it start?</div>
          {other && pick.kind === 'inbox' && (
            <input type="date" className="rail-emo-input" data-testid="saved-date" aria-label="Day" value={day} onChange={e => setDay(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', margin: '10px 0 2px', fontSize: 16 }} />
          )}
          {other && (
            <input type="time" aria-label="Time" className="rail-emo-input" data-testid="saved-time" value={time} onChange={e => setTime(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', margin: '10px 0 2px', fontSize: 16 }} />
          )}
          <div className="saved-actions">
            {!other
              ? <button type="button" className="rail-log" data-testid="saved-now" onClick={() => place(nowHHMM())}>Start now</button>
              : <button type="button" className="rail-log" data-testid="saved-at" disabled={!time || (pick.kind === 'inbox' && !day)} onClick={() => place(time, day)}>{pick.kind === 'inbox' && day && day !== todayISO() ? `Put it on ${new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at ${time ? nice(time) : '…'}` : `Put it at ${time ? nice(time) : '…'}`}</button>}
            {!other && <button type="button" className="saved-alt" data-testid="saved-other" onClick={() => setOther(true)}>{pick.kind === 'inbox' ? 'Schedule…' : 'Different time'}</button>}
            {!other && pick.kind === 'inbox' && onInboxDone && <button type="button" className="saved-alt" data-testid="saved-inbox-done" onClick={finish}>Mark done today</button>}
            <button type="button" className="saved-alt" data-testid="saved-cancel" onClick={() => (other ? setOther(false) : setPick(null))}>{other ? 'Back' : 'Cancel'}</button>
          </div>
          {pick.kind === 'tpl' && !other && (onUpdate || onDelete) && (
            <div className="mind-links">
              {onUpdate && <button type="button" className="mind-link" data-testid="saved-file" onClick={() => setFiling(true)}>📁 {pick.item.folder ? 'Move to a folder' : 'Put in a folder'}</button>}
              {onDelete && <button type="button" className="mind-link" data-testid="saved-remove" onClick={remove}>Remove from saved tasks</button>}
            </div>
          )}
        </>)}
      </div>
    </div>
  )
}
