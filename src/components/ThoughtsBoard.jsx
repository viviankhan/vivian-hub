// src/components/ThoughtsBoard.jsx
// A sticky-note "thoughts" board. Jot a thought → it lands on the board as a
// sticky note, randomly placed and stamped with the date + time. Search the
// pool, sort by date (or keep them where you put them), and schedule any note straight into your calendar.
//
// A note can carry photos, and notes can be filed into folders: a folder is a
// tile pinned to the board that opens onto a board of its own, holding the
// notes placed inside it.
import RichField, { RichText } from './RichField.jsx'
import { NOTHING, lookFor, putAbove, richOf, trimmed } from '../lib/noteText.js'
import SheetHead from './SheetHead.jsx'
import { aboveKeys } from '../lib/aboveKeys.js'
import { freeSpot, hangOf, twoColumns } from '../lib/boardSpot.js'
import { useState, useEffect, useRef } from 'react'
import { usePagePlace } from './PagePlace.jsx'
import Segmented, { useRememberedView } from './Segmented.jsx'
import { InlineIcon } from './IconPicker.jsx'
import { getThoughts, setThoughts, getLogEntries, getThoughtFolders, setThoughtFolders } from '../lib/storage.js'
import { setItemReminders } from '../lib/notifications.js'
import { bloomBurst } from '../lib/bloom.js'
import { savePhotos, removePhotosSoftly, photoIds } from '../lib/photos.js'
import { PhotoAttacher, PhotoPicker, PhotoStrip } from './PhotoAttach.jsx'
import { emailPhotoDraft } from '../lib/emailPhotoDraft.js'
import AddItemModal from './AddItemModal.jsx'
import InboxTasksPanel from './InboxTasksPanel.jsx'
import { HoldRow, PickerRemoveBar, PickerRemoveButton, usePickerRemoveMode } from './PickerRemove.jsx'

// Classic sticky-note pastels.
const COLORS = ['#FEF3B0', '#FBD1DE', '#C9E7F7', '#D2F0CE', '#F7DDB0', '#E7D6F5', '#FBC9A8']

function fmtStamp(iso) {
  const d = new Date(iso)
  return d.toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })
}
// A note keeps the pastel it was given; what's drawn is the theme's color in that place, so notes change with the theme.
const toneOf = (t) => 'tone-' + Math.max(0, COLORS.indexOf(t.color))
// A clear spot on the board (no folder) or inside a folder (lib/boardSpot.js).
const spotIn = (fid, notes, folders, exceptId = null) => freeSpot([...(notes || []).filter(t => t.id !== exceptId && (t.folderId || null) === (fid || null)), ...(fid ? [] : (folders || []))])

// A task made from a note is named by its first line; the whole note goes in its notes.
const titleOf = (text) => (text || '').trim().split('\n')[0].trim()

// ── One note, as a card ── a tap opens it (NoteSheet); nothing on it is a button but a photo and its tape, which peels it off (deletes it).
function Sticky({ t, control = null, onDelete, folderName, compact = false }) {
  const settled = t.scheduled || t.completedAt, hang = hangOf(t, compact)
  return (
    <div data-note={t.id} className={`th-note ${toneOf(t)}${settled ? ' settled' : ''}${control?.shown ? ' lifting' : ''}`} style={{ transform: `rotate(${hang.lean}deg)` }}>
      <button type="button" className="th-peel" aria-label={`Delete ${t.text || 'photo note'}`} onClick={e => { e.stopPropagation(); onDelete(t.id) }}>
        <i className="th-tape" aria-hidden="true" style={{ transform: `rotate(${hang.tape}deg)` }} /></button>
      {folderName && <div className="th-in"><InlineIcon id="folder" /> {folderName}</div>}
      {t.text && <div className="th-text"><RichText value={richOf(t)} /></div>}
      <PhotoStrip ids={photoIds(t)} className="thought-photos" />
      <div className="th-when">{settled ? `✓ ${t.completedAt ? 'Completed' : 'Scheduled'}` : fmtStamp(t.createdAt)}</div>
    </div>
  )
}

