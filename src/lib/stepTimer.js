// src/lib/stepTimer.js
// ─────────────────────────────────────────────────────────────
// The arithmetic behind Focus Now when a task has steps (its subtasks).
//
// Each step gets a share of the task's time: what it took the last times you
// timed it, or an even split when there is no record yet. The ring around the
// timer is those shares laid end to end. When a step finishes early, the time
// it didn't use spreads over the steps still to go, in proportion to their
// shares; when one runs over, the steps still to go shrink the same way. The
// ring always adds up to the task's length.
//
// A step can have steps of its own (sub-steps). They split their step's share
// the same way. Ticking a step off without ticking its sub-steps records the
// whole thing as one time.
//
// Times you record are kept as runs: { task, title, step, text, parent, ms,
// planMs, day, at }. `parent` is the step id a sub-step sits under.
//
// Pure: no storage, no clock beyond what is handed in. tests/stepTimer.test.mjs.
// ─────────────────────────────────────────────────────────────

const MIN = 60000
export const FALLBACK_MS = 5 * MIN     // a step's share when there is nothing to go on
const KEEP_RUNS = 600                  // the record is kept to this many runs, newest kept

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')

function median(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y)
  if (!a.length) return null
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)
}

// The runs that describe this step: the same step of the same task, else (for
// one-off tasks, whose ids differ every time) any step with the same name.
function runsFor(runs, { task, step, text, parent = null }) {
  const list = Array.isArray(runs) ? runs : []
  const own = list.filter(r => r && r.task === task && r.step === step && (r.parent || null) === (parent || null))
  if (own.length) return own
  const t = norm(text)
  return t ? list.filter(r => r && norm(r.text) === t && !!r.parent === !!parent) : []
}

// How long this step usually takes, from the last five times it was timed.
//   → { ms, n } | null
export function usualTime(runs, key) {
  const mine = runsFor(runs, key).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-5)
  const ms = median(mine.map(r => r.ms))
  return ms == null ? null : { ms, n: mine.length }
}

// Each step's starting share, in ms. Steps with a usual time keep it; the rest
// split what is left of `totalMs` evenly (or FALLBACK_MS each when nothing is
// left or there is no total). Then, with a total, every share is scaled so they
// add up to it exactly.
//   items: [{ id, usualMs }]   → { [id]: ms }
export function startShares(items, totalMs = null) {
  const list = items || []
  if (!list.length) return {}
  const known = list.filter(x => Number.isFinite(x.usualMs) && x.usualMs > 0)
  const unknown = list.filter(x => !(Number.isFinite(x.usualMs) && x.usualMs > 0))
  const sumKnown = known.reduce((s, x) => s + x.usualMs, 0)
  let each = FALLBACK_MS
  if (unknown.length && Number.isFinite(totalMs) && totalMs > 0) {
    const left = totalMs - sumKnown
    each = left > 0 ? left / unknown.length : (known.length ? sumKnown / known.length : totalMs / list.length)
  }
  const raw = {}
  for (const x of list) raw[x.id] = known.includes(x) ? x.usualMs : each
  if (!(Number.isFinite(totalMs) && totalMs > 0)) return raw
  const sum = Object.values(raw).reduce((s, v) => s + v, 0)
  const k = sum > 0 ? totalMs / sum : 0
  const out = {}
  for (const x of list) out[x.id] = raw[x.id] * k
  return out
}

// The time the steps still open have to share: the task's whole length
// before it starts, and from when it has started (or its start has passed),
// only what is left to its end. Any unit, as long as all three match.
// Every screen shares out step times from this, so they agree.
export function timeLeft(start, end, now) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  return now < start ? end - start : Math.max(0, end - now)
}

// How the time left is shared by the steps still open. One rule for every
// screen (Focus Now's ring, the checklist on the day), so they agree.
//   items: [{ id, usualMs }] the open steps, in order
//   budgetMs: the time left to the task's end, plus what the current step has
//             already run (it is still the current step's time)
//   curId, curRanMs: the step being done now and how long it has run
// → { [id]: ms }  adds up to budgetMs (more only when the current step has
//   run past its share, and then the others share nothing)
export function openPlan(items, budgetMs, curId = null, curRanMs = 0) {
  const list = items || []
  if (!list.length) return {}
  const shares = startShares(list, Number.isFinite(budgetMs) && budgetMs > 0 ? budgetMs : null)
  if (!(Number.isFinite(budgetMs) && budgetMs >= 0)) return shares
  const sum = list.reduce((a, x) => a + (shares[x.id] || 0), 0)
  const by = (x, pool, total) => (total > 0 ? pool * (shares[x.id] || 0) / total : 0)
  const out = {}
  const cur = list.find(x => x.id === curId) || null
  let pool = budgetMs
  if (cur) { out[cur.id] = Math.max(curRanMs || 0, by(cur, budgetMs, sum)); pool = Math.max(0, budgetMs - out[cur.id]) }
  const others = list.filter(x => x !== cur)
  const otherSum = others.reduce((a, x) => a + (shares[x.id] || 0), 0)
  for (const x of others) out[x.id] = by(x, pool, otherSum)
  return out
}

