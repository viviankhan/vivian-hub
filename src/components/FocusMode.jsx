// src/components/FocusMode.jsx
// A full-screen "Focus Now" timer for the task that's happening right now.
// Shows a circular ring that drains as the event elapses, a live countdown of
// the time remaining, and Done / Exit controls. Falls back to a count-up
// stopwatch for tasks that have no fixed end (a start time but no duration).
import { useState, useEffect } from 'react'
import { Icon } from './IconPicker.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import FocusSteps from './FocusSteps.jsx'

function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}
function two(n) { return String(n).padStart(2, '0') }
function addMin(time, mins) {
  const [h, m] = time.split(':').map(Number)
  const t = Math.min(h * 60 + m + mins, 23 * 60 + 59)
  return `${two(Math.floor(t / 60))}:${two(t % 60)}`
}
// Darken a #rrggbb toward black for the gradient's far stop.
function darken(hex, amt = 0.35) {
  if (!hex || hex[0] !== '#' || hex.length < 7) return '#2A4858'
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16)
  const d = (c) => Math.round(c * (1 - amt))
  return `rgb(${d(r)},${d(g)},${d(b)})`
}

// Text with links in it: each URL becomes a link (the MCAT tracker's readings).
function Linky({ text }) {
  const parts = String(text || '').split(/(https?:\/\/[^\s)]+)/g)
  return <>{parts.map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noreferrer" style={{ color:'inherit', wordBreak:'break-all' }}>{p}</a> : <span key={i}>{p}</span>))}</>
}

// What to start on: the task happening inside this one right now (a study
// session inside a Work timer, say), its notes and steps, and for an MCAT
// task the MCAT tracker's next reading.
//   inner: { title, time, steps: [text] } or null   notes: text   begin: { lesson, planned, reading, text } or null
function BeginCard({ inner, notes, begin, btnBg, btnBorder }) {
  if (!inner && !notes && !begin) return null
  const label = { fontSize:11, letterSpacing:'.08em', textTransform:'uppercase', opacity:.8, fontWeight:700 }
  return (
    <div data-testid="focus-begin" style={{ width:'100%', maxWidth:360, boxSizing:'border-box', background:btnBg, border:`1px solid ${btnBorder}`, borderRadius:16, padding:'14px 16px', marginBottom:24, fontSize:14, lineHeight:1.45, textAlign:'left' }}>
      {inner && (<>
        <div style={label}>Happening now</div>
        <div data-testid="focus-inner" style={{ fontWeight:700, fontSize:17, margin:'2px 0 0' }}>{inner.title}</div>
        {inner.time && <div style={{ opacity:.8, fontSize:12.5 }}>{inner.time}</div>}
      </>)}
      {notes && <div data-testid="focus-notes" style={{ marginTop: inner ? 8 : 0, whiteSpace:'pre-wrap' }}><Linky text={notes} /></div>}
      {inner?.steps?.length > 0 && (
        <ol style={{ margin:'8px 0 0', paddingLeft:20 }}>{inner.steps.slice(0, 8).map((t, i) => <li key={i}>{t}</li>)}</ol>
      )}
      {begin && (
        <div data-testid="focus-mcat" style={{ marginTop: (inner || notes) ? 12 : 0 }}>
          <div style={label}>To begin · next MCAT reading</div>
          <div style={{ fontWeight:700, marginTop:2 }}>{begin.lesson}</div>
          {begin.reading && <div style={{ marginTop:4 }}><Linky text={begin.reading} /></div>}
          {begin.text && <div style={{ marginTop:4, opacity:.9 }}><Linky text={begin.text} /></div>}
        </div>
      )}
    </div>
  )
}

