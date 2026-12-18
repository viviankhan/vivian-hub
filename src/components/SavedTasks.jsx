// src/components/SavedTasks.jsx
// ─────────────────────────────────────────────────────────────
// Your saved tasks, one tap from the day. The saved-tasks button in the corner opens
// the list: every saved (premade) task, and anything on today that has no time
// yet. Tap one and choose:
//
//   Start now        it goes onto the day at this minute
//   Schedule         pick the day and time in the shared scheduler
//   Cancel           nothing happens
//
// A saved task is copied onto the day each time (the saved one stays for next
// time); an unscheduled task is simply given its time.
//
// The Inbox (tasks with no day yet) has a folder of its own here. Tap one to
// give it a time today and it leaves the Inbox; ✓ marks it done as it is.
//
// A task on the day joins this list from its edit sheet: ⋯ → Save to Saved
// tasks. Or make one here: "+ New saved task" opens the same editor as the
// Task Menu page (name, length, labels, look, notes, steps; no day or time).
// Made while a folder is open, it goes in that folder. Here a saved task can
// also be put in a folder or removed. Once there are
// folders, a row of them sits above the list to show one at a time; once the
// list is long, a search box sits above that and looks in every folder, and
// in the After work group and today's tasks with no time; each of those shows
// a small tag saying where it is. Tap a saved task and "Edit saved task"
// opens the editor to fix its name, length or anything else.
//
// Hold any row for half a second (or tap its ⋯) and every row that can go
// shows a ×: a saved preset or an Inbox task. Today and After work rows
// only schedule from this picker. Done, a tap on a
// row, or Escape puts the list back. Each row is the task's own color, else
// its label's (lib/savedTasks.js savedTaskLook).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { iconColorOn } from '../lib/glyphs.jsx'
import { Icon, InlineIcon } from './IconPicker.jsx'
import TaskSchedule from './TaskSchedule.jsx'
import useVisibleViewport from './useVisibleViewport.js'
import { TemplateEditor } from './TaskMenu.jsx'
import { PickerRemoveBar, PickerRemoveButton, usePickerRemove, usePickerRemoveMode } from './PickerRemove.jsx'
import { inboxActions } from '../lib/inboxTasks.js'
import { savedFolders, savedGroups, inboxShown, alsoMatching, SEARCH_AT, savedTaskLook, taskName } from '../lib/savedTasks.js'

