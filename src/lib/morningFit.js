// src/lib/morningFit.js
// Your morning has to end before the first thing that keeps its time.
//
// The morning is the wake-up task (Rise and Shine) and what follows it close
// behind: the walk, breakfast. When a later night pushes the wake-up later,
// that whole run slides with it and can end up on top of something that
// doesn't move: a 9:00 coffee with someone, a class. This finds that, and
// works out the wake-up time that fits the whole morning before it.
//
// Pure functions, so they can be tested without the app. Minutes count from
// midnight of the day.
//
// items: [{ id, mins, dur, title, fixed, oneOff, inRoutine, isBlock, auto, done }]
//   fixed:     the task's own "fixed time" (lib/fixed.js isFixed), already worked out
//   oneOff:    something put on this one day only (a commitment), not a repeating task
//   inRoutine: a step of one of your routines
//   isBlock:   a time block; auto: an event that only became a block because
//              something sits inside it

import { BEDTIME_FROM, splitRoom, stepAround } from './fixed.js'
import { distanceMeters } from './geofence.js'

export const MORNING_FROM = 4 * 60     // nothing before 4 AM counts as the morning
export const MORNING_UNTIL = 12 * 60   // the wake-up starts before noon
export const CHAIN_GAP = 15            // a task this close after the last one is part of the run
export const EVENT_MIN_MINS = 30       // a one-off this long is an event, not a quick errand

const WAKE_WORDS = /\b(rise|wake|wake-?up|get up|alarm|morning routine)\b/i

export const isWakeUp = (title) => WAKE_WORDS.test(String(title || ''))

// Does this keep its time when the morning moves? Anything marked fixed, and
// an event put on this one day (coffee with Ann, an appointment) that isn't
// a routine step and isn't the wake-up itself.
export function holdsItsTime(x) {
  if (!x) return false
  if (x.fixed) return true
  if (!x.oneOff || x.inRoutine) return false
  if (WAKE_WORDS.test(String(x.title || ''))) return false
  return (x.dur || 0) >= EVENT_MIN_MINS
}

const timed = (items) => (items || [])
  .filter(x => x && x.id != null && Number.isFinite(x.mins))
  .map((x, i) => ({ ...x, dur: Math.max(0, x.dur || 0), _i: i }))
  .sort((a, b) => a.mins - b.mins || a._i - b._i)

// The wake-up task: the first morning task named like one (Rise and Shine,
// Wake up), or else the first task of the morning that can move.
export function wakeTaskOf(items) {
  const can = timed(items).filter(x => !x.isBlock && !holdsItsTime(x) && x.mins >= MORNING_FROM && x.mins < MORNING_UNTIL)
  return can.find(x => WAKE_WORDS.test(String(x.title || ''))) || can[0] || null
}

