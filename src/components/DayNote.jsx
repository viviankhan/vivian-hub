// src/components/DayNote.jsx
// ─────────────────────────────────────────────────────────────
// The note for one task on one day: what it was like, how you felt, and
// photos. It shows in the task's sheet only once there is something in it.
// Empty, it's nothing: the blob is what asks how things went (Vivian,
// 2026-12-27, of the empty box: "pointless as hell"). It saves as you type (it
// isn't part of the task, so it never waits for Save).
// What's written here is what the ✨ assistant reads back when you ask
// "how did jogging feel?".
// ─────────────────────────────────────────────────────────────
import { NOT_DONE_LABEL } from '../lib/notDone.js'
import { useEffect, useRef, useState } from 'react'
import { getDayNote, setDayNote, snapshot, LIFELOG_EVENT } from '../lib/lifelog.js'
import { cloudFill, MoodCloud } from '../lib/critters.jsx'
import { MOODS } from '../lib/wellness.js'
import { PhotoAttacher } from './PhotoAttach.jsx'
import { MovePhotoIcon, PhotoFace } from './PhotoFace.jsx'
import { taskPhoto } from '../lib/photoFace.js'
import { GuessedWhy } from './MissWhy.jsx'
import DoseTime from './DoseTime.jsx'
import DoseCant, { sendDoseAnswer } from './DoseCant.jsx'
import { doseLabel } from '../lib/doseTime.js'
import { doseRecords, doseAnswer, doseId, ownDoseSteps } from '../lib/doseRecords.js'
import { getCompletions, getRecurringTasks, getRecurringMeta, getLogEntries, getCommitments, getCommitmentMeta } from '../lib/storage.js'
import { withLast } from '../lib/fromLast.js'
import { stepOnDay } from '../lib/stepList.js'
import { dayKey } from '../lib/medCheck.js'

function prettyDay(date) {
  const d = new Date(date + 'T12:00:00')
  const t = new Date(); t.setHours(12, 0, 0, 0)
  const diff = Math.round((t - d) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export default function DayNote({ date, taskId, title = '', time = '', durationMins = null, isMed = false }) {
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState([])
  const [face, setFace] = useState(null), [moving, setMoving] = useState(false)
  const [mood, setMood] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [note, setNote] = useState(null)   // as it was when this opened
  const [saved, setSaved] = useState('')
  const timer = useRef(null)
  const pending = useRef(null)
  const meta = { title, time, durationMins }

  useEffect(() => {
    let live = true
    getDayNote(date, taskId).then(n => {
      if (!live) return
      setNote(n); setText(n?.text || ''); setPhotos(n?.photos || []); setFace(n?.face || null); setMood(n?.mood || null); setLoaded(true)
    })
    return () => { live = false }
  }, [date, taskId])

  const write = (patch) => {
    setDayNote(date, taskId, patch, meta).then(() => setSaved('Saved')).catch(() => setSaved('Couldn’t save — check your connection'))
  }
  const flush = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (pending.current != null) { write({ text: pending.current }); pending.current = null }
  }
  useEffect(() => () => flush(), [])   // closing the sheet keeps the last words

  const onText = (v) => {
    setText(v); setSaved('')
    pending.current = v
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 700)
  }
  const onMood = (v) => { const next = mood === v ? null : v; setMood(next); write({ mood: next }) }
  const onPhotos = (ids) => { setPhotos(ids); write({ photos: ids }) }

  // From what was there when this opened, so clearing the words doesn't take the box away.
  const kept = !!(note?.text?.trim() || note?.mood || note?.photos?.length)
  const icon = taskPhoto(null, { photos, face })
  if (!date || !taskId) return null
  return (<>
    {isMed && <Doses date={date} taskId={taskId} meta={meta} />}
    {!kept && <GuessedWhy note={note} onWrong={() => { setNote({ ...note, why: null }); write({ why: null, whyNot: true }) }} />}
    {kept && <div data-testid="day-note" style={{ marginTop:10, paddingTop:10, borderTop:'1px solid var(--glass-edge)' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:8 }}>
        <div style={{ fontSize:12, fontWeight:700, letterSpacing:.3, color:'var(--muted)', textTransform:'uppercase' }}>
          {prettyDay(date)} · {isMed ? 'How are you doing?' : 'How did it go?'}
        </div>
        <div style={{ fontSize:10.5, color:'var(--muted)' }}>{saved}</div>
      </div>
      {!text.trim() && <GuessedWhy note={note} onWrong={() => { setNote({ ...note, why: null }); write({ why: null, whyNot: true }) }} />}
      <textarea value={text} onChange={e => onText(e.target.value)} onBlur={flush} disabled={!loaded}
        placeholder={isMed ? 'Side effects, ran out, didn’t take it on purpose… anything worth knowing.' : 'What it was like, how you felt, anything you’ll want to remember.'}
        rows={3}
        style={{ width:'100%', fontSize:14, padding:'8px 0 2px', border:'none', background:'transparent', resize:'vertical', lineHeight:1.5, fontFamily:'DM Sans,sans-serif', outline:'none', color:'var(--text)' }} />
      <div className="rail-moods sm" role="group" aria-label="Mood">
        {MOODS.map(m => <button key={m.v} type="button" className={`rail-moodpick ${mood === m.v ? 'on' : ''}`} style={{ '--fx': cloudFill(m.v) }} aria-label={m.label} aria-pressed={mood === m.v} onClick={() => onMood(m.v)}><MoodCloud v={m.v} size={mood === m.v ? 46 : 38} /></button>)}
      </div>
      <PhotoAttacher ids={photos} onChange={onPhotos} label="Add a photo" />
      {/* The first one is this task's icon that day. */}
      {icon && <button type="button" className="face-move" onClick={() => setMoving(true)}><PhotoFace value={icon} size={34} /> Move photo</button>}
      {moving && <MovePhotoIcon value={icon} onClose={() => setMoving(false)} onDone={at => { const next = { id: photos[0], ...at }; setFace(next); write({ face: next }); setMoving(false) }} />}
    </div>}
  </>)
}

