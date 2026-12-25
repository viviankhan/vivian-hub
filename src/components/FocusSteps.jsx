// src/components/FocusSteps.jsx
// Focus Now for a task with steps (its subtasks). One step is timed at a time,
// counting down from what that step usually takes. The ring is split into the
// steps, shaded dark to light, and fills as you go until it is whole. A step can
// hold sub-steps, each timed too; ticking the step itself records it as one time.
// Made for doing, half awake: one tap ticks, the list never moves under your
// finger, and it asks and says nothing extra. Editing lives on Today. The arithmetic is
// lib/stepTimer.js.
import { useState, useEffect, useMemo, useRef } from 'react'
import { NestedStepMenu, StepScope } from './NestedStepControls.jsx'
import { InlineIcon } from './IconPicker.jsx'
import {
  usualTime, startShares, stepPlans, layout, fmtLeft, subKey, emptySession,
  timeOn, stepTime, observedStepStart, nextKey, switchTo, pause, resume, bank,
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

// #rrggbb → [r,g,b]; anything else falls back to Bloom's teal.
function rgbOf(hex) {
  const h = typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#4A9EB5'
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
}
const INK = '#1F2A33'   // dark, on a white circle or button
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t))
const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
// The i-th of n segments, from a deep shade of the task's colour to a pale one.
function shade(color, i, n) {
  const base = rgbOf(color)
  const dark = mix(base, [0, 0, 0], 0.55), light = mix(base, [255, 255, 255], 0.78)
  return css(mix(dark, light, n > 1 ? i / (n - 1) : 0.5))
}

// An arc of the ring, from fraction a to b of the way round (0 = top).
function arc(cx, cy, r, a, b) {
  if (b - a >= 0.9999) b = a + 0.9999
  const pt = (f) => [cx + r * Math.sin(2 * Math.PI * f), cy - r * Math.cos(2 * Math.PI * f)]
  const [x1, y1] = pt(a), [x2, y2] = pt(b)
  return `M ${x1} ${y1} A ${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${x2} ${y2}`
}

