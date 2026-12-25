// src/lib/useTodoCatcher.js
// ─────────────────────────────────────────────────────────────
// The App side of lib/todoCatch.js. Watches the places you jot to-dos while
// doing something else (sub-steps you add inside a step, a day's task
// checklist and notes, the Notes page). Once the step or task is finished, or
// you've stopped typing on the Notes page, each to-do is saved:
//   - already covered by a saved task or one of its steps: nothing is added;
//   - something to buy, with an open Shopping list: added as a step on it;
//   - anything else: a new task in the Inbox.
// A sub-step that was a to-do then comes out of the routine step, so it doesn't
// come back tomorrow. Bloom says what it did, with an Undo.
//
// What has been dealt with is kept in the synced kv blob `caught_todos`
// ({ items: { key: { at, outcome, text, taskId?, ... } } }), so nothing is
// saved twice, on this device or another.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'
import { dbGet, dbSet, getStepTimes, setStepTimes, STEP_TIMES_EVENT } from './storage.js'
import { pendingTodos, placeTodo, caughtWords } from './todoCatch.js'
import { taskName } from './savedTasks.js'

const KEY = 'caught_todos'
const NOTES_SETTLE_MS = 2 * 60000
const KEEP_DAYS = 60

const localDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const clean = (v) => ({ items: v && typeof v.items === 'object' && v.items ? v.items : {} })
function prune(items, now) {
  const cutoff = new Date(now - KEEP_DAYS * 86400000).toISOString()
  return Object.fromEntries(Object.entries(items).filter(([, v]) => !v?.at || v.at >= cutoff))
}