// Whole minutes for each id that add up to exactly totalMins (largest
// remainder), from shares in ms. A step can get 0 when the time is that short.
export function roundToSum(sharesMs, totalMins) {
  const ids = Object.keys(sharesMs || {})
  const target = Math.max(0, Math.round(totalMins || 0))
  if (!ids.length) return {}
  const exact = ids.map(id => ({ id, v: Math.max(0, sharesMs[id] || 0) / MIN }))
  const sum = exact.reduce((a, x) => a + x.v, 0)
  const scaled = exact.map(x => ({ id: x.id, v: sum > 0 ? x.v * target / sum : target / ids.length }))
  const out = {}
  let given = 0
  for (const x of scaled) { out[x.id] = Math.floor(x.v); given += out[x.id] }
  const order = [...scaled].sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)))
  for (let i = 0; given < target && i < order.length; i++, given++) out[order[i].id]++
  return out
}

// Lay the steps out around the ring, as things stand.
//   items:  [{ id, share, doneMs }]  in order; doneMs is set once a step is done
//   totalMs: the ring's length (null: the shares and actual times, end to end)
//   cur: the id being timed now, curMs: how long it has run
// → { segs: [{ id, state, startMs, lenMs, fillMs, allotMs }], totalMs, overMs }
//   state 'done' | 'current' | 'pending'. allotMs is a step's share now (what
//   its countdown counts down from); for a done step, the share it had when it
//   was ticked is not kept here, so allotMs is its actual time.
export function layout(items, totalMs = null, cur = null, curMs = 0) {
  const list = items || []
  const done = list.filter(x => Number.isFinite(x.doneMs))
  const rest = list.filter(x => !Number.isFinite(x.doneMs))
  const usedDone = done.reduce((s, x) => s + x.doneMs, 0)
  const hasTotal = Number.isFinite(totalMs) && totalMs > 0
  const curItem = rest.find(x => x.id === cur) || null
  const curRan = curItem ? Math.max(0, curMs || 0) : 0
  const alloc = {}
  if (hasTotal) {
    // What is left of the ring goes to the steps still open, by their shares.
    const budget = Math.max(0, totalMs - usedDone)
    const shareSum = rest.reduce((s, x) => s + (x.share || 0), 0)
    const byShare = (x, pool, sum) => (sum > 0 ? pool * (x.share || 0) / sum : 0)
    let pool = budget
    if (curItem) {
      alloc[curItem.id] = Math.max(curRan, byShare(curItem, budget, shareSum))
      pool = Math.max(0, budget - alloc[curItem.id])
    }
    const others = rest.filter(x => x !== curItem)
    const otherSum = others.reduce((s, x) => s + (x.share || 0), 0)
    for (const x of others) alloc[x.id] = byShare(x, pool, otherSum)
  } else {
    for (const x of rest) alloc[x.id] = x === curItem ? Math.max(curRan, x.share || 0) : (x.share || 0)
  }
  const ringMs = hasTotal ? Math.max(totalMs, usedDone + curRan) : usedDone + rest.reduce((s, x) => s + alloc[x.id], 0)
  let at = 0
  const segs = list.map(x => {
    const isDone = Number.isFinite(x.doneMs)
    const lenMs = isDone ? x.doneMs : alloc[x.id]
    const state = isDone ? 'done' : (x === curItem ? 'current' : 'pending')
    const seg = { id: x.id, state, startMs: at, lenMs, fillMs: isDone ? lenMs : (state === 'current' ? Math.min(curRan, lenMs) : 0), allotMs: lenMs }
    at += lenMs
    return seg
  })
  const overMs = hasTotal ? Math.max(0, usedDone + curRan - totalMs) : 0
  return { segs, totalMs: ringMs, overMs }
}

// What to say when a step (or the task) is ticked: early if it came in at
// least 15 seconds under its share.
export function finishWord(actualMs, allotMs) {
  return Number.isFinite(allotMs) && allotMs > 0 && actualMs < allotMs - 15000
    ? 'Good job, you finished early!'
    : 'Completed, good job!'
}

