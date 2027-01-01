// src/components/SavedTasks.jsx
// ─────────────────────────────────────────────────────────────
// Your saved and Inbox tasks, from the + sheet on the day (AddItemModal.jsx).
// Tapping a saved task fills in the new task, so only its time is left; the
// saved one stays for next time. Tapping an Inbox task opens that task to give
// it a day. Anything on today that has no time yet is at the top of the list.
//
// The same sheet picks a saved task to be a component of a block.
//
// Two lists, one sheet (Vivian, 2026-12-25): Saved tasks, and Inbox tasks (no
// day yet), picked with two buttons at the top. The round search button on
// their left opens a search field in that same row, with the list still below
// it. A search looks through both lists and every folder, and shows where each
// match is. Closing the search puts the list back where it was. Opening or
// searching never changes a task.
//
// A task on the day joins Saved tasks from its edit sheet: ⋯ → Save to Saved
// tasks. Or make one here: "+ New saved task" uses the normal task editor.
// Made while a folder is open, it goes in that folder. Inbox tasks has the same
// button, "+ New inbox task": the same editor, with no day. Both stay at the top,
// above the list (Vivian, 2027-01-01).
//
// Hold any row for half a second (or tap its ⋯) and every row that can go
// shows a ×, and a saved task shows Edit. Today and After work rows only
// schedule from this picker. Done, a tap on a
// row, or Escape puts the list back. Each row is the task's own color, else
// its label's (lib/savedTasks.js savedTaskLook).
// ─────────────────────────────────────────────────────────────
import { useLayoutEffect, useRef, useState } from 'react'
import { iconColorOn } from '../lib/glyphs.jsx'
import { Icon, InlineIcon } from './IconPicker.jsx'
import useVisibleViewport from './useVisibleViewport.js'
import AddItemModal, { InboxTaskEditor } from './AddItemModal.jsx'
import { PickerRemoveBar, PickerRemoveButton, usePickerRemove, usePickerRemoveMode } from './PickerRemove.jsx'
import { inboxActions } from '../lib/inboxTasks.js'
import { savedFolders, savedGroups, inboxShown, alsoMatching, savedTaskLook, taskName } from '../lib/savedTasks.js'

