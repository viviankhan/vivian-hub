// src/components/WorkoutLog.jsx
// ─────────────────────────────────────────────────────────────
// "What did you climb?" — opens by itself when the app opens after a workout
// (lib/workout.js workoutToAsk), so logging it is the first thing there:
//
//   [carabiner] TONIGHT 8:40 PM · ROCA CLIMBING & FITNESS
//   What did you climb?
//
//   5.7                                   +
//   5.8   1 up and down                   +
//      To the top     −  0  +
//      Up and down    −  1  +
//      Partway        −  0  +
//   5.9 …        + Other grade
//
//   EXERCISES
//   [Sit-ups 25] [Push-ups] [Pull-ups] [Stretches] …   (each with its icon)
//      Sit-ups   −  25  +       last time 25
//
//   [Save]   Later · Skip this one
//
// The grades are the ones you climb most, then the ones around them; the
// exercises you do come first (usualWorkout). It saves into the workout task's
// "How did it go?" note as `workout`, next to whatever you wrote there, so the
// assistant can answer "what did I climb last week?".
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import Ico from './Ico.jsx'
import { CLIMB_WAYS, MOVES, moveMeta, normGrade, byGrade, workoutLine, isEmptyWorkout, workoutPlace } from '../lib/workout.js'

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
function dayWord(date, endMs) {
  const d = new Date(date + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0)
  const diff = Math.round((t - d) / 86400000)
  if (diff === 0) return new Date(endMs).getHours() >= 17 ? 'Tonight' : 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function Stepper({ value, onChange, label, testid, step = 1 }) {
  return (
    <div className="wk-step" data-testid={testid}>
      <span className="wk-step-label">{label}</span>
      <button type="button" aria-label={`One less: ${label}`} onClick={() => onChange(Math.max(0, value - step))} disabled={value <= 0}>−</button>
      <input type="number" inputMode="numeric" min="0" aria-label={label} value={value}
        onChange={(e) => onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))} onFocus={(e) => e.target.select()} />
      <button type="button" aria-label={`One more: ${label}`} onClick={() => onChange(value + step)}>+</button>
    </div>
  )
}