const durText = (m) => (!m ? '' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`)

// The two folders that aren't named by you: the Inbox, and saved tasks only.
const INBOX = '\u0000inbox', SAVED = '\u0000saved'

function SavedBadge({ item, categories }) {
  const look = savedTaskLook(item, categories)
  const fg = iconColorOn(look.color)
  return <span className="saved-ico" style={{ background: look.color, color: fg }}>{look.icon ? <Icon value={look.icon} size={16} color={fg} /> : (taskName(item) || '?').slice(0, 1).toUpperCase()}</span>
}

function SavedRow({ kind, item, componentPick = false, where = '', onPick, onDelete, categories, mode }) {
  const title = item.text || item.title || 'Task'
  // Only presets and guarded Inbox rows can be removed from this picker.
  const remove = kind === 'tpl' && onDelete ? () => onDelete(item.id)
    : kind === 'inbox' ? () => inboxActions().removeFromPicker(item.id)
    : null
  const control = usePickerRemove(!!remove, mode)
  return <div className="picker-saved-wrap">
    <button type="button" {...control.buttonProps} className={'saved-row ' + (control.buttonProps.className || '') + (componentPick ? ' component-pulse' : '')}
      data-testid="saved-row" data-kind={kind} onClick={e => { if (control.allow(e)) onPick(kind, item) }}>
      <SavedBadge item={item} categories={categories} />
      <span className="saved-name">{item.text || item.title}</span>
      {where ? <span className="saved-where" data-testid="saved-where">{where}</span> : null}
      {(item.durationMins || item._dur) ? <span className="saved-dur">{durText(item.durationMins || item._dur)}</span> : null}
    </button>
    {remove && <PickerRemoveButton control={control} label={title} onRemove={remove} verb={item.takenOff ? 'Clear' : 'Remove'} />}
  </div>
}

export default function SavedTasks({ onChooseComponent = null, templates = [], unscheduled = [], afterWork = [], inbox = [], onPlaceTemplate, onSchedule, onScheduleInbox = null, onOpenExisting = null, onInboxDone = null, onUpdate = null, onDelete = null, onAdd = null, categories = [], initialDate, onClose }) {
  const [pick, setPick] = useState(null)        // { kind: 'tpl'|'task'|'inbox', item }
  const viewport = useVisibleViewport()
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('')      // '' = every folder
  const [filing, setFiling] = useState(false)   // choosing a folder for `pick`
  const [newFolder, setNewFolder] = useState('')
  const [making, setMaking] = useState(false)   // the editor for a new saved task is open
  const [editing, setEditing] = useState(null)  // the saved task open in the editor
  // Hold any row and every row that can go shows a × (PickerRemove.jsx).
  const removing = usePickerRemoveMode((onDelete ? templates.length : 0) + inbox.length)
  const folders = savedFolders(templates)
  const hasInbox = inbox.length > 0
  // A folder emptied since is gone (and so is the Inbox once it's empty).
  const shown = (folders.includes(folder) || (hasInbox && (folder === INBOX || folder === SAVED))) ? folder : ''
  const onlyInbox = !query && shown === INBOX
  const groups = onlyInbox ? [] : savedGroups(templates, { query, folder: shown === SAVED ? '' : shown })
  const inboxRows = (!shown || shown === INBOX || query) ? inboxShown(inbox, query) : []
  const showSearch = templates.length + inbox.length + afterWork.length + unscheduled.length >= SEARCH_AT || !!query
  const showLoose = !query && !shown && unscheduled.length > 0
  // Taken off today while you were still at work (Today.jsx, After work).
  const showAfterWork = !query && !shown && afterWork.length > 0
  // A search also finds those two, each tagged with where it is.
  const foundAfterWork = alsoMatching(afterWork, query)
  const foundLoose = alsoMatching(unscheduled, query)
  const nothingFound = !!query && groups.length === 0 && inboxRows.length === 0 && foundAfterWork.length === 0 && foundLoose.length === 0
  const place = async (changes) => {
    if (!pick) return
    if (pick.kind === 'tpl') onPlaceTemplate(pick.item, changes)
    else if (pick.kind === 'inbox') {
      if (!await onScheduleInbox?.(pick.item, changes)) return false
    } else onSchedule(pick.item, changes)
    onClose()
    return true
  }
  const finish = () => { if (pick?.kind === 'inbox' && onInboxDone) { onInboxDone(pick.item); setPick(null) } }
  const name = pick ? (pick.item.text || pick.item.title || 'Task') : ''
  const fileIn = async (f) => {
    const typed = (f || '').trim()
    const clean = folders.find(x => x.toLowerCase() === typed.toLowerCase()) || typed   // "lab" joins "Lab"
    if (onUpdate && await onUpdate(pick.item.id, { folder: clean || null }) === false) return
    setPick({ ...pick, item: { ...pick.item, folder: clean || null } })
    setFiling(false); setNewFolder('')
  }
  const remove = async () => {
    if (!onDelete || (!pick.item.automaticSavedRepeat && !window.confirm(`Remove “${name}” from your saved tasks? Anything already on your days stays.`))) return
    if (await onDelete(pick.item.id) !== false) setPick(null)
  }
  const pickRow = (kind, item) => {
    if (onChooseComponent) { if (kind === 'tpl') onChooseComponent(item); return }
    if (kind !== 'tpl' && !item.takenOff && onOpenExisting?.(item)) { onClose(); return }
    setPick({ kind, item }); setFiling(false)
  }
  // Folder headings show when the list mixes folders: everything, or a search.
  const headed = !shown || !!query
  // A new saved task made while one of your folders is open goes in it.
  const openFolder = folders.includes(shown) ? shown : null
  // The editor takes the sheet's place while it is open; closing it (✕ or
  // saving) comes back to the list, with the new task in it.
  if (making) return (
    <TemplateEditor categories={categories} heading="New saved task" addLabel="Add to Saved tasks"
      onSave={async tpl => { const saved = await onAdd({ ...tpl, folder: openFolder }); if (saved === false) return false; if (onChooseComponent) setQuery(''); return saved }} onClose={() => setMaking(false)} />
  )
  // Editing a saved task: saving changes it and goes back to that task.
  if (editing) return (
    <TemplateEditor existing={editing} categories={categories}
      onSave={async tpl => { const next = { ...tpl, folder: editing.folder ?? null }; if (await onUpdate(editing.id, next) === false) return false; setPick({ kind: 'tpl', item: { ...editing, ...next } }); return true }}
      onClose={() => setEditing(null)} />
  )
  if (pick && !filing) return (
    <TaskSchedule title={name} initialDate={initialDate} durationMins={pick.item.durationMins || pick.item._dur}
      onSave={place} onClose={() => setPick(null)} actions={
        <div className="mind-links">
          {pick.kind === 'inbox' && onInboxDone && <button type="button" className="mind-link" data-testid="saved-inbox-done" onClick={finish}>✓ Already done</button>}
          {pick.kind === 'tpl' && onUpdate && <button type="button" className="mind-link" data-testid="saved-edit" onClick={() => setEditing(pick.item)}>Edit saved task</button>}
          {pick.kind === 'tpl' && onUpdate && <button type="button" className="mind-link" data-testid="saved-file" onClick={() => setFiling(true)}><InlineIcon id="folder" /> {pick.item.folder ? `In ${pick.item.folder}` : 'Put in a folder'}</button>}
          {pick.kind === 'tpl' && onDelete && <button type="button" className="mind-link" data-testid="saved-remove" onClick={remove}>Remove from saved tasks</button>}
        </div>
      } />
  )
  return (
    <div className="mind-scrim" style={viewport} onClick={onClose} data-testid="saved-tasks">
      <div className="mind-sheet song-sheet saved-sheet" role="dialog" aria-label="Saved tasks" onClick={e => e.stopPropagation()}>
        {!pick ? (<>
          <div className="saved-heading"><div className="mind-title">Saved tasks</div><button type="button" className="mind-link" onClick={onClose}>Close</button></div>
          {onChooseComponent && <p className="mind-sub">Choose a saved task to add as a component.</p>}
          {showSearch && (
            <input type="search" className="saved-search" data-testid="saved-search" placeholder="Search saved tasks"
              value={query} onChange={e => setQuery(e.target.value)} aria-label="Search saved tasks" />
          )}
          {(folders.length > 0 || hasInbox) && !query && (
            <div className="saved-folders" role="tablist" aria-label="Folders">
              <button type="button" role="tab" aria-selected={!shown} className={'saved-chip' + (!shown ? ' on' : '')} onClick={() => setFolder('')}>All</button>
              {hasInbox && <button type="button" role="tab" aria-selected={shown === INBOX} data-testid="saved-inbox-chip" className={'saved-chip' + (shown === INBOX ? ' on' : '')} onClick={() => setFolder(INBOX)}><InlineIcon id="inbox" /> Inbox {inbox.length}</button>}
              {hasInbox && templates.length > 0 && <button type="button" role="tab" aria-selected={shown === SAVED} data-testid="saved-only-chip" className={'saved-chip' + (shown === SAVED ? ' on' : '')} onClick={() => setFolder(SAVED)}><InlineIcon id="clipboard" /> Saved</button>}
              {folders.map(f => (
                <button key={f} type="button" role="tab" aria-selected={shown === f} data-testid="saved-folder" className={'saved-chip' + (shown === f ? ' on' : '')} onClick={() => setFolder(f)}><InlineIcon id="folder" /> {f}</button>
              ))}
            </div>
          )}
          <PickerRemoveBar mode={removing} />
          <div className="song-rows saved-rows">
            {showAfterWork && (
              <div className="saved-group" data-testid="saved-after-work">
                <div className="app-sep"><InlineIcon id="moon" /> After work · back on your day when you get home, as many as fit before bed</div>
                {afterWork.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} />)}
              </div>
            )}
            {templates.length === 0 && unscheduled.length === 0 && afterWork.length === 0 && !hasInbox && <div className="mind-sub">Nothing saved yet. Make one with “+ New saved task” below, or open a task on your day, tap ⋯, then “Save to Saved tasks”.</div>}
            {nothingFound && <div className="mind-sub">No saved task matches “{query.trim()}”.</div>}
            {groups.map(g => (
              <div key={g.folder || '-'} className="saved-group">
                {headed && g.folder && folders.length > 0 && <div className="app-sep"><InlineIcon id="folder" /> {g.folder}</div>}
                {g.items.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="tpl" item={t} componentPick={!!onChooseComponent} />)}
              </div>
            ))}
            {inboxRows.length > 0 && (
              <div className="saved-group" data-testid="saved-inbox">
                {!onlyInbox && <div className="app-sep"><InlineIcon id="inbox" /> Inbox · no day yet</div>}
                {onlyInbox && <div className="mind-sub" style={{ marginTop: 4 }}>No day yet. Give one a time and it leaves the Inbox.</div>}
                {inboxRows.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="inbox" item={t} />)}
              </div>
            )}
            {(foundAfterWork.length > 0 || foundLoose.length > 0) && (
              <div className="saved-group" data-testid="saved-found-day">
                {foundAfterWork.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} where="After work" />)}
                {foundLoose.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} where="Today, no time" />)}
              </div>
            )}
            {showLoose && <div className="app-sep">On today, no time yet</div>}
            {showLoose && unscheduled.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} />)}
          </div>
          <div className="mind-links saved-footer">
            {onAdd && <button type="button" className="saved-alt" data-testid="saved-new" onClick={() => setMaking(true)}>+ New saved task{openFolder ? ` in ${openFolder}` : ''}</button>}
          </div>
        </>) : (<>
          <div className="mind-ask">{name}</div>
          <div className="mind-sub">Which folder?</div>
          <div className="saved-actions">
            {folders.map(f => (
              <button key={f} type="button" className={'saved-alt' + ((pick.item.folder || '') === f ? ' on' : '')} onClick={() => fileIn(f)}><InlineIcon id="folder" /> {f}</button>
            ))}
            {pick.item.folder && <button type="button" className="saved-alt" onClick={() => fileIn('')}>No folder</button>}
            <div className="saved-new-folder">
              <input type="text" className="saved-search" data-testid="saved-new-folder" placeholder="New folder name" value={newFolder}
                onChange={e => setNewFolder(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newFolder.trim()) fileIn(newFolder) }} />
              <button type="button" className="rail-log" data-testid="saved-new-folder-add" disabled={!newFolder.trim()} onClick={() => fileIn(newFolder)}>Add</button>
            </div>
            <button type="button" className="saved-alt" onClick={() => setFiling(false)}>Back</button>
          </div>
        </>)}
      </div>
    </div>
  )
}
