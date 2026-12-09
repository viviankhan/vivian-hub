// src/lib/inboxWait.js
// How long a task waited in the Inbox (no date) before it was done, and the
// celebration for one that waited a while. Pure, so it is unit-tested.
//
// A task that was ADDED with no date started waiting when it was made
// (createdAt). One that had a day and lost it ("I'm off work" moving it out,
// clearing its date) started waiting then. Either way the start is kept in the
// task's meta as `inboxSince` once it gets a day, so finishing it after it was
// scheduled still counts the wait.

// Waited this many days or more: finishing it gets the bigger celebration.
export const INBOX_CHEER_DAYS = 3
const DAY_MS = 86400000

// What `inboxSince` should become when a task changes, or undefined to leave
// it as it is.
//   no date → a date:  keep when it started waiting (meta, else createdAt)
//   a date  → no date: it starts waiting now
export function inboxSinceOnChange(before = {}, beforeMeta = {}, changes = {}, nowIso = new Date().toISOString()) {
  if (!changes || !('date' in changes)) return undefined
  const had = !!before?.date, gets = !!changes.date
  if (!had && gets) return beforeMeta?.inboxSince || before?.createdAt || undefined
  if (had && !gets) return nowIso
  return undefined
}

// Whole days the task has been waiting, or null when it never was in the Inbox.
export function inboxDaysWaited(task, meta, nowMs = Date.now()) {
  if (!task) return null
  const since = meta?.inboxSince || (!task.date ? task.createdAt : null)
  const t = since ? Date.parse(since) : NaN
  if (!Number.isFinite(t)) return null
  return Math.max(0, Math.floor((nowMs - t) / DAY_MS))
}

// The celebration for finishing this task, or null when it didn't wait long.
export function inboxCheer(task, meta, nowMs = Date.now()) {
  const days = inboxDaysWaited(task, meta, nowMs)
  if (days == null || days < INBOX_CHEER_DAYS) return null
  const title = String(task.text || task.title || 'Task').trim() || 'Task'
  return { title, days, line: `In the Inbox ${days} days. Done.` }
}