// Does the morning run into something that keeps its time? Returns null when
// it doesn't, or:
//   { wake: { id, title, mins }, event: { id, title, mins },
//     last: { id, title, end }       the task in the run that ends last
//     chain: [ids]                   the wake-up and the tasks running on from it
//     delta                          minutes earlier the run needs to start (rounded up to 5)
//     wakeTo                         the new wake-up time
//     moves: [{ id, from, to }]      every task in the run, and a time block the
//                                    run sits in, moved earlier by delta
//     canFit }                       false when the earlier run would start
//                                    before 4 AM or hit something fixed earlier
export function morningRunIn(items) {
  const list = timed(items)
  const wake = wakeTaskOf(list)
  if (!wake || wake.done) return null
  const tasks = list.filter(x => !x.isBlock)
  // The run: the wake-up and each task that starts while it is still going or
  // within a few minutes of its end. Things that keep their time are stepped
  // over (breakfast at 9:20 still belongs to the morning even with coffee at 9).
  const chain = [wake]
  let end = wake.mins + wake.dur
  for (const t of tasks) {
    if (t.id === wake.id || t.mins < wake.mins || holdsItsTime(t)) continue
    if (t.mins > end + CHAIN_GAP) break
    chain.push(t)
    end = Math.max(end, t.mins + t.dur)
  }
  const inChain = new Set(chain.map(t => t.id))
  // What it runs into: the first thing that keeps its time and starts after
  // the wake-up but before the run is over. An event that only became a block
  // because the morning slid into it counts too.
  const event = list.find(x => !inChain.has(x.id) && x.mins > wake.mins && x.mins < end
    && (x.isBlock ? (x.fixed || (x.auto && holdsItsTime({ ...x, isBlock: false }))) : holdsItsTime(x)))
  if (!event) return null
  const delta = Math.ceil((end - event.mins) / 5) * 5
  const last = chain.reduce((a, b) => (b.mins + b.dur > a.mins + a.dur ? b : a))
  const moves = chain.map(t => ({ id: t.id, from: t.mins, to: t.mins - delta }))
  // A time block the morning sits in (a "Morning routine" block) comes along,
  // so the run doesn't leave it behind. Not one that keeps its time, and not
  // an event that only became a block by holding something.
  for (const b of list) {
    if (!b.isBlock || b.auto || b.fixed || inChain.has(b.id)) continue
    if (b.mins >= wake.mins - 30 && b.mins <= wake.mins + CHAIN_GAP && b.mins < event.mins) moves.push({ id: b.id, from: b.mins, to: b.mins - delta })
  }
  const wakeTo = wake.mins - delta
  // The earlier run must still be in the morning and clear of anything fixed
  // that comes before it.
  const runFrom = Math.min(...moves.map(m => m.to)), runTo = end - delta
  const blocked = list.some(x => !inChain.has(x.id) && x.id !== event.id && (x.isBlock ? x.fixed : holdsItsTime(x))
    && x.mins < runTo && x.mins + x.dur > runFrom)
  return {
    wake: { id: wake.id, title: wake.title || '', mins: wake.mins },
    event: { id: event.id, title: event.title || '', mins: event.mins },
    last: { id: last.id, title: last.title || '', end: last.mins + last.dur },
    chain: chain.map(t => t.id),
    delta, wakeTo, moves,
    canFit: wakeTo >= MORNING_FROM && !blocked,
  }
}

// The day starts when you open Bloom. Vivian (2026-12-26): "My morning should start
// when I open bloom", and of a late one, "everything is supposed to shift based on
// where I am". Up for a while on your phone first, the wake-up task and what comes
// after it begin at that opening instead, all later by the same amount. What keeps
// its time stays, and so does bedtime (lib/fixed.js BEDTIME_FROM).
// Not when something else on the day had already begun by then (a class, or Work).
// Work that was due to start hasn't begun if you were somewhere else.
//   items: [{ id, title, base, at, dur, moved, fixed, isBlock, done, begun, away }]
//          base: the time planned; at: where it sits now (slid by a late waking)
//          begun: the minute you started it or got there, if you have
//          away(m): were you somewhere other than its place at that minute?
//                   true, or false when that isn't known. Left out: it has no place
//   opens: when Bloom was opened today, minutes from midnight
// → { id: newStart }, empty when nothing moves.
export function morningOpenShifts(items, opens) {
  const list = (items || []).filter(x => x && Number.isFinite(x.base) && Number.isFinite(x.at)).sort((a, b) => a.at - b.at)
  const can = (x) => !x.moved && !x.fixed
  const wake = list.find(x => !x.isBlock && can(x) && WAKE_WORDS.test(String(x.title || '')) && x.base >= MORNING_FROM && x.base < MORNING_UNTIL)
  if (!wake) return {}
  const open = Math.min(...(opens || []).filter(m => m >= wake.base - 60 && m < MORNING_UNTIL))
  const delta = Math.ceil((open - wake.at) / 5) * 5
  if (!Number.isFinite(delta) || delta < 5 || delta > 240) return {}
  // The block the wake-up sits in comes along, though it may open before it.
  // Somewhere you have since got to (Work) goes by when you got there instead.
  const before = (x) => Number.isFinite(x.begun) && x.begun < open
  const later = list.filter(x => can(x) && !before(x) && !(x.isBlock && x.away && Number.isFinite(x.begun)) && (x === wake
    || (x.at >= wake.at && x.base < BEDTIME_FROM)
    || (x.isBlock && x.at < wake.at && x.at + (x.dur || 0) > wake.at)))
  const hadBegun = (x) => !x.done && x.at >= wake.at && x.at < open && (before(x) || !can(x) || (x.away && !x.away(open)))
  if (list.some(hadBegun)) return {}
  return Object.fromEntries(later.map(t => [t.id, t.at + delta]))
}

