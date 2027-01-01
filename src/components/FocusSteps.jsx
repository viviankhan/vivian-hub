// src/components/FocusSteps.jsx
// Focus Now for a task with steps (its subtasks). THE LOOK IS VIVIAN'S AND STAYS:
// the ring split into the steps, shaded dark to light, the clock inside it, the
// title, the roomy list with its dots and times, and the four buttons. It was
// replaced once (2026-12-25) and she asked for it back (2026-12-26), sending
// pictures of it: "why must you butcher this gorgeous design". Change what it
// does if you must, not how it looks, unless she asks.
// One step is timed at a time: down from the minutes you set or what it usually
// takes, or up when it has neither. A step can hold sub-steps, each timed too;
// ticking the step itself records it as one time. The arithmetic is
// lib/stepTimer.js.
import { addWords } from './addWords.js'
import { InlineIcon } from './IconPicker.jsx'
import { useState, useEffect, useMemo, useRef } from 'react'
import './focusSteps.css'
import { DoneMark, useTaps, useTwoTaps } from './TaskCheck.jsx'
import FocusRing from './FocusRing.jsx'
import { NOT_DONE_LABEL } from '../lib/notDone.js'
import { ringPieces } from '../lib/focusRing.js'
import FocusShelf from './FocusShelf.jsx'
import { isGuest } from '../lib/stepList.js'
import { StepScope, NestedStepRows, NestedStepMenu, StepNameBox } from './NestedStepControls.jsx'
import {
  usualTime, ENOUGH_RUNS, fmtLeft, subKey, emptySession,
  startShares, stepPlans, recordedChecklistMs,
  timeOn, stepTime, observedStepStart, nextKey, switchTo, restart, startOn, pause, resume, bank,
} from '../lib/stepTimer.js'

const SAVE = (k) => `bloom_focus_steps_${k}`
function loadSession(k) {
  try { const v = JSON.parse(localStorage.getItem(SAVE(k)) || 'null'); return v && v.acc && v.done ? v : null } catch { return null }
}
// Saved on every change, and announced, so the day's checklist and the Do this
// now card can show the same step as now.
function saveSession(k, v) {
  try { localStorage.setItem(SAVE(k), JSON.stringify(v)) } catch {}
  try { window.dispatchEvent(new CustomEvent('bloom-focus-steps', { detail: { key: k } })) } catch {}
}
// The saved session for a task, for other screens to read (null if none).
export const focusSession = (k) => loadSession(k)
// Put a session back as it was (null: there was none), for Undo.
// Also for a check-in answered on Today ("Not yet", "Yes"): an open Focus takes it.
export const putFocusSession = (k, v) => {
  if (v) saveSession(k, v)
  else {
    try { localStorage.removeItem(SAVE(k)) } catch {}
    try { window.dispatchEvent(new CustomEvent('bloom-focus-steps', { detail: { key: k } })) } catch {}
  }
  try { window.dispatchEvent(new CustomEvent('bloom-focus-steps-put', { detail: { key: k } })) } catch {}
}

// #rrggbb → [r,g,b]; anything else falls back to Bloom's teal.
function rgbOf(hex) {
  const h = typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#4A9EB5'
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
}
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t))
const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
// The i-th of n segments, from a deep shade of the task's colour to a pale one.
function shade(color, i, n) {
  const base = rgbOf(color)
  const dark = mix(base, [0, 0, 0], 0.55), light = mix(base, [255, 255, 255], 0.78)
  return css(mix(dark, light, n > 1 ? i / (n - 1) : 0.5))
}

// The circle on a step: the same taps as everywhere (TaskCheck.jsx), with this
// screen's own look.
function FocusCheck({ done, missed, held, name, testId, onDone, onMissed }) {
  const { state, tap, el } = useTaps({ done, missed, held, burst: false, onDone, onMissed })
  return <button ref={el} type="button" className="fs-check" role="checkbox" data-state={state} aria-checked={state === 'done' ? true : state === 'missed' ? 'mixed' : false}
    aria-label={name} title={state === 'missed' ? NOT_DONE_LABEL : undefined} data-testid={testId} onClick={tap}>
    <span aria-hidden="true" data-circle>{state === 'done' && <DoneMark size={testId === 'focus-substep-check' ? 12 : 15} />}</span>
  </button>
}