// A medication's own lines in its details: one for the medication, and one for
// each step that is a dose of its own that day (a weekly one, say).
function Doses({ date, taskId, meta }) {
  const v = useLifelogVersion()
  const [doses, setDoses] = useState([])
  const [ahead, setAhead] = useState([])   // counted from the last time, and not due this day
  useEffect(() => {
    let live = true
    const load = async () => {
      const [rows, saved, ticks, log, oneOff, extra] = await Promise.all([getRecurringTasks(), getRecurringMeta(), getCompletions(), getLogEntries(), getCommitments(), getCommitmentMeta()])
      const more = withLast({ meta: saved, completions: ticks, dayNotes: snapshot().dayNotes, medIds: { [taskId]: true }, log, commitments: (oneOff || []).map(c => ({ ...c, subtasks: extra?.[c.id]?.subtasks })) })
      const row = (rows || []).find(r => r.id === taskId)
      const found = row ? doseRecords({ recurring: [{ ...row, ...(more || {})[taskId] }], medIds: { [taskId]: true }, from: date, to: date }).map(d => ({ id: doseId(d.taskId, d.stepId), stepId: d.stepId, title: d.title, date })) : []
      const list = found.length ? found : [{ id: taskId, stepId: null, date }]
      const notes = await Promise.all(list.map(d => getDayNote(date, d.id)))
      const next = (step) => { for (let i = 1; i < 60; i++) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + i); const k = dayKey(d); if (stepOnDay(step, k)) return k } return null }
      if (live) setAhead(row && date === dayKey(new Date()) ? ownDoseSteps({ ...row, ...(more || {})[taskId] }).filter(s => s.fromLast && !stepOnDay(s, date)).map(s => ({ id: doseId(taskId, s.id), date, title: s.text, next: next(s) })) : [])
      if (live) setDoses(list.map((d, i) => ({ ...d, title: d.stepId ? d.title : meta.title || d.title, note: notes[i], done: (ticks?.[`${date}_${d.id}`] ?? (d.stepId ? false : ticks?.[taskId])) === true })))
    }
    load().catch(() => {})
    return () => { live = false }
  }, [date, taskId, v])   // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {doses.map(d => <DoseLine key={`${date}_${d.id}`} dose={d} named={doses.length > 1} meta={d.stepId ? { title: d.title } : meta} />)}
    {ahead.map(d => <div key={d.id} className="dose-taken" data-testid="dose-ahead">
      <p><strong>{d.title}: </strong>{d.next ? `next on ${new Date(d.next + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}.` : 'not today.'}</p>
      <div className="work-off-actions"><button type="button" data-testid="dose-took-today" onClick={() => sendDoseAnswer({ id: d.id, date, title: d.title }, 'took')}>I took it today</button></div>
    </div>)}
  </>
}

