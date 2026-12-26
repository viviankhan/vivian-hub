// src/components/MedCare.jsx
// ─────────────────────────────────────────────────────────────
// The two places medications get extra care:
//
//   • <MedSkipSheet> — un-tick a med and one line asks whether you missed it.
//     "Add a note" opens a sheet for a reason ("ran out", "felt sick") and how
//     you are; it's filed as that day's note on the med, marked missed
//     (saved as `skipped`).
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
import { boxNow, doseLabel } from '../lib/doseTime.js'
import { latestMove, takeNow } from '../lib/medCheck.js'
import { called } from '../lib/callYou.js'
import { noteKey } from '../lib/lifelogPure.js'
import { doseClue } from '../lib/doseWhy.js'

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
  // Left alone, it goes before the card asks about the same dose (App.jsx, an hour).
  useEffect(() => { if (!skip || noting) return; const t = setTimeout(() => setSkip(null), 59 * 60000); return () => clearTimeout(t) }, [skip, noting])
  if (!skip) return null
  const mark = () => { setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {}); setSkip(null) }
  if (!noting) return (
    <section className="med-due" data-testid="med-unticked">
      <p>{skip.title || 'Your medication'} isn’t ticked now. Did you miss it?</p>
      <div className="med-answers">
        <button type="button" data-testid="med-unticked-skip" onClick={mark}>Missed</button>
        <button type="button" data-testid="med-unticked-not" onClick={() => setSkip(null)}>No</button>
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
    saveCheckIn(moments, { kind: 'med', about: `Missed ${skip.title || 'medication'}` }, { ...how, undo: () => {
      setDayNote(skip.date, skip.taskId, { skipped: !!previous?.skipped, takenAt: previous?.takenAt ?? null, mood: previous?.mood ?? null, text: previous?.text || '',
        ...(previous?.unavailable ? { unavailable: true, unavailableReason: previous.unavailableReason || null } : {}) }, { title: skip.title }).catch(() => {})
    } })
    onClose()
  }
  const justMark = () => {
    setDayNote(skip.date, skip.taskId, { skipped: true, takenAt: null }, { title: skip.title }).catch(() => {})
    onClose()
  }
  return <PromptCheckIn title="How are you, right now?" reason={`Missed ${skip.title || 'your medication'}.`}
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
// stays at the top until it's answered, and never covers the day. One dose at a
// time, oldest first. Nothing is assumed: a dose with no answer is only
// unanswered, and "Taken" saves the answer at once without a time. Then the same
// card asks when, and Done leaves that unknown. Start now and Reschedule aren't
// answers: it stays that day's dose, and the card asks from then on. After Missed
// it asks if you skipped it or couldn't take it, and why (MissedCard).
const clock12 = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayWord = (ms, now = Date.now()) => {
  const day = (t) => new Date(t).setHours(12, 0, 0, 0), n = Math.round((day(ms) - day(now)) / 86400000)
  return n === 0 ? 'today' : n === -1 ? 'yesterday' : n === 1 ? 'tomorrow' : new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
const UNSURE = <p className="dose-unsure">If you’re unsure about this dose, ask your pharmacist or doctor.</p>

// A new time for the dose: the next whole hour to begin with, and never as late
// as the next dose of the same medication.
function DoseMove({ dose, onMove, onBack }) {
  const last = latestMove(dose)
  const [value, setValue] = useState(() => { const d = new Date(Date.now() + 30 * 60000); d.setHours(d.getHours() + 1, 0, 0, 0); return boxNow(Math.min(d.getTime(), last)) })
  const at = value ? new Date(value).getTime() : NaN
  const wrong = !Number.isFinite(at) ? '' : at <= Date.now() ? 'That time has gone by.' : at > last ? `Pick a time up to ${dayWord(last)} at ${clock12(last)}.` : ''
  return (
    <div className="dose-when" data-testid="med-move">
      <input type="datetime-local" data-testid="med-move-time" aria-label="New time" value={value} min={boxNow()} max={boxNow(last)} onChange={e => setValue(e.target.value)} />
      <div className="work-off-actions">
        <button type="button" data-testid="med-move-save" disabled={!Number.isFinite(at) || !!wrong} onClick={() => onMove(new Date(at).toISOString())}>Reschedule</button>
        <button type="button" data-testid="med-move-back" onClick={onBack}>Back</button>
      </div>
      {wrong && <p role="alert">{wrong}</p>}
    </div>
  )
}

// Missed was tapped: it's saved, and this asks the rest once. Skipped, or you
// couldn't take it (which leaves it open to take later), and why in your own
// words. None of it has to be answered. Something you wrote lately that may be
// why is shown as you wrote it (lib/doseWhy.js), and counts only if you say so.
// The card goes by itself if you undo it.
function MissedCard({ dose, texts, onAnswer, onDone }) {
  useLifelogVersion()
  const [moving, setMoving] = useState(false)
  const note = snapshot().dayNotes[noteKey(dose.date, dose.id)], away = !!note?.unavailable, said = away || !!note?.skipped
  const [why, setWhy] = useState(note?.text || '')
  const [clue] = useState(() => doseClue({ texts, title: dose.title, dueMs: dose.dueMs }))
  useEffect(() => { if (said) return; const t = setTimeout(onDone, 300); return () => clearTimeout(t) }, [said])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!said) return null
  const keep = (text) => { if (text.trim() !== (note?.text || '')) setDayNote(dose.date, dose.id, { text: text.trim() }, { title: dose.title }).catch(() => {}) }
  const notWithMe = note?.unavailableReason === 'notWithMe'
  return (
    <section className="med-due" data-testid="med-missed" aria-label="Medication reminder">
      <p><InlineIcon id="capsule" size={16} /> <strong>{dose.title || 'Your meds'}</strong>: marked missed.</p>
      {moving ? <DoseMove dose={dose} onBack={() => setMoving(false)} onMove={at => { onAnswer(dose, 'move', at); onDone() }} /> : <>
        <div className="med-answers" role="group" aria-label="What happened, if you want to say">
          <button type="button" data-testid="med-said-skipped" aria-pressed={!away && !!note.saidSkipped} onClick={() => onAnswer(dose, 'saidSkip')}>Skipped</button>
          <button type="button" data-testid="med-couldnt" aria-pressed={away} onClick={() => onAnswer(dose, 'cant')}>Couldn’t take it</button>
        </div>
        {away && <div className="work-off-actions"><button type="button" data-testid="med-not-with-me" aria-pressed={notWithMe} onClick={() => onAnswer(dose, 'reason', notWithMe ? null : 'notWithMe')}>Not with me</button></div>}
        {clue && !why && <div className="dose-clue" data-testid="med-clue">
          <p>On {new Date(clue.at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} you wrote: “{clue.text.length > 140 ? clue.text.slice(0, 139).trimEnd() + '…' : clue.text}”</p>
          <button type="button" data-testid="med-clue-yes" onClick={() => { setWhy(clue.text); keep(clue.text) }}>That’s why</button>
        </div>}
        <textarea className="rail-note" data-testid="med-why" rows={2} value={why} onChange={e => setWhy(e.target.value)} onBlur={() => keep(why)} aria-label="Why, if you want to say" placeholder="Why, if you want to say" />
        <div className="work-off-actions">
          {latestMove(dose) > Date.now() + 60000 && <button type="button" data-testid="med-missed-move" onClick={() => setMoving(true)}>Reschedule</button>}
          <button type="button" data-testid="med-missed-done" onClick={() => { keep(why); onDone() }}>Done</button>
        </div>
      </>}
      {(away || moving) && UNSURE}
    </section>
  )
}

export function MedDue({ nick = '', movedTo = () => null, onPutBack, pending = [], isTaken = () => true, texts = [], onAnswer, onTime }) {
  const [when, setWhen] = useState(null)   // the dose just ticked, while its time can be added
  const [moving, setMoving] = useState('')   // the dose whose new time is being picked
  const [missed, setMissed] = useState(null)   // the dose just marked missed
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
  if (missed) return <MissedCard key={`${missed.date}_${missed.id}`} dose={missed} texts={texts} onAnswer={onAnswer} onDone={() => setMissed(null)} />
  const dose = pending[0]
  if (!dose) return said ? <section className="med-due" data-testid="med-said" role="status"><p>{said}</p></section> : null
  const key = `${dose.date}_${dose.id}`, picking = moving === key
  const due = `${dayWord(dose.dueMs)}${dose.time ? ` at ${clock12(dose.dueMs)}` : ''}${dose.startedMs ? `, started at ${clock12(dose.startedMs)}` : dose.movedMs ? `, moved to ${clock12(dose.movedMs)}` : ''}`
  const moved = dose.startedMs || dose.movedMs ? null : movedTo(dose)   // moved to now by Bloom, not by you
  const room = latestMove(dose) > Date.now() + 60000   // once the next one is due, this one isn't offered to start or move
  const past = dayWord(dose.dueMs) !== 'today'
  return (
    <section className="med-due" data-testid="med-due" aria-label="Medication reminder">
      <span className="med-orb" aria-hidden="true"><InlineIcon id="capsule" size={22} /></span>
      <h2 className="med-ask" data-testid="med-please">{takeNow(dose) ? called('Please take your meds.', nick) : dose.title || 'Your meds'}</h2>
      <p className="med-plan">{takeNow(dose) ? `${dose.title || 'Your meds'}, planned` : 'Planned'} <span className="nb">{due}</span>{moved != null && <>, <span className="nb">moved to {clock12(moved)}</span></>}{pending.length > 1 ? ` (1 of ${pending.length})` : ''}{moved != null && <> <button type="button" className="mind-link inline nb" data-testid="med-put-back" onClick={() => onPutBack(dose)}>Put it back</button></>}</p>
      {picking ? <DoseMove key={key} dose={dose} onBack={() => setMoving('')} onMove={at => { setMoving(''); onAnswer(dose, 'move', at) }} /> : (
        <div className="med-answers">
          <button type="button" className="yes" data-testid="med-took" onClick={() => { setError(''); setWhen(dose); onAnswer(dose, 'took') }}>Taken</button>
          <button type="button" data-testid="med-skip" onClick={() => { onAnswer(dose, 'skip'); setMissed(dose) }}>Missed</button>
          {room && !dose.startedMs && <button type="button" data-testid="med-start" onClick={() => onAnswer(dose, 'start')}>Start now</button>}
          {room && <button type="button" data-testid="med-move-open" onClick={() => setMoving(key)}>Reschedule</button>}
        </div>
      )}
      {past && (picking || dose.startedMs) && UNSURE}
    </section>
  )
}
