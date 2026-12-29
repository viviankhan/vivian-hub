// src/lib/daybreak.js
// ─────────────────────────────────────────────────────────────
// Good morning and goodnight: what each is made of, and what they say.
//
//   PARTS        what each can have. `on` ones are there unless you take them out.
//                Goodnight is the morning in reverse: the day behind you, then
//                tomorrow, then a quote, then the sun goes down.
//   normalizeParts, togglePart   your own choice of them
//   aheadFor     what a day holds, from what's planned: read off, not judged.
//                Today in the morning; tomorrow at goodnight (Vivian, 2026-12-28:
//                goodnight "didn't brief me on what was happening tomorrow").
//
// Pure: tests/daybreak.test.mjs.
// ─────────────────────────────────────────────────────────────
import { normalizeLooks, onOneDay } from './looks.js'
import { clock, wetAt, KIND_WORD } from './weather.js'

export const PARTS = {
  morning: [
    { id: 'sunrise', name: 'Sunrise', hint: 'The sun comes up, as far as it really is outside.', on: true },
    { id: 'quote', name: 'A quote', hint: 'From the writers Bloom quotes at night.', on: true },
    { id: 'weather', name: 'Weather and clothes', hint: 'Today’s forecast, with pictures of what suits it.', on: true },
    { id: 'ahead', name: 'What’s ahead', hint: 'First thing, busy stretches, free time and anything big.', on: true },
    { id: 'sleep', name: 'Last night’s sleep', hint: 'The times Bloom has for the night.', on: false },
  ],
  night: [
    { id: 'checkin', name: 'A check-in', hint: 'How you are, before the day is read back.', on: true },
    { id: 'tomorrow', name: 'Tomorrow', hint: 'The forecast and what to wear. Tap the clothes to change them.', on: true },
    { id: 'ahead', name: 'Tomorrow’s day', hint: 'What’s on, as a path: first thing, busy stretches, free time and anything big.', on: true },
    { id: 'quote', name: 'A quote', hint: 'One that fits the day.', on: true },
    { id: 'sunset', name: 'Tonight’s sky', hint: 'Behind the pages: the moon where it really is, or the sun if it’s still up.', on: true },
    { id: 'coin', name: 'Your medal', hint: 'Given to you at the fire, and saved to your calendar.', on: true },
    { id: 'day', name: 'Your day', hint: 'A little synopsis, behind a tap on your medal at the fire.', on: true },
    { id: 'sleep', name: 'Sleep mode', hint: 'After “Sleep tight”, only the sky and a campfire until you wake. Tap it to come back.', on: true },
  ],
}
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
// Kept as what you changed, so a part added to Bloom later starts as it should.
export function normalizeParts(saved) {
  const out = {}
  for (const [when, list] of Object.entries(PARTS)) {
    const mine = obj(obj(saved)[when]); out[when] = {}
    for (const p of list) if (typeof mine[p.id] === 'boolean' && mine[p.id] !== p.on) out[when][p.id] = mine[p.id]
  }
  return out
}
export const partsOf = (saved, when) => PARTS[when].filter(p => obj(obj(saved)[when])[p.id] ?? p.on).map(p => p.id)
export const togglePart = (saved, when, id, on) => normalizeParts({ ...obj(saved), [when]: { ...obj(obj(saved)[when]), [id]: on } })