// A countdown as "3:05", or "+0:40" once past zero.
export function fmtLeft(ms) {
  const over = ms < 0
  const s = Math.round(Math.abs(ms) / 1000)
  return `${over ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Add a run to the record, newest last, trimmed to KEEP_RUNS.
export function addRun(runs, run) {
  const list = Array.isArray(runs) ? runs : []
  return [...list, run].slice(-KEEP_RUNS)
}

// What the steps usually add up to, in whole minutes, once every step has been
// timed at least twice. Null until then. A step's sub-steps count only through
// the step itself.
export function usualTotalMins(runs, task, steps) {
  const list = (steps || []).filter(s => s && (s.text || '').trim())
  if (!list.length) return null
  let sum = 0
  for (const s of list) {
    const u = usualTime(runs, { task, step: s.id, text: s.text })
    if (!u || u.n < 2) return null
    sum += u.ms
  }
  return Math.max(1, Math.round(sum / MIN))
}

// ── The session: which step is running and what each has used ─────────────
// A key is a step id, or "stepId/subId" for a sub-step.
//   { acc: { key: ms }, done: { key: ms }, cur: key | null, since: ms | null }
export const subKey = (stepId, subId) => `${stepId}/${subId}`
export const emptySession = () => ({ acc: {}, done: {}, cur: null, since: null })

// Bank the running time into the current key (pause, switch, tick).
export function bank(sess, now) {
  if (!sess.cur || sess.since == null) return sess
  const add = Math.max(0, now - sess.since)
  return { ...sess, acc: { ...sess.acc, [sess.cur]: (sess.acc[sess.cur] || 0) + add }, since: now }
}
// Time on a key so far, including what is running now.
export function timeOn(sess, key, now) {
  const base = sess.acc[key] || 0
  return sess.cur === key && sess.since != null ? base + Math.max(0, now - sess.since) : base
}
// A step's own time plus its sub-steps'.
export function stepTime(sess, stepId, subIds, now) {
  return timeOn(sess, stepId, now) + (subIds || []).reduce((s, id) => s + timeOn(sess, subKey(stepId, id), now), 0)
}
// The next thing to time: the first step not done, at its first sub-step not
// done when it has any.
//   steps: [{ id, done, subs: [{ id, done }] }]   (done: ticked on the day's checklist)
export function nextKey(sess, steps) {
  for (const s of steps || []) {
    if (s.done || sess.done[s.id] != null) continue
    const open = (s.subs || []).find(c => !c.done && sess.done[subKey(s.id, c.id)] == null)
    return open ? subKey(s.id, open.id) : s.id
  }
  return null
}
// Start timing `key` (banking whatever ran before). paused: start it stopped.
export function switchTo(sess, key, now, paused = false) {
  const b = bank(sess, now)
  const next = { ...b, cur: key, since: key && !paused ? now : null }
  return key && !paused ? markObservedStart(next, key, now) : next
}
export function pause(sess, now) { const b = bank(sess, now); return { ...b, since: null } }
export function resume(sess, now) {
  return sess.cur && sess.since == null ? markObservedStart({ ...sess, since: now }, sess.cur, now) : sess
}

// Do not reconstruct an observed wall-clock start from accumulated active time.
function markObservedStart(sess, key, at) {
  if (sess.firstAt?.[key] != null || sess.acc[key] > 0) return sess
  return { ...sess, firstAt: { ...sess.firstAt, [key]: at } }
}

export function observedStepStart(sess, step, subs, at) {
  const keys = [step, ...subs.map(id => subKey(step, id))]
  const used = keys.filter(key => timeOn(sess, key, at) > 0)
  if (!used.length || used.some(key => !Number.isFinite(sess.firstAt?.[key]))) return null
  return Math.min(...used.map(key => sess.firstAt[key]))
}

// Re-finishing the same occurrence replaces, rather than adds to, its cumulative time.
export function putStudyTime(entries, entry) {
  const list = Array.isArray(entries) ? entries : []
  return [...list.filter(row => row.id !== entry.id), entry]
}

// A parent's measured run already contains its sub-step time. If there is
// no measured parent tick, only count measured children who were ticked.
// Blanks and ticking from the ordinary checklist are not observations.
export function recordedChecklistMs(steps, subSteps, durations) {
  let total = 0
  const positive = key => Number.isFinite(durations?.[key]) && durations[key] > 0 ? durations[key] : 0
  for (const step of steps || []) {
    const parent = step.done ? positive(step.id) : 0
    if (parent) { total += parent; continue }
    for (const child of subSteps?.[step.id] || []) {
      if (child.done) total += positive(subKey(step.id, child.id))
    }
  }
  return total
}
