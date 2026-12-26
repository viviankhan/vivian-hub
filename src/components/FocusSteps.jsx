// src/components/FocusSteps.jsx
// Focus Now for a task with steps (its subtasks). One step is timed at a time:
// down from the minutes you set or what it usually takes, or up when it has
// neither. A step can hold sub-steps, each timed too; ticking the step itself
// records it as one time. Made for doing, half awake: one tap ticks, the list
// never moves under your finger, and it asks and says nothing extra. Editing
// lives on Today. The arithmetic is lib/stepTimer.js.
import { useState, useEffect, useMemo, useRef } from 'react'
import './focusSteps.css'
import FocusShelf from './FocusShelf.jsx'
import { NestedStepMenu, StepScope, useOutside } from './NestedStepControls.jsx'
import {
  usualTime, ENOUGH_RUNS, fmtLeft, subKey, emptySession,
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
// Put a session back as it was (null: there was none), for Undo.
export const putFocusSession = (k, v) => {
  if (v) { saveSession(k, v); return }
  try { localStorage.removeItem(SAVE(k)) } catch {}
  try { window.dispatchEvent(new CustomEvent('bloom-focus-steps', { detail: { key: k } })) } catch {}
}

export default function FocusSteps({ shelf = null, title, steps = [], subSteps = {}, runs = [], plannedMins = {}, recordedMsByStep = {}, taskKey, sessionKey, preview = false, onStart = null, paused: onBreak, pausedAt, onPause = null, onResume = null, onClose = null, onFinish = null, taskDone = false, onStepDone, onStepUndo, onSubDone, onSubUndo, onRun, onAddSub, onRemoveSub = null, onRemoveStep = null, onOwnStep = null, onAddStep = null, addStepAsks = false, repeating = false, onAllDone }) {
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

  const openSession = () => {
    const saved = loadSession(sessionKey)
    if (saved) return preview ? pause(saved, Date.now()) : paused ? saved : resume(saved, Date.now())
    const s0 = { ...emptySession(), synced: true }
    return switchTo(s0, nextKey(s0, list), Date.now(), paused)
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
  const allDone = list.length > 0 && list.every(s => sess.done[s.id] != null || s.done)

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

  const centre = (() => {
    if (allDone || !sess.cur) return null
    const [sid, cid] = sess.cur.split('/')
    const st = list.find(x => x.id === sid)
    if (cid) {
      return { name: st?.subs.find(c => c.id === cid)?.text || '', parent: st?.text, of: subTarget, ran: subUsed }
    }
    return { name: st?.text || '', of: stepTarget, ran: curRan }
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

  // The menu beside the ✕: null | 'menu' | 'finish'
  const [more, setMore] = useState(null)
  const moreBox = useRef(null)
  useOutside(moreBox, !!more, () => setMore(null))
  // Every row on the list once: each step, and each one inside it.
  const rows = list.flatMap(s => [[s.id, s.done], ...s.subs.map(c => [subKey(s.id, c.id), c.done])])
  const count = { ticked: rows.filter(([k, d]) => d || sess.done[k] != null).length, total: rows.length }
  const openCount = count.total - count.ticked
  const finish = repeating ? 'Finish routine' : 'Finish task'

  // One row: name, its time or Now, then the circle. The circle is one button
  // in one place, whichever of the three it shows.
  const row = ({ key, text, done, cur, menu = null }) => (
    <div className="fs-row" data-testid="focus-row" data-now={cur ? '' : undefined} data-done={done ? '' : undefined}>
      <button type="button" className="fs-label" data-testid="focus-step-name" data-text={text} aria-label={text} aria-current={cur ? 'step' : undefined} onClick={() => { if (!done) pick(key) }}><span>{text}</span></button>
      <span className="fs-side">{done ? (completedTimes[key] > 0 ? fmtLeft(completedTimes[key]) : '') : cur ? 'Now' : ''}</span>
      {menu}
      <button type="button" className="fs-check" role="checkbox" aria-checked={done} aria-label={text} data-testid={key.includes('/') ? 'focus-substep-check' : 'focus-step-check'} onClick={() => done ? reopen(key) : tick(key)}>
        <span aria-hidden="true" data-circle>{done ? '✓' : ''}</span>
      </button>
    </div>
  )
  const named = (name, parent, now) => <div key={(parent || '') + '/' + name} data-spare={now ? undefined : ''} aria-hidden={now ? undefined : true}>
    {parent && <div className="fs-parent" data-testid={now ? 'focus-parent-label' : undefined}>{parent}</div>}
    <div className="fs-name" data-testid={now ? 'focus-current-name' : undefined} role={now && allDone ? 'status' : undefined}>{name}</div>
  </div>
  const left = centre && centre.of != null ? centre.of - centre.ran : null

  return (
    <div className="fs" data-testid="focus-steps">
      <div className="fs-top" data-testid="focus-top">
        <div ref={moreBox}>
          <div className="fs-head">
            <span className="fs-title" data-testid="focus-title">{title}</span>
            {!allDone && <button type="button" aria-label="More for this session" aria-expanded={!!more} data-testid="focus-more" onClick={() => setMore(m => m ? null : 'menu')}>⋯</button>}
            <button type="button" aria-label="Exit focus" onClick={onClose}>✕</button>
          </div>
          {more && <div className="fs-panel"><div className="step-menu" data-testid="focus-more-menu">
            {more === 'menu' ? <>
              {!preview && <button type="button" className="step-menu-row" onClick={onClose}>End session</button>}
              {onFinish && <button type="button" className="step-menu-row" onClick={() => setMore('finish')}>{finish}</button>}
            </> : <>
              <div className="step-menu-head"><span>{openCount === 1 ? '1 step isn’t ticked. It stays unticked.' : `${openCount} steps aren’t ticked. They stay unticked.`}</span></div>
              <button type="button" className="step-menu-row" onClick={() => onFinish(count)}>{finish}</button>
              <button type="button" className="step-menu-row" onClick={() => setMore(null)}>Cancel</button>
            </>}
          </div></div>}
        </div>
        <div className="fs-now">
          <div className="fs-names">
            {list.flatMap(s => [named(s.text, null, false), ...s.subs.map(c => named(c.text, s.text, false))])}
            {named(centre ? centre.name : !allDone ? '' : openCount ? (repeating ? 'Routine finished' : 'Task finished') : repeating ? 'Routine complete' : 'All done',
              centre?.parent || (allDone && openCount ? `${count.ticked} of ${count.total} steps ticked` : null), true)}
          </div>
          <div className="fs-clock">
            {allDone ? (taskDone || !onFinish
              ? <button type="button" className="fs-main" data-solid="" onClick={onClose}>Back to Today</button>
              : <button type="button" className="fs-main" data-solid="" onClick={() => onFinish(count)}>{finish}</button>)
              : centre && <>
                <span><b className="fs-time" data-testid="step-countdown">{fmtLeft(Math.abs(left ?? centre.ran))}</b>
                  <span className="fs-word" data-testid="step-clock-word">{onBreak ? 'paused' : left == null ? 'so far' : left < 0 ? 'over' : 'left'}</span></span>
                {preview ? <button key="start" type="button" className="fs-main" data-solid="" onClick={onStart}>Start now</button>
                  : paused ? <button type="button" className="fs-main" data-solid="" onClick={onResume}>Resume</button>
                  : <button type="button" className="fs-main" onClick={onPause}>Pause</button>}
              </>}
          </div>
          {/* Only for a step with a real time: how much of it has gone. */}
          <div className="fs-bar" data-testid="focus-bar" data-on={left != null ? '' : undefined}>{left != null && <i style={{ width: `${Math.min(100, centre.ran / centre.of * 100)}%` }} />}</div>
        </div>
      </div>

      <div className="fs-mid">
      <div className="fs-list" data-testid="focus-list">
        {list.map((s) => {
          const isCur = curStep === s.id && !allDone
          return (
            <div key={s.id} data-testid="focus-step" data-current={isCur ? '1' : undefined}>
              {row({ key: s.id, text: s.text, done: s.done || sess.done[s.id] != null, cur: isCur && activeSub == null,
                menu: onRemoveStep && !String(s.id).startsWith('in:') ? <NestedStepMenu label={s.text} askRemove={addStepAsks} onRemove={scope => onRemoveStep(s.id, scope)} /> : null })}
              {s.subs.length > 0 && (
                <div className="fs-subs" role="group" aria-label={`Inside ${s.text}`} data-testid="focus-subtask-group">
                  {s.subs.map(c => {
                    const k = subKey(s.id, c.id)
                    return (
                      <div key={c.id} data-testid="focus-substep">
                        {row({ key: k, text: c.text, done: sess.done[k] != null || c.done, cur: sess.cur === k && !allDone,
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
        <div ref={addBox} className="fs-add">
          {adding ? (
            <div className="step-menu" data-testid="focus-add">
              {adding.phase === 'where' ? <>
                {[['after', 'After'], ['inside', 'Inside']].map(([where, word]) =>
                  <button key={where} type="button" className="step-menu-row" onClick={() => setAdding(a => ({ ...a, where, phase: 'name' }))}>{word} {adding.step.text}</button>)}
                <button type="button" className="step-menu-row" onClick={stopAdding}>Cancel</button>
              </> : adding.phase === 'when' ? <StepScope heading="Add this step to your routine?" onCancel={stopAdding} onPick={add} />
              : <form className="step-menu-form" onSubmit={e => { e.preventDefault(); if (!draft.trim()) return; if (addStepAsks) setAdding(a => ({ ...a, phase: 'when' })); else add('today') }}>
                <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label="Step name" placeholder="Step name" data-testid="focus-add-name" />
                <div><button type="submit" disabled={!draft.trim()}>Add</button><button type="button" onClick={stopAdding}>Cancel</button></div>
              </form>}
            </div>
          ) : addTo && !allDone && <button type="button" data-testid="focus-add-step" onClick={startAdding}>+ Add step</button>}
        </div>
      </div>
      {shelf && !allDone && <FocusShelf {...shelf} watch={rows.length} />}
      </div>
    </div>
  )
}
