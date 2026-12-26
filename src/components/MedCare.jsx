// src/components/MedCare.jsx
// ─────────────────────────────────────────────────────────────
// The two places medications get extra care:
//
//   • <MedSkipSheet> — un-tick a med and one line asks whether you skipped it.
//     "Add a note" opens a sheet for a reason ("ran out", "felt sick") and how
//     you are; it's filed as that day's note on the med, marked skipped.
//   • useMedNotes — anything you wrote that reads like a med problem ("ran out
//     of Novaline", "need a refill") stays on Today's lines until you say it's
//     handled.
// ─────────────────────────────────────────────────────────────
import { NOT_DONE_LABEL } from '../lib/notDone.js'
import { useEffect, useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import PromptCheckIn from './PromptCheckIn.jsx'
import { loadLifelog, snapshot, medAlerts, clearMedAlert, setDayNote, getDayNote } from '../lib/lifelog.js'
import { useLifelogVersion } from './DayNote.jsx'
import DoseTime from './DoseTime.jsx'
import DoseCant from './DoseCant.jsx'
import { doseLabel } from '../lib/doseTime.js'
import { takeNow } from '../lib/medCheck.js'
import { called } from '../lib/callYou.js'
import { noteKey } from '../lib/lifelogPure.js'

export const MED_SKIPPED_EVENT = 'bloom-med-skipped'
export function announceMedSkip(detail) {
  try { window.dispatchEvent(new CustomEvent(MED_SKIPPED_EVENT, { detail })) } catch {}
}

// "Can't take it" was tapped: said once, with why if you like, then Done. It
// goes away by itself if you undo it.
const cantNote = (dose) => { const n = snapshot().dayNotes[noteKey(dose.date, dose.id)]; return n?.unavailable ? n : null }
function CantCard({ dose, onAnswer, onDone }) {
  useLifelogVersion()
  const note = cantNote(dose)
  useEffect(() => { if (note) return; const t = setTimeout(onDone, 300); return () => clearTimeout(t) }, [!note])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!note) return null
  return (
    <section className="med-due" data-testid="med-cant-said" aria-label="Medication reminder">
      <DoseCant dose={dose} reason={note.unavailableReason} onReason={r => onAnswer(dose, 'reason', r)} later="If you take it later, record when in Details. ">
        <button type="button" data-testid="med-cant-done" onClick={onDone}>Done</button>
      </DoseCant>
    </section>
  )
}

export function MedSkipSheet({ checkInProps, saveCheckIn, onAnswer }) {
  const [skip, setSkip] = useState(null)   // { taskId, date, title }
  const [noting, setNoting] = useState(false)   // the note sheet, only when you ask for it
  const [cant, setCant] = useState(null)
  useEffect(() => {
    const h = (e) => {
      const d = e.detail || {}
      if (!d.taskId || !d.date) return
      setSkip(d); setNoting(false); setCant(null)
    }
    window.addEventListener(MED_SKIPPED_EVENT, h)
    return () => window.removeEventListener(MED_SKIPPED_EVENT, h)
  }, [])
  // Left alone, it goes before the card asks about the same dose (App.jsx, an hour).
  useEffect(() => { if (!skip || noting) return; const t = setTimeout(() => setSkip(null), 59 * 60000); return () => clearTimeout(t) }, [skip, noting])
  if (cant) return <CantCard dose={cant} onAnswer={onAnswer} onDone={() => setCant(null)} />
  if (!skip) return null
  const mark = () => { setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {}); setSkip(null) }
  if (!noting) return (
    <section className="med-due" data-testid="med-unticked">
      <p>{skip.title || 'Your medication'} isn’t ticked now.</p>
      <div className="med-answers">
        <button type="button" data-testid="med-unticked-skip" onClick={mark}>{NOT_DONE_LABEL}</button>
        <button type="button" data-testid="med-unticked-not" onClick={() => setSkip(null)}>Not yet</button>
        <button type="button" data-testid="med-unticked-cant" onClick={() => { const dose = { id: skip.taskId, date: skip.date, title: skip.title }; onAnswer(dose, 'cant'); setCant(dose); setSkip(null) }}>Can’t take it</button>
        <button type="button" data-testid="med-unticked-note" onClick={() => setNoting(true)}>Add a note</button>
      </div>
    </section>
  )
  return <MedSkipCheckIn key={`${skip.date}:${skip.taskId}`} skip={skip} onClose={() => setSkip(null)}
    checkInProps={checkInProps} saveCheckIn={saveCheckIn} />
}

