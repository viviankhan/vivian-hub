// src/components/MedCare.jsx
// ─────────────────────────────────────────────────────────────
// The two places medications get extra care:
//
//   • <MedSkipSheet> — un-tick a med and one line asks whether you skipped it.
//     "Add a note" opens a sheet for a reason ("ran out", "felt sick") and how
//     you are; it's filed as that day's note on the med, marked skipped.
//   • <MedAlerts> — anything you wrote that reads like a med problem ("ran out
//     of Lexapro", "need a refill") stays pinned at the top of Today until you
//     say it's handled.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import PromptCheckIn from './PromptCheckIn.jsx'
import { loadLifelog, snapshot, medAlerts, clearMedAlert, setDayNote, getDayNote } from '../lib/lifelog.js'
import { useLifelogVersion } from './DayNote.jsx'
import DoseTime from './DoseTime.jsx'
import { doseLabel } from '../lib/doseTime.js'

export const MED_SKIPPED_EVENT = 'bloom-med-skipped'
export function announceMedSkip(detail) {
  try { window.dispatchEvent(new CustomEvent(MED_SKIPPED_EVENT, { detail })) } catch {}
}

export function MedSkipSheet({ checkInProps, saveCheckIn }) {
  const [skip, setSkip] = useState(null)   // { taskId, date, title }
  const [noting, setNoting] = useState(false)   // the note sheet, only when you ask for it
  useEffect(() => {
    const h = (e) => {
      const d = e.detail || {}
      if (!d.taskId || !d.date) return
      setSkip(d); setNoting(false)
    }
    window.addEventListener(MED_SKIPPED_EVENT, h)
    return () => window.removeEventListener(MED_SKIPPED_EVENT, h)
  }, [])
  if (!skip) return null
  const mark = () => { setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {}); setSkip(null) }
  if (!noting) return (
    <section className="med-due" data-testid="med-unticked">
      <p>{skip.title || 'Your medication'} isn’t ticked now. Did you skip it?</p>
      <div className="work-off-actions">
        <button type="button" data-testid="med-unticked-skip" onClick={mark}>Skipped</button>
        <button type="button" data-testid="med-unticked-not" onClick={() => setSkip(null)}>Not yet</button>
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
  const save = moments => {
    const mood = moments.find(m => !m.aboutAt && m.mood)?.mood ?? moments.find(m => m.mood)?.mood
    setDayNote(skip.date, skip.taskId, {
      skipped: true, takenAt: null, ...(mood ? { mood: mood.mood } : {}), text: (text ?? previous?.text ?? '').trim(),
    }, { title: skip.title }).catch(() => {})
    saveCheckIn(moments, { kind: 'med', about: `Skipped ${skip.title || 'medication'}` })
    onClose()
  }
  const justMark = () => {
    setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {})
    onClose()
  }
  return <PromptCheckIn title="How are you, right now?" reason={`Skipped ${skip.title || 'your medication'}.`}
    pastAt={skip.aboutAt} testId="med-skip-sheet" scrimClass="med-check-in" checkInProps={checkInProps}
    onSave={save} onLater={justMark} allowEmpty={!!(text ?? previous?.text ?? '').trim()}
    extra={<textarea className="rail-note" value={text ?? previous?.text ?? ''} onChange={e => setText(e.target.value)}
      rows={2} aria-label="Medication note" placeholder="Medication note (optional)" />} />
}

export function MedAlerts() {
  useLifelogVersion()
  const [ready, setReady] = useState(false)
  useEffect(() => { loadLifelog().then(() => setReady(true)).catch(() => {}) }, [])
  if (!ready) return null
  const alerts = medAlerts(snapshot())
  if (!alerts.length) return null
  return (
    <div data-testid="med-alerts" style={{ margin:'0 0 12px', display:'flex', flexDirection:'column', gap:8 }}>
      {alerts.slice(0, 3).map(a => (
        <div key={a.id} style={{ display:'flex', gap:10, alignItems:'flex-start', background:'#FFF4E5', border:'1px solid #F5C98B', borderRadius:14, padding:'10px 12px' }}>
          <span aria-hidden="true" style={{ lineHeight:1.3 }}><InlineIcon id="capsule" size={16} /></span>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:13.5, color:'#5B3A0E', fontWeight:600, lineHeight:1.4, wordBreak:'break-word' }}>{a.text}</div>
            <div style={{ fontSize:11, color:'#8A6A3A', marginTop:2 }}>
              {a.title} · {new Date(a.at).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })}
            </div>
          </div>
          <button type="button" onClick={() => clearMedAlert(a.id)}
            style={{ border:'1px solid #E8B36B', background:'white', color:'#8A5A12', borderRadius:10, padding:'5px 10px', fontSize:12, fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif', flexShrink:0 }}>Handled</button>
        </div>
      ))}
      {alerts.length > 3 && <div style={{ fontSize:11, color:'#8A6A3A' }}>+{alerts.length - 3} more — ask the assistant “what med problems have I noted?”</div>}
    </div>
  )
}

// <MedDue> — a dose whose time has passed with no answer (lib/medCheck.js). It
// stays at the top until it's answered, and never covers the day. "Not yet"
// waits an hour. One dose at a time, oldest first. Nothing is assumed: a dose
// with no answer is only unanswered, and "Taken" saves the answer at once
// without a time. Then the same card asks when, and Done leaves that unknown.
const clock12 = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function MedDue({ pending = [], isTaken = () => true, onAnswer, onLater, onTime }) {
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
  const dose = pending[0]
  if (!dose) return said ? <section className="med-due" data-testid="med-said" role="status"><p>{said}</p></section> : null
  const due = `${dose.yesterday ? 'yesterday' : 'today'}${dose.time ? ` at ${clock12(dose.dueMs)}` : ''}`
  return (
    <section className="med-due" data-testid="med-due" aria-label="Medication reminder">
      <p><InlineIcon id="capsule" size={16} /> <strong>{dose.title || 'Your meds'}</strong>, planned {due}{pending.length > 1 ? ` (1 of ${pending.length})` : ''}</p>
      <div className="work-off-actions">
        <button type="button" data-testid="med-took" onClick={() => { setError(''); setWhen(dose); onAnswer(dose, 'took') }}>Taken</button>
        <button type="button" data-testid="med-later" onClick={() => onLater(dose)}>Not yet</button>
        <button type="button" data-testid="med-skip" onClick={() => onAnswer(dose, 'skip')}>Skipped</button>
      </div>
    </section>
  )
}
