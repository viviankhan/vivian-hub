// src/components/ThoughtsBoard.jsx
// A sticky-note "thoughts" board. Jot a thought → it lands on the board as a
// sticky note, randomly placed and stamped with the date + time. Search the
// pool, sort by date, and schedule any note straight into your calendar.
//
// A note can carry photos, and notes can be filed into folders: a folder is a
// tile pinned to the board that opens onto a board of its own, holding the
// notes placed inside it.
import GrowField from './GrowField.jsx'
import SheetHead from './SheetHead.jsx'
import { freeSpot } from '../lib/boardSpot.js'
import { useState, useEffect, useRef } from 'react'
import { usePagePlace } from './PagePlace.jsx'
import { InlineIcon } from './IconPicker.jsx'
import { getThoughts, setThoughts, getLogEntries, getThoughtFolders, setThoughtFolders } from '../lib/storage.js'
import { setItemReminders } from '../lib/notifications.js'
import { bloomBurst } from '../lib/bloom.js'
import { compressPhoto, savePhoto, savePhotos, deletePhoto, deletePhotos, photoIds, MAX_PHOTOS } from '../lib/photos.js'
import { PhotoPicker, PhotoStrip } from './PhotoAttach.jsx'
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
// Deterministic ink color per sticky so the text sits nicely on its pastel.
function inkFor(color) { return '#4A4030' }
// A clear spot on the board (no folder) or inside a folder (lib/boardSpot.js).
const spotIn = (fid, notes, folders, exceptId = null) => freeSpot([...(notes || []).filter(t => t.id !== exceptId && (t.folderId || null) === (fid || null)), ...(fid ? [] : (folders || []))])

// A task made from a note is named by its first line; the whole note goes in its notes.
const titleOf = (text) => (text || '').trim().split('\n')[0].trim()

const noteBtn = { fontSize:12, lineHeight:1, background:'rgba(255,255,255,.55)', border:'none', borderRadius:6, padding:'3px 5px', cursor:'pointer' }