// Deleting one: its tape peels off and the card fades where it was, then the others move up. The note is
// already gone by then; this is only a picture of it, so nothing waits for it.
function peelOff(id) {
  const cards = [...document.querySelectorAll('.th-note[data-note]')], card = cards.find(el => el.dataset.note === id)
  if (!card?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const r = card.getBoundingClientRect()
  if (r.bottom < 0 || r.top > window.innerHeight) return
  const ghost = card.cloneNode(true), w = card.offsetWidth, h = card.offsetHeight
  ghost.removeAttribute('data-note'); ghost.setAttribute('aria-hidden', 'true'); ghost.classList.add('peeling')
  Object.assign(ghost.style, { left: `${r.left + (r.width - w) / 2}px`, top: `${r.top + (r.height - h) / 2}px`, width: `${w}px`, height: `${h}px` })
  document.body.append(ghost)
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 380, easing: 'ease-in-out', fill: 'both' })
  setTimeout(() => ghost.remove(), 820)
  // The rest stay put until it has faded, then slide to their new places.
  const was = new Map(cards.map(el => [el.dataset.note, el.parentElement.getBoundingClientRect()]))
  requestAnimationFrame(() => document.querySelectorAll('.th-note[data-note]').forEach(el => {
    const row = el.parentElement, from = was.get(el.dataset.note), to = row.getBoundingClientRect()
    const dx = from ? from.left - to.left : 0, dy = from ? from.top - to.top : 0
    if (Math.abs(dx) + Math.abs(dy) > 1) row.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: 320, delay: 640, easing: 'ease-out', fill: 'backwards' })
  }))
}

// ── A note opened ── its words, its photos, Save, and what else can be done with it.
function NoteSheet({ t, onClose, onEdit, onPhotos, onSchedule, onComplete, onFile, onDelete }) {
  const [draft, setDraft] = useState(() => richOf(t))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const said = trimmed(draft), words = said.text, ids = photoIds(t)
  // Whatever is tapped, what was typed is saved first.
  const then = (next, sorry) => async e => {
    const button = e.currentTarget
    setBusy(true); setError('')
    try {
      await onEdit(t.id, said)
      await next?.({ ...t, text: words }, button)
      onClose()
    } catch { setError(sorry || 'Could not save this thought. Try again.'); setBusy(false) }
  }
  const settled = t.scheduled || t.completedAt, empty = !words && !ids.length
  return (
    <div className="mind-scrim" onClick={onClose} style={{ zIndex:1100 }}>
      <div className="mind-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Thought">
        <SheetHead title={fmtStamp(t.createdAt)} onClose={onClose} />
        <RichField className={`th-open ${toneOf(t)}`} label="Thought text" value={draft} disabled={busy} onChange={setDraft} />
        <PhotoAttacher ids={ids} onChange={next => onPhotos(t, next)} />
        {error && <small role="alert">{error}</small>}
        <button type="button" className="rail-log" disabled={busy || empty} onClick={then()}>Save</button>
        <div className="mind-links">
          {!settled && <button type="button" className="mind-link" disabled={busy || empty} onClick={then(onComplete, 'Could not complete this thought. It is still on your board.')}>Mark done</button>}
          {!settled && <button type="button" className="mind-link" disabled={busy || empty} onClick={then(onSchedule)}>Schedule</button>}
          <button type="button" className="mind-link" disabled={busy || empty} onClick={then(onFile)}>Folder</button>
          <button type="button" className="mind-link" disabled={busy} onClick={() => { onDelete(t.id); onClose() }}>Delete</button>
        </div>
      </div>
    </div>
  )
}

// ── A folder pinned to the board ───────────────────────────────
function FolderTile({ f, count, control = null, onDelete }) {
  return (
    <div className="th-folder">
      <i className="th-pin-head" aria-hidden="true" />
      <b>{f.name || 'Folder'}</b>
      <span>{count === 1 ? '1 note' : `${count} notes`}</span>
      {control?.shown && <PickerRemoveButton control={control} label={`the ${f.name || ''} folder`} onRemove={() => onDelete(f)} />}
    </div>
  )
}

// ── Which folder ── one sheet for filing a note, for a new note, and for making
// a folder. Typing finds a folder; a name that isn't there yet can be made.
function FolderSheet({ title, folders, current = null, making = false, onPick, onMake, onClose }) {
  const [name, setName] = useState('')
  const typed = name.trim(), q = typed.toLowerCase()
  const shown = making ? [] : folders.filter(f => f.id !== current && (f.name || 'Folder').toLowerCase().includes(q))
  const isNew = typed && !folders.some(f => (f.name || '').trim().toLowerCase() === q)
  return (
    <div className="mind-scrim" onClick={onClose} style={{ zIndex:1200 }}>
      <div className="mind-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <SheetHead title={title} onClose={onClose} />
        <label className="th-search"><InlineIcon id={making ? 'folder' : 'search'} size={15} />
          <input value={name} onChange={e => setName(e.target.value)} autoFocus={making} aria-label={making ? 'Folder name' : 'Find or name a folder'} placeholder={making ? 'Name' : 'Find a folder, or name a new one'}
            onKeyDown={e => { if (e.key === 'Enter' && isNew && !shown.length) onMake(typed) }} /></label>
        {!making && <div className="sheet-picks list">
          {current && !q && <button onClick={() => onPick(null)}><InlineIcon id="paperclip" /> The board (no folder)</button>}
          {shown.map(f => <button key={f.id} onClick={() => onPick(f.id)}><InlineIcon id="folder" /> {f.name || 'Folder'}</button>)}
        </div>}
        {(making || isNew) && <button type="button" className="rail-log" disabled={!isNew} onClick={() => onMake(typed)}>{making ? 'Save' : `Make “${typed}”`}</button>}
      </div>
    </div>
  )
}