export default function FocusMode({ inner = null, notes = '', begin = null, title, icon, color = '#4A9EB5', time, durationMins, pauses = [], pausedAt = null, steps = [], subSteps = {}, runs = [], taskKey = '', sessionKey = '', onStepDone, onRun, onAddSub, onDone, onPause, onResume, onExtend, onEndNow, onClose }) {
  const [now, setNow] = useState(Date.now())
  const [openedAt] = useState(Date.now())
  // Pausing is now a live state owned by the parent (persisted so the pill can
  // draw the unshaded gap): `pausedAt` is the moment the current break began, or
  // null while running. When paused the clock freezes there so the ring and
  // countdown hold, and the paused span shows on the timeline pill as a gap.
  const paused = pausedAt != null
  // Minutes added to this task from inside Focus mode (the "+5m" buttons near
  // the end). Kept locally so the ring reacts instantly; onExtend persists it.
  const [extraMins, setExtraMins] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const clock = pausedAt ?? now

  // Build today's start/end from the HH:MM start + duration (+ any time added).
  const effDur = durationMins ? durationMins + extraMins : null
  let startTs = null, endTs = null
  if (time) {
    const [h, m] = time.split(':').map(Number)
    const s = new Date(); s.setHours(h, m, 0, 0); startTs = s.getTime()
    if (effDur) endTs = startTs + effDur * 60000
  }
  const hasWindow = startTs != null && endTs != null
  const anchor = startTs != null && clock >= startTs ? startTs : openedAt

  const total = hasWindow ? endTs - startTs : 0
  const elapsed = hasWindow ? Math.min(total, Math.max(0, clock - startTs)) : Math.max(0, clock - anchor)
  const remainingMs = hasWindow ? Math.max(0, endTs - clock) : 0
  const frac = hasWindow ? Math.max(0, Math.min(1, elapsed / total)) : 0
  const done = hasWindow && clock >= endTs

  // Pausing is available whenever the task is still running; once paused, the
  // same control resumes it. (No "minimum progress" gate anymore — a pause just
  // leaves a gap in the pill, it no longer splits the task.)
  const doneMin = Math.round(elapsed / 60000)
  const remainMin = hasWindow ? Math.round(remainingMs / 60000) : null
  const canPause = (!!onPause || !!onResume) && !done

  // Adding time only makes sense while a timed window is winding down, so the
  // "+5m" buttons appear in the last 5 minutes (or once it's already over).
  // Ending early, by contrast, is useful at any point — it's a normal control.
  const showAddTime = hasWindow && remainingMs <= 5 * 60000 && !!onExtend
  // Report the cumulative added minutes (not the delta) so persistence stays
  // correct regardless of how fast the buttons are tapped.
  const addTime = (m) => { const next = extraMins + m; setExtraMins(next); if (onExtend) onExtend(next) }

  const shownMs = hasWindow ? remainingMs : elapsed
  const mm = Math.floor(shownMs / 60000)
  const ss = Math.floor((shownMs % 60000) / 1000)

  // Ring geometry (drains clockwise as time passes).
  const R = 132, C = 2 * Math.PI * R
  const offset = C * (hasWindow ? frac : 0)

  // Readable foreground for this color (dark on light backdrops, light on dark).
  const fg = iconColorOn(color)
  const onLight = fg !== '#FFFFFF'
  const track = onLight ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.22)'
  const btnBg = onLight ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.22)'
  const btnBorder = onLight ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.6)'

  // With steps, the screen is the step timer (FocusSteps) and scrolls.
  const withSteps = (steps || []).some(s => (s.text || '').trim())

  return (
    <div data-testid="focus-mode" style={{ position:'fixed', inset:0, zIndex:800, background:`linear-gradient(165deg, ${color}, ${darken(color)})`,
      display:'flex', flexDirection:'column', alignItems:'center', justifyContent: withSteps ? 'flex-start' : 'center', padding: withSteps ? 'max(64px, calc(env(safe-area-inset-top) + 56px)) 20px 28px' : 24, overflowY: withSteps ? 'auto' : 'visible', color:fg }}>
      <button onClick={onClose} aria-label="Exit focus"
        style={{ position:'absolute', top:'max(20px, calc(env(safe-area-inset-top) + 8px))', right:20, width:42, height:42, borderRadius:'50%', border:'none', background:btnBg, color:fg, fontSize:17, cursor:'pointer' }}>✕</button>

      {withSteps ? (
        <FocusSteps title={title} color={color} fg={fg} btnBg={btnBg} btnBorder={btnBorder} totalMins={effDur}
          steps={steps} subSteps={subSteps} runs={runs} taskKey={taskKey} sessionKey={sessionKey} paused={paused} pausedAt={pausedAt}
          onStepDone={onStepDone} onRun={onRun} onAddSub={onAddSub} />
      ) : (<>
      <div style={{ position:'relative', width:300, height:300, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:28 }}>
        <svg width="300" height="300" style={{ position:'absolute', transform:'rotate(-90deg)' }} aria-hidden="true">
          <circle cx="150" cy="150" r={R} fill="none" stroke={track} strokeWidth="13" />
          {hasWindow && (
            <circle cx="150" cy="150" r={R} fill="none" stroke={fg} strokeWidth="13" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={offset} style={{ transition:'stroke-dashoffset 1s linear' }} />
          )}
        </svg>
        <div style={{ textAlign:'center' }}>
          {icon && <div style={{ marginBottom:12, display:'flex', justifyContent:'center' }}><Icon value={icon} size={40} color={fg} /></div>}
          {done ? (
            <div style={{ fontSize:34, fontWeight:700 }}>Time’s up</div>
          ) : (
            <>
              <div style={{ fontSize:56, fontWeight:700, fontVariantNumeric:'tabular-nums', lineHeight:1, opacity: paused ? .55 : 1 }}>{mm}:{two(ss)}</div>
              <div style={{ fontSize:14, opacity:.85, marginTop:6 }}>{paused ? '❚❚ paused' : (hasWindow ? 'remaining' : 'focusing')}</div>
            </>
          )}
        </div>
      </div>

      <div className="serif" style={{ fontSize:30, fontWeight:600, textAlign:'center', marginBottom:6, maxWidth:340 }}>{title}</div>
      </>)}
      {time && (
        <div style={{ fontSize:14, opacity:.85, marginBottom:30 }}>
          {fmt12(time)}{effDur ? ` – ${fmt12(addMin(time, effDur))}` : ''}
          {extraMins > 0 && <span style={{ opacity:.8 }}> · +{extraMins}m added</span>}
        </div>
      )}

      <BeginCard inner={inner} notes={notes} begin={begin} btnBg={btnBg} btnBorder={btnBorder} />

      {/* Winding down: offer to add more time before the window closes. */}
      {showAddTime && (
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:12, marginBottom:22 }}>
          <div style={{ fontSize:13.5, opacity:.9, textAlign:'center' }}>
            {done ? 'Time’s up — need more?' : <>Almost done — <b>{remainMin || 1} min</b> left. Add time?</>}
          </div>
          <div style={{ display:'flex', gap:8, flexWrap:'wrap', justifyContent:'center' }}>
            {[5, 10, 15].map(m => (
              <button key={m} onClick={() => addTime(m)}
                style={{ padding:'10px 16px', borderRadius:13, border:`1.5px solid ${btnBorder}`, background:btnBg, color:fg, fontWeight:700, fontSize:14, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                +{m}m
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ display:'flex', gap:12, flexWrap:'wrap', justifyContent:'center' }}>
        {onDone && (
          <button onClick={onDone}
            style={{ padding:'14px 26px', borderRadius:16, border:'none', background:fg, color, fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
            ✓ Mark done
          </button>
        )}
        {onEndNow && !done && (
          <button onClick={() => onEndNow({ elapsedMins: doneMin })}
            style={{ padding:'14px 20px', borderRadius:16, border:`1.5px solid ${btnBorder}`, background:btnBg, color:fg, fontWeight:600, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
            ⏹ End now
          </button>
        )}
        {canPause && (
          paused
            ? <button onClick={() => onResume && onResume()}
                style={{ padding:'14px 24px', borderRadius:16, border:'none', background:fg, color, fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                ▶ Resume
              </button>
            : <button onClick={() => onPause && onPause()}
                style={{ padding:'14px 22px', borderRadius:16, border:`1.5px solid ${btnBorder}`, background:btnBg, color:fg, fontWeight:600, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                ❚❚ Pause
              </button>
        )}
        <button onClick={onClose}
          style={{ padding:'14px 24px', borderRadius:16, border:`1.5px solid ${btnBorder}`, background:'transparent', color:fg, fontWeight:600, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
          Exit
        </button>
      </div>

    </div>
  )
}