const durText = (m) => (!m ? '' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`)

export function SearchGlyph() {
  return <svg viewBox="0 0 20 20" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="8.7" cy="8.7" r="5.4" /><path d="M12.8 12.8L17 17" /></svg>
}

function SavedBadge({ item, categories }) {
  const look = savedTaskLook(item, categories)
  const fg = iconColorOn(look.color)
  return <span className="saved-ico" style={{ '--ico': look.color, background: look.color, color: fg }}>{look.icon ? <Icon value={look.icon} size={16} color={fg} /> : (taskName(item) || '?').slice(0, 1).toUpperCase()}</span>
}

function SavedRow({ kind, item, componentPick = false, where = '', onPick, onEdit = null, onDelete, categories, mode }) {
  const title = item.text || item.title || 'Task'
  // Only presets and guarded Inbox rows can be removed from this picker.
  const remove = kind === 'tpl' && onDelete ? () => onDelete(item.id)
    : kind === 'inbox' ? () => inboxActions().removeFromPicker(item.id)
    : null
  const control = usePickerRemove(!!remove, mode)
  return <div className="picker-saved-wrap">
    <button type="button" {...control.buttonProps} className={'saved-row ' + (control.buttonProps.className || '') + (componentPick ? ' component-pulse' : '') + (kind === 'tpl' && onEdit && control.shown ? ' editing' : '')}
      data-testid="saved-row" data-kind={kind} onClick={e => { if (control.allow(e)) onPick(kind, item) }}>
      <SavedBadge item={item} categories={categories} />
      <span className="saved-name">{item.text || item.title}</span>
      {where ? <span className="saved-where" data-testid="saved-where">{where}</span> : null}
      {(item.durationMins || item._dur) ? <span className="saved-dur">{durText(item.durationMins || item._dur)}</span> : null}
    </button>
    {kind === 'tpl' && onEdit && control.shown && <button type="button" className="saved-edit" aria-label={`Edit ${title}`} onClick={() => onEdit(item)}>Edit</button>}
    {remove && <PickerRemoveButton control={control} label={title} onRemove={remove} verb={item.takenOff ? 'Clear' : 'Remove'} />}
  </div>
}

export default function SavedTasks({ onFill = null, onPickInbox = null, savedOnly = false, hidden = false, onChooseComponent = null, templates = [], unscheduled = [], afterWork = [], inbox = [], onPlaceTemplate, onOpenExisting = null, onInboxSaved = null, onUpdate = null, onDelete = null, onAdd = null, onAddInbox = null, inboxEditor = {}, categories = [], initialDate, startList = 'saved', startSearch = false, onClose }) {
  const [pick, setPick] = useState(null)        // { kind: 'task'|'inbox', item } for fallback rows
  const viewport = useVisibleViewport()
  const [list, setList] = useState(onChooseComponent ? 'saved' : startList)   // 'saved' | 'inbox'
  const [searching, setSearching] = useState(startSearch)
  const [query, setQuery] = useState('')
  // Where each view was scrolled to: the list, and its search.
  const rows = useRef(null), at = useRef({ list: 0, search: 0 })
  const view = searching ? 'search' : 'list'
  const [folder, setFolder] = useState('')      // '' = every folder
  const [making, setMaking] = useState(false)   // the editor for a new saved task is open
  const [makingInbox, setMakingInbox] = useState(false)   // the same, for a new Inbox task
  const [editing, setEditing] = useState(null)  // the saved task open in the editor
  // Hold any row and every row that can go shows a × (PickerRemove.jsx).
  const removing = usePickerRemoveMode((onDelete ? templates.length : 0) + inbox.length)
  const folders = savedFolders(templates)
  const onInbox = list === 'inbox'
  // A folder emptied since is gone.
  const onlySaved = savedOnly || !!onChooseComponent
  const shown = !onInbox && folders.includes(folder) ? folder : ''
  const q = searching ? query.trim() : ''
  // A search looks through everything: saved tasks in every folder, the Inbox,
  // and what's waiting on today. Without one, only the open list shows.
  const saved = !!q || !onInbox
  const groups = saved ? savedGroups(templates, { query: q, folder: q ? '' : shown }) : []
  const inboxRows = onInbox || (q && !onlySaved) ? inboxShown(inbox, q) : []
  // Today's own two groups sit above everything saved: today's untimed tasks, then what came off today while
  // you were still at work (Today.jsx, After work). A search puts them first too.
  const whole = !onInbox && !shown && !q
  const showLoose = whole && unscheduled.length > 0
  const showAfterWork = whole && afterWork.length > 0
  const foundAfterWork = alsoMatching(afterWork, q)
  const foundLoose = alsoMatching(unscheduled, q)
  const count = groups.reduce((n, g) => n + g.items.length, 0) + inboxRows.length + foundAfterWork.length + foundLoose.length
  const empty = !count && !showLoose && !showAfterWork
  useLayoutEffect(() => { if (rows.current) rows.current.scrollTop = at.current[view] }, [view, making, makingInbox, editing, pick, hidden])
  const toTop = (which) => { at.current[which] = 0; if (rows.current && which === view) rows.current.scrollTop = 0 }
  const openList = (id) => { removing.done(); setList(id); toTop('list'); toTop('search') }
  const searchName = onlySaved ? 'Search saved tasks' : 'Search saved and inbox tasks'
  const openSearch = () => { removing.done(); at.current.search = 0; setSearching(true) }
  const closeSearch = () => { removing.done(); setSearching(false); setQuery('') }
  const pickRow = (kind, item) => {
    if (onChooseComponent) { if (kind === 'tpl') onChooseComponent(item); return }
    if (kind === 'tpl') { onFill(item); return }
    if (kind === 'inbox' && onPickInbox) { onPickInbox(item); return }
    if (!item.takenOff && onOpenExisting?.(item)) { onClose(); return }
    setPick({ kind, item })
  }
  // Folder headings show when the list mixes folders: everything, or a search.
  const headed = !shown || !!q
  // A new saved task made while one of your folders is open goes in it.
  const openFolder = folders.includes(shown) ? shown : null
  // The editor takes the sheet's place while it is open; closing it (✕ or
  // saving) comes back to the list, with the new task in it.
  if (making) return (
    <AddItemModal savedTemplate={{ folder: openFolder }} newTemplate templateFolders={folders}
      categories={categories}
      onSaveTemplate={async tpl => { const saved = await onAdd(tpl); if (saved === false) return false; if (onChooseComponent) { setQuery(''); setSearching(false); setFolder('') } return saved }}
      onClose={() => setMaking(false)} />
  )
  if (makingInbox) return (
    <AddItemModal {...inboxEditor} newInbox title="New inbox task" categories={categories}
      onSave={onAddInbox} onClose={() => { toTop('list'); setMakingInbox(false) }} />
  )
  if (editing) return (
    <AddItemModal key={editing.id} savedTemplate={editing} categories={categories} templateFolders={folders}
      presetDate={initialDate} presetText={editing.text} presetDur={editing.durationMins} presetIcon={editing.icon}
      presetColor={editing.color} presetCat={editing.cat} presetCats={editing.cats} presetDescription={editing.description}
      onSaveTemplate={draft => onUpdate ? onUpdate(editing.id, draft) : false}
      onDelete={onDelete && (async () => { if (await onDelete(editing.id) !== false) setEditing(null) })}
      onClose={() => setEditing(null)} />
  )
  if (pick) return (
    <InboxTaskEditor task={pick.item} initialDay={pick.item.takenOff ? initialDate : null}
      categories={categories} onSaved={(draft) => { onInboxSaved?.(draft); onClose() }} onClose={() => setPick(null)} />
  )
  return (
    <div className="mind-scrim" style={viewport} onClick={onClose} data-testid="saved-tasks">
      <div className="mind-sheet song-sheet saved-sheet" role="dialog" aria-label={onInbox ? 'Inbox tasks' : 'Saved tasks'} onClick={e => e.stopPropagation()}>
          {onChooseComponent && <p className="mind-sub">Choose a saved task to add as a component.</p>}
          {searching ? (
            <div className="saved-pick" role="search">
              <div className="saved-find">
                <SearchGlyph />
                <input type="search" className="saved-search" data-testid="saved-search" autoFocus enterKeyHint="search" autoComplete="off"
                  placeholder={searchName} aria-label={searchName}
                  value={query} onChange={e => { setQuery(e.target.value); toTop('search') }}
                  onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeSearch() } else if (e.key === 'Enter') e.currentTarget.blur() }} />
                {query && <button type="button" className="saved-clear" aria-label="Clear search" onClick={e => { setQuery(''); toTop('search'); e.currentTarget.parentElement.querySelector('input').focus() }}>×</button>}
              </div>
              <button type="button" className="saved-back" onClick={closeSearch}>Back</button>
            </div>
          ) : (
            <div className="saved-pick">
              <button type="button" className="saved-search-open" data-testid="saved-search-icon" aria-label={searchName} onClick={openSearch}><SearchGlyph /></button>
              <button type="button" aria-pressed={!onInbox} data-testid="saved-only-chip" className="saved-list" onClick={() => openList('saved')}>Saved tasks</button>
              {!onlySaved && <button type="button" aria-pressed={onInbox} data-testid="saved-inbox-chip" className="saved-list" onClick={() => openList('inbox')}>Inbox tasks</button>}
              <button type="button" className="rail-sheet-close" aria-label="Close" onClick={onClose}>×</button>
            </div>
          )}
          {!onInbox && !searching && folders.length > 0 && (
            <div className="saved-folders" role="tablist" aria-label="Folders">
              <button type="button" role="tab" aria-selected={!shown} className={'saved-chip' + (!shown ? ' on' : '')} onClick={() => { setFolder(''); toTop(view) }}>All</button>
              {folders.map(f => (
                <button key={f} type="button" role="tab" aria-selected={shown === f} data-testid="saved-folder" className={'saved-chip' + (shown === f ? ' on' : '')} onClick={() => { setFolder(f); toTop(view) }}><InlineIcon id="folder" /> {f}</button>
              ))}
            </div>
          )}
          {/* Above the list, so it never scrolls away. A search needs the room for its results. */}
          {!searching && (onInbox ? onAddInbox : onAdd) && <div className="saved-make">
            {onInbox
              ? <button type="button" className="saved-alt" data-testid="inbox-new" onClick={() => { removing.done(); setMakingInbox(true) }}>+ New inbox task</button>
              : <button type="button" className="saved-alt" data-testid="saved-new" onClick={() => { removing.done(); setMaking(true) }}>+ New saved task{openFolder ? ` in ${openFolder}` : ''}</button>}
          </div>}
          <PickerRemoveBar mode={removing} />
          <div className="song-rows saved-rows" ref={rows} onScroll={e => { at.current[view] = e.currentTarget.scrollTop }}>
            {showLoose && (
              <div className="saved-group" data-testid="saved-today">
                <div className="app-sep">On today, no time yet</div>
                {unscheduled.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} />)}
              </div>
            )}
            {(foundAfterWork.length > 0 || foundLoose.length > 0) && (
              <div className="saved-group" data-testid="saved-found-day">
                {foundLoose.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} where="Today, no time" />)}
                {foundAfterWork.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} where="After work" />)}
              </div>
            )}
            {showAfterWork && (
              <div className="saved-group" data-testid="saved-after-work">
                <div className="app-sep"><InlineIcon id="moon" /> After work · back on your day when you get home, as many as fit before bed</div>
                {afterWork.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="task" item={t} />)}
              </div>
            )}
            {empty && <div className="mind-sub" role="status">{q ? `Nothing matches “${q}”.`
              : onInbox ? 'No tasks waiting. A task saved without a date waits here.'
              : 'Nothing saved yet. Make one with “+ New saved task” above, or open a task on your day, tap ⋯, then “Save to Saved tasks”.'}</div>}
            {groups.map(g => (
              <div key={g.folder || '-'} className="saved-group">
                {headed && g.folder && folders.length > 0 && <div className="app-sep"><InlineIcon id="folder" /> {g.folder}</div>}
                {g.items.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onEdit={onUpdate && (item => { removing.done(); setEditing(item) })} onDelete={onDelete} kind="tpl" item={t} componentPick={!!onChooseComponent} />)}
              </div>
            ))}
            {inboxRows.length > 0 && (
              <div className="saved-group" data-testid="saved-inbox">
                {q ? <div className="app-sep"><InlineIcon id="inbox" /> Inbox tasks</div>
                  : <div className="mind-sub" style={{ marginTop: 4 }}>No day yet. Give one a time and it leaves the Inbox.</div>}
                {inboxRows.map(t => <SavedRow key={t.id} categories={categories} mode={removing} onPick={pickRow} onDelete={onDelete} kind="inbox" item={t} />)}
              </div>
            )}
          </div>
      </div>
    </div>
  )
}
