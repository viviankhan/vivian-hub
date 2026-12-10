// src/lib/showerTime.js
// ─────────────────────────────────────────────────────────────
// When to shower, worked out from the day the way someone looking at your
// schedule would: you're home, the shower still isn't done, and there's room
// for it before the next thing. Then Bloom says so, with what it saw:
//
//   You've got time to shower now.
//   You climbed at Roca until 9:28 PM.
//   Nothing else on until 11:00 PM (Call Mom).
//   [Start in 5 min]   [Not yet]
//
// It asks when there's a reason to: a workout in the last few hours, a shower
// planned within the next two hours or already past its time, or one carried
// over from an earlier day. With no room now, it names the first gap that fits.
//
// What a yes does is up to the caller (App.jsx): five minutes or less away, a
// countdown it can ring at; further off, the shower goes on the day at that
// time and its reminder goes out as usual.
//
// Pure: tests/showerTime.test.mjs.
// ─────────────────────────────────────────────────────────────

export const SHOWER_RE = /\bshower(?:ed|ing|s)?\b|\bbath(?:e|ed)?\b/i
export const SHOWER_MINS = 20          // with nothing else to go by
export const LEAD_MINS = 5             // "start in 5 min": time to get up and go
const SLACK_MINS = 10                  // room left over after it, to dry off and get to the next thing
const WORKOUT_WINDOW_H = 4             // a workout this recent is a reason to ask
const PLANNED_SOON_H = 2               // a shower planned this soon is a reason to ask
const LATEST_HOUR = 24                 // never suggest past midnight
const MIN = 60000

const roundUp5 = (ms) => Math.ceil(ms / (5 * MIN)) * 5 * MIN

// The first start at or after `fromMs` where `mins` fits between the busy
// spans, with SLACK_MINS to spare, before `untilMs`. null if none.
//   busy: [{ startMs, endMs }]
export function firstFit(busy, fromMs, mins, untilMs) {
  const spans = (busy || []).filter(b => b.endMs > fromMs && b.startMs < untilMs).sort((a, b) => a.startMs - b.startMs)
  let t = fromMs
  for (const b of spans) {
    if (b.startMs - t >= (mins + SLACK_MINS) * MIN) return t
    t = Math.max(t, roundUp5(b.endMs))
  }
  return untilMs - t >= mins * MIN ? t : null
}

// The next timed thing after `fromMs` (not a block, not done) — what the shower
// has to fit before.
function nextThing(items, fromMs) {
  return (items || []).filter(i => i.startMs >= fromMs).sort((a, b) => a.startMs - b.startMs)[0] || null
}

// Should Bloom suggest a shower now, and when?
//   now
//   home:     true when you're home right now
//   shower:   today's open shower, if there is one: { mins, plannedMs, carried }
//             (plannedMs: its time today, or null; carried: the day it was
//             moved over from, as words — 'yesterday', 'Mon, Dec 7' — or ''), or null
//   done:     a shower was already ticked off today
//   workout:  the latest workout today: { title, place, endMs }, or null
//   items:    today's timed things, not done, not blocks: [{ title, startMs, endMs }]
//   bedMs:    when the night starts, if known (it is never suggested after)
// → null, or { atMs, mins, nowish, reasons: [...], next: { title, startMs } | null }
//   nowish: true when it's "start in 5 min"
export function showerSuggestion({ now = Date.now(), home = false, shower = null, done = false, workout = null, items = [], bedMs = null } = {}) {
  if (!home || done) return null
  const recentWorkout = workout && workout.endMs <= now && now - workout.endMs <= WORKOUT_WINDOW_H * 3600 * 1000 ? workout : null
  const plannedSoon = shower?.plannedMs != null && shower.plannedMs - now <= PLANNED_SOON_H * 3600 * 1000
  const overdue = shower?.plannedMs != null && shower.plannedMs < now
  if (!recentWorkout && !plannedSoon && !shower?.carried) return null
  if (!shower && !recentWorkout) return null
  const mins = Math.max(5, Math.round(shower?.mins || SHOWER_MINS))
  const day = new Date(now); day.setHours(LATEST_HOUR, 0, 0, 0)
  const untilMs = Math.min(day.getTime(), bedMs && bedMs > now ? bedMs : Infinity)
  // The shower itself isn't something it has to fit around.
  const busy = (items || []).filter(i => !SHOWER_RE.test(i.title || ''))
  const soonest = now + LEAD_MINS * MIN
  const atMs = firstFit(busy, soonest, mins, untilMs)
  if (atMs == null) return null
  const nowish = atMs === soonest
  const next = nextThing(busy, atMs)
  const reasons = []
  if (recentWorkout) reasons.push({ kind: 'workout', title: recentWorkout.title, place: recentWorkout.place || '', endMs: recentWorkout.endMs })
  if (shower?.carried) reasons.push({ kind: 'carried', since: shower.carried })
  else if (overdue) reasons.push({ kind: 'overdue', plannedMs: shower.plannedMs })
  return { atMs, mins, nowish, reasons, next: next ? { title: next.title, startMs: next.startMs } : null }
}

// The words on the card, from a suggestion. `clock(ms)` formats a time.
//   { title, lines: [...], yes, no }
export function showerWords(s, clock) {
  if (!s) return null
  const lines = []
  for (const r of s.reasons) {
    if (r.kind === 'workout') lines.push(r.place ? `You were at ${r.place} until ${clock(r.endMs)}.` : `${r.title} ended at ${clock(r.endMs)}.`)
    if (r.kind === 'carried') lines.push(`It’s been on your list since ${r.since}.`)
    if (r.kind === 'overdue') lines.push(`It was planned for ${clock(r.plannedMs)}.`)
  }
  if (s.nowish) {
    lines.push(s.next ? `Nothing else on until ${clock(s.next.startMs)} (${s.next.title}).` : 'Nothing else on tonight.')
    return { title: 'You’ve got time to shower now.', lines, yes: `Start in ${LEAD_MINS} min`, no: 'Not yet' }
  }
  if (s.next) lines.push(`Then ${s.next.title} at ${clock(s.next.startMs)}.`)
  return { title: `Shower at ${clock(s.atMs)}?`, lines, yes: `Yes, at ${clock(s.atMs)}`, no: 'Not yet' }
}

// ── The countdown ──────────────────────────────────────────────

export const RINGS = 3
export const RING_GAP_MS = 2500
// When it starts on its own: after the third ring, if nobody stopped it.
export const startsAt = (endMs) => endMs + (RINGS - 1) * RING_GAP_MS + 2000

// Where a countdown is at `now`: 'counting' (msLeft), 'ringing' (ring: 1–3),
// or 'start' (it's over and wasn't stopped: start the task).
export function timerPhase(endMs, now) {
  if (now < endMs) return { phase: 'counting', msLeft: endMs - now }
  if (now < startsAt(endMs)) return { phase: 'ringing', ring: Math.min(RINGS, 1 + Math.floor((now - endMs) / RING_GAP_MS)) }
  return { phase: 'start' }
}
export function fmtCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