function MedSkipCheckIn({ skip, checkInProps, saveCheckIn, onClose }) {
  const [text, setText] = useState(null)
  const [previous, setPrevious] = useState(null)
  useEffect(() => {
    let live = true
    getDayNote(skip.date, skip.taskId).then(note => { if (live) setPrevious(note) }).catch(() => {})
    return () => { live = false }
  }, [skip.date, skip.taskId])
  const save = (moments, how) => {
    const mood = moments.find(m => !m.aboutAt && m.mood)?.mood ?? moments.find(m => m.mood)?.mood
    setDayNote(skip.date, skip.taskId, {
      skipped: true, takenAt: null, ...(mood ? { mood: mood.mood } : {}), text: (text ?? previous?.text ?? '').trim(),
    }, { title: skip.title }).catch(() => {})
    saveCheckIn(moments, { kind: 'med', about: `Didn’t get to ${skip.title || 'medication'}` }, { ...how, undo: () => {
      setDayNote(skip.date, skip.taskId, { skipped: !!previous?.skipped, takenAt: previous?.takenAt ?? null, mood: previous?.mood ?? null, text: previous?.text || '',
        ...(previous?.unavailable ? { unavailable: true, unavailableReason: previous.unavailableReason || null } : {}) }, { title: skip.title }).catch(() => {})
    } })
    onClose()
  }
  const justMark = () => {
    setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {})
    onClose()
  }
  return <PromptCheckIn title="How are you, right now?" reason={`${skip.title || 'Your medication'}: ${NOT_DONE_LABEL.toLowerCase()}.`}
    pastAt={skip.aboutAt} testId="med-skip-sheet" scrimClass="med-check-in" checkInProps={checkInProps}
    onSave={save} onLater={justMark} allowEmpty={!!(text ?? previous?.text ?? '').trim()}
    extra={<textarea className="rail-note" value={text ?? previous?.text ?? ''} onChange={e => setText(e.target.value)}
      rows={2} aria-label="Medication note" placeholder="Medication note (optional)" />} />
}

// Each one still open, for the lines above today's timeline (Today.jsx).
export function useMedNotes() {
  useLifelogVersion()
  const [ready, setReady] = useState(false)
  useEffect(() => { loadLifelog().then(() => setReady(true)).catch(() => {}) }, [])
  return ready ? medAlerts(snapshot()).map(a => ({ ...a, clear: () => clearMedAlert(a.id) })) : []
}

// <MedDue> — a dose whose time has passed with no answer (lib/medCheck.js). It
// stays at the top until it's answered, and never covers the day. "Not yet"
// waits an hour. One dose at a time, oldest first. Nothing is assumed: a dose
// with no answer is only unanswered, and "Taken" saves the answer at once
// without a time. Then the same card asks when, and Done leaves that unknown.
// "Can't take it" leaves the dose open: not taken, not skipped, not asked about
// again. If you take it later, its details add that to this same dose.
const clock12 = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function MedDue({ nick = '', movedTo = () => null, onPutBack, pending = [], isTaken = () => true, onAnswer, onLater, onTime }) {
  const [cant, setCant] = useState(null)
  const [when, setWhen] = useState(null)   // the dose just ticked, while its time can be added
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 4000); return () => clearTimeout(t) }, [said])
  if (when && isTaken(when)) return (
    <section className="med-due" data-testid="med-when" aria-label="When you took it">
      <p><InlineIcon id="capsule" size={16} /> <strong>{when.title || 'Your meds'}</strong>: Taken ✓. Want to add when?</p>
      <DoseTime key={`${when.date}_${when.id}`} error={error} onDone={() => setWhen(null)}
        onPick={at => { setError(''); onTime(when, at).then(() => { setSaid(doseLabel({ done: true, note: { takenAt: at }, date: when.date })); setWhen(null) }).catch(() => setError('Couldn’t save that time. Try again.')) }} />
    </section>
  )
  if (cant) return <CantCard dose={cant} onAnswer={onAnswer} onDone={() => setCant(null)} />
  const dose = pending[0]
  if (!dose) return said ? <section className="med-due" data-testid="med-said" role="status"><p>{said}</p></section> : null
  const moved = movedTo(dose)
  const due = `${dose.yesterday ? 'yesterday' : 'today'}${dose.time ? ` at ${clock12(dose.dueMs)}` : ''}`
  return (
    <section className="med-due" data-testid="med-due" aria-label="Medication reminder">
      <span className="med-orb" aria-hidden="true"><InlineIcon id="capsule" size={22} /></span>
      <h2 className="med-ask" data-testid="med-please">{takeNow(dose) ? called('Please take your meds.', nick) : dose.title || 'Your meds'}</h2>
      <p className="med-plan">{takeNow(dose) ? `${dose.title || 'Your meds'}, planned` : 'Planned'} <span className="nb">{due}</span>{moved != null && <>, <span className="nb">moved to {clock12(moved)}</span></>}{pending.length > 1 ? ` (1 of ${pending.length})` : ''}{moved != null && <> <button type="button" className="mind-link inline nb" data-testid="med-put-back" onClick={() => onPutBack(dose)}>Put it back</button></>}</p>
      <div className="med-answers">
        <button type="button" className="yes" data-testid="med-took" onClick={() => { setError(''); setWhen(dose); onAnswer(dose, 'took') }}>Taken</button>
        <button type="button" data-testid="med-later" onClick={() => onLater(dose)}>Not yet</button>
        <button type="button" className="quiet" data-testid="med-skip" onClick={() => onAnswer(dose, 'skip')}>{NOT_DONE_LABEL}</button>
        <button type="button" className="quiet" data-testid="med-cant" onClick={() => { onAnswer(dose, 'cant'); setCant(dose) }}>{dose.yesterday ? 'Couldn’t take it' : 'Can’t take it'}</button>
      </div>
    </section>
  )
}
