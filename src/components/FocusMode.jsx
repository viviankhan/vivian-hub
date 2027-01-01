// src/components/FocusMode.jsx
// A full-screen "Focus Now" timer for one task. Opened before the task has been
// started it is only a look (`preview`): the clock waits for Start now.
// Shows a circular ring that drains as the event elapses, a live countdown of
// the time remaining, and Done / Exit controls. Falls back to a count-up
// stopwatch for tasks that have no fixed end (a start time but no duration);
// `timerFrom` is when a running one began, so it reads the same as on Today.
import { useState, useEffect, useRef } from 'react'
import { Icon, InlineIcon } from './IconPicker.jsx'
import { openTimerMs } from '../lib/openEndedTask.js'
import { focusShade, deeper } from '../lib/focusColor.js'
import FocusSteps from './FocusSteps.jsx'
import { useTwoTaps } from './TaskCheck.jsx'

function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}
function two(n) { return String(n).padStart(2, '0') }
// The clock time `mins` after `time`, past midnight too (10:00 PM + 130 min is 12:10 AM, not 11:59 PM).
function addMin(time, mins) {
  const [h, m] = time.split(':').map(Number)
  const t = (h * 60 + m + mins) % 1440
  return `${two(Math.floor(t / 60))}:${two(t % 60)}`
}
export default function FocusMode({ pushUndo = null, markAt = null, onMissed = null, title, icon, color = '#4A9EB5', time, durationMins, preview = false, startedAt = null, timerFrom = null, onStart = null, pauses = [], pausedAt = null, steps = [], subSteps = {}, runs = [], plannedMins = {}, recordedMsByStep = {}, taskKey = '', sessionKey = '', onStepDone, onStepUndo, onSubDone, onSubUndo, onRun, onOrder = null, onAddSub, onRemoveSub = null, onRemoveStep = null, onOwnStep = null, onAddStep = null, onRename = null, onRenameSub = null, onPlanMinutes = null, shelf = null, addStepAsks, repeating = false, taskDone = false, stillOn = null, onDone, onPause, onResume, onEndNow, endNowTrims = false, onClose }) {
  const [now, setNow] = useState(Date.now())
  const [openedAt] = useState(Date.now())
  const tapDone = useTwoTaps(() => onDone(), onMissed)
  // Pausing is now a live state owned by the parent (persisted so the pill can
  // draw the unshaded gap): `pausedAt` is the moment the current break began, or
  // null while running. When paused the clock freezes there so the ring and
  // countdown hold, and the paused span shows on the timeline pill as a gap.
  const paused = pausedAt != null
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // The keyboard follows the screen: here when it opens, and again when Start
  // now goes.
  const screen = useRef(null)
  useEffect(() => { screen.current?.focus({ preventScroll: true }) }, [preview])

  const clock = pausedAt ?? now

  // Use the scheduled window; the stopwatch does not change it.
  const effDur = durationMins || null
  let startTs = null, endTs = null, early = 0
  if (time) {
    const [h, m] = time.split(':').map(Number)
    const s = new Date(); s.setHours(h, m, 0, 0); startTs = s.getTime()
    if (effDur) endTs = startTs + effDur * 60000
    // It kept its time and you started before it: until then, count from when you started.
    if (endTs && startedAt && clock < startTs && startedAt < startTs) { early = startTs - startedAt; startTs = startedAt }
  }
  const hasWindow = startTs != null && endTs != null
  const anchor = startTs != null && clock >= startTs ? startTs : openedAt

  const total = hasWindow ? endTs - startTs : 0
  const elapsed = preview ? 0 : hasWindow ? Math.min(total, Math.max(0, clock - startTs)) : timerFrom != null ? openTimerMs(timerFrom, { pauses, pausedAt }, now) : Math.max(0, clock - anchor)
  // Before its start it still has its whole length ahead of it, not the
  // time to its end (opened at 9:05 for 9:10–9:15 is 5 minutes, not 10).
  const remainingMs = hasWindow ? (preview || clock < startTs ? total : Math.max(0, endTs - clock)) : 0
  const frac = hasWindow ? Math.max(0, Math.min(1, elapsed / total)) : 0
  const done = !preview && hasWindow && clock >= endTs

  // Pausing is available whenever the task is still running; once paused, the
  // same control resumes it. (No "minimum progress" gate anymore — a pause just
  // leaves a gap in the pill, it no longer splits the task.)
  const doneMin = Math.max(0, Math.round((elapsed - early) / 60000))
  const canPause = !preview && (!!onPause || !!onResume) && !done

  const shownMs = hasWindow ? (done ? clock - endTs : remainingMs) : elapsed
  const mm = Math.floor(shownMs / 60000)
  const ss = Math.floor((shownMs % 60000) / 1000)

  // Ring geometry (drains clockwise as time passes).
  const R = 132, C = 2 * Math.PI * R
  const offset = C * (hasWindow ? frac : 0)

  // White text on every task. A light colour is deepened until white reads on
  // it (lib/focusColor.js), so the screen looks the same for every routine.
  const bg = focusShade(color)
  const fg = '#FFFFFF'
  const track = 'rgba(255,255,255,.22)'
  const btnBg = 'rgba(255,255,255,.22)'
  const btnBorder = 'rgba(255,255,255,.6)'

  // With steps, the screen is the step timer (FocusSteps); its list scrolls.
  const withSteps = (steps || []).some(s => (s.text || '').trim())

  if (withSteps) {
    return (
      <div ref={screen} tabIndex={-1} className="fs-screen" style={{ outline: 'none', '--fb': bg, '--fd': deeper(bg) }}>
        <button type="button" className="fs-x" aria-label="Exit focus" onClick={onClose}>✕</button>
        <FocusSteps pushUndo={pushUndo} markAt={markAt} onMissed={onMissed} shelf={shelf} title={title} color={bg} totalMins={effDur} planned={time ? `${fmt12(time)}${effDur ? ` – ${fmt12(addMin(time, effDur))} · ${effDur} min` : ''}` : ''}
          steps={steps} subSteps={subSteps} runs={runs} plannedMins={plannedMins} recordedMsByStep={recordedMsByStep} taskKey={taskKey} sessionKey={sessionKey} preview={preview} onStart={onStart} paused={paused} pausedAt={pausedAt}
          onPause={onPause} onResume={onResume} onClose={onClose} onFinish={onDone} onEndNow={onEndNow && !done ? count => onEndNow({ elapsedMins: doneMin, count }) : null} taskDone={taskDone} stillOn={stillOn} repeating={repeating}
          onStepDone={onStepDone} onStepUndo={onStepUndo} onSubDone={onSubDone} onSubUndo={onSubUndo} onRun={onRun} onOrder={onOrder} onAddSub={onAddSub} addStepAsks={addStepAsks}
          onRemoveSub={onRemoveSub} onRemoveStep={onRemoveStep} onOwnStep={onOwnStep} onAddStep={onAddStep} onRename={onRename} onRenameSub={onRenameSub} onPlanMinutes={onPlanMinutes} />
      </div>
    )
  }

  return (
    <div ref={screen} tabIndex={-1} data-testid="focus-plain" style={{ outline:'none', position:'fixed', inset:0, zIndex:800, background:`linear-gradient(165deg, ${bg}, ${deeper(bg)})`,
      display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:24, color:fg }}>
      <button onClick={onClose} aria-label="Exit focus"
        style={{ position:'absolute', top:'max(20px, calc(env(safe-area-inset-top) + 8px))', right:20, zIndex:1, width:44, height:44, borderRadius:'50%', border:'none', background:btnBg, color:fg, fontSize:17, cursor:'pointer' }}>✕</button>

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
          <div data-testid="focus-task-clock" style={{ fontSize:56, fontWeight:700, fontVariantNumeric:'tabular-nums', lineHeight:1, opacity: paused ? .55 : 1 }}>{done && shownMs > 0 ? '+' : ''}{mm}:{two(ss)}</div>
          <div style={{ fontSize:14, opacity:.85, marginTop:6 }}>{preview ? '' : paused ? '❚❚ paused' : (done ? 'overtime' : hasWindow ? 'remaining' : 'focusing')}</div>
        </div>
      </div>

      <div className="serif" style={{ fontSize:30, fontWeight:600, textAlign:'center', marginBottom:6, maxWidth:340 }}>{title}</div>
      {time && (
        <div data-testid="focus-planned-window" style={{ fontSize:14, opacity:.85, marginBottom:30 }}>
          {fmt12(time)}{effDur ? ` – ${fmt12(addMin(time, effDur))}` : ''}
        </div>
      )}

      <div style={{ display:'flex', gap:12, flexWrap:'wrap', justifyContent:'center' }}>
        {preview && (
          <button onClick={onStart}
            style={{ padding:'14px 26px', borderRadius:16, border:'none', background:fg, color:bg, fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
            Start now
          </button>
        )}
        {onDone && (
          <button onClick={tapDone}
            style={{ padding:'14px 26px', borderRadius:16, ...(preview ? { border:`1.5px solid ${btnBorder}`, background:btnBg, color:fg } : { border:'none', background:fg, color:bg }), fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
            ✓ Mark done
          </button>
        )}
        {onEndNow && !done && !preview && (
          <button onClick={() => onEndNow({ elapsedMins: doneMin })}
            title={endNowTrims ? 'End the scheduled window at the clock time. This is not the timed-steps total.' : 'Mark this occurrence done.'}
            style={{ padding:'14px 20px', borderRadius:16, border:`1.5px solid ${btnBorder}`, background:btnBg, color:fg, fontWeight:600, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
            <InlineIcon id="stop" /> End now
          </button>
        )}
        {canPause && (
          paused
            ? <button onClick={() => onResume && onResume()}
                style={{ padding:'14px 24px', borderRadius:16, border:'none', background:fg, color:bg, fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                <InlineIcon id="play" /> Resume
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
