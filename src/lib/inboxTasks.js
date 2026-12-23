// src/lib/inboxTasks.js
// ─────────────────────────────────────────────────────────────
// Inbox tasks: every task that has no date and isn't done yet. Clearing a
// task's date doesn't delete it — it waits here until you give it a day.
//
// App owns the tasks; it publishes the current list (and the few things you
// can do to one) here, so the add sheet and the Thoughts page can both show
// the same inbox without the list being threaded through every screen that
// happens to open an add sheet.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { detachedOccurrenceId } from './occurrences.js'

export const INBOX_TASKS_EVENT = 'bloom-inbox-tasks'

// A time block is a background band, not something to do, so it never counts.
export function isInboxTask(c, completions = {}) {
  return !!c && !c.date && !c.done && !completions[c.id] && !c.block
}
// Newest first: the task you just took off a day is the one you'll look for.
export function sortInboxTasks(list) {
  return [...list].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

let tasks = []
let signature = '[]'
let actions = {}

// Taken off today by Bloom itself (Dec 15: "Walk Prince and morning routine were
// removed from my schedule this morning but I don’t see them in my inbox
// tasks"). Today publishes the repeating tasks it cut to catch up when you were
// running behind; they wait here, at the top, with a way back, until the day
// ends. Their ids start with OFF_PREFIX so the shared actions below can tell
// them from undated tasks.
export const OFF_PREFIX = 'off:'
let takenOff = []
let takenOffSig = '[]'
let offActions = {}
const schedulingOff = new Set()
export const takenOffCopyId = (entry) => detachedOccurrenceId(entry.taskId, entry.takenOff.date)
export function takenOffEntry(task, date, reason = 'cut') {
  return {
    id: `${OFF_PREFIX}${date}:${task.id}`, taskId: task.id, takenOff: { date, reason },
    text: task.title || task.text || task.label || 'Task', cat: task.tag || task.cat || '',
    cats: task.cats, description: task.description || task.note || '', person: task.person || null,
    subtasks: Array.isArray(task.subtasks) ? task.subtasks.map((step, i) => ({ ...step, id: step.id || 'source-step-' + i })) : [],
    fixed: task.fixed,
    durationMins: task._dur || task.durationMins || null, color: task.color || null, icon: task.icon || null,
    time: task._time || null, block: !!task.block,
  }
}
const isOff = (x) => typeof x === 'string' ? x.startsWith(OFF_PREFIX) : !!x?.takenOff
// Only today's: a day that has ended doesn't keep its cut list around.
const liveOff = (today) => takenOff.filter(t => t.takenOff?.date === today)
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
const merged = () => [...liveOff(todayKey()), ...tasks]

// acts: { putBack(entry), schedule(entry, changes), done(entry), dismiss(entry) }
export function publishTakenOff(list, acts) {
  if (acts) offActions = acts
  const next = Array.isArray(list) ? list : []
  const sig = JSON.stringify(next)
  if (sig === takenOffSig) return
  takenOff = next; takenOffSig = sig
  try { window.dispatchEvent(new Event(INBOX_TASKS_EVENT)) } catch {}
}

// actions: { schedule(id, changes), done(task), remove(id) }
export function publishInboxTasks(list, acts) {
  if (acts) actions = acts
  const next = sortInboxTasks(Array.isArray(list) ? list : [])
  const sig = JSON.stringify(next)
  if (sig === signature) return
  tasks = next; signature = sig
  try { window.dispatchEvent(new Event(INBOX_TASKS_EVENT)) } catch {}
}
export function inboxTasksSnapshot() { return merged() }
// One set of actions for every row: a taken-off entry goes to Today's own
// handlers, an undated task to App's.
// A taken-off entry leaves the list as soon as it's dealt with, even while
// Today (which would otherwise republish the list) isn't on screen.
function settleOff(entry, fn) {
  if (!entry || schedulingOff.has(entry.id)) return
  fn(entry)
  publishTakenOff(takenOff.filter(t => t.id !== entry.id))
}
export function inboxActions() {
  const find = (id) => takenOff.find(t => t.id === id)
  return {
    schedule: async (id, changes) => {
      if (!isOff(id)) return actions.schedule?.(id, changes) ?? false
      const entry = find(id)
      if (!entry || schedulingOff.has(id) || !offActions.schedule) return false
      schedulingOff.add(id)
      try {
        if (!await offActions.schedule(entry, changes)) return false
        publishTakenOff(takenOff.filter(t => t.id !== id))
        return true
      } finally { schedulingOff.delete(id) }
    },
    done: (t) => isOff(t) ? settleOff(find(t.id) || t, e => offActions.done?.(e)) : actions.done?.(t),
    remove: (id) => isOff(id) ? settleOff(find(id), e => offActions.dismiss?.(e)) : actions.remove?.(id),
    // The × on a held row. Deleting an Inbox task offers Undo (App.jsx
    // deleteCommitment); clearing one taken off today only takes it off this
    // list, its repeating schedule stays. Neither asks first.
    removeFromPicker: async (id) => {
      const item = isOff(id) ? find(id) : tasks.find(t => t.id === id)
      if (!item) return false
      if (isOff(id)) {
        if (!offActions.dismiss) return false
        settleOff(item, offActions.dismiss)
        return true
      }
      if (!actions.removeFromPicker) return false
      return actions.removeFromPicker(id)
    },
    putBack: (t) => settleOff(find(t?.id) || t, e => offActions.putBack?.(e)),
  }
}

export function useInboxTasks() {
  const [list, setList] = useState(merged)
  useEffect(() => {
    const sync = () => setList(merged())
    sync()
    window.addEventListener(INBOX_TASKS_EVENT, sync)
    return () => window.removeEventListener(INBOX_TASKS_EVENT, sync)
  }, [])
  return list
}
