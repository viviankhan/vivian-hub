// src/lib/inboxWait.js
// How long a task waited in the Inbox (no date) before it was done, and the
// celebration for one that waited a while. Pure, so it is unit-tested.
//
// A task that was ADDED with no date started waiting when it was made
// (createdAt). One that had a day and lost it ("I'm off work" moving it out,
// clearing its date) started waiting then. When it gets a day, the wait stops:
// the start (`inboxSince`) and the moment it left (`inboxLeft`) are kept in the
// task's meta, so finishing it later says how long it waited, not how long ago
// it was made. Put back in the Inbox, it starts a new wait.

// Waited this many days or more: finishing it gets the bigger celebration.
export const INBOX_CHEER_DAYS = 3
const DAY_MS = 86400000

// What to change in the task's meta when its date changes, or undefined to
// leave it as it is.
//   no date → a date:  the wait stops now; keep when it started (meta, else createdAt)
//   a date  → no date: a new wait starts now
export function inboxSinceOnChange(before = {}, beforeMeta = {}, changes = {}, nowIso = new Date().toISOString()) {
  if (!changes || !('date' in changes)) return undefined
  const had = !!before?.date, gets = !!changes.date
  if (!had && gets) {
    const since = beforeMeta?.inboxSince || before?.createdAt
    return since ? { inboxSince: since, inboxLeft: nowIso } : undefined
  }
  if (had && !gets) return { inboxSince: nowIso, inboxLeft: null }
  return undefined
}

// Whole days the task waited in the Inbox, or null when it never was there (or
// when it left is not known). Still in the Inbox: up to now. Scheduled since:
// up to when it was scheduled.
export function inboxDaysWaited(task, meta, nowMs = Date.now()) {
  if (!task) return null
  let from, to
  if (!task.date) { from = meta?.inboxSince || task.createdAt; to = nowMs }
  else if (meta?.inboxSince && meta?.inboxLeft) { from = meta.inboxSince; to = Date.parse(meta.inboxLeft) }
  else return null
  const t = from ? Date.parse(from) : NaN
  if (!Number.isFinite(t) || !Number.isFinite(to)) return null
  return Math.max(0, Math.floor((to - t) / DAY_MS))
}

// The celebration for finishing this task, or null when it didn't wait long.
export function inboxCheer(task, meta, nowMs = Date.now()) {
  const days = inboxDaysWaited(task, meta, nowMs)
  if (days == null || days < INBOX_CHEER_DAYS) return null
  const title = String(task.text || task.title || 'Task').trim() || 'Task'
  return { title, days, line: `Done after ${days} days in your Inbox.` }
}
