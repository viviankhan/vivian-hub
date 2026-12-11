// src/components/MedCare.jsx
// ─────────────────────────────────────────────────────────────
// The two places medications get extra care:
//
//   • <MedSkipSheet> — un-tick a med and this asks, gently, how you're doing
//     and whether there's anything to note ("ran out", "felt sick"). It's
//     filed as that day's note on the med, marked skipped, with your mood.
//   • <MedAlerts> — anything you wrote that reads like a med problem ("ran out
//     of Lexapro", "need a refill") stays pinned at the top of Today until you
//     say it's handled.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import PromptCheckIn from './PromptCheckIn.jsx'
import { loadLifelog, snapshot, medAlerts, clearMedAlert, setDayNote, getDayNote } from '../lib/lifelog.js'
import { useLifelogVersion } from './DayNote.jsx'

export const MED_SKIPPED_EVENT = 'bloom-med-skipped'
export function announceMedSkip(detail) {
  try { window.dispatchEvent(new CustomEvent(MED_SKIPPED_EVENT, { detail })) } catch {}
}

export function MedSkipSheet({ checkInProps, saveCheckIn }) {
  const [skip, setSkip] = useState(null)   // { taskId, date, title }
  useEffect(() => {
    const h = (e) => {
      const d = e.detail || {}
      if (!d.taskId || !d.date) return
      setSkip(d)
    }
    window.addEventListener(MED_SKIPPED_EVENT, h)
    return () => window.removeEventListener(MED_SKIPPED_EVENT, h)
  }, [])
  if (!skip) return null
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
      skipped: true, ...(mood ? { mood: mood.mood } : {}), text: (text ?? previous?.text ?? '').trim(),
    }, { title: skip.title }).catch(() => {})
    saveCheckIn(moments, { kind: 'med', about: `Skipped ${skip.title || 'medication'}` })
    onClose()
  }
  const justMark = () => {
    setDayNote(skip.date, skip.taskId, { skipped: true }, { title: skip.title }).catch(() => {})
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

// <MedCheckSheet> — a dose whose time has passed with no answer: "Did you take
// it?" Yes ticks it. No offers "Take it now" (ticked, with the time you took
// it) or "Skip it" (marked skipped). "Ask me later" waits an hour. One dose
// at a time, oldest first (see lib/medCheck.js).
const clock12 = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export function MedCheckSheet({ pending = [], onAnswer, onLater }) {
  const dose = pending[0]
  const [step, setStep] = useState('ask')      // 'ask' | 'no'
  const doseKey = dose ? `${dose.date}_${dose.id}` : ''
  useEffect(() => { setStep('ask') }, [doseKey])
  if (!dose) return null
  const when = dose.time
    ? `${dose.yesterday ? 'Yesterday' : 'Today'} at ${clock12(dose.dueMs)}`
    : dose.yesterday ? 'Yesterday' : 'Today'
  const btn = (primary) => ({
    width: '100%', padding: '13px', borderRadius: 14, fontFamily: 'DM Sans,sans-serif', fontWeight: 700, fontSize: 15, cursor: 'pointer',
    border: primary ? 'none' : '1px solid var(--border)',
    background: primary ? 'var(--forest)' : 'white', color: primary ? 'var(--green-light)' : 'var(--text)',
  })
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,28,38,.45)', zIndex: 705, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div data-testid="med-check-sheet" role="dialog" aria-label="Did you take your meds?"
        style={{ background: '#F7F6FA', borderRadius: '22px 22px 0 0', width: '100%', maxWidth: 480, padding: '18px 16px calc(20px + env(safe-area-inset-bottom))', boxShadow: '0 -10px 44px rgba(20,40,60,.28)' }}>
        <div style={{ fontSize: 11, letterSpacing: 1.3, textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700 }}>
          <InlineIcon id="capsule" /> {dose.title || 'Your meds'} · {when}{pending.length > 1 ? ` · 1 of ${pending.length}` : ''}
        </div>
        {step === 'ask' ? (<>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', margin: '6px 0 14px', fontFamily: 'DM Sans,sans-serif' }}>Did you take {dose.yesterday ? 'it' : 'your meds'}?</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" data-testid="med-took" style={btn(true)} onClick={() => onAnswer(dose, 'took')}>Yes, I took {dose.yesterday ? 'it' : 'them'}</button>
            <button type="button" data-testid="med-not" style={btn(false)} onClick={() => setStep('no')}>No, I didn’t</button>
          </div>
        </>) : (<>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', margin: '6px 0 14px', fontFamily: 'DM Sans,sans-serif' }}>
            {dose.yesterday ? 'Take it now, or mark it skipped?' : 'Take them now?'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" data-testid="med-now" style={btn(true)} onClick={() => onAnswer(dose, 'now')}>Taking {dose.yesterday ? 'it' : 'them'} now</button>
            <button type="button" data-testid="med-skip" style={btn(false)} onClick={() => onAnswer(dose, 'skip')}>Skip {dose.yesterday ? 'that dose' : 'meds'}</button>
          </div>
        </>)}
        <button type="button" data-testid="med-later" onClick={() => onLater(dose)}
          style={{ display: 'block', margin: '12px auto 0', border: 'none', background: 'none', color: 'var(--muted)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'DM Sans,sans-serif' }}>Ask me later</button>
      </div>
    </div>
  )
}