export default function FocusSteps({ title, color, fg, btnBorder, totalMins = null, steps = [], subSteps = {}, runs = [], plannedMins = {}, recordedMsByStep = {}, taskKey, sessionKey, paused, pausedAt, onPause = null, onResume = null, onClose = null, footer = null, onStepDone, onStepUndo, onSubDone, onSubUndo, onRun, onAddSub, onRemoveSub = null, onOwnStep = null, onAddStep = null, addStepAsks = false, repeating = false, onAllDone }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  // The record as it was when the session opened, so shares don't shift under
  // you as this session's own times are saved.
  const [record] = useState(runs)
  // What is ticked comes from the day's checklist (steps[].done, and each
  // sub-step's done), the one record every screen reads. This session keeps
  // only the times, and writes every tick and untick back to that record.
  const list = useMemo(() => steps.filter(s => (s.text || '').trim()).map(s => ({ ...s, done: !!s.done, subs: (subSteps[s.id] || []).filter(c => (c.text || '').trim()).map(c => ({ ...c, done: !!c.done })) })), [steps, subSteps])

  const [sess, setSess] = useState(() => {
    const saved = loadSession(sessionKey)
    if (saved) return paused ? saved : resume(saved, Date.now())
    const s0 = { ...emptySession(), synced: true }
    return switchTo(s0, nextKey(s0, list), Date.now(), paused)
  })
  useEffect(() => { saveSession(sessionKey, sess) }, [sessionKey, sess])
  // Leaving Focus stops the clock; coming back starts it again where it was.
  const latest = useRef(sess)
  latest.current = sess
  useEffect(() => () => saveSession(sessionKey, pause(latest.current, Date.now())), [sessionKey])
  // Follow the pause button: bank the time at the moment it was paused.
  const wasPaused = useRef(paused)
  useEffect(() => {
    if (paused === wasPaused.current) return
    wasPaused.current = paused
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
      return s.cur && done[s.cur] == null ? s : switchTo(s, nextKey(s, list), at, paused)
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
    setSess(curOpen ? s : switchTo(s, nextKey(s, list), at, paused))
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
    if (s.cur && !has(s.cur)) { s = switchTo({ ...s, cur: null, since: null }, nextKey(s, list), at, paused); changed = true }
    else if (!s.cur && changed) s = switchTo(s, nextKey(s, list), at, paused)
    if (changed) setSess(s)
  }, [list])

  // Each open step's time: what it usually takes (lib/stepTimer.js stepPlans,
  // the same rule as the checklist on the day and the task's length on the
  // timeline), or an even split of the task's length when no step has been
  // timed yet. It does not depend on how much of the task's time is left: the
  // ring holds the done steps' actual times and the open steps' own times, and
  // the step you're on grows past its time if it runs over.
  const ringItems = list.filter(s => !s.done || sess.done[s.id] != null)
  const curStep = sess.cur ? sess.cur.split('/')[0] : null
  const curRan = curStep ? stepTime(sess, curStep, (list.find(x => x.id === curStep)?.subs || []).map(c => c.id), clock) : 0
  const { plan: shares } = useMemo(() => stepPlans(record, taskKey, list, { setMins: totalMins, plannedMins }), [record, taskKey, list, totalMins, plannedMins])
  const lay = layout(ringItems.map(s => ({ id: s.id, share: sess.done[s.id] == null ? (shares[s.id] || 0) : 0, doneMs: sess.done[s.id] })), null, curStep, curRan)
  const segOf = (id) => lay.segs.find(x => x.id === id)

  // A sub-step's own time: the minutes you gave it, or what it usually takes
  // once it has been timed twice. With neither there is none: it is never
  // given a slice of its step's time, which said 2 minutes for a shower.
  const ownSubMs = (stepId, c) => {
    if (!c) return null
    const set = plannedMins[subKey(stepId, c.id)]
    if (set > 0) return set * 60000
    const usual = usualTime(record, { task: taskKey, step: c.id, parent: stepId, text: c.text })
    return usual && usual.n >= 2 ? usual.ms : null
  }

  // A step's sub-steps split its arc of the ring (the drawing only).
  const subLayout = (s) => {
    const seg = segOf(s.id)
    const allot = seg ? seg.allotMs : null
    const sh = startShares(s.subs.map(c => ({ id: c.id, usualMs: usualTime(record, { task: taskKey, step: c.id, parent: s.id, text: c.text })?.ms })), allot)
    const curSub = sess.cur && sess.cur.startsWith(s.id + '/') ? sess.cur.slice(s.id.length + 1) : null
    return layout(s.subs.map(c => ({ id: c.id, share: sh[c.id] || 0, doneMs: sess.done[subKey(s.id, c.id)] })), allot, curSub, curSub ? timeOn(sess, sess.cur, clock) : 0)
  }

  // A step's time to count down from: the minutes you set, or what it usually
  // takes once it has been timed twice. With neither its clock counts up; the
  // even share the ring draws it at is only a drawing.
  const ownStepMs = (s) => {
    if (!s) return null
    if (plannedMins[s.id] > 0) return plannedMins[s.id] * 60000
    const usual = usualTime(record, { task: taskKey, step: s.id, text: s.text })
    return usual && usual.n >= 2 ? (sess.timerAllotments || {})[s.id] ?? usual.ms : null
  }
  const allDone = list.length > 0 && list.every(s => sess.done[s.id] != null || s.done)

  // Freeze an active timer's original target. Ring layout may grow its slice
  // to fit elapsed time, but that must never move the countdown's zero.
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
    const next = nextKey(s, list)
    s = switchTo(s, next, at, paused)
    if (!next && onAllDone) onAllDone()
    setSess(s)
  }
  // Open a ticked step (or sub-step) again: it comes off the done list, its
  // clock picks up from the time it had, and the box on the day is unticked.
  // Only that one: its step, if ticked, stays ticked and the clock stays put.
  const reopen = (key) => {
    const at = Date.now()
    // The second half of a double tap, not a wish to untick what was just ticked.
    if (at - (sess.doneAt?.[key] || 0) < 900) return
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
  const pick = (key) => { if (key !== sess.cur && sess.done[key] == null) setSess(s => switchTo(s, key, Date.now(), paused)) }

  // ── The ring ──
  const R = 104, SW = 14, GAP = ringItems.length > 1 ? 0.006 : 0
  const ringTotal = lay.totalMs || 1
  const centre = (() => {
    if (allDone || !sess.cur) return null
    const [sid, cid] = sess.cur.split('/')
    const st = list.find(x => x.id === sid)
    if (cid) {
      return { name: st?.subs.find(c => c.id === cid)?.text || '', parent: st?.text, left: subTarget == null ? null : subTarget - subUsed }
    }
    return { name: st?.text || '', left: stepTarget == null ? null : stepTarget - curRan, ran: curRan }
  })()

  const completedTimes = { ...sess.done, ...recordedMsByStep }
  // Adding a step: after or inside the one you were on when you tapped it.
  const [adding, setAdding] = useState(null)   // { step: { id, text }, where, phase: 'where'|'name'|'when' }
  const [draft, setDraft] = useState('')
  const addBox = useRef(null)
  const stopAdding = () => { setAdding(null); setDraft('') }
  const addTo = activeStep && onAddSub ? activeStep : null
  const canPutAfter = (s) => !!onAddStep && !String(s.id).startsWith('in:')
  const startAdding = () => setAdding({ step: { id: addTo.id, text: addTo.text }, ...(canPutAfter(addTo) ? { phase: 'where', where: null } : { phase: 'name', where: 'inside' }) })
  const add = (scope) => {
    const words = draft.trim()
    if (adding.where === 'after') onAddStep(adding.step.id, words, scope); else onAddSub(adding.step.id, words, scope)
    stopAdding()
  }
  useEffect(() => { if (adding) addBox.current?.scrollIntoView({ block: 'nearest' }) }, [adding])

  const big = { minHeight:52, width:'100%', borderRadius:16, border:'none', background:fg, color:INK, fontWeight:700, fontSize:17, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }
  // One row of the checklist: name, its time or Now, then the circle. The
  // circle is one button in one place, whichever of the three it shows.
  const row = ({ key, text, done, cur, size, menu = null }) => (
    <div data-testid="focus-row" style={{ display:'flex', alignItems:'center', gap:6, minHeight:48, borderRadius:14, padding:'2px 4px 2px 12px', boxSizing:'border-box', border:`1.5px solid ${cur ? btnBorder : 'transparent'}`, background: cur ? 'rgba(0,0,0,.16)' : 'transparent' }}>
      <button type="button" data-testid="focus-step-name" onClick={() => { if (!done) pick(key) }} aria-current={cur ? 'step' : undefined}
        style={{ flex:1, minWidth:0, minHeight:44, overflowWrap:'anywhere', textAlign:'left', background:'none', border:'none', padding:0, color:fg, cursor: done ? 'default' : 'pointer', fontFamily:'DM Sans,sans-serif', fontSize:size, lineHeight:1.3, fontWeight: cur ? 800 : 600, textDecoration: done ? 'line-through' : 'none' }}>{text}</button>
      <span style={{ flexShrink:0, fontSize:13, fontWeight:700, fontVariantNumeric:'tabular-nums' }}>{done ? (completedTimes[key] > 0 ? fmtLeft(completedTimes[key]) : '') : cur ? 'Now' : ''}</span>
      {menu}
      <button type="button" role="checkbox" aria-checked={done} aria-label={text} data-testid={key.includes('/') ? 'focus-substep-check' : 'focus-step-check'} onClick={() => done ? reopen(key) : tick(key)}
        style={{ width:44, height:44, flexShrink:0, display:'grid', placeItems:'center', padding:0, border:'none', background:'none', cursor:'pointer' }}>
        <span aria-hidden="true" data-circle style={{ boxSizing:'border-box', width:32, height:32, borderRadius:'50%', display:'grid', placeItems:'center', border:`2px solid ${fg}`, background: done || cur ? fg : 'transparent', color:INK, fontWeight:800, fontSize:17, lineHeight:1 }}>{done ? '✓' : ''}</span>
      </button>
    </div>
  )

  return (
    <div style={{ width:'100%', maxWidth:430, height:'100%', minHeight:0, display:'flex', flexDirection:'column' }} data-testid="focus-steps">
      {/* The top never changes height, so ticking can't move the list. */}
      <div style={{ flexShrink:0, padding:'0 20px' }}>
      <div data-testid="focus-title" style={{ height:44, marginRight:52, display:'flex', alignItems:'center', fontSize:14, fontWeight:600, marginBottom:8 }}>
        <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{title}</span>
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:16, height:132, marginBottom:12 }}>
      <div style={{ position:'relative', width:132, height:132, flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center' }}>
        <svg viewBox="0 0 240 240" width="132" height="132" style={{ position:'absolute' }} aria-hidden="true">
          {allDone ? (
            <circle cx="120" cy="120" r={R} fill="none" stroke={fg} strokeWidth={SW} data-testid="ring-whole" />
          ) : lay.segs.map((g, i) => {
            if (g.lenMs <= 0) return null
            const a = g.startMs / ringTotal + GAP / 2, b = (g.startMs + g.lenMs) / ringTotal - GAP / 2
            if (b <= a) return null
            const f = a + (b - a) * (g.lenMs ? g.fillMs / g.lenMs : 0)
            const c = shade(color, i, lay.segs.length)
            const parent = list.find(s => s.id === g.id)
            const children = parent?.subs.length ? subLayout(parent) : null
            return (
              <g key={g.id} data-testid="ring-seg" data-state={g.state}>
                <path d={arc(120, 120, R, a, b)} fill="none" stroke={fg} strokeOpacity={0.16} strokeWidth={SW} strokeLinecap="butt" />
                {/* Filled: a rim in the screen's text colour with the step's
                    shade inside, so a shade close to the background still shows. */}
                {f > a && <path d={arc(120, 120, R, a, f)} fill="none" stroke={fg} strokeOpacity={0.9} strokeWidth={SW} strokeLinecap="butt" />}
                {f > a && <path d={arc(120, 120, R, a, f)} fill="none" stroke={c} strokeWidth={SW - 5} strokeLinecap="butt" />}
                {/* Smaller arcs show the subtask portions inside this parent's span, not extra time. */}
                {children?.totalMs > 0 && children.segs.map(child => {
                  if (child.lenMs <= 0) return null
                  const span = b - a, track = children.totalMs
                  const lo = a + span * Math.min(1, child.startMs / track)
                  const hi = a + span * Math.min(1, (child.startMs + child.lenMs) / track)
                  const gap = children.segs.length > 1 ? Math.min(0.002, (hi - lo) / 8) : 0
                  const c0 = lo + gap, c1 = hi - gap
                  if (c1 <= c0) return null
                  const p = c0 + (c1 - c0) * child.fillMs / child.lenMs
                  return <g key={child.id} data-testid="ring-subseg" data-state={child.state}>
                    <path d={arc(120, 120, R - 14, c0, c1)} fill="none" stroke={fg} strokeOpacity={child.state === 'current' ? .65 : .28} strokeWidth={5} />
                    {p > c0 && <path data-testid="ring-subseg-fill" d={arc(120, 120, R - 14, c0, p)} fill="none" stroke={fg} strokeWidth={5} />}
                  </g>
                })}
              </g>
            )
          })}
        </svg>
        <div style={{ textAlign:'center' }}>
          {centre ? (
            <>
              <div data-testid="step-countdown" style={{ fontSize:30, fontWeight:700, fontVariantNumeric:'tabular-nums', lineHeight:1.1 }}>{fmtLeft(Math.abs(centre.left ?? centre.ran ?? subUsed))}</div>
              <div data-testid="step-clock-word" style={{ fontSize:12.5, fontWeight:600 }}>{paused ? 'paused' : centre.left == null ? 'so far' : centre.left < 0 ? 'over' : 'left'}</div>
            </>
          ) : allDone ? <div aria-hidden="true" style={{ fontSize:44, fontWeight:700, lineHeight:1 }}>✓</div> : null}
        </div>
      </div>
      <div style={{ flex:1, minWidth:0 }}>
        {centre?.parent && <div data-testid="focus-parent-label" style={{ fontSize:13, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginBottom:3 }}>{centre.parent}</div>}
        <div data-testid="focus-current-name" role={allDone ? 'status' : undefined} style={{ fontSize: (centre?.name || '').length > 28 ? 18 : 23, fontWeight:700, lineHeight:1.2, overflow:'hidden', overflowWrap:'break-word', display:'-webkit-box', WebkitBoxOrient:'vertical', WebkitLineClamp:4 }}>{centre ? centre.name : allDone ? (repeating ? 'Routine complete' : 'All done') : ''}</div>
      </div>
      </div>
      <div style={{ height:52, marginBottom:12 }}>
        {allDone ? <button type="button" onClick={onClose} style={big}>Back to Today</button>
          : paused ? <button type="button" onClick={onResume} style={big}><InlineIcon id="play" /> Resume</button>
          : <button type="button" onClick={onPause} style={{ ...big, background:'rgba(0,0,0,.16)', color:fg, border:`1.5px solid ${btnBorder}` }}>❚❚ Pause</button>}
      </div>
      </div>

      <div data-testid="focus-list" style={{ flex:1, minHeight:0, overflowY:'auto', overscrollBehavior:'contain', borderTop:`1px solid ${btnBorder}`, padding:'8px 12px calc(24px + env(safe-area-inset-bottom))' }}>
        {list.map((s) => {
          const isCur = curStep === s.id && !allDone
          const isDone = s.done || sess.done[s.id] != null
          return (
            <div key={s.id} data-testid="focus-step" data-current={isCur ? '1' : undefined} style={{ marginBottom:4 }}>
              {row({ key: s.id, text: s.text, done: isDone, cur: isCur && activeSub == null, size:17 })}
              {s.subs.length > 0 && (
                <div role="group" aria-label={`Inside ${s.text}`} data-testid="focus-subtask-group" style={{ marginLeft:18, paddingLeft:6, borderLeft:`1.5px solid ${btnBorder}` }}>
                  {s.subs.map(c => {
                    const k = subKey(s.id, c.id)
                    return (
                      <div key={c.id} data-testid="focus-substep">
                        {row({ key: k, text: c.text, done: sess.done[k] != null || c.done, cur: sess.cur === k && !allDone, size:15.5,
                          menu: onRemoveSub && !c.own ? <NestedStepMenu label={c.text} parent={s.text} ask={c.ask} onRemove={() => onRemoveSub(s.id, c.id)}
                            onOwnStep={onOwnStep && !String(s.id).startsWith('in:') ? scope => onOwnStep(s.id, c.id, scope) : null} /> : null })}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
        <div ref={addBox} style={{ minHeight:48, padding:'4px 8px' }}>
          {adding ? (
            <div className="step-menu step-menu--inline" data-testid="focus-add">
              {adding.phase === 'where' ? <>
                <div className="step-menu-head"><span>Add step</span><button type="button" onClick={stopAdding}>Cancel</button></div>
                {[['after', 'After'], ['inside', 'Inside']].map(([where, word]) =>
                  <button key={where} type="button" className="step-menu-row" onClick={() => setAdding(a => ({ ...a, where, phase: 'name' }))}>{word} {adding.step.text}</button>)}
              </> : adding.phase === 'when' ? <StepScope heading="Add this step to your routine?" onCancel={stopAdding} onPick={add} />
              : <form className="step-menu-form" onSubmit={e => { e.preventDefault(); if (!draft.trim()) return; if (addStepAsks) setAdding(a => ({ ...a, phase: 'when' })); else add('today') }}>
                <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label="Step name" placeholder="Step name" data-testid="focus-add-name" />
                <div><button type="submit" disabled={!draft.trim()}>Add</button><button type="button" onClick={stopAdding}>Cancel</button></div>
              </form>}
            </div>
          ) : addTo && !allDone && (
            <button type="button" data-testid="focus-add-step" onClick={startAdding}
              style={{ minHeight:44, background:'none', border:'none', padding:'0 4px', color:fg, fontSize:14, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>+ Add step</button>
          )}
        </div>
        {!allDone && footer}
      </div>
    </div>
  )
}