// ask: { key, id, date, title, startMs, endMs, climbing }
// usual: usualWorkout() output
// onSave(ask, workout), onLater(ask), onSkip(ask)
export default function WorkoutLog({ ask, usual, onSave, onLater, onSkip }) {
  const [climbs, setClimbs] = useState({})        // `${grade}|${way}` → n
  const [moves, setMoves] = useState({})          // id → n
  const [stretches, setStretches] = useState([])
  const [openGrade, setOpenGrade] = useState(null)
  const [openMove, setOpenMove] = useState(null)  // a move id, or 'stretch'
  const [extra, setExtra] = useState([])          // grades typed in
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setClimbs({}); setMoves({}); setStretches([]); setOpenGrade(null); setOpenMove(null); setExtra([]); setBusy(false) }, [ask?.key])

  const workout = useMemo(() => {
    const list = []
    for (const [k, n] of Object.entries(climbs)) { if (n > 0) { const [grade, way] = k.split('|'); list.push({ grade, way, n }) } }
    list.sort((a, b) => byGrade(a.grade, b.grade) || CLIMB_WAYS.findIndex(w => w.id === a.way) - CLIMB_WAYS.findIndex(w => w.id === b.way))
    return { climbs: list, moves: Object.fromEntries(Object.entries(moves).filter(([, n]) => n > 0)), stretches }
  }, [climbs, moves, stretches])

  if (!ask) return null
  const place = workoutPlace(ask.title)
  const grades = [...new Set([...(usual?.grades || []), ...extra])].sort(byGrade)
  const gradeSum = (g) => CLIMB_WAYS.map(w => [w, climbs[`${g}|${w.id}`] || 0]).filter(([, n]) => n > 0).map(([w, n]) => `${n} ${w.label.toLowerCase()}`).join(' · ')
  const setClimb = (g, way, n) => setClimbs(prev => ({ ...prev, [`${g}|${way}`]: n }))
  const addGrade = () => {
    const g = normGrade(typed)
    if (g) { setExtra(prev => prev.includes(g) ? prev : [...prev, g]); setOpenGrade(g) }
    setTyped(''); setTyping(false)
  }
  const empty = isEmptyWorkout(workout)
  const save = () => { if (busy || empty) return; setBusy(true); onSave(ask, workout) }

  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="dialog" aria-label={ask.climbing ? 'What did you climb?' : 'What did you do?'} data-testid="workout-sheet">
        <div className="wk-kicker"><Ico name={ask.climbing ? 'carabiner' : 'run'} /> {dayWord(ask.date, ask.endMs)} {clock(ask.startMs)}{place ? ` · ${place}` : ` · ${ask.title}`}</div>
        <div className="wk-title">{ask.climbing ? 'What did you climb?' : 'What did you do?'}</div>

        <div className="wk-body">
          {ask.climbing && (
            <div className="wk-grades" data-testid="workout-grades">
              {grades.map(g => {
                const open = openGrade === g
                const sum = gradeSum(g)
                return (
                  <div key={g} className={'wk-grade' + (open ? ' open' : '')}>
                    <button type="button" className="wk-grade-row" data-testid={`grade-${g}`} aria-expanded={open} onClick={() => setOpenGrade(open ? null : g)}>
                      <span className="wk-grade-name">{g}</span>
                      <span className="wk-grade-sum">{sum}</span>
                      <span className="wk-plus" aria-hidden="true">{open ? '−' : '+'}</span>
                    </button>
                    {open && (
                      <div className="wk-ways">
                        {CLIMB_WAYS.map(w => (
                          <Stepper key={w.id} label={w.label} testid={`way-${g}-${w.id}`} value={climbs[`${g}|${w.id}`] || 0} onChange={(n) => setClimb(g, w.id, n)} />
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              {typing
                ? <form className="wk-other" onSubmit={(e) => { e.preventDefault(); addGrade() }}>
                    <input autoFocus placeholder="5.11a" aria-label="Grade" value={typed} onChange={(e) => setTyped(e.target.value)} />
                    <button type="submit" disabled={!normGrade(typed)}>Add</button>
                  </form>
                : <button type="button" className="wk-link" data-testid="grade-other" onClick={() => setTyping(true)}>+ Other grade</button>}
            </div>
          )}

          <div className="wk-section">Exercises</div>
          <div className="wk-moves">
            {(usual?.moves || MOVES.map(m => m.id)).map(id => {
              const m = moveMeta(id); if (!m) return null
              const n = moves[id] || 0
              return (
                <button key={id} type="button" data-testid={`move-${id}`} aria-expanded={openMove === id}
                  className={'wk-move' + (openMove === id ? ' open' : '') + (n > 0 ? ' has' : '')} onClick={() => setOpenMove(openMove === id ? null : id)}>
                  <Ico name={m.icon} size={24} className="wk-move-ico" />
                  <span>{m.label}</span>
                  {n > 0 && <span className="wk-move-n">{m.unit === 'sec' ? `${n}s` : n}</span>}
                </button>
              )
            })}
            <button type="button" data-testid="move-stretch" aria-expanded={openMove === 'stretch'}
              className={'wk-move' + (openMove === 'stretch' ? ' open' : '') + (stretches.length ? ' has' : '')} onClick={() => setOpenMove(openMove === 'stretch' ? null : 'stretch')}>
              <Ico name="yoga" size={24} className="wk-move-ico" /><span>Stretches</span>
              {stretches.length > 0 && <span className="wk-move-n">{stretches.length}</span>}
            </button>
          </div>
          {openMove && openMove !== 'stretch' && (() => {
            const m = moveMeta(openMove)
            const last = usual?.last?.[openMove]
            return (
              <div className="wk-open">
                <Stepper label={m.unit === 'sec' ? `${m.label} (seconds)` : m.label} testid={`count-${openMove}`} step={m.unit === 'sec' ? 15 : 1}
                  value={moves[openMove] || 0} onChange={(n) => setMoves(prev => ({ ...prev, [openMove]: n }))} />
                {last > 0 && <button type="button" className="wk-link" onClick={() => setMoves(prev => ({ ...prev, [openMove]: last }))}>Same as last time: {last}</button>}
              </div>
            )
          })()}
          {openMove === 'stretch' && (
            <div className="wk-open wk-chips" data-testid="stretch-list">
              {(usual?.stretches || []).map(s => {
                const on = stretches.includes(s)
                return <button key={s} type="button" aria-pressed={on} className={'wk-chip' + (on ? ' on' : '')}
                  onClick={() => setStretches(prev => on ? prev.filter(x => x !== s) : [...prev, s])}>{on ? '✓ ' : ''}{s}</button>
              })}
            </div>
          )}
        </div>

        {!empty && <div className="wk-line" data-testid="workout-line">{workoutLine(workout)}</div>}
        <button type="button" className="wk-save" data-testid="workout-save" disabled={empty || busy} onClick={save}>Save</button>
        <div className="wk-foot">
          <button type="button" data-testid="workout-later" onClick={() => onLater(ask)}>Later</button>
          <span aria-hidden="true">·</span>
          <button type="button" data-testid="workout-skip" onClick={() => onSkip(ask)}>Skip this one</button>
        </div>
      </div>
    </div>
  )
}