// You started this dose, or moved it (App.jsx, answerMedCheck).
function movedLine(note) {
  const at = Date.parse(note?.movedTo || note?.startedAt || '')
  if (!Number.isFinite(at)) return ''
  return `You ${note.movedTo ? 'moved this dose to' : 'started this dose'} ${new Date(at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
}

// What is recorded for one dose, and the way to change it, any day later. A
// dose you couldn't take can be marked taken here, at its real time; it stays
// this day's dose, and the days after it don't move.
function DoseLine({ dose, named, meta }) {
  const { id, date, note, done } = dose
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const answer = doseAnswer({ done, note }), label = doseLabel({ done, note, date }), name = named ? <strong>{dose.title}: </strong> : null
  const save = (at) => { setError(''); setDayNote(date, id, { takenAt: at }, meta).then(() => setEditing(false)).catch(() => setError('Couldn’t save that. Try again.')) }
  const say = (what, reason) => sendDoseAnswer({ id, date, title: dose.title || 'Your medication' }, what, reason)
  const took = () => { say('took'); setEditing(true) }
  // Said on the card about a dose that is a step; the task's own shows below.
  const why = String(id).includes('~') && note?.text ? <p data-testid="dose-why">“{note.text}”</p> : null
  const back = <>
    <button type="button" data-testid="dose-took" onClick={took}>I took it</button>
    <button type="button" data-testid="dose-unanswer" onClick={() => say('clear')}>Clear answer</button>
  </>
  if (label) return (
    <div className="dose-taken" data-testid="dose-taken">
      <p>{name}{label}</p>
      {editing ? <DoseTime onPick={save} onDone={() => setEditing(false)} doneLabel={note?.takenAt ? 'Cancel' : 'Done'} error={error} />
        : <div className="work-off-actions">
            <button type="button" data-testid="dose-edit" onClick={() => setEditing(true)}>{note?.takenAt ? 'Change time' : 'Add when'}</button>
            {note?.takenAt && <button type="button" data-testid="dose-clear" onClick={() => save(null)}>Remove time</button>}
          </div>}
    </div>
  )
  if (answer === 'unavailable') return (
    <div className="dose-taken" data-testid="dose-cant">
      <DoseCant dose={dose} reason={note?.unavailableReason} onReason={r => say('reason', r)} inPairs>{back}</DoseCant>
      {why}
    </div>
  )
  return (
    <div className="dose-taken" data-testid={answer ? 'dose-skipped' : 'dose-open'}>
      <p>{name}{answer ? `${NOT_DONE_LABEL}${note?.saidSkipped ? ': skipped' : ''}.` : movedLine(note) || 'No answer yet'}</p>
      {why}
      <div className="work-off-actions">{answer ? back : <button type="button" data-testid="dose-cant-take" onClick={() => say('cant')}>Can’t take it</button>}</div>
    </div>
  )
}

// Re-render hook for anything that shows lifelog data.
export function useLifelogVersion() {
  const [v, setV] = useState(0)
  useEffect(() => {
    const h = () => setV(x => x + 1)
    window.addEventListener(LIFELOG_EVENT, h)
    return () => window.removeEventListener(LIFELOG_EVENT, h)
  }, [])
  return v
}