// "Keep as is" is remembered for that morning at those times. If the wake-up
// or the event moves, it is checked again.
export function morningKeepKey(r) {
  return r ? `wake:${r.wake.id}@${r.wake.mins}>${r.event.id}@${r.event.mins}` : null
}

// ── Sleeping in after a late night ──
// Vivian (2026-12-29): "approximate the max amount of sleep I need ... adjust my
// schedule based off of that while setting the alarm and adjusting my morning
// schedule accordingly". Said at goodnight: when the planned wake-up is sooner
// than the sleep you need, it and the morning that follows it go later, as far
// as there's room and no further. Nothing else on the day is moved: the first
// thing that isn't part of that run (Work, a class, anything put on that day)
// keeps its time, with the trip there left before it. Never earlier, and never
// a wake-up you moved yourself.
//   rows:    that day, as App's scheduledOn gives it
//   day0:    its midnight (ms); asleep: when you're going to sleep (ms)
//   need:    minutes of sleep needed
//   shifts:  that day's moved times ({ id: minutes })
//   lengthOf(id) → how long it really takes you, when that's known
//   trips:   usualTrips() (lib/leaveTimes.js)
//   latest:  the latest you want to be up, minutes past midnight (null: no limit). Vivian
//            (2026-12-30): "I feel bad if I don't wake up around 7:30 the latest".
// But "extreme lack of sleep means that I get pushed to the minimum time needed
// before my first fixed task" (2026-12-30). So when even that wake-up leaves
// less than VERY_SHORT, the latest time doesn't count, and only what is fixed or put
// on that day is in the way. The rest of the day slides by as much, the way it does
// when you sleep in (lib/fixed.js), and what lands on something fixed goes after it.
// → { id, from, to, at (ms), sleep (minutes), shifts: the day's moved times with these in } or null
export const LATER_LEAST = 10
export const VERY_SHORT = 5 * 60 // the same "short night" as lib/mind.js
const MOST_LATER = 240            // as wakeShifts: more than this isn't a lie-in
const TRIP_SAME_M = 150
export function laterMorning({ rows = [], day0, asleep, need, shifts = {}, lengthOf = () => null, trips = [], latest = null } = {}) {
  if (!Number.isFinite(asleep) || !Number.isFinite(need) || !Number.isFinite(day0)) return null
  const mins = (ms) => Math.round((ms - day0) / 60000)
  const list = rows.filter(r => r && Number.isFinite(r.startMs) && !r.removed && !r.cut && !r.canceled && !r.deferred && !r.notDone)
    .map(r => { const at = mins(r.startMs), dur = Math.max(0, mins(r.endMs) - at); return { ...r, at, dur, end: at + (r.block ? dur : Math.max(dur, lengthOf(r.id) || 0)) } })
    .sort((a, b) => a.at - b.at)
  // Inside a time block a task is taken as done ahead of time (`assumed`); that isn't a tick.
  const can = (r) => r.kind === 'recurring' && !r.fixed && !(r.done && !r.assumed) && !Number.isFinite(shifts[r.id])
  const wake = list.find(r => !r.block && isWakeUp(r.title) && r.at >= MORNING_FROM && r.at < MORNING_UNTIL)
  if (!wake || !can(wake) || asleep >= day0 + wake.at * 60000) return null
  // What runs on from it, as morningRunIn reads it.
  const run = [wake]; let end = wake.end
  for (const r of list) {
    if (r === wake || r.block || r.at < wake.at || !can(r)) continue
    if (r.at > end + CHAIN_GAP) break
    run.push(r); end = Math.max(end, r.end)
  }
  const around = list.filter(r => r.block && can(r) && r.at >= wake.at - 30 && r.at <= wake.at + CHAIN_GAP && r.end >= wake.at + wake.dur)
  const known = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  const from = run.map(r => r.place).filter(known).at(-1)
  const near = (a, b) => known(a) && known(b) && distanceMeters(a, b) <= TRIP_SAME_M
  const travel = (w) => {
    // A meeting with no place of its own, inside Work: the trip is to Work.
    const place = known(w.place) ? w.place : list.find(b => b.block && b !== w && known(b.place) && b.at <= w.at && b.end > w.at)?.place
    const spot = (p) => (known(p) ? { key: `${p.lat},${p.lng}`, ...p } : null)
    const been = known(place) ? trips.filter(t => near(t.to, place) && (!from || near(t.from, from))).map(t => t.mins) : []
    return Math.max(splitRoom(spot(from), spot(place)), ...been)
  }
  // The night's own block (Sleep, begun before the wake-up) isn't in the way.
  const walls = list.filter(r => !run.includes(r) && !around.includes(r) && r.at >= wake.at)
  const roomTo = (until, ws) => Math.min(until - wake.at, ...ws.map(w => w.at - travel(w) - end))
  const wanted = Math.ceil((asleep - day0) / 60000 + need - wake.at)
  const fit = (room) => Math.floor(Math.min(room, Math.ceil(wanted / 5) * 5) / 5) * 5
  let later = fit(roomTo(latest ?? MORNING_UNTIL, walls)), slid = {}
  if (day0 + (wake.at + Math.max(0, later)) * 60000 - asleep < VERY_SHORT * 60000) {
    const firm = walls.filter(r => !r.dose && !can(r))
    const most = fit(Math.min(MOST_LATER, roomTo(MORNING_UNTIL, firm)))
    if (most > Math.max(0, later)) {
      later = most
      const rest = walls.filter(r => can(r) && r.at < BEDTIME_FROM && r.at + later < 24 * 60)
      // Work starts no later than the fixed meeting inside it.
      const slideTo = (r) => Math.min(r.at + later, ...(r.block ? firm.filter(f => f.at >= r.at && f.at < r.end).map(f => f.at) : []))
      slid = stepAround(Object.fromEntries(rest.map(r => [r.id, slideTo(r)])), rest.map(r => ({ id: r.id, dur: r.dur, isBlock: r.block })), firm.filter(r => !r.block).map(r => ({ start: r.at, end: r.at + r.dur })))
    }
  }
  if (!(later >= LATER_LEAST)) return null
  const next = { ...shifts }, wall = Math.min(...walls.map(w => slid[w.id] ?? w.at))
  for (const [id, m] of Object.entries(slid)) { next[id] = m; next[SLEPT + id] = m }
  for (const r of [...run, ...around]) { next[r.id] = r.at + later; next[SLEPT + r.id] = r.at + later }
  // The block around it still ends by the first thing that keeps its time.
  for (const b of around) if (b.end + later > wall && b.end <= wall) { next['len:' + b.id] = wall - (b.at + later); next['lenok:' + b.id] = 1 }
  const to = wake.at + later
  return { id: wake.id, from: wake.at, to, at: day0 + to * 60000, sleep: Math.floor((day0 + to * 60000 - asleep) / 60000), shifts: next }
}
// Moved by Bloom for sleep, not by you: a morning later still (up late, or Bloom
// opened late) goes on moving it. True while it's at the time Bloom gave it.
const SLEPT = 'slept:'
export const movedForSleep = (shifts, id) => Number.isFinite(shifts?.[id]) && shifts[SLEPT + id] === shifts[id]
// Undo: only what is still where Bloom put it goes back; the rest of the day's moves stay.
export function undoLater(shifts, made, before = {}) {
  const next = { ...shifts }
  for (const k of Object.keys(made)) if (made[k] !== before[k] && next[k] === made[k]) { if (k in before) next[k] = before[k]; else delete next[k] }
  return next
}