// ── A note's place on the board ───────────────────────────────
// Its real height keeps a long list from running off the bottom, and the board
// grows to hold it.
function Spot({ t, onHeight, style, children, ...rest }) {
  const ref = useRef(null)
  const [h, setH] = useState(140)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { setH(el.offsetHeight); onHeight(t.id, el.offsetHeight) })
    ro.observe(el)
    return () => { ro.disconnect(); onHeight(t.id, 0) }
  }, [t.id])   // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} {...rest} style={{ ...style, top:`max(12px, min(${t.y}%, calc(100% - ${h + 16}px)))` }}>{children}</div>
}

// ── Board ──────────────────────────────────────────────────────
export default function ThoughtsBoard({ addCommitment, addRecurringTask, categories, routines = [], taskTemplates = [], labelModel = null, appendLog, pushUndo = null }) {
  const [thoughts, setThoughtsState] = useState([])
  const [folders, setFoldersState] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [draft, setDraft] = useState(NOTHING)   // { text, marks }, see lib/noteText.js
  const [draftFolder, setDraftFolder] = useState(null)
  const [pinMessage, setPinMessage] = useState('')
  const editVersions = useRef(new Map())
  const [draftPhotos, setDraftPhotos] = useState([])   // data URLs, until pinned
  const [photoText, setPhotoText] = useState(null)
  const [photoTextError, setPhotoTextError] = useState('')
  const [readingPhoto, setReadingPhoto] = useState(false)
  const photoReadId = useRef(0)
  const changeDraftPhotos = photos => {
    photoReadId.current += 1
    setPhotoText(null); setPhotoTextError(''); setReadingPhoto(false)
    setDraftPhotos(photos)
  }
  useEffect(() => () => { photoReadId.current += 1 }, [])
  const readDraftPhoto = async () => {
    const id = ++photoReadId.current
    const photo = draftPhotos[0]
    setPhotoText(null); setPhotoTextError(''); setReadingPhoto(true)
    try {
      const { readImageText } = await import('../lib/imageText.js')
      const extracted = emailPhotoDraft(await readImageText(photo))
      if (!extracted) throw new Error('No usable email text found. Try a closer crop or type the details.')
      if (id === photoReadId.current) setPhotoText(extracted)
    } catch (error) {
      if (id === photoReadId.current) setPhotoTextError(error?.message || 'Could not read this photo.')
    } finally {
      if (id === photoReadId.current) setReadingPhoto(false)
    }
  }
  const [query, setQuery] = useState('')
  // 'new' | 'old' sorts the notes; 'mine' is where she put them. Sorting never changes her places.
  const [view, setView] = useRememberedView('bloom_thoughts_order', 'new', ['new', 'old', 'mine'])
  const [scheduling, setScheduling] = useState(null)
  const [reading, setReading] = useState(null)   // the note that's open
  const [writing, setWriting] = useState(false)  // the box at the top is in use
  const newRef = useRef(null)
  useEffect(() => {
    if (!writing) return
    const away = e => { if (!newRef.current?.contains(e.target) && !e.target.closest?.('.mind-scrim')) setWriting(false) }
    document.addEventListener('click', away)   // after the tap, so what was tapped doesn't move away first
    return () => document.removeEventListener('click', away)
  }, [writing])
  const [dragId, setDragId] = useState(null)
  const [openId, setOpenId] = useState(null)     // the folder being looked into
  const [filing, setFiling] = useState(null)     // the note being moved to a folder, 'new' for the one being written, 'make' for a new folder

  useEffect(() => {
    Promise.all([getThoughts(), getThoughtFolders()]).then(([t, f]) => {
      setThoughtsState(Array.isArray(t) ? t : []); setFoldersState(Array.isArray(f) ? f : []); setLoaded(true)
    })
  }, [])

  // Undo from another page puts something back while this may be open again.
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    const again = () => { getThoughts().then(t => { if (Array.isArray(t)) setThoughtsState(t) }); getThoughtFolders().then(f => { if (Array.isArray(f)) setFoldersState(f) }) }
    window.addEventListener('bloom-thoughts-back', again)
    return () => { here.current = false; window.removeEventListener('bloom-thoughts-back', again) }
  }, [])

  // The latest lists, for handlers that finish after a render (a drag ending,
  // a photo that took a moment to shrink).
  const thoughtsRef = useRef(thoughts)
  useEffect(() => { if (!editVersions.current.size) thoughtsRef.current = thoughts }, [thoughts])
  const foldersRef = useRef(folders); foldersRef.current = folders

  const persist = (next) => { thoughtsRef.current = next; setThoughtsState(next); setThoughts(next).catch(() => {}) }
  const persistFolders = (next) => { foldersRef.current = next; setFoldersState(next); setThoughtFolders(next).catch(() => {}) }

  // A note is "in" a folder only while that folder exists; if the folder is
  // gone the note is simply back on the board.
  const folderOf = (t) => (t.folderId && folders.find(f => f.id === t.folderId)) || null
  const openFolder = folders.find(f => f.id === openId) || null
  usePagePlace({ sub: openFolder?.id || '', view })
  const countIn = (fid) => thoughts.filter(t => t.folderId === fid).length

  // ── Drag a sticky note or a folder around the board ──────────
  const boardRef = useRef(null)
  const [heights, setHeights] = useState({})
  const noteHeight = (id, h) => setHeights(now => now[id] === h ? now : { ...now, [id]: h })
  const tallest = Math.max(0, ...Object.values(heights))
  // Room for all of them: places are kept as a share of the board, so a taller board spreads the notes out.
  const roomFor = Math.round(Object.values(heights).reduce((sum, h) => sum + h, 0) * .8)
  const dragRef = useRef(null)
  const startDrag = (e, kind, item) => {
    // Let the buttons and photos work — only drag from the body.
    if (e.target.closest('button, input, textarea, select, .photo-row')) return
    const board = boardRef.current
    if (!board) return
    e.preventDefault()
    const rect = board.getBoundingClientRect()
    clearTimeout(dragRef.current?.hold)
    // Held still, the tapes lift and folders show a ×.
    const hold = setTimeout(() => {
      const d = dragRef.current
      if (!d || d.moved) return
      d.held = true
      try { navigator.vibrate?.(12) } catch { /* no buzz, then */ }
      removing.setShown(true)
    }, 500)
    dragRef.current = { hold, kind, id: item.id, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, origX: item.x, origY: item.y, rect, moved: false }
    setDragId(item.id)
    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragEnd)
  }
  const onDragMove = (e) => {
    const d = dragRef.current
    if (!d) return
    d.lastX = e.clientX; d.lastY = e.clientY
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return
    const dxPct = ((e.clientX - d.startX) / d.rect.width) * 100
    const dyPct = ((e.clientY - d.startY) / d.rect.height) * 100
    const nx = Math.max(0, Math.min(92, d.origX + dxPct))
    const ny = Math.max(0, Math.min(92, d.origY + dyPct))
    clearTimeout(d.hold)
    d.moved = true
    const place = list => list.map(x => x.id === d.id ? { ...x, x: nx, y: ny } : x)
    if (d.kind === 'folder') setFoldersState(place); else setThoughtsState(place)
  }
  const onDragEnd = () => {
    const d = dragRef.current
    window.removeEventListener('pointermove', onDragMove)
    window.removeEventListener('pointerup', onDragEnd)
    dragRef.current = null
    setDragId(null)
    if (!d) return
    clearTimeout(d.hold)
    if (!d.moved && d.held) return
    if (!d.moved && removing.shown) { removing.done(); return }   // a tap puts the board back
    if (d.kind === 'folder') {
      // A tap opens the folder; a drag moves it.
      if (!d.moved) lookIn(d.id)
      else setFoldersState(prev => { setThoughtFolders(prev).catch(() => {}); return prev })
      return
    }
    if (!d.moved) { setReading(d.id); return }
    // Let go of a note over a folder → it goes inside.
    const under = (document.elementsFromPoint?.(d.lastX, d.lastY) || []).map(el => el.closest?.('[data-folder-id]')).find(Boolean)
    const fid = under?.getAttribute('data-folder-id')
    setThoughtsState(prev => {
      const next = fid ? prev.map(x => x.id === d.id ? { ...x, ...spotIn(fid, prev, null, x.id), folderId: fid } : x) : prev
      thoughtsRef.current = next
      setThoughts(next).catch(() => {})
      return next
    })
  }

  const canPin = !!trimmed(draft).text || draftPhotos.length > 0
  const addThought = (e) => {
    if (e?.currentTarget) bloomBurst(e.currentTarget)
    const said = trimmed(draft), body = said.text
    if (!body && !draftPhotos.length) return
    const note = {
      id: 'th-' + Date.now(),
      text: body,
      ...(said.marks.length ? { look: lookFor(said) } : {}),
      createdAt: new Date().toISOString(),
      ...spotIn(draftFolder ?? openFolder?.id, thoughtsRef.current, foldersRef.current),   // % from left / top (clamped in style)
      rot: -7 + Math.random() * 14,   // slight tilt
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      scheduled: false,
    }
    // Photos become rows of their own; the note keeps only their ids.
    if (draftPhotos.length) note.photos = savePhotos(draftPhotos)
    const folderId = draftFolder ?? openFolder?.id ?? ''
    const destination = foldersRef.current.find(f => f.id === folderId)
    if (destination) note.folderId = destination.id
    persist([note, ...thoughtsRef.current])
    setPinMessage(destination ? `Pinned to ${destination.name || 'folder'}.` : 'Pinned to the board.')
    setDraft(NOTHING); changeDraftPhotos([]); setDraftFolder(null); setWriting(false)
  }

  // Change the lists from an Undo, which can be tapped from any page.
  const putBack = async (change) => {
    if (here.current) { persist(change.notes(thoughtsRef.current)); if (change.folders) persistFolders(change.folders(foldersRef.current)); return }
    const notes = await getThoughts()
    await setThoughts(change.notes(notes), notes)
    if (change.folders) await setThoughtFolders(change.folders(await getThoughtFolders()))
    window.dispatchEvent(new Event('bloom-thoughts-back'))
  }
  const deleteThought = (id) => {
    const at = thoughtsRef.current.findIndex(x => x.id === id), gone = thoughtsRef.current[at]
    if (!gone) return
    const photosBack = removePhotosSoftly(photoIds(gone))
    peelOff(id)
    persist(thoughtsRef.current.filter(x => x.id !== id))
    pushUndo?.('removed a thought', () => {
      photosBack()
      return putBack({ notes: now => now.some(x => x.id === id) ? now : [...now.slice(0, at), gone, ...now.slice(at)] })
    })
  }
  const markScheduled = (id) => persist(thoughts.map(t => t.id === id ? { ...t, scheduled: true } : t))

  // ── Photos on a note that's already pinned ───────────────────
  const setPhotosOf = (t, ids) => persist(thoughtsRef.current.map(x => x.id === t.id ? { ...x, photos: ids } : x))

  // ── Folders ──────────────────────────────────────────────────
  const makeFolder = (name) => {
    const f = { id: 'tf-' + Date.now().toString(36), name: (name || '').trim() || 'New folder', ...spotIn(null, thoughtsRef.current, foldersRef.current), createdAt: new Date().toISOString() }
    persistFolders([f, ...foldersRef.current])
    return f
  }
  const renameFolder = (id, name) => persistFolders(folders.map(f => f.id === id ? { ...f, name } : f))
  // Deleting a folder keeps its notes: they go back onto the board.
  const deleteFolder = (f) => {
    const inside = new Set(thoughtsRef.current.filter(t => t.folderId === f.id).map(t => t.id))
    if (inside.size) persist(thoughtsRef.current.map(t => { if (t.folderId !== f.id) return t; const { folderId, ...rest } = t; return rest }))
    persistFolders(foldersRef.current.filter(x => x.id !== f.id))
    if (openId === f.id) lookIn(null)
    pushUndo?.(`removed the “${f.name || 'New'}” folder`, () => putBack({
      notes: now => now.map(t => inside.has(t.id) && !t.folderId ? { ...t, folderId: f.id } : t),
      folders: now => now.some(x => x.id === f.id) ? now : [...now, f],
    }))
  }
  // Move a note into a folder, or back to the board (fid null).
  const fileNote = (noteId, fid) => {
    persist(thoughtsRef.current.map(t => {
      if (t.id !== noteId) return t
      const { folderId, ...rest } = t
      const spot = spotIn(fid, thoughtsRef.current, foldersRef.current, noteId)
      return fid ? { ...rest, ...spot, folderId: fid } : { ...rest, ...spot }
    }))
    setFiling(null)
  }

  // Keep a photo thought on the board for reference and attach independent
  // copies to the dated task. Only log completion once the task saved.
  const completingIds = useRef(new Set())
  const completeThought = async (t, anchorEl) => {
    if (completingIds.current.has(t.id) || t.completedAt) return
    completingIds.current.add(t.id)
    try {
      const ids = photoIds(t)
      const body = (t.text || '').trim()
      const first = body.split(/\n/)[0]
      const label = first.length > 80 ? first.slice(0, 77).replace(/\s+\S*$/, '') + '…'
        : first || 'Completed photo thought'
      const description = [body, ids.length > 0 && `${ids.length} original photo${ids.length === 1 ? '' : 's'} also kept in Thoughts.`].filter(Boolean).join('\n\n')
      const d = new Date()
      const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      const dateLabel = d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })
      const cid = ids.length ? 'c-th-source-' + t.id : 'c-th-' + Date.now().toString(36)
      const saved = await addCommitment?.({
        id: cid, text: label, description, date, time: null, durationMins: null,
        ...(ids.length ? { thoughtSourcePhotos: ids } : {}),
        cat: '', done: true, createdAt: d.toISOString(),
      }, { quietError:true })
      if (!saved) throw new Error('Completion not saved')
      if (!(ids.length && (await getLogEntries()).some(row => row.storageKey === cid))) {
        const savedDate = saved.date || date
        const savedLabel = savedDate === date ? dateLabel : new Date(savedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })
        await appendLog?.({ date: savedDate, dateLabel: savedLabel, label: saved.text || label, tag:'', storageKey: cid })
      }
      const before = thoughtsRef.current
      const next = ids.length
        ? before.map(x => x.id === t.id ? { ...x, completedAt: saved.createdAt || d.toISOString() } : x)
        : before.filter(x => x.id !== t.id)
      if (await setThoughts(next, before) === false) throw new Error('Thought completion marker not saved')
      // Merge just this marker into any note edits made while saving.
      thoughtsRef.current = ids.length
        ? thoughtsRef.current.map(x => x.id === t.id ? { ...x, completedAt: saved.createdAt || d.toISOString() } : x)
        : thoughtsRef.current.filter(x => x.id !== t.id)
      setThoughtsState(thoughtsRef.current)
      if (anchorEl) bloomBurst(anchorEl)
    } finally {
      completingIds.current.delete(t.id)
    }
  }

  // What's in view: the open folder's notes, or the notes loose on the board.
  // A search from the board looks inside every folder too.
  const q = query.trim().toLowerCase()
  const searchingAll = !!q && !openFolder
  const inScope = (t) => openFolder ? t.folderId === openFolder.id : (searchingAll || !folderOf(t))
  const named = (f) => (f?.name || '').toLowerCase().includes(q)
  // From the board, a folder's name finds what's in it too.
  const filtered = thoughts.filter(t => inScope(t) && (!q || (t.text || '').toLowerCase().includes(q) || (searchingAll && folderOf(t) && named(folderOf(t)))))
  const sorted = [...filtered].sort((a, b) =>
    view === 'old' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt))
  // Folders sit on the main board; a search shows the ones whose name matches.
  const shownFolders = openFolder ? [] : folders.filter(f => !q || named(f))
  const asList = view !== 'mine' || searchingAll
  const removing = usePickerRemoveMode(sorted.length + shownFolders.length)
  // The ×s on the board, where a hold is startDrag's.
  const boardControl = { shown: removing.shown, toggle: () => {} }
  // Into a folder, or back out to the board (null).
  const lookIn = (id) => { setOpenId(id); setQuery(''); setDraftFolder(null); removing.done() }
  const topBar = typeof document === 'undefined' ? 0 : document.querySelector('header.header')?.offsetHeight || 0

  // Scheduling a thought → a real commitment on the calendar; the note is then
  // marked scheduled (kept as a record, faded out).
  const handleScheduled = (commitment, reminderMins) => {
    if (addCommitment) addCommitment(commitment)
    setItemReminders(commitment.id, reminderMins)
    if (scheduling) markScheduled(scheduling.id)
    setScheduling(null)
  }
  // Turning the thought into a recurring task instead of a one-off commitment —
  // same "mark this thought scheduled" bookkeeping as the commitment path.
  const handleScheduledRecurring = (task) => {
    if (addRecurringTask) addRecurringTask(task)
    if (scheduling) markScheduled(scheduling.id)
    setScheduling(null)
  }

  const editThought = async (id, said) => {
    const body = said.text, look = lookFor(said)
    const current = thoughtsRef.current
    const note = current.find(t => t.id === id)
    if (!note || (!body && !photoIds(note).length)) throw new Error('Thought unavailable')
    if ((note.text || '') === body && JSON.stringify(richOf(note).marks) === JSON.stringify(said.marks)) return
    const ticket = Symbol()
    editVersions.current.set(id, ticket)
    const next = current.map(t => t.id === id ? { ...t, text:body, look } : t)
    // Queue future pins/edits from the freshest list while keeping this editor
    // visible until its write settles (search may no longer match the new text).
    thoughtsRef.current = next
    try {
      if (await setThoughts(next, current) === false) throw new Error('Thought save rejected')
      if (editVersions.current.get(id) === ticket) setThoughtsState(thoughtsRef.current)
    } catch (error) {
      if (editVersions.current.get(id) === ticket) {
        const restored = thoughtsRef.current.map(t => t.id === id && t.text === body ? { ...t, text:note.text, look:note.look } : t)
        thoughtsRef.current = restored
        setThoughtsState(restored)
      }
      throw error
    } finally {
      if (editVersions.current.get(id) === ticket) editVersions.current.delete(id)
    }
  }

  const opened = thoughts.find(t => t.id === reading) || null
  const composing = writing || canPin || photoText !== null

  return (
    <div className="th-page" data-writing={writing || undefined}>
      <div className="page-title">Thoughts</div>
      {/* Tasks with no date wait here, off the board, until they get a day */}
      {!openFolder && <InboxTasksPanel glass categories={categories} routines={routines} labelModel={labelModel} addRecurringTask={addRecurringTask} />}

      {/* Inside a folder: the way back, its name, and removing it */}
      {openFolder && (
        <div className="th-inside" style={{ top: topBar + 6 }}>
          <button onClick={() => lookIn(null)} className="th-back" aria-label="Back to the board">‹ Board</button>
          <input value={openFolder.name} onChange={e => renameFolder(openFolder.id, e.target.value)} aria-label="Folder name" className="th-folder-name" />
          <button onClick={() => deleteFolder(openFolder)} className="mind-link">Delete</button>
        </div>
      )}

      {/* Add a thought: one line until it's used, then its photo, folder and Pin it */}
      <div className="th-new" data-open={composing || undefined}
        ref={newRef} onFocus={() => setWriting(true)} style={{ '--bar-top': `${topBar + (openFolder ? 66 : 6)}px` }}>
        <RichField value={draft} onFocus={() => aboveKeys(newRef.current, '.th-inside')} onChange={setDraft} label="New thought"
          placeholder={openFolder ? `Add a note to ${openFolder.name || 'this folder'}…` : "What's on your mind?"} />
        <div className="th-new-more">
        <PhotoPicker photos={draftPhotos} onChange={changeDraftPhotos} label="Photo" />
        <button type="button" className="th-pill th-where" onClick={() => setFiling('new')}><InlineIcon id="folder" /> {folders.find(f => f.id === (draftFolder ?? openFolder?.id))?.name || 'No folder'}</button>
        <button type="button" className="rail-log th-pin" onClick={addThought} disabled={!canPin}>Pin it</button>
        </div>
        {draftPhotos.length > 0 && <div style={{ marginTop:8 }}>
          <button type="button" className="photo-add" disabled={readingPhoto} onClick={readDraftPhoto}>
            {readingPhoto ? 'Reading on this device…' : draftPhotos.length > 1 ? 'Read the first photo' : 'Read photo text'}
          </button>
          {photoTextError && <small role="alert" style={{ display:'block', marginTop:6 }}>{photoTextError}</small>}
          {photoText !== null && <div style={{ marginTop:8, display:'grid', gap:6 }}>
            <label htmlFor="thought-photo-text">Review text from the photo</label>
            <textarea id="thought-photo-text" rows={5} value={photoText} onChange={e => setPhotoText(e.target.value)} />
            <small>Check the subject and details before adding them to your draft.</small>
            <div style={{ display:'flex', gap:8 }}>
              <button type="button" disabled={!photoText.trim()} onClick={() => {
                setDraft(now => putAbove(photoText, now))
                setPhotoText(null)
              }}>Use draft</button>
              <button type="button" onClick={() => setPhotoText(null)}>Discard</button>
            </div>
          </div>}
        </div>}
      </div>
      {pinMessage && <small role="status" className="th-said">{pinMessage}</small>}

      {/* Search · new folder · how they're sorted */}
      <div className="th-tools">
        <label className="th-search"><InlineIcon id="search" size={15} />
          <input value={query} onFocus={e => aboveKeys(e.currentTarget.parentElement, '.th-inside')} onChange={e => setQuery(e.target.value)} aria-label="Search thoughts" placeholder="Notes, folders" /></label>
        {!openFolder && <button className="th-pill" onClick={() => setFiling('make')}><InlineIcon id="folder" /> New folder</button>}
      </div>
      <div className="th-tools">
        <Segmented ariaLabel="Sort notes" value={view} onChange={v => { setView(v); removing.done() }} items={[{ id:'new', label:'Newest' }, { id:'old', label:'Oldest' }, { id:'mine', label:'My layout' }]} />
      </div>

      {!loaded ? (
        <div style={{ textAlign:'center', padding:'40px 0', color:'var(--muted)', fontSize:13 }}>Loading your board…</div>
      ) : sorted.length === 0 && shownFolders.length === 0 ? (
        <div className="th-empty">
          <div style={{ marginBottom:8, color:'var(--muted)' }}><InlineIcon id="note" size={30} /></div>
          <div style={{ fontSize:13, color:'var(--muted)' }}>
            {q ? 'No thoughts match your search.' : openFolder ? 'This folder is empty — add a note above, or open one and pick Folder.' : 'Nothing here yet — jot your first thought above.'}
          </div>
        </div>
      ) : !asList ? (
        // ── Scattered board ──
        <><PickerRemoveBar mode={removing} words={!sorted.length ? undefined : shownFolders.length ? 'Tap a tape or × to delete.' : 'Tap a tape to delete.'} /><div ref={boardRef} className="th-board" style={{ minHeight:`max(64vh, ${Math.max(tallest + 40, roomFor)}px)` }}>
          {shownFolders.map(f => {
            const dragging = dragId === f.id
            return (
              <div key={f.id} data-folder-id={f.id} role="button" aria-label={`Open folder ${f.name}`}
                onPointerDown={e => startDrag(e, 'folder', f)}
                style={{ position:'absolute', width:112,
                  left:`min(${f.x}%, calc(100% - 132px))`, top:`min(${f.y}%, calc(100% - 100px))`,
                  touchAction:'none', cursor: dragging ? 'grabbing' : 'pointer', zIndex: dragging ? 5 : 1 }}>
                <FolderTile f={f} count={countIn(f.id)} control={boardControl} onDelete={deleteFolder} />
              </div>
            )
          })}
          {sorted.map(t => {
            const dragging = dragId === t.id
            return (
              <Spot key={t.id} t={t} onHeight={noteHeight}
                onPointerDown={e => startDrag(e, 'note', t)}
                style={{ position:'absolute', width:150,
                  left:`min(${t.x}%, calc(100% - 158px))`,
                  touchAction:'none', cursor: dragging ? 'grabbing' : 'grab',
                  zIndex: dragging ? 5 : 2, transition: dragging ? 'none' : 'box-shadow .15s' }}>
                <div style={{ position:'relative', transform: dragging ? 'scale(1.05)' : 'none', transition:'transform .12s' }}>
                  <Sticky t={t} control={boardControl} onDelete={deleteThought} />
                </div>
              </Spot>
            )
          })}
        </div></>
      ) : (
        // ── Sorted list ── (hold one and the tapes lift, and folders show a ×)
        <><PickerRemoveBar mode={removing} words={!sorted.length ? undefined : shownFolders.length ? 'Tap a tape or × to delete.' : 'Tap a tape to delete.'} />
          <div className="th-board flat">
          {shownFolders.length > 0 && <div className="th-folders">{shownFolders.map(f => (
            <HoldRow key={f.id} role="button" aria-label={`Open folder ${f.name}`} mode={removing} onClick={() => lookIn(f.id)} style={{ cursor:'pointer' }}>{control =>
              <FolderTile f={f} count={countIn(f.id)} control={control} onDelete={deleteFolder} />}</HoldRow>
          ))}</div>}
          {/* Two columns, read from the top down (twoColumns) */}
          <div className="th-grid">{twoColumns(sorted).map((col, i) => <div key={i}>{col.map(t => (
            <HoldRow key={t.id} data-testid="thought-row" mode={removing} onClick={() => setReading(t.id)} style={{ cursor:'pointer' }}>{control =>
              <Sticky t={t} onDelete={deleteThought} control={control} compact folderName={searchingAll ? folderOf(t)?.name : undefined} />}</HoldRow>
          ))}</div>)}</div></div></>
      )}

      {opened && <NoteSheet key={opened.id} t={opened} onClose={() => setReading(null)} onEdit={editThought} onPhotos={setPhotosOf}
        onSchedule={setScheduling} onComplete={completeThought} onFile={setFiling} onDelete={deleteThought} />}

      {/* Move a note: pick a folder, make a new one, or put it back on the board */}
      {filing && <FolderSheet key={filing.id || filing} folders={folders} making={filing === 'make'} onClose={() => setFiling(null)}
        title={filing === 'make' ? 'New folder' : filing === 'new' ? 'Pin it in…' : 'Move this note to…'}
        current={filing === 'new' ? (draftFolder ?? openFolder?.id) || null : filing === 'make' ? null : folderOf(filing)?.id}
        onPick={fid => { if (filing === 'new') { setDraftFolder(fid || ''); setFiling(null) } else fileNote(filing.id, fid) }}
        onMake={name => { const f = makeFolder(name); if (filing === 'make') setFiling(null); else if (filing === 'new') { setDraftFolder(f.id); setFiling(null) } else fileNote(filing.id, f.id) }} />}

      {scheduling && (
        <AddItemModal
          presetText={titleOf(scheduling.text) || 'Photo note'}
          presetDescription={/\n/.test((scheduling.text || '').trim()) ? scheduling.text.trim() : ''}
          categories={categories}
          routines={routines}
          templates={taskTemplates}
          labelModel={labelModel}
          onSave={handleScheduled}
          onSaveRecurring={handleScheduledRecurring}
          onClose={() => setScheduling(null)}
          title="Schedule this thought" />
      )}
    </div>
  )
}
