// src/components/Journal.jsx
// ─────────────────────────────────────────────────────────────
// The thought journal: a quick place to put down whatever's on your mind. Each
// entry is stamped with the time you wrote it and where you were, and can
// carry a mood and photos. Entries feed Informatics and the ✨ assistant
// ("what was I thinking about at work this week?").
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { Glyph } from '../lib/glyphs.jsx'
import GrowField from './GrowField.jsx'
import { getJournal, addJournalEntry, changeJournalEntry, deleteJournalEntry, placeNow } from '../lib/lifelog.js'
import { MOODS, moodMeta } from '../lib/wellness.js'
import { savePhotos } from '../lib/photos.js'
import { PhotoPicker, PhotoStrip } from './PhotoAttach.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { HoldRow } from './PickerRemove.jsx'

export function fmtStamp(iso) {
  const d = new Date(iso)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(d); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today - day) / 86400000)
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (diff === 0) return `Today ${t}`
  if (diff === 1) return `Yesterday ${t}`
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + t
}

const DRAFT_KEY = 'bloom_journal_draft'
function readDraft() { try { const v = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
function writeDraft(d) {
  try {
    if (!d || (!String(d.text || '').trim() && d.mood == null && !(d.photos || []).length)) { localStorage.removeItem(DRAFT_KEY); return }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)) }
    // Photos can be too big to keep: the words matter most, so keep those.
    catch { localStorage.setItem(DRAFT_KEY, JSON.stringify({ text: d.text, mood: d.mood })) }
  } catch {}
}

// The five moods, for a new thought and for one being changed.
function MoodChips({ value, onChange, snug = false }) {
  return (
    <div style={{ display:'flex', gap:snug ? 4 : 6, flexWrap:'wrap', marginTop:10 }} role="group" aria-label="Mood (optional)">
      {MOODS.map(m => (
        <button key={m.v} type="button" onClick={() => onChange(value === m.v ? null : m.v)} aria-pressed={value === m.v}
          style={{ padding:snug ? '6px 10px' : '6px 12px', borderRadius:14, fontSize:12.5, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif',
            border: value === m.v ? '1px solid transparent' : '1px solid var(--border)', background: value === m.v ? m.color : 'white', color:'var(--text)' }}>{m.label}</button>
      ))}
    </div>
  )
}

