// src/components/ShowerNudge.jsx
// ─────────────────────────────────────────────────────────────
// Two pieces for the shower (lib/showerTime.js):
//
// ShowerAsk — the card, when you're home, the shower's still open and there's
// room for it:
//
//   [shower] SHOWER
//   You’ve got time to shower now.
//   You were at Roca Climbing & Fitness until 9:28 PM.
//   Nothing else on until 11:00 PM (Call Mom).
//   [Start in 5 min]
//   [Not yet]                      Ask me later
//
// ShowerTimer — five minutes or less away, a countdown. × hides it (it keeps
// going, as a small shower icon and 4:32 in the corner); Stop ends it. At zero it rings
// three times, and if nobody stops it the shower starts. Stop, during the
// countdown or the rings, puts the shower in the Inbox.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react'
import { timerPhase, fmtCountdown, RINGS } from '../lib/showerTime.js'
import { playSound } from '../lib/sounds.js'
import Ico from './Ico.jsx'

// words: showerWords() output. onYes / onNo / onLater: no arguments.
export function ShowerAsk({ words, onYes, onNo, onLater }) {
  const [busy, setBusy] = useState(false)
  useEffect(() => { setBusy(false) }, [words?.title])
  if (!words) return null
  const act = (fn) => () => { if (busy) return; setBusy(true); fn() }
  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="dialog" aria-label={words.title} data-testid="shower-ask">
        <div className="wk-kicker"><Ico name="shower" /> Shower</div>
        <div className="wk-title">{words.title}</div>
        {words.lines.map((l, i) => <div key={i} className="sh-line">{l}</div>)}
        <button type="button" className="wk-save" data-testid="shower-yes" onClick={act(onYes)}>{words.yes}</button>
        <button type="button" className="wk-second" data-testid="shower-no" onClick={act(onNo)}>{words.no}</button>
        <div className="wk-foot"><button type="button" data-testid="shower-later" onClick={onLater}>Ask me later</button></div>
      </div>
    </div>
  )
}

// timer: { endMs, title } — onStop(): stopped; onStart(): it ran out and wasn't stopped.
export function ShowerTimer({ timer, onStop, onStart }) {
  const [now, setNow] = useState(() => Date.now())
  const [hidden, setHidden] = useState(false)
  const rung = useRef(0)
  const started = useRef(false)
  useEffect(() => { rung.current = 0; started.current = false; setHidden(false) }, [timer?.endMs])
  useEffect(() => {
    if (!timer) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [timer])
  // Read the clock on every render; `now` only makes it render four times a second.
  const p = timer ? timerPhase(timer.endMs, Math.max(now, Date.now())) : null
  useEffect(() => {
    if (!p) return
    if (p.phase === 'ringing' && p.ring > rung.current) {
      // Opened after the countdown ended: ring once to say so, not three times at once.
      rung.current = p.ring
      playSound('bell')
      try { navigator.vibrate?.([300, 120, 300]) } catch {}
    }
    if (p.phase === 'start' && !started.current) { started.current = true; onStart() }
  }, [p?.phase, p?.ring])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!timer || !p || p.phase === 'start') return null
  const ringing = p.phase === 'ringing'
  if (hidden && !ringing) {
    return (
      <button type="button" className="sh-pill" data-testid="shower-timer-pill" onClick={() => setHidden(false)} aria-label={`${timer.title} in ${fmtCountdown(p.msLeft)}`}>
        <Ico name="shower" /> {fmtCountdown(p.msLeft)}
      </button>
    )
  }
  return (
    <div className="wk-scrim sh-timer-scrim">
      <div className={'wk-sheet sh-timer' + (ringing ? ' ringing' : '')} role="dialog" aria-label={`${timer.title} timer`} data-testid="shower-timer">
        {!ringing && <button type="button" className="sh-hide" data-testid="shower-timer-hide" aria-label="Hide the timer" onClick={() => setHidden(true)}>×</button>}
        <div className="wk-kicker"><Ico name="shower" /> {timer.title}</div>
        {ringing
          ? <><div className="sh-big" data-testid="shower-timer-ringing">0:00</div><div className="sh-line">Ring {p.ring} of {RINGS}. It starts after the last one.</div></>
          : <><div className="sh-big" data-testid="shower-timer-left">{fmtCountdown(p.msLeft)}</div><div className="sh-line">Then it starts.</div></>}
        <button type="button" className="wk-second" data-testid="shower-timer-stop" onClick={onStop}>Stop · not yet</button>
      </div>
    </div>
  )
}