// ── One sticky note ────────────────────────────────────────────
function Sticky({ t, control = null, onSchedule, onComplete, onDelete, onAddPhotos, onRemovePhoto, onFile, onEdit, folderName, style, compact }) {
  // A completed photo thought stays on the board as a reference.
  const settled = t.scheduled || t.completedAt
  const ids = photoIds(t)
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [completeError, setCompleteError] = useState('')
  const [draft, setDraft] = useState(null)
  const edited = draft?.trim() ?? ''
  const [editingBusy, setEditingBusy] = useState(false)
  const [editError, setEditError] = useState('')
  const saveEdit = async () => {
    setEditingBusy(true)
    setEditError('')
    try {
      await onEdit(t.id, edited)
      setDraft(null)
    } catch {
      setEditError('Could not save this thought. Try again.')
    } finally {
      setEditingBusy(false)
    }
  }
  return (
    <div style={{
      background: t.color, borderRadius: 3, padding: '12px 12px 10px',
      boxShadow: settled ? '0 1px 4px rgba(0,0,0,.12)' : '0 6px 14px rgba(90,80,50,.22)',
      transform: compact ? 'none' : `rotate(${t.rot}deg)`,
      opacity: settled ? .62 : 1,
      display: 'flex', flexDirection: 'column', gap: 8, ...style,
    }}>
      {/* little piece of "tape" */}
      {!compact && <div style={{ position:'absolute', top:-7, left:'50%', transform:'translateX(-50%) rotate(-3deg)', width:44, height:14, background:'rgba(255,255,255,.5)', border:'1px solid rgba(0,0,0,.05)' }} />}
      {folderName && <div style={{ fontSize:9.5, fontWeight:700, color:'rgba(74,64,48,.7)' }}><InlineIcon id="folder" /> {folderName}</div>}
      {draft !== null ? (
        <div style={{ display:'grid', gap:6 }}>
          <GrowField lists aria-label="Thought text" value={draft} disabled={editingBusy} onChange={e => setDraft(e.target.value)}
            style={{ width:'100%', font:'inherit' }} />
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            <button type="button" disabled={editingBusy || (!edited && !ids.length)} onClick={saveEdit} style={noteBtn}>Save</button>
            <button type="button" disabled={editingBusy} onClick={() => { setDraft(null); setEditError('') }} style={noteBtn}>Cancel</button>
          </div>
          {editError && <small role="alert">{editError}</small>}
        </div>
      ) : t.text && (
        <div style={{ fontSize:13.5, lineHeight:1.4, color:inkFor(t.color), whiteSpace:'pre-wrap', wordBreak:'break-word', fontWeight:500, textDecoration: t.scheduled && !t.completedAt ? 'line-through' : 'none' }}>
          {t.text}
        </div>
      )}
      <PhotoStrip ids={ids} onRemove={id => onRemovePhoto(t, id)} className="thought-photos" />
      <div style={{ marginTop:'auto', display:'flex', flexDirection:'column', gap:5 }}>
        <span style={{ fontSize:9.5, color:'rgba(74,64,48,.6)', letterSpacing:.3 }}>{fmtStamp(t.createdAt)}</span>
        <div style={{ display:'flex', gap:4, alignItems:'center', flexWrap:'wrap' }}>
          {settled ? (
            <span style={{ fontSize:8.5, letterSpacing:.5, textTransform:'uppercase', color:'#2F6B4F', fontWeight:700 }}>✓ {t.completedAt ? 'Completed' : 'Scheduled'}</span>
          ) : (
            <>
              <button disabled={completing || busy} onClick={async e => {
                const button = e.currentTarget
                setCompleting(true); setCompleteError('')
                try { await onComplete(t, button) } catch { setCompleteError('Could not complete this thought. It is still on your board.') }
                finally { setCompleting(false) }
              }} title="Mark completed" style={noteBtn}>✓</button>
              <button onClick={() => onSchedule(t)} title="Schedule into calendar" style={noteBtn}><InlineIcon id="calendar" /></button>
            </>
          )}
          {ids.length < MAX_PHOTOS && (
            <button onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}
              title="Add a photo" aria-label="Add a photo" style={noteBtn}>{busy ? '…' : <InlineIcon id="camera" />}</button>
          )}
          {draft === null && <button type="button" onClick={() => setDraft(t.text || '')} title="Edit thought" aria-label="Edit thought" style={noteBtn}><InlineIcon id="pencil" /></button>}
          <button onClick={() => onFile(t)} title="Move to a folder" aria-label="Move to a folder" style={noteBtn}><InlineIcon id="folder" /></button>
          {control?.shown ? <span style={{ marginLeft:'auto' }}><PickerRemoveButton control={control} label={t.text || 'photo note'} onRemove={() => onDelete(t.id)} /></span>
            : <button onClick={() => onDelete(t.id)} title="Remove"
            style={{ fontSize:12, lineHeight:1, background:'none', border:'none', color:'rgba(74,64,48,.5)', cursor:'pointer', padding:'3px 4px', marginLeft:'auto' }}>✕</button>}
        </div>
      </div>
      {completeError && <small role="alert">{completeError}</small>}
      <input ref={fileRef} type="file" accept="image/*" multiple style={{ display:'none' }}
        onChange={async e => {
          const files = [...(e.target.files || [])]; e.target.value = ''
          if (!files.length) return
          setBusy(true)
          try { await onAddPhotos(t, files) } finally { setBusy(false) }
        }} />
    </div>
  )
}