// `reading`: opened to look back, so the keyboard stays down.
export default function Journal({ onClose, reading = false }) {
  const v = useLifelogVersion()
  const [entries, setEntries] = useState([])
  // What you were writing is kept on this device as you type, so closing the
  // sheet, a reload, an app update or a dropped connection never loses it. It
  // is cleared only when the thought is saved (or you empty it yourself).
  const draft0 = readDraft()
  const [text, setText] = useState(draft0.text || '')
  const [mood, setMood] = useState(draft0.mood ?? null)
  const [photos, setPhotos] = useState(Array.isArray(draft0.photos) ? draft0.photos : [])   // data URLs until saved
  useEffect(() => { writeDraft({ text, mood, photos }) }, [text, mood, photos])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState(null)
  const where = placeNow()

  useEffect(() => { getJournal().then(j => setEntries(j || [])).catch(() => {}) }, [v])

  // Changing one already saved: its words and mood, right in its own card. It's
  // kept when you leave the box, pick a mood, tap Save, or close the sheet or
  // Bloom, so nothing typed is lost. Emptied words aren't kept; ✕ deletes.
  const [edit, setEdit] = useState(null)   // { id, text, mood }
  const [note, setNote] = useState(null)   // { id, copied } or { id, err }
  const editing = useRef(null), kept = useRef(null), sending = useRef(null), noteTimer = useRef(0)
  const change = (next) => { editing.current = next; setEdit(next) }
  // Sent at once, but it only counts as kept when the save has gone through. Asked
  // again for the same words while that's under way, it waits for that same save.
  const keep = () => {
    const e = editing.current, last = sending.current || kept.current
    if (!e || !last || e.id !== last.id) return Promise.resolve(true)
    const next = { id: e.id, text: e.text.trim() || last.text, mood: e.mood }
    if (next.text === last.text && next.mood === last.mood) return last.done || Promise.resolve(true)
    sending.current = next
    next.done = changeJournalEntry(e.id, { text: next.text, mood: next.mood }).then(() => {
      if (sending.current === next) { sending.current = null; kept.current = { id: next.id, text: next.text, mood: next.mood } }
      return true
    }, () => {
      if (sending.current === next) { sending.current = null; setNote({ id: e.id, err: 'Couldn’t save that. Check your connection and try again.' }) }
      return false
    })
    return next.done
  }
  // True once everything typed is saved, including anything typed while it saved.
  const settle = async () => {
    for (let e; (e = editing.current);) { if (!await keep()) return false; if (editing.current === e) return true }
    return true
  }
  const startEdit = async (j) => {
    if (editing.current?.id === j.id || !await settle()) return
    setConfirmDel(null); setNote(null)
    kept.current = { id: j.id, text: j.text || '', mood: j.mood ?? null }
    change({ ...kept.current })
  }
  const finishEdit = async () => { const id = editing.current?.id; if (await settle() && editing.current?.id === id) { setNote(null); change(null) } }
  const keepNow = useRef(keep); keepNow.current = keep
  useEffect(() => {
    const leaving = () => { keepNow.current() }
    const hidden = () => { if (document.hidden) leaving() }
    window.addEventListener('pagehide', leaving); document.addEventListener('visibilitychange', hidden)
    return () => { window.removeEventListener('pagehide', leaving); document.removeEventListener('visibilitychange', hidden); clearTimeout(noteTimer.current); leaving() }
  }, [])
  const copy = async (j) => {
    clearTimeout(noteTimer.current)
    try {
      await navigator.clipboard.writeText(j.text)
      setNote({ id: j.id, copied: true }); noteTimer.current = setTimeout(() => setNote(null), 1800)
    } catch { setNote({ id: j.id, err: 'Couldn’t copy. Tap the pencil to select the words yourself.' }) }
  }

  const canSave = !!text.trim() || photos.length > 0
  const save = async () => {
    if (!canSave || busy) return
    setBusy(true); setErr('')
    try {
      const ids = photos.length ? savePhotos(photos) : []
      await addJournalEntry({ text, photos: ids, mood })
      setText(''); setMood(null); setPhotos([]); writeDraft(null)
    } catch (e) {
      setErr('Couldn’t save that — check your connection and try again.')
    } finally { setBusy(false) }
  }

  return (
    <div className="mind-scrim" onClick={onClose} style={{ zIndex:640 }}>
      <div className="mind-sheet" onClick={e => e.stopPropagation()} data-testid="journal-sheet" style={{ padding:0 }}>
        <div style={{ background:'linear-gradient(135deg,#F3D9A4,#E9C7D6)', padding:'16px 18px 18px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ fontSize:11, letterSpacing:1.5, textTransform:'uppercase', color:'rgba(0,0,0,.55)', fontWeight:700 }}>Thought journal</span>
            <button onClick={onClose} aria-label="Close" className="rail-sheet-close">×</button>
          </div>
          <div style={{ fontSize:26, lineHeight:1.1, fontWeight:600, color:'#3b2a17', marginTop:6, fontFamily:"'Cormorant Garamond', Georgia, serif" }}><InlineIcon id="thought" /> What’s on your mind?</div>
          <div style={{ fontSize:12, color:'rgba(0,0,0,.6)', marginTop:4 }}>
            Stamped {new Date().toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })}{where ? ` · at ${where}` : ''}
          </div>
        </div>

        <div style={{ padding:'14px 14px calc(20px + env(safe-area-inset-bottom))' }}>
          <textarea value={text} onChange={e => setText(e.target.value)} autoFocus={!reading} rows={4}
            placeholder="Anything at all. Nobody else sees this."
            style={{ width:'100%', fontSize:15, padding:'12px 14px', borderRadius:12, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none', lineHeight:1.55, resize:'vertical', background:'white', color:'var(--text)', boxSizing:'border-box' }} />
          <MoodChips value={mood} onChange={setMood} />
          <div style={{ marginTop:10 }}><PhotoPicker photos={photos} onChange={setPhotos} /></div>
          {err && <div style={{ fontSize:12, color:'#B42318', marginTop:8 }}>{err}</div>}
          <button onClick={save} disabled={!canSave || busy} data-testid="journal-save" className="rail-log">
            {busy ? 'Saving…' : 'Save'}
          </button>

          {entries.length > 0 && (
            <div style={{ marginTop:20 }}>
              <div style={{ fontSize:11, letterSpacing:1.2, textTransform:'uppercase', color:'var(--muted)', fontWeight:700, marginBottom:8 }}>Recent</div>
              {entries.slice(0, 30).map(j => (
                <HoldRow key={j.id} data-testid="journal-entry" onHold={() => { if (edit?.id !== j.id) setConfirmDel(j.id) }} onClick={() => { if (confirmDel !== j.id) startEdit(j) }} style={{ background:'white', border:'1px solid var(--border)', borderRadius:12, padding:'10px 12px', marginBottom:8 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8, fontSize:11, color:'var(--muted)' }}>
                    <span>{fmtStamp(j.at)}{j.place ? ` · ${j.place}` : ''}{j.mood ? ` · ${moodMeta(j.mood).label}` : ''}</span>
                    {edit?.id === j.id ? (
                      <button type="button" className="jr-save" data-testid="journal-edit-save" onClick={finishEdit}>Save</button>
                    ) : confirmDel === j.id ? (
                      <span style={{ display:'inline-flex', gap:8 }}>
                        <button onClick={() => setConfirmDel(null)} style={{ border:'none', background:'none', color:'var(--muted)', fontSize:11, cursor:'pointer', padding:0 }}>Keep</button>
                        <button onClick={() => { deleteJournalEntry(j.id); setConfirmDel(null) }} style={{ border:'none', background:'none', color:'#B42318', fontSize:11, fontWeight:700, cursor:'pointer', padding:0 }}>Delete</button>
                      </span>
                    ) : (
                      <span className="jr-acts">
                        {j.text && <button type="button" onClick={() => copy(j)} aria-label={note?.id === j.id && note.copied ? 'Copied' : 'Copy thought'} data-testid="journal-copy"><Glyph id={note?.id === j.id && note.copied ? 'check' : 'copy'} size={15} /></button>}
                        <button type="button" onClick={() => startEdit(j)} aria-label="Edit thought" data-testid="journal-edit"><Glyph id="pencil" size={15} /></button>
                        <button type="button" onClick={() => setConfirmDel(j.id)} aria-label="Delete thought">✕</button>
                      </span>
                    )}
                  </div>
                  {edit?.id === j.id ? <>
                    <GrowField value={edit.text} onChange={e => change({ ...edit, text: e.target.value })} onBlur={keep} autoFocus aria-label="Thought"
                      onFocus={e => { const n = e.target.value.length; e.target.setSelectionRange(n, n) }}
                      style={{ width:'100%', fontSize:14, lineHeight:1.5, marginTop:4, padding:0, border:'none', outline:'none', background:'transparent', color:'var(--text)', fontFamily:'inherit' }} />
                    <MoodChips snug value={edit.mood} onChange={m => { change({ ...edit, mood: m }); keep() }} />
                  </> : j.text && <div style={{ fontSize:14, color:'var(--text)', lineHeight:1.5, marginTop:4, whiteSpace:'pre-wrap', wordBreak:'break-word' }}>{j.text}</div>}
                  {note?.id === j.id && note.err && <div role="alert" style={{ fontSize:12, color:'#B42318', marginTop:6 }}>{note.err}</div>}
                  {j.photos?.length > 0 && <div style={{ marginTop:6 }}><PhotoStrip ids={j.photos} /></div>}
                </HoldRow>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