// ── What's ahead ──────────────────────────────────────────────
const MIN = 60000
const BIG = /\b(exam|midterm|final|quiz|interview|presentation|present(?:ing)?|defen[cs]e|talk|speech|audition|deadline|due|surgery|procedure|appointment|doctor|dentist|therapy|flight|court|wedding|funeral|review with|1:1|one[- ]on[- ]one)\b/i
const live = (t) => t && Number.isFinite(t.startMs) && !t.removed && !t.cut && !t.canceled && !t.deferred && !t.notDone && !t.dose
// Yours to have done: a tick you gave. What Bloom ticks for you by the clock (anything inside a time
// block, `assumed`) is marked from the start, days ahead too, so it says nothing about what's to come.
const did = (t) => t.done && !t.assumed
const SLEEP = /\b(sleep|bed ?time|wake|rise and shine|wind down)\b/i
const endOf = (t) => (Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * MIN)
// → [{ at, kind, text, title?, icon? }] in the order of the day, five at most.
export function aheadFor({ rows = [], now = 0, day = null } = {}) {
  const all = rows.filter(live).filter(t => !SLEEP.test(t.title)).sort((a, b) => a.startMs - b.startMs)
  const left = all.filter(t => !did(t) && endOf(t) > now), out = []
  if (!left.length) return []
  const things = left.filter(t => !t.block), pic = (t) => ({ title: t.title, icon: t.icon || '' })
  // The first that has a set time, a person or a place; else the first at all.
  const first = left.find(t => (t.stays || t.block) && t.startMs > now) || left.find(t => t.startMs > now)
  const big = left.filter(t => BIG.test(t.title) && t.startMs > now).slice(0, 2)
  if (first && !big.includes(first)) out.push({ at: first.startMs, kind: 'first', text: `${first.title} is first, at ${clock(first.startMs)}.`, ...pic(first) })
  for (const t of big) out.push({ at: t.startMs, kind: 'big', text: `${t.title} is at ${clock(t.startMs)}.`, ...pic(t) })
  // The longest run with no more than 15 minutes between things.
  let run = [], best = []
  for (const t of things) {
    const until = Math.max(0, ...run.map(endOf))
    run = run.length && t.startMs - until <= 15 * MIN ? [...run, t] : [t]
    const len = (r) => (r.length ? Math.max(...r.map(endOf)) - r[0].startMs : 0)
    if (run.length >= 3 && len(run) >= 120 * MIN && len(run) > len(best)) best = run
  }
  if (best.length) out.push({ at: best[0].startMs + 1, kind: 'run', text: `${best.length} things in a row, from ${clock(best[0].startMs)} to ${clock(Math.max(...best.map(endOf)))}.` })
  // The longest free stretch between what's planned.
  let edge = null, free = null
  for (const t of left) {
    if (edge != null && t.startMs - edge >= 60 * MIN && (!free || t.startMs - edge > free.e - free.s)) free = { s: edge, e: t.startMs }
    edge = Math.max(edge ?? 0, endOf(t))
  }
  if (free) out.push({ at: free.s, kind: 'free', text: `Nothing planned from ${clock(free.s)} to ${clock(free.e)}.` })
  // Out in the rain: something at a place, starting while it's wet.
  const out2 = left.find(t => t.place && t.startMs > now && wetAt(day, t.startMs)), w = out2 && wetAt(day, out2.startMs)
  if (w) out.push({ at: out2.startMs - 1, kind: 'wet', text: `${KIND_WORD[w.kind]} is likely around the time ${out2.title} starts.` })
  const last = Math.max(...left.map(endOf))
  if (left.length > 1) out.push({ at: last, kind: 'last', text: `The last thing ends at ${clock(last)}.` })
  // What goes first when there's too much to say.
  const keep = ['big', 'first', 'wet', 'run', 'free', 'last']
  return out.sort((a, b) => keep.indexOf(a.kind) - keep.indexOf(b.kind)).slice(0, 5).sort((a, b) => a.at - b.at)
}
export function firstTomorrow(rows = []) {
  const all = rows.filter(live).filter(t => !SLEEP.test(t.title)).sort((a, b) => a.startMs - b.startMs)
  const t = all.find(x => x.stays || x.block) || all[0]
  return t ? { title: t.title, icon: t.icon || '', text: `${t.title} is first, at ${clock(t.startMs)}.` } : null
}

// The day as beads on a path: what's left, seven at most. The big ones are kept first, then what has a set
// time, a person or a place, then the blocks, then the rest.
export function dayBeads(rows = [], now = 0) {
  const left = rows.filter(live).filter(t => !SLEEP.test(t.title) && !did(t) && t.startMs > now).sort((a, b) => a.startMs - b.startMs)
  const big = (t) => BIG.test(t.title), keep = new Set([...new Set([...left.filter(big), ...left.filter(t => t.stays && !t.block), ...left.filter(t => t.stays || t.block), ...left])].slice(0, 7))
  return left.filter(t => keep.has(t)).map(t => ({ id: t.key || t.id, title: t.title, icon: t.icon || '', at: t.startMs, big: big(t), text: `${t.title}, ${clock(t.startMs)}` }))
}

// ── Tomorrow's outfit ─────────────────────────────────────────
// Kept by the day it's for: { items, note, lo, hi, shown, whole, at }. `shown` is what
// was suggested, `whole` that the items are everything you want on. `looks` is
// what you had on, from photos (lib/looks.js); a day with one is kept for good.
export function normalizeOutfits(v) {
  return Object.fromEntries(Object.entries(onOneDay(obj(v))).filter(([d, o]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && o && typeof o === 'object').sort().filter(([, o], i, all) => i >= all.length - 120 || o.looks?.length).map(([d, o]) => [d, {
    items: (Array.isArray(o.items) ? o.items : []).map(String).slice(0, 14), note: String(o.note || '').slice(0, 140), shown: (Array.isArray(o.shown) ? o.shown : []).map(String).slice(0, 10),
    ...(o.whole ? { whole: true } : {}), ...(Number.isFinite(o.lo) && Number.isFinite(o.hi) ? { lo: o.lo, hi: o.hi } : {}), ...(o.looks?.length ? { looks: normalizeLooks(o.looks) } : {}), at: Number(o.at) || 0,
  }]))
}
export const hasOutfit = (o) => !!o && (o.items?.length > 0 || !!o.note)
// Pieces suggested on four or more nights that you picked other things, and never took.
export function neverPicked(outfits, wardrobe = {}) {
  const shown = {}, took = new Set()
  for (const o of Object.values(obj(outfits))) if (o.items?.length) { for (const id of o.shown || []) shown[id] = (shown[id] || 0) + 1; for (const id of o.items) took.add(wardrobe?.[id]?.kind || id) }
  return Object.keys(shown).filter(id => shown[id] >= 4 && !took.has(id))
}
// What you wore the last time it felt about like this.
export function lastLike(outfits, day, date) {
  if (!day) return null
  const hit = Object.entries(obj(outfits)).filter(([d, o]) => d < date && hasOutfit(o) && Number.isFinite(o.lo) && Math.abs(o.lo - day.feelsLo) <= 3 && Math.abs(o.hi - day.feelsHi) <= 4).sort().at(-1)
  return hit ? { date: hit[0], ...hit[1] } : null
}