//   tasks:     commitments with their meta merged (text, date, done, subtasks, description)
//   templates: the saved tasks; recurring: repeating tasks with label and subtasks
//   act:       { addTask(row), deleteTask(id), setSteps(id, subtasks), pushUndo(label, fn), showToast(text) }
export function useTodoCatcher({ loading, tasks, templates, recurring, completions, notes, act }) {
  const live = useRef({})
  live.current = { loading, tasks, templates, recurring, completions, notes, act }
  const stepTimes = useRef(null)
  const caught = useRef(null)
  const notesAt = useRef({ text: null, at: Date.now() })
  const busy = useRef(false)
  const timer = useRef(null)

  if (notes !== notesAt.current.text) notesAt.current = { text: notes, at: Date.now() }

  const run = async () => {
    const { loading, tasks, templates, recurring, completions, notes, act } = live.current
    // Never on an empty or half-loaded app: with nothing loaded, every to-do
    // would look new and be saved again.
    if (loading || busy.current || !Array.isArray(tasks) || !tasks.length) return
    busy.current = true
    try {
      if (!stepTimes.current) stepTimes.current = await getStepTimes()
      if (!caught.current) caught.current = clean(await dbGet(KEY))
      const now = Date.now()
      const pending = pendingTodos({
        stepSubs: stepTimes.current.subs, tasks, completions, notes,
        notesSettled: now - notesAt.current.at >= NOTES_SETTLE_MS,
        today: localDay(now), nowMs: now, dayOf: localDay, caught: caught.current.items,
      }).filter(p => p.ready)
      if (!pending.length) return
      // Read the record again: another device may have just dealt with these.
      caught.current = clean(await dbGet(KEY))
      const items = { ...caught.current.items }
      const done = []
      let open = tasks
      for (const p of pending) {
        if (items[p.key]) continue
        const place = placeTodo(p, { tasks: open, templates, recurring }, p.skip)
        const rec = { at: new Date(now).toISOString(), outcome: place.kind, text: p.from.text }
        let undo = null
        if (place.kind === 'task') {
          const host = p.from.taskId ? tasks.find(t => t.id === p.from.taskId) || (recurring || []).find(t => t.id === p.from.taskId) : null
          const id = 'c-' + now.toString(36) + Math.random().toString(36).slice(2, 6)
          act.addTask({ id, text: place.title, date: null, time: null, done: false, cat: host?.cat || host?.tag || 'personal',
            description: `Written down ${p.from.kind === 'note' ? 'on your Notes page' : `in ${taskName(host) || 'a step'}`} on ${new Date(now).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` })
          rec.taskId = id
          open = [...open, { id, text: place.title, date: null, done: false, subtasks: [] }]
          undo = () => act.deleteTask(id)
        } else if (place.kind === 'step') {
          const list = open.find(t => t.id === place.listId)
          const before = Array.isArray(list?.subtasks) ? list.subtasks : []
          const stepId = 'st-' + now.toString(36) + Math.random().toString(36).slice(2, 5)
          const after = [...before, { id: stepId, text: place.text, done: false }]
          act.setSteps(place.listId, after)
          rec.taskId = place.listId; rec.stepId = stepId
          open = open.map(t => t.id === place.listId ? { ...t, subtasks: after } : t)
          undo = () => act.setSteps(place.listId, before)
        }
        items[p.key] = rec
        done.push({ p, place, undo })
      }
      if (!done.length) return
      caught.current = { items: prune(items, now) }
      await dbSet(KEY, caught.current)
      // Sub-steps that were to-dos come out of the routine step.
      const subs = done.filter(d => d.p.from.kind === 'sub')
      let restoreSubs = null
      if (subs.length) {
        const fresh = await getStepTimes()
        const removed = []
        const next = { ...fresh, subs: { ...fresh.subs } }
        for (const { p } of subs) {
          const { taskId, stepId, subId } = p.from
          const forTask = { ...(next.subs[taskId] || {}) }
          const list = forTask[stepId] || []
          const i = list.findIndex(c => c.id === subId)
          if (i < 0) continue
          removed.push({ taskId, stepId, sub: list[i], i })
          forTask[stepId] = list.filter(c => c.id !== subId)
          next.subs[taskId] = forTask
        }
        if (removed.length) {
          stepTimes.current = next
          await setStepTimes(next, 'catcher', fresh)
          restoreSubs = async () => {
            const cur = await getStepTimes()
            const back = { ...cur, subs: { ...cur.subs } }
            for (const r of removed) {
              const forTask = { ...(back.subs[r.taskId] || {}) }
              const list = [...(forTask[r.stepId] || [])]
              if (!list.some(c => c.id === r.sub.id)) list.splice(Math.min(r.i, list.length), 0, r.sub)
              forTask[r.stepId] = list
              back.subs[r.taskId] = forTask
            }
            stepTimes.current = back
            await setStepTimes(back, 'catcher', cur)
          }
        }
      }
      const words = done.length === 1 ? caughtWords(done[0].place) : done.map(d => caughtWords(d.place)).join(' · ')
      act.pushUndo(words, () => {
        for (const d of done) if (d.undo) d.undo()
        if (restoreSubs) restoreSubs().catch(() => {})
        // Undone: remembered as such, so it isn't caught again.
        const back = { ...caught.current.items }
        for (const d of done) back[d.p.key] = { ...back[d.p.key], outcome: 'undone', at: new Date().toISOString() }
        caught.current = { items: back }
        dbSet(KEY, caught.current).catch(() => {})
      })
    } catch (e) {
      console.warn('[Bloom] to-do catcher:', e)
    } finally {
      busy.current = false
    }
  }

  // Run a moment after anything it watches changes, and once a minute (the
  // Notes page settling, a new day).
  useEffect(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(run, 2000)
    return () => clearTimeout(timer.current)
  }, [loading, tasks, templates, recurring, completions, notes])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tick = setInterval(run, 60000)
    const onSteps = (e) => { if (e?.detail?.value) stepTimes.current = e.detail.value; clearTimeout(timer.current); timer.current = setTimeout(run, 2000) }
    window.addEventListener(STEP_TIMES_EVENT, onSteps)
    return () => { clearInterval(tick); window.removeEventListener(STEP_TIMES_EVENT, onSteps) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
}
