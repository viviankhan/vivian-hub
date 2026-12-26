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

import { BEDTIME_FROM } from './fixed.js'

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
