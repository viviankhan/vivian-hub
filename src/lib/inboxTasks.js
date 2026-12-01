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

// actions: { schedule(id, changes), done(task), remove(id) }
export function publishInboxTasks(list, acts) {
  if (acts) actions = acts
  const next = sortInboxTasks(Array.isArray(list) ? list : [])
  const sig = JSON.stringify(next)
  if (sig === signature) return
  tasks = next; signature = sig
  try { window.dispatchEvent(new Event(INBOX_TASKS_EVENT)) } catch {}
}
export function inboxTasksSnapshot() { return tasks }
export function inboxActions() { return actions }

export function useInboxTasks() {
  const [list, setList] = useState(tasks)
  useEffect(() => {
    const sync = () => setList(tasks)
    sync()
    window.addEventListener(INBOX_TASKS_EVENT, sync)
    return () => window.removeEventListener(INBOX_TASKS_EVENT, sync)
  }, [])
  return list
}