export default function FocusSteps({ pushUndo = null, markAt = null, onMissed = null, shelf = null, title, color, planned = '', totalMins = null, onEndNow = null, steps = [], subSteps = {}, runs = [], plannedMins = {}, recordedMsByStep = {}, taskKey, sessionKey, preview = false, onStart = null, paused: onBreak, pausedAt, onPause = null, onResume = null, onClose = null, onFinish = null, taskDone = false, stillOn = null, onStepDone, onStepUndo, onSubDone, onSubUndo, onRun, onOrder = null, onAddSub, onRemoveSub = null, onRemoveStep = null, onOwnStep = null, onAddStep = null, onRename = null, onRenameSub = null, onPlanMinutes = null, addStepAsks = false, repeating = false, onAllDone }) {
  // Not started yet: the clock waits, as it does on a break, and no time is
  // kept. Boxes still tick, on the day's own list.
  const paused = onBreak || preview
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  // The record as it was when the session opened, so shares don't shift under
  // you as this session's own times are saved.
  const [record] = useState(runs)
  // What is ticked comes from the day's checklist (steps[].done, and each
  // sub-step's done), the one record every screen reads. This session keeps
  // only the times, and writes every tick and untick back to that record.
  const list = useMemo(() => steps.filter(s => (s.text || '').trim()).map(s => ({ ...s, done: !!s.done, subs: (subSteps[s.id] || []).filter(c => (c.text || '').trim()).map(c => ({ ...c, done: !!c.done })) })), [steps, subSteps])

  // The steps still to do: one you didn't get to is answered, so the clock
  // passes it like a ticked one.
  const gone = (path, done, stepDone) => !done && !!markAt?.(path, false, stepDone)?.missed
  const left = list.map(s => ({ ...s, done: s.done || gone(s.id, s.done), subs: s.subs.map(c => ({ ...c, done: c.done || gone(subKey(s.id, c.id), c.done, s.done) })) }))
  const leftKeys = left.flatMap(s => [s.done && s.id, ...s.subs.map(c => c.done && subKey(s.id, c.id))]).filter(Boolean).join()

  const openSession = () => {
    const saved = loadSession(sessionKey)
    if (saved) return preview ? pause(saved, Date.now()) : paused ? saved : resume(saved, Date.now())
    const s0 = { ...emptySession(), synced: true }
    return switchTo(s0, nextKey(s0, left), Date.now(), paused)
  }
  const [sess, setSess] = useState(openSession)
  useEffect(() => { if (!preview) saveSession(sessionKey, sess) }, [sessionKey, sess, preview])
  // Undo took the start back: the session is as it was before it.
  const wasPreview = useRef(preview)
  useEffect(() => {
    if (preview && !wasPreview.current) setSess(openSession())
    wasPreview.current = preview
  }, [preview])
  // Leaving Focus stops the clock; coming back starts it again where it was.
  const latest = useRef(sess)
  latest.current = sess
  const looking = useRef(preview)
  looking.current = preview
  useEffect(() => () => { if (!looking.current) saveSession(sessionKey, pause(latest.current, Date.now())) }, [sessionKey])
  // Today changed the saved session (a check-in's "Not yet" or "Yes", or Undo
  // took a start back): this screen takes it as it is.
  useEffect(() => {
    const on = (e) => { if (e.detail?.key !== sessionKey || looking.current) return; const v = loadSession(sessionKey); if (v) setSess(v) }
    window.addEventListener('bloom-focus-steps-put', on)
    return () => window.removeEventListener('bloom-focus-steps-put', on)
  }, [sessionKey])
  // Follow the pause button: bank the time at the moment it was paused.
  const wasPaused = useRef(paused)
  useEffect(() => {
    if (paused === wasPaused.current) return
    wasPaused.current = paused
    if (preview) return
    setSess(s => paused ? pause(s, pausedAt || Date.now()) : resume(s, Date.now()))
  }, [paused, pausedAt])
  const clock = paused ? (pausedAt || now) : now

  // On opening: the first time only (a session saved before ticks were
  // written to the day), anything it ticked that the day's record lacks is
  // written now. Every time after, the day's record leads: a box unticked on
  // the day while Focus was closed opens again here.
  const synced = useRef(false)
  useEffect(() => {
    if (synced.current) return
    synced.current = true
    if (!sess.synced) {
      for (const st of list) {
        if (sess.done[st.id] != null && !st.done && onStepDone) onStepDone(st.id)
        for (const c of st.subs) if (sess.done[subKey(st.id, c.id)] != null && !c.done && onSubDone) onSubDone(st.id, c.id)
      }
      setSess(s => ({ ...s, synced: true }))
      return
    }
    const ticked = {}
    for (const st of list) { ticked[st.id] = st.done; for (const c of st.subs) ticked[subKey(st.id, c.id)] = c.done }
    const stale = Object.keys(sess.done).filter(k => ticked[k] === false)
    if (!stale.length) return
    const at = Date.now()
    setSess(s0 => {
      const done = { ...s0.done }
      for (const k of stale) delete done[k]
      const s = { ...s0, done }
      return s.cur && done[s.cur] == null ? s : switchTo(s, nextKey(s, left), at, paused)
    })
  }, [])
  // After that, the day's record leads: a box ticked or unticked on the day
  // (or in Do this now) is ticked or opened again here.
  const seen = useRef(null)
  useEffect(() => {
    const was = seen.current
    const nowMap = {}
    for (const st of list) { nowMap[st.id] = st.done; for (const c of st.subs) nowMap[subKey(st.id, c.id)] = c.done }
    seen.current = nowMap
    if (!was) return
    const at = Date.now()
    let s = bank(latest.current, at), changed = false
    for (const [k, d] of Object.entries(nowMap)) {
      if (was[k] === undefined || was[k] === d) continue
      if (!d && s.done[k] != null) { const done = { ...s.done }; delete done[k]; s = { ...s, done }; changed = true }
      if (d && s.done[k] == null) {
        s = { ...s, done: { ...s.done, [k]: 0 } }
        changed = true
      }
    }
    if (!changed) return
    const cur = s.cur
    const curOpen = cur && s.done[cur] == null && !(nowMap[cur]) && !(cur.includes('/') && (s.done[cur.split('/')[0]] != null || nowMap[cur.split('/')[0]]))
    setSess(curOpen ? s : switchTo(s, nextKey(s, left), at, paused))
  }, [list])

  // The one being timed was taken off, or made a step of its own (it keeps its
  // id then, and the time it already had goes with it).
  useEffect(() => {
    const has = (k) => { const [a, b] = k.split('/'); const st = list.find(x => x.id === a); return !!st && (!b || st.subs.some(c => c.id === b)) }
    const at = Date.now()
    let s = bank(latest.current, at), changed = false
    for (const k of new Set([...Object.keys(s.acc), ...Object.keys(s.done), ...(s.cur ? [s.cur] : [])])) {
      if (has(k)) continue
      // Out of the step it sat in, or (Undo) back into it.
      const inside = k.includes('/') ? null : list.find(x => x.subs.some(c => c.id === k))
      const id = k.includes('/') ? k.split('/')[1] : inside ? subKey(inside.id, k) : null
      if (!id || !has(id)) continue
      const move = (o) => { if (!o || o[k] == null) return o; const { [k]: v, ...rest } = o; return { ...rest, [id]: v } }
      s = { ...s, acc: move(s.acc), done: move(s.done), doneAt: move(s.doneAt), firstAt: move(s.firstAt) }
      if (s.cur === k) s = s.done[id] == null ? switchTo({ ...s, cur: null, since: null }, id, at, paused) : { ...s, cur: null, since: null }
      changed = true
    }
    if (s.cur && !has(s.cur)) { s = switchTo({ ...s, cur: null, since: null }, nextKey(s, left), at, paused); changed = true }
    else if (!s.cur && changed) s = switchTo(s, nextKey(s, left), at, paused)
    if (changed) setSess(s)
  }, [list])

  // The one being timed was marked, or one was opened again with nothing on.
  useEffect(() => {
    setSess(s => {
      const [sid, cid] = String(s.cur || '').split('/'), st = left.find(x => x.id === sid)
      if (st && !st.done && !(cid && st.subs.find(c => c.id === cid)?.done)) return s
      const next = nextKey(s, left)
      return next === s.cur ? s : switchTo(s, next, Date.now(), paused)
    })
  }, [leftKeys])
  // Two taps on a step: its time so far is kept in the session, nothing is
  // recorded as done.
  const miss = (key, text, on) => {
    if (on) setSess(s => { if (s.done[key] == null) return s; const done = { ...s.done }; delete done[key]; return { ...s, done } })
    markAt(key, false)?.set(text, on)
  }

  // Not started yet: it starts with whichever is first now.
  const order = left.flatMap(s => [s.id, ...s.subs.map(c => c.id)]).join()
  const wasOrder = useRef(order)
  useEffect(() => {
    if (wasOrder.current === order) return
    wasOrder.current = order
    if (preview) setSess(s => switchTo(s, nextKey(s, left), Date.now(), true))
  }, [order])
  // Hold one and drag it. `inside`: the step it sits in, null for a step itself.
  // It is saved for today as you let go; on a repeating task, which days it is
  // for is asked under it, and leaving that alone keeps it to today. Not when only
  // something from the inventory changed places: it isn't in the routine otherwise.
  const [moved, setMoved] = useState(null)   // { inside, ids, id, text, back }
  const drop = (inside) => (rows, one) => {
    const ids = rows.map(x => x.id), undo = onOrder.save(inside, ids, 'today')
    if (!undo) return
    if (!addStepAsks) { onOrder.say(one.text, null, undo, undo.also); return }
    const own = (l) => l.filter(id => !isGuest(id)).join()
    const before = moved?.inside === inside ? moved.back : null
    if (!inside && !before && own(ids) === own(list.map(s => s.id))) { onOrder.say(one.text, 'today', undo); return }
    // One question at a time: it stays under the step it was first asked about.
    setMoved({ inside, ids, id: before && isGuest(one.id) ? moved.id : one.id, text: before && isGuest(one.id) ? moved.text : one.text, back: () => { const ok = undo(); return before ? before() && ok : ok } })
  }
  const keepOrder = (scope) => {
    const later = scope === 'later' ? onOrder.save(moved.inside, moved.ids, 'later') : null
    const { back } = moved
    onOrder.say(moved.text, scope, later ? () => { const ok = later(); return back() && ok } : back, later?.also)
    setMoved(null)
  }

  const curStep = sess.cur ? sess.cur.split('/')[0] : null
  const curRan = curStep ? stepTime(sess, curStep, (list.find(x => x.id === curStep)?.subs || []).map(c => c.id), clock) : 0

  // A sub-step's own time: the minutes you gave it, or what it usually takes
  // once it has been timed twice. With neither there is none: it is never
  // given a slice of its step's time, which said 2 minutes for a shower.
  const ownSubMs = (stepId, c) => {
    if (!c) return null
    const set = plannedMins[subKey(stepId, c.id)]
    if (set > 0) return set * 60000
    const usual = usualTime(record, { task: taskKey, step: c.id, parent: stepId, text: c.text })
    return usual && usual.n >= ENOUGH_RUNS ? usual.ms : null
  }

  // A step's time to count down from: the minutes you set, or what it usually
  // takes once it has been timed twice. With neither its clock counts up.
  const ownStepMs = (s) => {
    if (!s) return null
    if (plannedMins[s.id] > 0) return plannedMins[s.id] * 60000
    const usual = usualTime(record, { task: taskKey, step: s.id, text: s.text })
    return usual && usual.n >= ENOUGH_RUNS ? (sess.timerAllotments || {})[s.id] ?? usual.ms : null
  }
  const allDone = list.length > 0 && left.every(s => sess.done[s.id] != null || s.done)

  // The ring: each step's part of it, from what it takes (lib/focusRing.js).
  const { plan: shares, own: timedSteps } = useMemo(() => stepPlans(record, taskKey, list, { setMins: totalMins, plannedMins }), [record, taskKey, list, totalMins, plannedMins])
  const pieces = useMemo(() => {
    const all = { ...shares }
    for (const s of list) for (const [id, ms] of Object.entries(startShares(s.subs.map(c => ({ id: c.id, usualMs: ownSubMs(s.id, c) ?? undefined })), shares[s.id] || null))) all[subKey(s.id, id)] = ms
    return ringPieces(list, sess, all, clock)
  }, [list, sess, shares, clock])

  // The target is kept from when the step started, so a time saved meanwhile
  // can't move the countdown's zero.
  const activeKey = sess.cur && !allDone ? sess.cur : null
  const activeStep = activeKey ? list.find(s => s.id === curStep) : null
  const activeSub = activeKey?.includes('/') ? activeKey.split('/')[1] : null
  const stepTarget = ownStepMs(activeStep)
  const subUsed = activeSub ? timeOn(sess, activeKey, clock) : 0
  // Null for a sub-step with no time of its own: its clock counts up.
  const subTarget = activeStep && activeSub ? ownSubMs(curStep, activeStep.subs.find(c => c.id === activeSub)) : stepTarget
  useEffect(() => {
    if (!activeKey || !activeStep || stepTarget == null) return
    setSess(s => {
      if (s.cur !== activeKey) return s
      const saved = s.timerAllotments || {}
      if (saved[curStep] != null) return s
      return { ...s, timerAllotments: { ...saved, [curStep]: stepTarget } }
    })
  }, [activeKey, curStep, stepTarget, !!activeStep])

  const record1 = (run) => { if (run.ms >= 5000 && onRun) onRun({ ...run, task: taskKey, title, at: Date.now() }) }

  // Tick a step (lumping in any sub-steps not ticked on their own) or a sub-step.
// A sub-step only ever ticks itself.
  const tick = (key) => {
    const at = Date.now()
    let s = bank(sess, at)
    const [stepId, subId] = key.split('/')
    const step = list.find(x => x.id === stepId)
    if (!step) return
    const subIds = step.subs.map(c => c.id)
    const finishStep = () => {
      const ms = stepTime(s, stepId, subIds, at)
      const allot = ownStepMs(step)
      s = { ...s, done: { ...s.done, [stepId]: ms }, doneAt: { ...s.doneAt, [stepId]: at } }
      record1({ step: stepId, parent: null, text: step.text, ms, observedStartAt: observedStepStart(s, stepId, subIds, at), planMs: allot ? Math.round(allot) : null })
      if (onStepDone) onStepDone(stepId)
    }
    if (subId) {
      const ms = timeOn(s, key, at)
      const allot = ownSubMs(stepId, step.subs.find(c => c.id === subId))
      s = { ...s, done: { ...s.done, [key]: ms }, doneAt: { ...s.doneAt, [key]: at } }
      record1({ step: subId, parent: stepId, text: step.subs.find(c => c.id === subId)?.text || '', ms, planMs: allot ? Math.round(allot) : null })
      if (onSubDone) onSubDone(stepId, subId)
      // Ticking a sub-step never ticks its step: once its sub-steps are done the
      // clock moves on to the step itself, and the step is ticked on its own.
    } else finishStep()
    const next = nextKey(s, left)
    s = switchTo(s, next, at, paused)
    if (!next && onAllDone) onAllDone()
    setSess(s)
  }
  // Open a ticked step (or sub-step) again: it comes off the done list, its
  // clock picks up from the time it had, and the box on the day is unticked.
  // Only that one: its step, if ticked, stays ticked and the clock stays put.
  const reopen = (key) => {
    const at = Date.now()
    let s = bank(sess, at)
    const [stepId, subId] = key.split('/')
    const st = list.find(x => x.id === stepId)
    const done = { ...s.done }
    delete done[key]
    const stepWasDone = done[stepId] != null || !!st?.done
    s = { ...s, done }
    if (subId && onSubUndo && (st?.subs.find(c => c.id === subId)?.done)) onSubUndo(stepId, subId)
    if (!subId && onStepUndo) onStepUndo(stepId)
    setSess(subId && stepWasDone ? s : switchTo(s, key, at, paused))
  }
  // The clock on the step is stopped at 0:00 after "Not yet" to a check-in, with
  // no break on: it waits for you to start it.
  const waiting = !paused && !!sess.cur && sess.since == null
  // Tap a step's name to move the clock to it; it picks up any time it had. On
  // the step whose clock is waiting after "Not yet", the tap starts it.
  const pick = (key) => {
    if (leftKeys.split(',').includes(key) || sess.done[key] != null) return
    if (key === sess.cur) { if (waiting) setSess(s => startOn(s, key, Date.now())); return }
    setSess(s => switchTo(s, key, Date.now(), paused))
  }

  const centre = (() => {
    if (allDone || !sess.cur) return null
    const [sid, cid] = sess.cur.split('/')
    const st = list.find(x => x.id === sid)
    if (cid) {
      return { name: st?.subs.find(c => c.id === cid)?.text || '', parent: st?.text, of: subTarget, ran: subUsed }
    }
    return { name: st?.text || '', of: stepTarget, ran: curRan }
  })()

  // ↺ under the clock: the step you're on starts again from 0:00 (lib/stepTimer.js
  // restart), with one Undo that puts its time back, in Focus or after leaving it.
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  const restartNow = () => {
    const before = sess, name = centre?.name || ''
    setSess(s => restart(s, Date.now(), paused))
    pushUndo?.(`restarted “${name}”`, () => { if (alive.current) setSess(before); else putFocusSession(sessionKey, pause(before, Date.now())) })
  }

  const completedTimes = { ...sess.done, ...recordedMsByStep }
  // Adding a step inside one (the one you're on has its own + line; any other
  // from its ⋯), or after the last one (`after`: the line under the list).
  const [adding, setAdding] = useState(null)   // { step: { id, text }, phase: 'name'|'when', after }
  const [draft, setDraft] = useState('')
  const addBox = useRef(null)
  const stopAdding = () => { setAdding(null); setDraft('') }
  const addTo = activeStep && onAddSub ? activeStep : null
  const add = (scope) => {
    const words = draft.trim()
    ;(adding.after ? onAddStep : onAddSub)(adding.step.id, words, scope)
    stopAdding()
  }
  useEffect(() => { if (adding) addBox.current?.scrollIntoView({ block: 'nearest' }) }, [adding])
  // The steps are edited here the way the task sheet edits them, from the ⋯ on
  // each (NestedStepControls.jsx, the same ⋯ as Today's checklist): Rename, Set
  // time, a step inside, Move out, Remove. Rename turns the name into a box to
  // type in; what's typed is saved where every screen reads it.
  const [naming, setNaming] = useState(null)   // the step being renamed: its id, or 'step/inside'
  const rename = (key, words) => { const [sid, cid] = key.split('/'); if (cid) onRenameSub?.(sid, cid, words); else onRename?.(sid, words) }
  // A press in the ⋯, its menu or the name box is never the start of a drag.
  const still = { onPointerDown: e => e.stopPropagation() }
  // Not on another task shown inside this one, nor on that task's own boxes.
  const stepMenu = (s, isDone) => !String(s.id).startsWith('in:') && (onRename || onPlanMinutes || onAddSub || onRemoveStep) ? (
    <span className="fs-more" {...still}>
      <NestedStepMenu own label={s.text} items={s.subs} askRemove={addStepAsks}
        onRename={onRename ? () => setNaming(s.id) : null}
        time={onPlanMinutes && !isDone ? { minutes: plannedMins[s.id], onSave: v => onPlanMinutes(s.id, v) } : null}
        onAddTap={onAddSub ? () => setAdding({ step: { id: s.id, text: s.text }, phase: 'name' }) : null}
        onRemove={onRemoveStep ? scope => onRemoveStep(s.id, scope) : null} />
    </span>) : null
  const subMenu = (s, c, k, cDone) => !c.own && (onRenameSub || onPlanMinutes || onOwnStep || onRemoveSub) ? (
    <span className="fs-more" {...still}>
      <NestedStepMenu label={c.text} parent={s.text} ask={!!c.ask}
        onRename={onRenameSub ? () => setNaming(k) : null}
        time={onPlanMinutes && !cDone ? { minutes: plannedMins[k], onSave: v => onPlanMinutes(k, v) } : null}
        onOwnStep={onOwnStep ? scope => onOwnStep(s.id, c.id, scope) : null}
        onRemove={onRemoveSub ? () => onRemoveSub(s.id, c.id) : null} />
    </span>) : null

  // Every row on the list once: each step, and each one inside it.
  const rows = list.flatMap(s => [[s.id, s.done], ...s.subs.map(c => [subKey(s.id, c.id), c.done])])
  const count = { ticked: rows.filter(([k, d]) => d || sess.done[k] != null).length, total: rows.length }
  const openCount = count.total - count.ticked
  const timedMs = recordedChecklistMs(
    list.map(s => ({ ...s, done: s.done || sess.done[s.id] != null })),
    Object.fromEntries(list.map(s => [s.id, s.subs.map(c => ({ ...c, done: c.done || sess.done[subKey(s.id, c.id)] != null }))])),
    completedTimes)
  const est = (ms) => ms >= 60000 ? `${Math.round(ms / 60000)} min est.` : ''
  const togo = centre && centre.of != null ? centre.of - centre.ran : null

  const tapDone = useTwoTaps(() => onFinish(count), onMissed)
  // The last step ticked while you watch: the ring closes and spins, then the
  // task is finished (ticked, ending now) and Focus closes to Today, where it
  // shines and its coin goes in the jar. Nothing left to tap (Vivian, 2026-12-27:
  // "I just finished a focused event and all it has to give me is an exit
  // button"). Opened on a task already all done, it only shows it. Exit, or
  // unticking before the spin is over, leaves it as it is.
  const wasOpen = useRef(!allDone)
  useEffect(() => {
    if (!allDone) { wasOpen.current = true; return }
    if (!wasOpen.current || preview) return
    if (!taskDone && stillOn?.()) return   // only steps put in meanwhile are done: the task goes on (lib/stepList.js)
    wasOpen.current = false
    const quick = document.hidden || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => { if (!alive.current) return; if (onFinish && !taskDone) onFinish(count); else onClose?.() }, quick ? 900 : 3000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDone])
  // One row: name (or the box it becomes under Rename), its time, its ⋯, then the circle.
  const row = ({ key, text, done, cur, stepDone = false, inside = null, side, note = '', dot = null, hold = {}, menu = null }) => (
    <div {...hold} className="fs-row" data-testid="focus-row" data-now={cur ? '' : undefined} data-done={done ? '' : undefined}>
      {dot && <span className="fs-dot" style={{ background: dot }} />}
      {naming === key
        ? <StepNameBox className="fs-name-box" data-testid="focus-name-box" value={text} onSave={words => rename(key, words)} onClose={() => setNaming(null)} onClick={e => e.stopPropagation()} {...still} />
        : <button type="button" className="fs-label" data-testid="focus-step-name" data-text={text} aria-label={text} aria-current={cur ? 'step' : undefined} onClick={() => { if (!done) pick(key) }}><span>{inside && cur ? '▸ ' : ''}{text}</span></button>}
      <span className="fs-side">{done ? (completedTimes[key] > 0 ? `✓ ${fmtLeft(completedTimes[key])}` : '✓') : side}{!done && note && <small>{note}</small>}</span>
      {menu}
      {(() => { const mark = markAt?.(key, done, stepDone)
        return <FocusCheck done={done} missed={!done && !!mark?.missed} held={!!mark?.held} name={text} testId={inside ? 'focus-substep-check' : 'focus-step-check'}
          onDone={next => next ? tick(key) : reopen(key)} onMissed={mark ? on => miss(key, text, on) : null} /> })()}
    </div>
  )

  return (
    <div className="fs" data-testid="focus-steps">
      <div className="fs-ring" data-testid="focus-top">
        <FocusRing pieces={pieces} shadeOf={i => shade(color, i, list.length)} whole={allDone} />
        <div className="fs-centre">
          {centre ? <>
            {centre.parent && <div className="fs-parent" data-testid="focus-parent-label" title={centre.parent}>Subtask of {centre.parent}</div>}
            <div className="fs-name" data-testid="focus-current-name" title={centre.name}>{centre.name}</div>
            <div className="fs-time" data-testid="step-countdown" style={{ opacity: onBreak ? .55 : 1 }}>{fmtLeft(Math.abs(togo ?? centre.ran))}</div>
            <div className="fs-word" data-testid="step-clock-word">{onBreak ? '❚❚ paused' : waiting ? 'not yet' : togo == null ? 'so far' : togo < 0 ? 'over' : 'left'}</div>
            {!preview && <button type="button" className="fs-restart" data-testid="step-restart" aria-label={`Restart ${centre.name}`} onClick={restartNow}><InlineIcon id="sync" /></button>}
          </> : allDone && <>
            <div className="fs-end" data-testid="focus-current-name" role="status">{!openCount ? 'All done' : repeating ? 'Routine finished' : 'Task finished'}</div>
            {openCount > 0 && <div className="fs-word" data-testid="focus-parent-label">{count.ticked} of {count.total} steps ticked</div>}
          </>}
        </div>
      </div>

      <div className="fs-title serif" data-testid="focus-title">{title}</div>
      {preview ? <button type="button" className="fs-start" onClick={onStart}>Start now</button> : <div className="fs-total">
        <div data-testid="focus-recorded-total">{timedMs > 0 ? <>Timed steps: <strong>{fmtLeft(timedMs)}</strong></> : 'No timed steps recorded yet'}</div>
        <div>Subtask time is included in its parent step. Open-step times are estimates.</div>
      </div>}

      <div className="fs-mid">
      <div className="fs-list" data-testid="focus-list">
        <NestedStepRows className="fs-drag" scrolls items={list} onReorder={onOrder && !list.some(s => String(s.id).startsWith('in:')) ? drop(null) : null} row={(s, hold) => {
          const i = list.indexOf(s)
          const isCur = curStep === s.id && !allDone, isDone = s.done || sess.done[s.id] != null
          const inSub = isCur && activeSub != null
          const doneSubs = s.subs.filter(c => c.done || sess.done[subKey(s.id, c.id)] != null).length
          return (
            <div className="fs-step" data-testid="focus-step" data-current={isCur ? '1' : undefined} data-done={isDone ? '' : undefined}>
              {row({ hold, key: s.id, text: s.text, done: isDone, cur: isCur && !inSub, dot: isDone ? '#fff' : shade(color, i, list.length),
                side: isCur ? fmtLeft(stepTarget != null ? stepTarget - curRan : curRan) : timedSteps.has(s.id) ? est(shares[s.id]) : '',
                note: inSub ? (stepTarget == null ? 'step so far' : stepTarget < curRan ? 'step over' : 'step left') : '', menu: stepMenu(s, isDone) })}
              {s.subs.length > 0 && (
                <div className="fs-subs" role="group" aria-label={`Inside ${s.text}`} data-testid="focus-subtask-group">
                  <div className="fs-count"><span>Subtasks</span><span>{doneSubs} of {s.subs.length} done</span></div>
                  <NestedStepRows className="fs-drag" scrolls items={s.subs} onReorder={onOrder && !s.subs.some(c => c.own) ? drop(s.id) : null} row={(c, hold) => {
                    const k = subKey(s.id, c.id), cCur = sess.cur === k && !allDone, cDone = sess.done[k] != null || c.done
                    return (
                      <div className="fs-sub" data-testid="focus-substep" data-done={cDone ? '' : undefined}>
                        {row({ hold, key: k, text: c.text, done: cDone, cur: cCur, stepDone: isDone, inside: s.text,
                          side: cCur ? fmtLeft(subTarget != null ? subTarget - subUsed : subUsed) : est(ownSubMs(s.id, c)),
                          note: !cCur ? '' : subTarget == null ? 'so far' : subTarget < subUsed ? 'subtask over' : 'subtask left', menu: subMenu(s, c, k, cDone) })}
                      </div>
                    )
                  }} />
                </div>
              )}
              {moved && (moved.inside || moved.id) === s.id && <div className="step-menu fs-when" data-testid="focus-order"><StepScope heading="Keep this order?" onCancel={() => { moved.back(); setMoved(null) }} onPick={keepOrder} /></div>}
              {adding?.step.id === s.id ? (adding.phase === 'when'
                ? <div ref={addBox} className="step-menu fs-when" data-testid="focus-add"><StepScope heading="Add this step to your routine?" onCancel={stopAdding} onPick={add} /></div>
                : <form ref={addBox} className="fs-form" data-testid="focus-add" onSubmit={e => { e.preventDefault(); if (!draft.trim()) stopAdding(); else if (addStepAsks) setAdding(a => ({ ...a, phase: 'when' })); else add('today') }}>
                  <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label="Step name" placeholder={adding.after ? 'New step' : 'Step inside this one'} data-testid="focus-add-name" />
                  <button type="submit">Add</button>
                </form>)
                : isCur && addTo && <button type="button" className="fs-add" data-testid="focus-add-step" onClick={() => setAdding({ step: { id: s.id, text: s.text }, phase: 'name' })}>+ {addWords(s.text, s.subs, 'subtask')}</button>}
            </div>
          )
        }} />
        {onAddStep && !allDone && !adding?.after && list.length > 0 && <button type="button" className="fs-add fs-add--end" data-testid="focus-add-after"
          onClick={() => { const last = list[list.length - 1]; setAdding({ step: { id: last.id, text: last.text }, phase: 'name', after: true }) }}>+ {addWords(title, list, 'subtask')}</button>}
      </div>
      {shelf && !allDone && <FocusShelf {...shelf} />}
      </div>

      {planned && <div className="fs-planned" data-testid="focus-planned-window">Planned: {planned}</div>}
      <div className="fs-buttons">
        {onFinish && !taskDone && <button type="button" data-solid={preview ? undefined : ''} onClick={tapDone}><span aria-hidden="true">✓ </span>Mark done</button>}
        {onEndNow && !preview && !taskDone && <button type="button" onClick={() => onEndNow(count)}><InlineIcon id="stop" /> End now</button>}
        {!preview && !allDone && (paused ? <button type="button" data-solid="" onClick={onResume}><InlineIcon id="play" /> Resume</button>
          : onPause && <button type="button" onClick={onPause}><span aria-hidden="true">❚❚ </span>Pause</button>)}
        <button type="button" data-clear="" onClick={onClose}>Exit</button>
      </div>
    </div>
  )
}
