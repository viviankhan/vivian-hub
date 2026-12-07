// src/components/MorningSession.jsx
// ─────────────────────────────────────────────────────────────
// The good-morning session: about ten minutes, music underneath, and your
// mantra on the screen a phrase at a time — each one fading in, resting, and
// fading out before the next — then the whole of it together, then a breath
// of nothing, and round again until the time is up and a bell rings.
//
//   <MorningPrompt>   the invitation when Bloom sees you're up
//   <MorningSession>  the session itself, full screen
//
// The words come from lib/mind.js (rules.mantra), split into phrases at the
// commas. The music is made on the device (lib/ambient.js).
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { mantraPhrases } from '../lib/mind.js'
import { startAmbient } from '../lib/ambient.js'

// Seconds: each phrase, the whole mantra, the quiet between rounds.
const PHRASE_S = 9, WHOLE_S = 16, REST_S = 7

// What is on screen `t` seconds in: { text, whole, key } or null for the rest.
export function mantraFrame(phrases, t) {
  const n = phrases.length
  if (!n) return null
  const single = n === 1
  const round = (single ? 0 : n * PHRASE_S) + WHOLE_S + REST_S
  const r = t % round, lap = Math.floor(t / round)
  if (!single && r < n * PHRASE_S) { const i = Math.floor(r / PHRASE_S); return { text: phrases[i], whole: false, key: `${lap}-${i}`, secs: PHRASE_S } }
  const afterPhrases = single ? r : r - n * PHRASE_S
  if (afterPhrases < WHOLE_S) return { text: phrases.join(' '), whole: true, key: `${lap}-all`, secs: WHOLE_S }
  return null
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function MorningPrompt({ wokeText = '', minutes = 10, onBegin, onSkip }) {
  return (
    <div className="mind-scrim">
      <div className="mind-sheet morning-ask" role="dialog" aria-label="Good morning" data-testid="morning-prompt">
        <div className="morning-sun" aria-hidden="true" />
        <div className="mind-title">Good morning.</div>
        <div className="mind-sub">
          {wokeText ? `${wokeText} ` : ''}{minutes} quiet minutes with your mantra, with music, before the day starts?
        </div>
        <button type="button" className="rail-log" data-testid="morning-begin" onClick={onBegin}>Begin</button>
        <button type="button" className="mind-link" data-testid="morning-skip" onClick={onSkip}>Not today</button>
      </div>
    </div>
  )
}

export default function MorningSession({ mantra, minutes = 10, music = true, onDone, onClose }) {
  const phrases = useMemo(() => mantraPhrases(mantra), [mantra])
  const total = Math.max(60, Math.round(minutes * 60))
  const [t, setT] = useState(0)
  const [sound, setSound] = useState(music)
  const [finished, setFinished] = useState(false)
  const audio = useRef(null)
  const started = useRef(Date.now())

  // The session is opened by a tap (Begin), so sound may start here.
  useEffect(() => {
    audio.current = startAmbient({ on: music })
    let lock = null
    try { navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {}) } catch {}
    return () => { audio.current?.stop(); try { lock?.release() } catch {} }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  // Measured against the clock, not counted in ticks, so a phone that dozed
  // mid-session comes back at the right place.
  useEffect(() => {
    if (finished) return
    const tick = () => {
      const s = (Date.now() - started.current) / 1000
      if (s >= total) { setT(total); setFinished(true); audio.current?.ring(); audio.current?.setOn(false); onDone?.(); return }
      setT(s)
    }
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [finished, total])   // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSound = () => { const next = !sound; setSound(next); audio.current?.setOn(next) }
  const frame = finished ? null : mantraFrame(phrases, t)

  return (
    <div className="morning" role="dialog" aria-label="Morning mantra" data-testid="morning-session">
      <div className="morning-glow" aria-hidden="true" />
      <div className="morning-stage" aria-live="off">
        {finished
          ? <div className="morning-words whole done" data-testid="morning-finished">{phrases.join(' ')}</div>
          : frame && (
            <div key={frame.key} className={`morning-words ${frame.whole ? 'whole' : ''}`} data-testid="morning-words"
              style={{ animationDuration: `${frame.secs}s` }}>{frame.text}</div>
          )}
      </div>
      <div className="morning-foot">
        {finished ? (
          <button type="button" className="morning-btn solid" data-testid="morning-close" onClick={onClose}>Start the day</button>
        ) : (
          <>
            <div className="morning-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (t / total) * 100)}%` }} /></div>
            <div className="morning-row">
              <button type="button" className="morning-btn" onClick={toggleSound} aria-pressed={sound}>{sound ? 'Music on' : 'Music off'}</button>
              <span className="morning-time" data-testid="morning-time">{clock(Math.max(0, total - t))}</span>
              <button type="button" className="morning-btn" data-testid="morning-end" onClick={onClose}>End</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