// ── A folder pinned to the board ───────────────────────────────
function FolderTile({ f, count, compact }) {
  return (
    <div style={{ position:'relative', paddingTop:10 }}>
      {!compact && <div style={{ position:'absolute', top:0, left:'50%', transform:'translateX(-50%)', width:13, height:13, borderRadius:'50%', background:'radial-gradient(circle at 35% 30%, #F29A8E, #B8463A)', boxShadow:'0 2px 3px rgba(0,0,0,.3)', zIndex:1 }} />}
      <div style={{ width:54, height:11, background:'#E2B45C', borderRadius:'5px 8px 0 0' }} />
      <div style={{ background:'linear-gradient(#F3CE7E, #EBBE63)', borderRadius:'0 6px 6px 6px', padding:'10px 10px 9px', boxShadow:'0 6px 14px rgba(90,80,50,.25)', minHeight:62, display:'flex', flexDirection:'column', gap:4 }}>
        <div style={{ fontSize:13, fontWeight:700, color:'#4A3A18', lineHeight:1.25, wordBreak:'break-word' }}>{f.name || 'Folder'}</div>
        <div style={{ fontSize:10, color:'rgba(74,58,24,.7)', marginTop:'auto' }}>{count === 1 ? '1 note' : `${count} notes`}</div>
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
  const [text, setText]   = useState('')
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
  const [view, setView]   = useState('board')   // 'board' | 'list'
  const [sortDir, setSortDir] = useState('new')  // 'new' | 'old'
  const [scheduling, setScheduling] = useState(null)
  const [dragId, setDragId] = useState(null)
  const [openId, setOpenId] = useState(null)     // the folder being looked into
  const [filing, setFiling] = useState(null)     // the note being moved to a folder
  const [newName, setNewName] = useState('')

  useEffect(() => {
    Promise.all([getThoughts(), getThoughtFolders()]).then(([t, f]) => {
      setThoughtsState(Array.isArray(t) ? t : []); setFoldersState(Array.isArray(f) ? f : []); setLoaded(true)
    })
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
  const dragRef = useRef(null)
  const startDrag = (e, kind, item) => {
    // Let the buttons and photos work — only drag from the body.
    if (e.target.closest('button, input, textarea, select, .photo-row')) return
    const board = boardRef.current
    if (!board) return
    e.preventDefault()
    const rect = board.getBoundingClientRect()
    dragRef.current = { kind, id: item.id, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, origX: item.x, origY: item.y, rect, moved: false }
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
    if (d.kind === 'folder') {
      // A tap opens the folder; a drag moves it.
      if (!d.moved) { setOpenId(d.id); setQuery(''); setDraftFolder(null) }
      else setFoldersState(prev => { setThoughtFolders(prev).catch(() => {}); return prev })
      return
    }
    if (!d.moved) return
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

  const canPin = !!text.trim() || draftPhotos.length > 0
  const addThought = (e) => {
    if (e?.currentTarget) bloomBurst(e.currentTarget)
    const body = text.trim()
    if (!body && !draftPhotos.length) return
    const note = {
      id: 'th-' + Date.now(),
      text: body,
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
    setText(''); changeDraftPhotos([]); setDraftFolder(null)
  }

  const deleteThought = (id) => {
    const t = thoughts.find(x => x.id === id)
    if (t && photoIds(t).length && !window.confirm('Remove this note and its photos?')) return
    if (t) deletePhotos(photoIds(t))
    const at = thoughtsRef.current.findIndex(x => x.id === id)
    const gone = thoughtsRef.current[at]
    persist(thoughtsRef.current.filter(x => x.id !== id))
    // Photos are gone for good, which is why those ask first and have no Undo.
    if (gone && !photoIds(gone).length) pushUndo?.('removed a thought', () => {
      const now = thoughtsRef.current
      if (!now.some(x => x.id === id)) persist([...now.slice(0, at), gone, ...now.slice(at)])
    })
  }
  const markScheduled = (id) => persist(thoughts.map(t => t.id === id ? { ...t, scheduled: true } : t))

  // ── Photos on a note that's already pinned ───────────────────
  const addPhotosTo = async (t, files) => {
    const room = MAX_PHOTOS - photoIds(t).length
    const added = []
    for (const f of files.slice(0, Math.max(0, room))) {
      try { added.push(savePhoto(await compressPhoto(f))) } catch { /* not an image we can read */ }
    }
    if (files.length > room) window.alert(`Up to ${MAX_PHOTOS} photos per note.`)
    if (!added.length) return
    persist(thoughtsRef.current.map(x => x.id === t.id ? { ...x, photos: [...photoIds(x), ...added] } : x))
  }
  const removePhotoFrom = (t, pid) => {
    deletePhoto(pid)
    persist(thoughtsRef.current.map(x => x.id === t.id ? { ...x, photos: photoIds(x).filter(p => p !== pid) } : x))
  }

  // ── Folders ──────────────────────────────────────────────────
  const makeFolder = (name) => {
    const f = { id: 'tf-' + Date.now().toString(36), name: (name || '').trim() || 'New folder', ...spotIn(null, thoughtsRef.current, foldersRef.current), createdAt: new Date().toISOString() }
    persistFolders([f, ...foldersRef.current])
    return f
  }
  const addFolder = () => {
    const name = window.prompt('Name this folder')
    if (name == null) return
    makeFolder(name)
  }
  const renameFolder = (id, name) => persistFolders(folders.map(f => f.id === id ? { ...f, name } : f))
  // Deleting a folder keeps its notes: they go back onto the board.
  const deleteFolder = (f) => {
    const n = countIn(f.id)
    if (!window.confirm(n ? `Delete the "${f.name}" folder? Its ${n === 1 ? 'note goes' : `${n} notes go`} back on the board.` : `Delete the "${f.name}" folder?`)) return
    persist(thoughts.map(t => { if (t.folderId !== f.id) return t; const { folderId, ...rest } = t; return rest }))
    persistFolders(folders.filter(x => x.id !== f.id))
    setOpenId(null)
  }
  // Move a note into a folder, or back to the board (fid null).
  const fileNote = (noteId, fid) => {
    persist(thoughtsRef.current.map(t => {
      if (t.id !== noteId) return t
      const { folderId, ...rest } = t
      const spot = spotIn(fid, thoughtsRef.current, foldersRef.current, noteId)
      return fid ? { ...rest, ...spot, folderId: fid } : { ...rest, ...spot }
    }))
    setFiling(null); setNewName('')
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
  const filtered = thoughts.filter(t => inScope(t) && (!q || (t.text || '').toLowerCase().includes(q)))
  const sorted = [...filtered].sort((a, b) =>
    sortDir === 'new' ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt))
  // Folders sit on the main board; a search shows the ones whose name matches.
  const shownFolders = openFolder ? [] : folders.filter(f => !q || (f.name || '').toLowerCase().includes(q))
  const asList = view === 'list' || searchingAll
  const removing = usePickerRemoveMode(asList ? sorted.length : 0)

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

  const editThought = async (id, body) => {
    const current = thoughtsRef.current
    const note = current.find(t => t.id === id)
    if (!note || (!body && !photoIds(note).length)) throw new Error('Thought unavailable')
    if ((note.text || '') === body) return
    const ticket = Symbol()
    editVersions.current.set(id, ticket)
    const next = current.map(t => t.id === id ? { ...t, text:body } : t)
    // Queue future pins/edits from the freshest list while keeping this editor
    // visible until its write settles (search may no longer match the new text).
    thoughtsRef.current = next
    try {
      if (await setThoughts(next, current) === false) throw new Error('Thought save rejected')
      if (editVersions.current.get(id) === ticket) setThoughtsState(thoughtsRef.current)
    } catch (error) {
      if (editVersions.current.get(id) === ticket) {
        const restored = thoughtsRef.current.map(t => t.id === id && t.text === body ? { ...t, text:note.text } : t)
        thoughtsRef.current = restored
        setThoughtsState(restored)
      }
      throw error
    } finally {
      if (editVersions.current.get(id) === ticket) editVersions.current.delete(id)
    }
  }

  const stickyProps = { onEdit: editThought, onSchedule: setScheduling, onComplete: completeThought, onDelete: deleteThought, onAddPhotos: addPhotosTo, onRemovePhoto: removePhotoFrom, onFile: setFiling }

  const tabBtn = (active) => ({
    fontSize: 11, padding: '5px 12px', borderRadius: 20, border: 'none', cursor: 'pointer',
    fontFamily: 'DM Sans,sans-serif', fontWeight: 600,
    background: active ? 'linear-gradient(135deg, #7BBFD4, #C8BFDF)' : '#EEF1F4',
    color: active ? '#1A3A4E' : 'var(--muted)',
  })

  return (
    <div>
      <div className="page-title">Thoughts</div>
      <div className="page-sub">Jot a thought — it lands on the board with a timestamp. Drag notes to rearrange them, search, sort, schedule one into your calendar, or mark it ✓ completed to count toward your progress. Add photos with the camera button, and file notes into folders with the folder button or by dragging a note onto a folder.</div>

      {/* Tasks with no date wait here, off the board, until they get a day */}
      {!openFolder && <InboxTasksPanel categories={categories} routines={routines} labelModel={labelModel} addRecurringTask={addRecurringTask} />}

      {/* Inside a folder: the way back, its name, and removing it */}
      {openFolder && (
        <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:12, flexWrap:'wrap' }}>
          <button onClick={() => { setOpenId(null); setQuery(''); setDraftFolder(null) }}
            style={{ fontSize:12, padding:'7px 12px', borderRadius:20, border:'1px solid var(--border)', background:'white', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>← Board</button>
          <InlineIcon id="folder" size={16} />
          <input value={openFolder.name} onChange={e => renameFolder(openFolder.id, e.target.value)} aria-label="Folder name"
            style={{ flex:1, minWidth:120, fontSize:15, fontWeight:700, padding:'6px 10px', borderRadius:10, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none' }} />
          <button onClick={() => deleteFolder(openFolder)}
            style={{ fontSize:11, padding:'7px 12px', borderRadius:20, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>Delete folder</button>
        </div>
      )}

      {/* Add a thought */}
      <div style={{ display:'flex', gap:8, marginBottom: 6, alignItems:'flex-start' }}>
        <GrowField lists value={text} onChange={e => setText(e.target.value)}
          placeholder={openFolder ? `Add a note to ${openFolder.name || 'this folder'}…` : "What's on your mind?"}
          style={{ flex:1, fontSize:13, padding:'11px 14px', borderRadius:12, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none', lineHeight:1.5 }} />
        <button onClick={addThought} disabled={!canPin}
          style={{ background: canPin ? 'linear-gradient(135deg, #F7DDB0, #FBD1DE)' : '#E5E7EB', color: canPin ? '#5A4030' : '#9CA3AF', border:'none', borderRadius:12, padding:'11px 18px', fontSize:13, fontWeight:700, cursor: canPin ? 'pointer' : 'default', fontFamily:'DM Sans,sans-serif', whiteSpace:'nowrap' }}>
          + Pin it
        </button>
      </div>
      <div style={{ marginBottom:14 }}>
        {folders.length > 0 && <label style={{ display:'inline-flex', alignItems:'center', gap:6, marginBottom:6, fontSize:12 }}>
          Folder (optional)
          <select value={folders.some(f => f.id === (draftFolder ?? openFolder?.id)) ? (draftFolder ?? openFolder?.id) : ''}
            onChange={e => setDraftFolder(e.target.value)} style={{ maxWidth:180, minHeight:36 }}>
            <option value="">No folder</option>
            {folders.map(f => <option key={f.id} value={f.id}>{f.name || 'Folder'}</option>)}
          </select>
        </label>}
        <PhotoPicker photos={draftPhotos} onChange={changeDraftPhotos} label="Choose photo" offerCamera />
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
                setText(now => [photoText.trim(), now.trim()].filter(Boolean).join('\n\n'))
                setPhotoText(null)
              }}>Use draft</button>
              <button type="button" onClick={() => setPhotoText(null)}>Discard</button>
            </div>
          </div>}
        </div>}
        {pinMessage && <small role="status">{pinMessage}</small>}
      </div>

      {/* Controls: search · view · sort */}
      <div style={{ display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center' }}>
        <div style={{ position:'relative', flex:1, minWidth:160 }}>
          <span style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', fontSize:13, color:'var(--muted)', display:'inline-flex' }}><InlineIcon id="search" size={13} /></span>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search thoughts…"
            style={{ width:'100%', fontSize:13, padding:'8px 12px 8px 32px', borderRadius:20, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none' }} />
        </div>
        <button style={tabBtn(view==='board')} onClick={() => setView('board')}><InlineIcon id="paperclip" /> Board</button>
        <button style={tabBtn(view==='list')} onClick={() => setView('list')}>☰ List</button>
        {!openFolder && (
          <button onClick={addFolder}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
            <InlineIcon id="folder" /> New folder
          </button>
        )}
        {asList && (
          <button onClick={() => setSortDir(d => d === 'new' ? 'old' : 'new')}
            style={{ fontSize:11, padding:'5px 12px', borderRadius:20, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
            {sortDir === 'new' ? '↓ Newest first' : '↑ Oldest first'}
          </button>
        )}
      </div>

      {!loaded ? (
        <div style={{ textAlign:'center', padding:'40px 0', color:'var(--muted)', fontSize:13 }}>Loading your board…</div>
      ) : sorted.length === 0 && shownFolders.length === 0 ? (
        <div style={{ background:'white', borderRadius:12, border:'1px solid var(--border)', padding:28, textAlign:'center' }}>
          <div style={{ marginBottom:8, color:'var(--muted)' }}><InlineIcon id="note" size={30} /></div>
          <div style={{ fontSize:13, color:'var(--muted)' }}>
            {q ? 'No thoughts match your search.' : openFolder ? 'This folder is empty — add a note above, or drag one onto it from the board.' : 'Nothing here yet — jot your first thought above.'}
          </div>
        </div>
      ) : !asList ? (
        // ── Scattered board ──
        <div ref={boardRef} style={{
          position:'relative', minHeight:`max(64vh, ${tallest + 40}px)`, borderRadius:16, overflow:'hidden',
          border:'1px solid #D8C7A8',
          background:'repeating-linear-gradient(45deg, #E9D8B8 0 2px, #E4D2AE 2px 4px), radial-gradient(circle at 50% 40%, #EAD9B9, #DFC9A2)',
          boxShadow:'inset 0 2px 18px rgba(120,95,50,.28)',
          padding:8,
        }}>
          {shownFolders.map(f => {
            const dragging = dragId === f.id
            return (
              <div key={f.id} data-folder-id={f.id} role="button" aria-label={`Open folder ${f.name}`}
                onPointerDown={e => startDrag(e, 'folder', f)}
                style={{ position:'absolute', width:124,
                  left:`min(${f.x}%, calc(100% - 132px))`, top:`min(${f.y}%, calc(100% - 100px))`,
                  touchAction:'none', cursor: dragging ? 'grabbing' : 'pointer', zIndex: dragging ? 5 : 1 }}>
                <FolderTile f={f} count={countIn(f.id)} />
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
                  <Sticky t={t} {...stickyProps} />
                </div>
              </Spot>
            )
          })}
        </div>
      ) : (
        // ── Sorted list ── (hold a note and each shows a ×; on the board a hold picks it up)
        <><PickerRemoveBar mode={removing} /><div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(150px, 1fr))', gap:10 }}>
          {shownFolders.map(f => (
            <HoldRow key={f.id} role="button" aria-label={`Open folder ${f.name}`} onHold={() => deleteFolder(f)}
              onClick={() => { setOpenId(f.id); setQuery(''); setDraftFolder(null) }} style={{ cursor:'pointer' }}>
              <FolderTile f={f} count={countIn(f.id)} compact />
            </HoldRow>
          ))}
          {sorted.map(t => (
            <HoldRow key={t.id} data-testid="thought-row" mode={removing}>{control =>
              <Sticky t={t} {...stickyProps} control={control} compact folderName={searchingAll ? folderOf(t)?.name : undefined}
                style={{ minHeight:96, height:'100%', boxSizing:'border-box' }} />}</HoldRow>
          ))}
        </div></>
      )}

      {/* Move a note: pick a folder, make a new one, or put it back on the board */}
      {filing && (
        <div className="mind-scrim" onClick={() => { setFiling(null); setNewName('') }} style={{ zIndex:1200 }}>
          <div className="mind-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Move to a folder">
            <SheetHead title="Move this note to…" onClose={() => { setFiling(null); setNewName('') }} />
            <div className="sheet-picks list">
            {folderOf(filing) && (
              <button onClick={() => fileNote(filing.id, null)}><InlineIcon id="paperclip" /> The board (out of its folder)</button>
            )}
            {folders.filter(f => f.id !== folderOf(filing)?.id).map(f => (
              <button key={f.id} onClick={() => fileNote(filing.id, f.id)}><InlineIcon id="folder" /> {f.name || 'Folder'}</button>
            ))}
            </div>
            <div style={{ display:'flex', gap:6, marginTop:10 }}>
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="New folder name"
                onKeyDown={e => { if (e.key === 'Enter' && newName.trim()) fileNote(filing.id, makeFolder(newName).id) }}
                style={{ flex:1, minWidth:0, fontSize:13, padding:'9px 12px', borderRadius:10, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none' }} />
              <button type="button" className="rail-log sheet-beside" disabled={!newName.trim()} onClick={() => fileNote(filing.id, makeFolder(newName).id)}>Create</button>
            </div>
          </div>
        </div>
      )}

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
