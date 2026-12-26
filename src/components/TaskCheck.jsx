// The circle on a task. The same one everywhere a task has one.
//
//   one tap    done: filled in, with the theme's done icon
//   two taps   "Didn't get to it": a dash
//   empty      nothing said
// The same tap again takes it off (lib/notDone.js).
//
// A tap fills it in at once, but is only written down once a second tap can no
// longer be coming, so two taps never tick it, celebrate and then undo that.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Icon } from './IconPicker.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import { bloomBurst } from '../lib/bloom.js'
import { doneIcon, DONE_ICON_EVENT } from '../lib/doneIcon.js'
import { NOT_DONE_LABEL, tapTo, doubleTapTo } from '../lib/notDone.js'
import './TaskCheck.css'

const DOUBLE = 300
const watch = (fn) => { window.addEventListener(DONE_ICON_EVENT, fn); return () => window.removeEventListener(DONE_ICON_EVENT, fn) }

// Just the mark, for a step or anywhere else something is ticked.
export function DoneMark({ size = 13, color = 'currentColor' }) {
  const icon = useSyncExternalStore(watch, doneIcon)
  return icon ? <Icon value={icon} size={Math.round(size * 1.15)} color={color} /> : <span style={{ color, fontSize: size, fontWeight: 700, lineHeight: 1 }}>✓</span>
}

// onDone(true | false) ticks and un-ticks. onMissed(true | false) says you
// didn't get to it, or takes that off; without it there is no second tap (only a task
// with no day to keep it on).
// `held`: the dash comes from what this is inside (lib/notDone.js missedBelow),
// not from this one. Two taps then say it of this one as well.
export function useTaps({ done, missed, held = false, burst = true, onDone, onMissed }) {
  const saved = done ? 'done' : missed ? 'missed' : 'empty'
  const [shown, setShown] = useState(null)   // what you tapped, until what's saved says the same
  const wait = useRef(null), settle = useRef(null), el = useRef(null), fns = useRef({})
  fns.current = { onDone, onMissed }
  const state = shown ?? saved

  const write = (from, to) => {
    if (to === from && !(held && to === 'missed')) return setShown(null)
    if (to === 'done' && burst) bloomBurst(el.current)
    if (to === 'missed' || (from === 'missed' && to === 'empty' && !held)) fns.current.onMissed?.(to === 'missed')
    else fns.current.onDone?.(to === 'done')
    clearTimeout(settle.current)
    settle.current = setTimeout(() => setShown(null), 1500)
  }
  const flush = () => { const w = wait.current; if (!w) return; clearTimeout(w.timer); wait.current = null; write(w.from, w.to) }
  const flushRef = useRef(flush); flushRef.current = flush
  useEffect(() => { if (shown === saved && !wait.current) { clearTimeout(settle.current); setShown(null) } }, [shown, saved])
  // Leaving in the middle of a tap still keeps it.
  useEffect(() => {
    const leave = () => flushRef.current()
    window.addEventListener('pagehide', leave)
    return () => { window.removeEventListener('pagehide', leave); leave(); clearTimeout(settle.current) }
  }, [])

  const tap = (e) => {
    e.stopPropagation()
    const w = wait.current
    if (w) {
      clearTimeout(w.timer); wait.current = null
      const to = held && w.from === 'missed' ? 'missed' : doubleTapTo(w.from)
      setShown(to); write(w.from, to)
      return
    }
    const from = state, to = tapTo(from)
    setShown(to)
    if (!onMissed) return write(from, to)
    wait.current = { from, to, timer: setTimeout(flush, DOUBLE) }
  }

  return { state, tap, el }
}

// A button that marks a task done (Focus): two taps on it say you didn't get to it.
export function useTwoTaps(one, two) {
  const wait = useRef(0)
  useEffect(() => () => clearTimeout(wait.current), [])
  return () => {
    if (!two) return one()
    if (wait.current) { clearTimeout(wait.current); wait.current = 0; return two() }
    wait.current = setTimeout(() => { wait.current = 0; one() }, DOUBLE)
  }
}

export default function TaskCheck({ done = false, missed = false, held = false, color = 'var(--teal)', size = 24, onDone, onMissed = null, name = '', testId = 'task-check', style }) {
  const { state, tap, el } = useTaps({ done, missed, held, onDone, onMissed })
  return (
    <button ref={el} type="button" className="task-check" data-testid={testId} data-state={state} role="checkbox"
      aria-checked={state === 'done' ? true : state === 'missed' ? 'mixed' : false}
      aria-label={[name, state === 'missed' ? NOT_DONE_LABEL : state === 'done' ? 'Mark not done' : 'Mark done'].filter(Boolean).join(': ')}
      title={state === 'missed' ? NOT_DONE_LABEL : state === 'done' ? 'Mark not done' : 'Mark done'}
      onClick={tap} onKeyDown={e => e.stopPropagation()}
      style={{ '--tc': color, width: size, height: size, ...style }}>
      {state === 'done' && <DoneMark size={Math.round(size * .55)} color={iconColorOn(color)} />}
    </button>
  )
}

// The box on a step: the same three things, by the same taps. A tap anywhere on
// its row counts as one on the box: give the row `className="step-tap"` and
// `onClick={tapBox}`.
export const tapBox = (e) => { e.stopPropagation(); e.currentTarget.querySelector('.step-box')?.click() }
export function StepBox({ done = false, missed = false, held = false, color = 'var(--teal)', size = 20, radius = 6, mark = 11, name = '', onDone, onMissed = null }) {
  const { state, tap, el } = useTaps({ done, missed, held, burst: false, onDone, onMissed })
  return (
    <span ref={el} className="step-box" data-testid="step-box" data-state={state} role="checkbox" tabIndex={0}
      aria-checked={state === 'done' ? true : state === 'missed' ? 'mixed' : false}
      aria-label={[name, state === 'missed' ? NOT_DONE_LABEL : ''].filter(Boolean).join(': ') || 'Step'}
      onClick={tap} onKeyDown={e => { e.stopPropagation(); if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(e) } }}
      style={{ '--tc': color, width: size, height: size, borderRadius: radius }}>
      {state === 'done' && <DoneMark size={mark} color={iconColorOn(color)} />}
    </span>
  )
}
