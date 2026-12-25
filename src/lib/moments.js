// src/lib/moments.js
// ─────────────────────────────────────────────────────────────
// Two moments when Bloom offers something, and otherwise stays quiet
// (ChatGPT's design, comms #43 and #54).
//
//   shorterFirst  you logged low energy in the last few hours and something
//                 long and flexible is next: would a shorter one help?
//   earlierTry    something is ticked off clearly more often when it's planned
//                 earlier in the day, and it's on tomorrow late: try it earlier?
//
// earlierTry rests on plans that keep their own time (dated tasks, compared by
// name), never on repeating ones, whose past times aren't recorded. The time
// that splits early from late is picked on the older half of the days, and has
// to hold on the newer half too, and the two halves are shown apart. `p` is
// over both halves, after the split was picked, so it's a bar for a light
// suggestion, not proof; it is multiplied by how many names were tried. A task
// planned twice in a day is left out for that day. No tick means not marked,
// never that it didn't happen.
//
// Pure: tests/moments.test.mjs.
// ─────────────────────────────────────────────────────────────
import { travelBetween } from './placeClash.js'

export const MOMENT = { long: 60, short: 25, ahead: 60, lowFor: 4 * 3600000, laterFor: 3600000, side: 5, half: 2, p: 0.05, gap: 0.25, rest: 14, evenings: 3 }

//   next: { id, name, mins, dur, can } the next thing ahead     now: minutes   at: ms
//   checkins: [{ at: ms, energy: 1–5 or null }]   later: ms you said ask later, or null
// → { id, name, dur, to, loggedAt } or null. The newest check-in decides.
export function shorterFirst({ next, checkins = [], now, at, later = null }) {
  if (!next?.can || !(next.dur >= MOMENT.long) || next.mins < now || next.mins - now > MOMENT.ahead) return null
  if (later && at < later + MOMENT.laterFor) return null
  const last = checkins.filter(c => c.energy != null && c.at <= at && at - c.at <= MOMENT.lowFor).sort((a, b) => b.at - a.at)[0]
  return last && last.energy <= 2 ? { id: next.id, name: next.name, dur: next.dur, to: MOMENT.short, loggedAt: last.at } : null
}

const logC = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s }
// Fisher's exact test, one-sided: how often chance alone would put at least
// this many of the ticks on the early side.
export function chance(a, n, b, m) {
  const hit = a + b, all = n + m; let p = 0
  for (let k = a; k <= Math.min(n, hit); k++) if (hit - k <= m) p += Math.exp(logC(n, k) + logC(m, hit - k) - logC(all, hit))
  return Math.min(1, p)
}
// Is `s` free for `t` among tomorrow's `list`? Blocks count as taken, unless `t`
// is inside that block now and would stay in it. Travel time counts too.
export const slotFree = (list, t, s) => !slotTaken(list, t, s)
// What's there instead, or null. `t.home`: the block it was in before a move.
export function slotTaken(list, t, s) {
  return list.find(x => {
    if (x.id === t.id || (x.block && x.id === t.home)) return false
    if (x.block && t.mins >= x.mins && t.mins + t.dur <= x.mins + x.dur && s >= x.mins && s + t.dur <= x.mins + x.dur) return false
    const pad = x.block ? 0 : travelBetween(t.place, x.place)
    return s < x.mins + x.dur + pad && s + t.dur + pad > x.mins
  }) || null
}
// One plan a day: which of two was "the" plan can't be told.
const oneADay = (list) => {
  const by = new Map()
  for (const x of list) by.set(x.date, [...(by.get(x.date) || []), x])
  return [...by.values()].filter(xs => xs.length === 1).map(xs => xs[0])
}
export const sameName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
const split = (list, cut) => {
  const e = list.filter(x => x.mins < cut), l = list.filter(x => x.mins >= cut), n = (xs) => xs.filter(x => x.done).length
  return { early: { done: n(e), of: e.length }, late: { done: n(l), of: l.length }, gap: e.length && l.length ? n(e) / e.length - n(l) / l.length : null }
}
// sessions: [{ date, mins, done }] of one name → { cut, early, late, first, then, to, days } or null
// (first and then: the older and newer half)
export function earlierHelps(sessions, { tried = 1 } = {}) {
  const list = oneADay((sessions || []).filter(x => Number.isFinite(x.mins))).sort((a, b) => a.date.localeCompare(b.date) || a.mins - b.mins)
  if (list.length < MOMENT.side * 2) return null
  const mid = Math.ceil(list.length / 2), old = list.slice(0, mid), recent = list.slice(mid)
  const times = old.map(x => x.mins).sort((a, b) => a - b), cut = times[Math.floor(times.length / 2)]
  const whole = split(list, cut)
  if (whole.early.of < MOMENT.side || whole.late.of < MOMENT.side || whole.gap < MOMENT.gap) return null
  const first = split(old, cut), then = split(recent, cut)
  for (const half of [first, then]) if (half.early.of < MOMENT.half || half.late.of < MOMENT.half || half.gap < MOMENT.gap) return null
  if (chance(whole.early.done, whole.early.of, whole.late.done, whole.late.of) * tried > MOMENT.p) return null
  const good = list.filter(x => x.mins < cut && x.done).map(x => x.mins).sort((a, b) => a - b)
  return { cut, early: whole.early, late: whole.late, first, then, to: Math.round(good[Math.floor(good.length / 2)] / 5) * 5, days: list }
}
//   past: [{ name, date, mins, done }]   tomorrow: [{ id, name, mins, dur, can, oneOff, block, place }]
//   tries: { name: { no } | { date, to, from, how: 'done' | 'not done' | 'unknown' | 'changed' } | { offered: [dates] } }   today: 'YYYY-MM-DD'
// → { id, name, from, to, cut, early, late, days, last } or null: the clearest one with room.
export function earlierTry({ past = [], tomorrow = [], tries = {}, today }) {
  const by = new Map()
  for (const p of past) { const k = sameName(p.name); if (k) by.set(k, [...(by.get(k) || []), p]) }
  const out = []
  const tried = new Set(tomorrow.filter(x => x.can).map(t => sameName(t.name)).filter(k => (by.get(k) || []).length >= MOMENT.side * 2)).size || 1
  for (const t of tomorrow.filter(x => x.can)) {
    const key = sameName(t.name), last = tries[key]
    if (last?.no) continue
    const since = last?.date ? (Date.parse(today) - Date.parse(last.date)) / 86400000 : Infinity
    if (last?.date && last.how !== 'done' && since < MOMENT.rest) continue
    // Offered a few evenings and left alone: that's an answer for now.
    if ((last?.offered || []).filter(d => d !== today && Date.parse(today) - Date.parse(d) < MOMENT.rest * 86400000).length >= MOMENT.evenings) continue
    const f = earlierHelps(by.get(key), { tried })
    if (!f || t.mins < f.cut || f.to >= t.mins) continue
    if (!slotFree(tomorrow, t, f.to)) continue
    out.push({ id: t.id, name: t.name, oneOff: !!t.oneOff, from: t.mins, ...f, last: last?.how === 'done' ? last : null })
  }
  return out.sort((a, b) => (b.early.done / b.early.of - b.late.done / b.late.of) - (a.early.done / a.early.of - a.late.done / a.late.of))[0] || null
}
