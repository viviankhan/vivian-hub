// src/lib/daybreak.js
// ─────────────────────────────────────────────────────────────
// Good morning and goodnight: what each is made of, and what they say.
//
//   PARTS        what each can have. `on` ones are there unless you take them out.
//                Goodnight is the morning in reverse: the day behind you, then
//                tomorrow, then a quote, then the sun goes down.
//   normalizeParts, togglePart   your own choice of them
//   aheadFor     what today holds, from what's planned: read off, not judged
//   dayPictures  what was recorded today, for the Insights pictures
//   outfitClues  whether tomorrow is one where planning clothes could help
//   outfitUse    whether you've stopped using it
//
// Pure: tests/daybreak.test.mjs.
// ─────────────────────────────────────────────────────────────
import { normalizeLooks } from './looks.js'
import { moodScene, bodyScene } from './scene.js'
import { moodMeta, emotionMeta, ENERGY } from './wellness.js'
import { rated } from './ratingWords.js'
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
    { id: 'day', name: 'Your day', hint: 'What you logged today, in pictures like Insights.', on: true },
    { id: 'tomorrow', name: 'Tomorrow', hint: 'Tomorrow’s forecast and the first thing on.', on: true },
    { id: 'outfit', name: 'Tomorrow’s outfit', hint: 'Pick what to wear. It’s there in the morning.', on: false },
    { id: 'quote', name: 'A quote', hint: 'One that fits the day.', on: true },
    { id: 'sunset', name: 'Tonight’s sky', hint: 'Behind “Sleep tight”: the moon where it really is, or the sun if it’s still up.', on: true },
    { id: 'coin', name: 'The day’s coin', hint: 'Saved to your calendar.', on: true },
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
const SLEEP = /\b(sleep|bed ?time|wake|rise and shine|wind down)\b/i
const endOf = (t) => (Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * MIN)
// → [{ at, kind, text, title?, icon? }] in the order of the day, five at most.
export function aheadFor({ rows = [], now = 0, day = null } = {}) {
  const all = rows.filter(live).filter(t => !SLEEP.test(t.title)).sort((a, b) => a.startMs - b.startMs)
  const left = all.filter(t => !t.done && endOf(t) > now), out = []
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

// The day as beads on a path: what's left, seven at most, the big ones kept.
export function dayBeads(rows = [], now = 0) {
  const left = rows.filter(live).filter(t => !SLEEP.test(t.title) && !t.done && t.startMs > now).sort((a, b) => a.startMs - b.startMs)
  const big = (t) => BIG.test(t.title), keep = new Set([...left.filter(big), ...left.filter(t => t.stays && !big(t)), ...left].slice(0, 7))
  return left.filter(t => keep.has(t)).map(t => ({ id: t.key || t.id, title: t.title, icon: t.icon || '', at: t.startMs, big: big(t), text: `${t.title}, ${clock(t.startMs)}` }))
}

// ── The day in pictures ───────────────────────────────────────
// The same pictures Insights uses, for one day: moods and feelings, energy,
// how your body felt, symptoms, what you finished, meals, phone and songs.
// Size is how much was logged, never how well it went.
const hm = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m` }
const cap = (s) => s[0].toUpperCase() + s.slice(1), short = (s) => (s.length > 18 ? s.slice(0, 17).trim() + '…' : s)
const step = (v) => Math.max(1, Math.min(5, Math.round(v)))
export function dayPictures({ date, checkins = [], symptoms = [], effects = [], done = [], meals = 0, phoneMins = 0, songs = 0 } = {}) {
  const mine = checkins.filter(c => c?.date === date), mood = moodScene(mine, date), body = bodyScene({ checkins: mine, episodeDays: symptoms.map(s => ({ ...s, dates: [date] })), effects, today: date })
  const most = Math.max(1, ...mood.moods.map(m => m.n)), long = Math.max(1, ...done.map(d => d.mins || 0)), out = []
  for (const [i, m] of mood.moods.slice(0, 3).entries()) out.push({ ...m, size: i ? .42 + .4 * m.n / most : 1, wide: .8, tall: .66, label: moodMeta(m.v).label })
  for (const f of mood.feelings.slice(0, 3)) out.push({ ...f, size: .4, wide: 1.12, tall: .74, label: emotionMeta(f.id).name })
  if (body.energy) out.push({ ...body.energy, usual: null, size: .5, wide: 1.02, tall: .96, label: ENERGY[step(body.energy.v) - 1].label, sub: 'Energy' })
  if (body.health) out.push({ ...body.health, usual: null, size: .5, wide: 1.02, tall: .96, label: cap(rated(step(body.health.v), 'body')), sub: 'Body' })
  for (const s of body.symptoms.slice(0, 3)) out.push({ ...s, size: .46, label: s.name })
  for (const d of [...done].sort((a, b) => (b.mins || 0) - (a.mins || 0)).slice(0, 5)) out.push({ kind: 'goal', id: 'done:' + d.id, name: d.title, icon: d.icon || null, mins: d.mins || 0, size: .4 + .32 * Math.sqrt((d.mins || 0) / long), label: short(d.title), sub: d.mins ? hm(d.mins) : '' })
  if (meals) out.push({ kind: 'meals', id: 'meals', icon: 'sandwich', color: '#c98a5a', n: meals, size: .44, label: meals === 1 ? '1 meal' : `${meals} meals` })
  if (phoneMins >= 5) out.push({ kind: 'phone', id: 'phone', icon: 'phone', n: phoneMins, size: .44, label: 'Phone', sub: hm(phoneMins) })
  if (songs) out.push({ kind: 'songs', id: 'songs', icon: 'headphones', n: songs, size: .44, label: songs === 1 ? '1 song' : `${songs} songs` })
  return out
}

// ── Tomorrow's outfit ─────────────────────────────────────────
// Kept by the day it's for: { items, note, lo, hi, shown, at }. `shown` is what
// was suggested; one with nothing picked is a night it was passed over. `looks` is
// what you had on, from photos (lib/looks.js); a day with one is kept for good.
export function normalizeOutfits(v) {
  return Object.fromEntries(Object.entries(obj(v)).filter(([d, o]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && o && typeof o === 'object').sort().filter(([, o], i, all) => i >= all.length - 120 || o.looks?.length).map(([d, o]) => [d, {
    items: (Array.isArray(o.items) ? o.items : []).map(String).slice(0, 14), note: String(o.note || '').slice(0, 140), shown: (Array.isArray(o.shown) ? o.shown : []).map(String).slice(0, 10),
    ...(Number.isFinite(o.lo) && Number.isFinite(o.hi) ? { lo: o.lo, hi: o.hi } : {}), ...(o.looks?.length ? { looks: normalizeLooks(o.looks) } : {}), at: Number(o.at) || 0,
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
const DRESSY = /\b(interview|presentation|present(?:ing)?|defen[cs]e|wedding|funeral|party|dinner with|date|gala|ceremony|graduation|conference|photo(?:s|shoot)?|recital|brunch|concert)\b/i
const CLOTHES = /\b(outfit|what to wear|clothes|dry clean\w*|iron(?:ing)? (?:my |the )?\w*)\b/i
// Several signs, never one alone: an early start away from the usual morning,
// weather that turns, something to dress for, or clothes already on your list.
export function outfitClues({ tomorrow = [], today = null, next = null, wakeAt = null } = {}) {
  const rows = tomorrow.filter(live).filter(t => !SLEEP.test(t.title)).sort((a, b) => a.startMs - b.startMs), why = []
  const first = rows.find(t => t.stays || t.block) || rows[0], hour = first ? new Date(first.startMs).getHours() + new Date(first.startMs).getMinutes() / 60 : 24
  const dressy = rows.find(t => DRESSY.test(t.title)); if (dressy) why.push({ kind: 'dressy', text: `${dressy.title} is tomorrow` })
  if (first && (hour < 9 || (Number.isFinite(wakeAt) && first.startMs - wakeAt <= 90 * MIN))) why.push({ kind: 'early', text: `${first === dressy ? 'it' : first.title} starts at ${clock(first.startMs)}` })
  const wet = next?.wet[0]; if (wet && !(today?.wet || []).some(w => w.kind === wet.kind)) why.push({ kind: 'wet', text: `${KIND_WORD[wet.kind].toLowerCase()} is forecast` })
  else if (today && next && Math.abs(next.feelsLo - today.feelsLo) >= 7) why.push({ kind: 'turn', text: next.feelsLo < today.feelsLo ? 'it will feel a lot colder' : 'it will feel a lot warmer' })
  if (rows.some(t => CLOTHES.test(t.title))) why.push({ kind: 'clothes', text: 'clothes are on your list' })
  return why.length >= 2 ? why : null
}
// Shown at goodnight on each of the last five nights it was there, and nothing picked.
export function outfitUnused(outfits, nights = 5) {
  const last = Object.entries(obj(outfits)).sort().slice(-nights).map(([, o]) => o)
  return last.length >= nights && last.every(o => !hasOutfit(o))
}
