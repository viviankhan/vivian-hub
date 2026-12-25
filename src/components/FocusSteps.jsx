// src/components/FocusSteps.jsx
// Focus Now for a task with steps (its subtasks). One step is timed at a time,
// counting down from what that step usually takes. The ring is split into the
// steps, shaded dark to light, and fills as you go until it is whole. Finish a
// step early and the task ends sooner; run over and it ends later. The steps
// still to go keep their own times. A step can hold sub-steps, each timed too;
// ticking the step itself records it as one time. The arithmetic is
// lib/stepTimer.js.
import { useState, useEffect, useMemo, useRef } from 'react'
import { NestedStepMenu } from './NestedStepControls.jsx'
import {
  usualTime, startShares, stepPlans, layout, timeLeft, finishWord, fmtLeft, subKey, emptySession,
  timeOn, stepTime, observedStepStart, recordedChecklistMs, nextKey, switchTo, pause, resume, bank,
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

export default function FocusSteps({ title, color, fg, btnBg, btnBorder, totalMins = null, startTs = null, endTs = null, steps = [], subSteps = {}, runs = [], plannedMins = {}, recordedMsByStep = {}, taskKey, sessionKey, paused, pausedAt, onStepDone, onStepUndo, onSubDone, onSubUndo, onRun, onAddSub, onRemoveSub = null, onOwnStep = null, onAddStep = null, addStepAsks = false, onAllDone }) {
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
  const { plan: shares, total: plannedTotal } = useMemo(() => stepPlans(record, taskKey, list, { setMins: totalMins, plannedMins }), [record, taskKey, list, totalMins, plannedMins])
  const lay = layout(ringItems.map(s => ({ id: s.id, share: sess.done[s.id] == null ? (shares[s.id] || 0) : 0, doneMs: sess.done[s.id] })), null, curStep, curRan)
  const segOf = (id) => lay.segs.find(x => x.id === id)
  // Whole minutes for the open steps, at least one each, as the checklist on
  // the day shows them (lib/doNow.js stepPlanMins).
  const openSegs = lay.segs.filter(x => x.state !== 'done')
  const openMins = Object.fromEntries(openSegs.map(x => [x.id, Math.max(1, Math.round(x.allotMs / 60000))]))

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

  const [word, setWord] = useState(null)
  useEffect(() => { if (!word) return; const t = setTimeout(() => setWord(null), 4000); return () => clearTimeout(t) }, [word])
  const allDone = ringItems.length > 0 && ringItems.every(s => sess.done[s.id] != null || s.done)

  // Freeze an active timer's original target. Ring layout may grow its slice
  // to fit elapsed time, but that must never move the countdown's zero.
  const activeKey = sess.cur && !allDone ? sess.cur : null
  const activeStep = activeKey ? list.find(s => s.id === curStep) : null
  const activeSub = activeKey?.includes('/') ? activeKey.split('/')[1] : null
  const limits = sess.timerAllotments || {}
  const stepTarget = activeStep ? ((plannedMins[curStep] > 0 ? plannedMins[curStep] * 60000 : undefined) ?? limits[curStep] ?? segOf(curStep)?.allotMs ?? 0) : 0
  const subUsed = activeSub ? timeOn(sess, activeKey, clock) : 0
  // Null for a sub-step with no time of its own: its clock counts up.
  const subTarget = activeStep && activeSub ? ownSubMs(curStep, activeStep.subs.find(c => c.id === activeSub)) : stepTarget
  useEffect(() => {
    if (!activeKey || !activeStep) return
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
    let said = null
    const finishStep = () => {
      const ms = stepTime(s, stepId, subIds, at)
      const allot = (plannedMins[stepId] > 0 ? plannedMins[stepId] * 60000 : undefined) ?? limits[stepId] ?? segOf(stepId)?.allotMs
      s = { ...s, done: { ...s.done, [stepId]: ms }, doneAt: { ...s.doneAt, [stepId]: at } }
      record1({ step: stepId, parent: null, text: step.text, ms, observedStartAt: observedStepStart(s, stepId, subIds, at), planMs: allot ? Math.round(allot) : null })
      said = finishWord(ms, allot)
      if (onStepDone) onStepDone(stepId)
    }
    if (subId) {
      const ms = timeOn(s, key, at)
      const allot = ownSubMs(stepId, step.subs.find(c => c.id === subId))
      s = { ...s, done: { ...s.done, [key]: ms }, doneAt: { ...s.doneAt, [key]: at } }
      record1({ step: subId, parent: stepId, text: step.subs.find(c => c.id === subId)?.text || '', ms, planMs: allot ? Math.round(allot) : null })
      said = finishWord(ms, allot)
      if (onSubDone) onSubDone(stepId, subId)
      // Ticking a sub-step never ticks its step: once its sub-steps are done the
      // clock moves on to the step itself, and the step is ticked on its own.
    } else finishStep()
    const next = nextKey(s, list)
    s = switchTo(s, next, at, paused)
    if (!next) {
      const used = ringItems.reduce((sum, x) => sum + (s.done[x.id] || 0), 0)
      said = finishWord(used, plannedTotal || used)
      if (onAllDone) onAllDone()
    }
    setSess(s)
    setWord(said)
  }
  // Open a ticked step (or sub-step) again: it comes off the done list, its
  // clock picks up from the time it had, and the box on the day is unticked.
  // A sub-step opened again under a ticked step opens that step too.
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
    if (subId && stepWasDone) delete done[stepId]
    s = { ...s, done }
    if (subId && onSubUndo && (st?.subs.find(c => c.id === subId)?.done)) onSubUndo(stepId, subId)
    if ((!subId || stepWasDone) && onStepUndo) onStepUndo(stepId)
    setSess(switchTo(s, key, at, paused))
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
    return { name: st?.text || '', left: stepTarget - curRan }
  })()

  const completedTimes = { ...sess.done, ...recordedMsByStep }
  const asChecked = list.map(s => ({ ...s, done:s.done || sess.done[s.id] != null }))
  const subChecks = Object.fromEntries(list.map(s => [s.id, s.subs.map(c => ({ ...c, done:c.done || sess.done[subKey(s.id, c.id)] != null }))]))
  const recordedMs = recordedChecklistMs(asChecked, subChecks, completedTimes)

  const [adding, setAdding] = useState(null)
  const [draft, setDraft] = useState('')
  // One just added here is timed as soon as it is on the list.
  const [added, setAdded] = useState(null)
  useEffect(() => {
    if (!added) return
    const [sid, cid] = added.split('/')
    if (!list.find(s => s.id === sid)?.subs.some(c => c.id === cid)) return
    setSess(prev => switchTo(prev, added, Date.now(), paused))
    setAdded(null)
  }, [added, list])

  return (
    <div style={{ width:'100%', maxWidth:420, display:'flex', flexDirection:'column', alignItems:'center' }} data-testid="focus-steps">
      <div style={{ position:'relative', width:240, height:240, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:14 }}>
        <svg width="240" height="240" style={{ position:'absolute' }} aria-hidden="true">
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
        <div style={{ textAlign:'center', maxWidth:160 }}>
          {centre ? (
            <>
              {centre.parent && <div data-testid="focus-parent-label" title={centre.parent} style={{ fontSize:10, opacity:.87, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginBottom:3 }}>Subtask of {centre.parent}</div>}
              <div data-testid="focus-current-name" title={centre.name} style={{ fontSize:13, fontWeight:700, lineHeight:1.15, opacity:.92, overflow:'hidden', overflowWrap:'anywhere', display:'-webkit-box', WebkitBoxOrient:'vertical', WebkitLineClamp:3 }}>{centre.name}</div>
              <div data-testid="step-countdown" style={{ fontSize:44, fontWeight:700, fontVariantNumeric:'tabular-nums', lineHeight:1.1, opacity: paused ? .55 : 1 }}>{fmtLeft(centre.left ?? subUsed)}</div>
              <div style={{ fontSize:12, opacity:.85 }}>{paused ? '❚❚ paused' : (centre.left == null ? 'so far' : centre.left < 0 ? 'over' : 'left')}</div>
            </>
          ) : (
            <div style={{ fontSize:20, fontWeight:700 }}>{allDone ? 'All done' : ''}</div>
          )}
        </div>
      </div>

      {/* Over the title, taking no room: when it came and went the whole list
          moved, and a tap could land on another step. */}
      <div style={{ height:0, width:'100%', position:'relative', zIndex:2, display:'flex', justifyContent:'center', pointerEvents:'none' }}>
        {word && <div data-testid="focus-word" role="status" style={{ position:'absolute', top:-4, fontSize:16, fontWeight:700, padding:'8px 16px', borderRadius:14, background:fg, color, whiteSpace:'nowrap' }}>{word}</div>}
      </div>

      <div className="serif" style={{ fontSize:24, fontWeight:600, textAlign:'center', marginBottom:10 }}>{title}</div>

      <div style={{ width:'100%', marginBottom:10, fontSize:13, lineHeight:1.45 }}>
        <div data-testid="focus-recorded-total">{recordedMs > 0 ? <>Timed steps: <strong>{fmtLeft(recordedMs)}</strong></> : 'No timed steps recorded yet'}</div>
        <div style={{ opacity:.85 }}>Subtask time is included in its parent step. Open-step times are estimates.</div>
      </div>

      <div style={{ width:'100%', display:'grid', gap:8 }}>
        {list.map((s) => {
          const isCur = curStep === s.id && !allDone
          const isDone = s.done || sess.done[s.id] != null
          const doneMs = isDone ? completedTimes[s.id] : null
          const used = stepTime(sess, s.id, s.subs.map(c => c.id), clock)
          const doneSubs = s.subs.filter(c => c.done || sess.done[subKey(s.id, c.id)] != null).length
          const activeChild = isCur && activeSub != null
          return (
            <div key={s.id} data-testid="focus-step" data-current={isCur ? '1' : undefined}
              style={{ borderRadius:16, padding:'10px 12px', background: isCur ? btnBg : 'transparent', border:`1.5px solid ${isCur ? btnBorder : 'transparent'}` }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ width:10, height:10, borderRadius:'50%', flexShrink:0, background: s.done ? fg : shade(color, ringItems.indexOf(s), ringItems.length) }} />
                <button type="button" data-testid="focus-step-name" onClick={() => isDone ? reopen(s.id) : pick(s.id)} aria-label={isDone ? `${s.text}, ticked. Tap to open it again` : s.text}
                  style={{ flex:1, minWidth:0, textAlign:'left', background:'none', border:'none', padding:0, color:fg, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                  <span aria-current={isCur && !activeChild ? 'step' : undefined} style={{ display:'block', fontSize:16, fontWeight:700, textDecoration: isDone ? 'line-through' : 'none' }}>{s.text}</span>
                </button>
                <span style={{ textAlign:'right', fontSize:14, fontWeight:700, fontVariantNumeric:'tabular-nums', flexShrink:0, opacity:.9 }}>
                  {doneMs > 0 ? `✓ ${fmtLeft(doneMs)}` : isDone ? '✓' : isCur ? fmtLeft(stepTarget - used) : (openMins[s.id] ?? 0) > 0 ? `${openMins[s.id]} min est.` : ''}
                  {activeChild && <small style={{ display:'block', fontSize:9 }}>{stepTarget - used < 0 ? 'step over' : 'step left'}</small>}
                </span>
                {isDone && (
                  <button type="button" data-testid="focus-step-undo" onClick={() => reopen(s.id)} aria-label={`Open ${s.text} again`}
                    style={{ width:34, height:34, borderRadius:'50%', flexShrink:0, border:`2px solid ${fg}`, background:fg, color, fontWeight:800, fontSize:15, cursor:'pointer' }}>✓</button>
                )}
                {!isDone && (
                  <button type="button" data-testid="focus-step-done" onClick={() => tick(s.id)} aria-label={`${s.text} done`}
                    style={{ width:34, height:34, borderRadius:'50%', flexShrink:0, border:`2px solid ${fg}`, background: isCur && !activeChild ? fg : 'transparent', cursor:'pointer' }} />
                )}
              </div>
              {s.subs.length > 0 && (
                <div role="group" aria-label={`Subtasks of ${s.text}`} data-testid="focus-subtask-group" style={{ marginTop:9, marginLeft:19, paddingLeft:11, borderLeft:`1.5px solid ${btnBorder}`, display:'grid', gap:6 }}>
                  <div style={{ fontSize:11, fontWeight:700, display:'flex', justifyContent:'space-between', gap:5 }}>
                    <span>Subtasks</span><span>{doneSubs} of {s.subs.length} done</span>
                  </div>
                  {s.subs.map(c => {
                    const k = subKey(s.id, c.id), cDone = (sess.done[k] != null || c.done) ? (completedTimes[k] || 0) : null, cCur = sess.cur === k
                    const ownMs = ownSubMs(s.id, c)
                    return (
                      <div key={c.id} data-testid="focus-substep" style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:8 }}>
                        <button type="button" onClick={() => cDone != null ? reopen(k) : pick(k)} aria-current={cCur ? 'step' : undefined}
                          style={{ flex:1, minWidth:0, overflowWrap:'anywhere', textAlign:'left', background:'none', border:'none', padding:0, color:fg, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:14, fontWeight: cCur ? 800 : 600, textDecoration: cDone != null ? 'line-through' : 'none' }}>
                          {cCur ? '▸ ' : ''}{c.text}
                        </button>
                        <span style={{ textAlign:'right', fontSize:12.5, fontWeight:700, fontVariantNumeric:'tabular-nums', opacity:.85 }}>
                          {cDone != null ? (cDone > 0 ? `✓ ${fmtLeft(cDone)}` : '✓') : cCur ? fmtLeft(subTarget == null ? subUsed : subTarget - subUsed) : ownMs >= 60000 ? `${Math.round(ownMs / 60000)} min est.` : ''}
                          {cCur && <small style={{ display:'block', fontSize:9 }}>{subTarget == null ? 'so far' : subTarget - subUsed < 0 ? 'subtask over' : 'subtask left'}</small>}
                        </span>
                        {cDone != null && (
                          <button type="button" data-testid="focus-substep-undo" onClick={() => reopen(k)} aria-label={`Open ${c.text} again`}
                            style={{ width:26, height:26, borderRadius:'50%', flexShrink:0, border:`1.5px solid ${fg}`, background:fg, color, fontWeight:800, fontSize:12, cursor:'pointer' }}>✓</button>
                        )}
                        {cDone == null && (
                          <button type="button" data-testid="focus-substep-done" onClick={() => tick(k)} aria-label={`${c.text} done`}
                            style={{ width:26, height:26, borderRadius:'50%', flexShrink:0, border:`1.5px solid ${fg}`, background: cCur ? fg : 'transparent', cursor:'pointer' }} />
                        )}
                        {onRemoveSub && !c.own && <NestedStepMenu label={c.text} ask={c.ask} onRemove={() => onRemoveSub(s.id, c.id)}
                          onOwnStep={onOwnStep && !String(s.id).startsWith('in:') ? scope => onOwnStep(s.id, c.id, scope) : null} />}
                      </div>
                    )
                  })}
                </div>
              )}
              {!isDone && onAddSub && (adding === s.id || adding === 'next:' + s.id ? (
                <form onSubmit={e => { e.preventDefault(); const t = draft.trim(); if (t) {
                    if (adding !== s.id) { onAddStep(s.id, t, e.nativeEvent.submitter?.value || 'today'); setDraft(''); setAdding(null); return }
                    const id = onAddSub(s.id, t)
                    if (id) {
                      setAdded(subKey(s.id, id))
                    }
                  } setDraft(''); setAdding(null) }}
                  style={{ display:'flex', flexWrap:'wrap', gap:6, marginTop:8, marginLeft:20 }}>
                  <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} placeholder={adding === s.id ? `Step inside ${s.text}` : `Step after ${s.text}`} data-testid={adding === s.id ? 'focus-substep-input' : 'focus-nextstep-input'}
                    style={{ flex:'1 1 150px', minWidth:0, fontSize:16, padding:'7px 10px', borderRadius:10, border:`1px solid ${btnBorder}`, background:'rgba(255,255,255,.9)', color:'#1F2A33', fontFamily:'DM Sans,sans-serif' }} />
                  {(adding !== s.id && addStepAsks ? [['today', 'Just today'], ['later', 'Today and later days']] : [['today', 'Add']]).map(([v, words]) =>
                    <button key={v} type="submit" value={v} style={{ minHeight:44, padding:'7px 12px', borderRadius:10, border:'none', background:fg, color, fontWeight:700, fontSize:13, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>{words}</button>)}
                </form>
              ) : isCur && (
                <div style={{ display:'flex', flexWrap:'wrap', gap:'0 16px', marginTop:4, marginLeft:20 }}>
                {onAddStep && !String(s.id).startsWith('in:') && <button type="button" onClick={() => { setAdding('next:' + s.id); setDraft('') }} data-testid="focus-nextstep-add"
                  style={{ minHeight:44, background:'none', border:'none', padding:0, color:fg, fontSize:12.5, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                  + Add next step
                </button>}
                <button type="button" onClick={() => { setAdding(s.id); setDraft('') }} data-testid="focus-substep-add"
                  style={{ minHeight:44, textAlign:'left', overflowWrap:'anywhere', background:'none', border:'none', padding:0, color:fg, fontSize:12.5, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                  + Add step inside {s.text}
                </button>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
