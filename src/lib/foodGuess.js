// From one food photo to an entry in the food log (Vivian, Dec 25: "I should
// be able to just take a pic and have it extrapolate everything else").
//
//   what       from the photo itself (supabase/functions/parse-meal), or the
//              name you gave it last time Bloom called it that;
//   when       the time stored in the photo, else the time it was added;
//   which meal several clues together: hours since you woke, your own usual
//              times, what is already logged since you woke, and the food.
//              Never the clock alone;
//   where      the photo's own place, or the stop Bloom has for that time.
//              Nothing when the time isn't known;
//   eaten      one served portion counts. A closed package, raw ingredients, a
//              menu, a shelf, a screenshot or shared dishes are asked about.
//
// What isn't well supported is left out: "Meal" when the kind isn't clear, no
// place, no estimate, never how much of it was eaten.
//
// Everything but the photo's contents is worked out on the phone. What was
// guessed is kept beside the entry (`guess`), so a correction is learned from.
//
// Pure: tests/foodGuess.test.mjs.
import { slotAt } from './care.js'
import { distanceMeters } from './geofence.js'
import { nutritionOf } from './foodIntake.js'

const HOUR = 3600000
const MEALS = ['breakfast', 'lunch', 'dinner']
// How long after waking each meal tends to come, until there are your own.
const SINCE_WAKE = { breakfast: 1.25, lunch: 5.25, dinner: 10.75 }
const OWN_MIN = 3           // this many of your own before they count as usual
const NEAR_M = 150

const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const hourOf = (ms) => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60 }
const near = (gap, width) => Math.exp(-((gap / width) ** 2))
const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// The last time you got up before `at`, if it was within the day.
export function wokeBefore(nights, at) {
  const w = (nights || []).map(n => n?.wakeMs).filter(ms => Number.isFinite(ms) && ms <= at && at - ms < 20 * HOUR)
  return w.length ? Math.max(...w) : null
}

// Your own usual time for each meal, in hours after waking and on the clock,
// from entries whose meal you typed or picked, never from Bloom's own guesses
// or a photo still waiting. A day counts once. Clock times are read in the
// phone's present time zone, so days spent in another zone can be off.
export function usualMeals(entries, nights) {
  const out = {}
  for (const slot of MEALS) {
    const rows = Object.values(entries || {}).filter(r => r?.slot === slot && Number.isFinite(r.eatenAt) && (!r.inferred || r.checked?.includes('slot')))
      .filter((r, i, all) => all.findIndex(x => new Date(x.eatenAt).toDateString() === new Date(r.eatenAt).toDateString()) === i)
    const since = rows.map(r => { const w = wokeBefore(nights, r.eatenAt); return w == null ? null : (r.eatenAt - w) / HOUR }).filter(x => x != null)
    out[slot] = { since: since.length >= OWN_MIN ? median(since) : null, clock: rows.length >= OWN_MIN ? median(rows.map(r => hourOf(r.eatenAt))) : null, n: rows.length }
  }
  return out
}

// 'meal' when the clues don't settle it, or are only the time on the clock.
// → { slot, sure, clues: ['wake' | 'usual' | 'logged' | 'food' | 'clock'] }
export function guessSlot({ at, nights = [], entries = {}, read = null, skipId = null }) {
  const woke = wokeBefore(nights, at), usual = usualMeals(entries, nights)
  const from = woke ?? at - 14 * HOUR
  const had = Object.values(entries || {}).filter(r => r && r.id !== skipId && Number.isFinite(r.eatenAt) && r.eatenAt >= from && r.eatenAt < at + HOUR)
  const score = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 }, why = { breakfast: [], lunch: [], dinner: [], snack: [] }
  const add = (slot, n, clue) => { score[slot] += n; if (n > 0.4) why[slot].push(clue) }
  for (const s of MEALS) {
    const own = usual[s]
    if (woke != null && own.since != null) add(s, 3 * near((at - woke) / HOUR - own.since, 1.75), 'usual')
    else if (woke != null) add(s, 2 * near((at - woke) / HOUR - SINCE_WAKE[s], 2.25), 'wake')
    else if (own.clock != null) add(s, 3 * near(hourOf(at) - own.clock, 1.75), 'usual')
    if (slotAt(at) === s) add(s, woke == null ? 1.25 : 0.5, 'clock')
    if (read?.fits?.length && read.fits.length < 3) add(s, read.fits.includes(s) ? 1.25 : -0.5, 'food')
  }
  // One of each since you woke, in order. The same meal within the hour is the same sitting.
  for (const r of had) {
    const i = MEALS.indexOf(r.slot)
    if (i < 0) continue
    if (Math.abs(at - r.eatenAt) < HOUR) { add(r.slot, 3, 'logged'); continue }
    MEALS.forEach((s, k) => { if (k <= i) score[s] -= 3; else add(s, 0.5, 'logged') })
  }
  if (read?.size === 'snack' || read?.size === 'drink') add('snack', 2.75, 'food')
  else add('snack', 0.9, 'clock')
  const order = Object.keys(score).sort((a, b) => score[b] - score[a])
  const clues = [...new Set(why[order[0]])]
  const sure = score[order[0]] - score[order[1]] >= 0.6 && clues.some(c => c !== 'clock')
  return { slot: sure ? order[0] : 'meal', sure, clues: sure ? clues : [] }
}

// Where you were at that time: the photo's own place when it has one, matched
// to a place Bloom knows, else the stop that covers the time. A trip isn't one.
// A stop still open is only as good as the phone's last check-in (`lastAt`):
// sure within 15 minutes of it, "near" within 45, and nothing after that.
export function placeAt({ at, lat = null, lng = null, stops = [], places = [] }) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const spots = [...places, ...stops].filter(p => p?.name && !p.trip && Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .map(p => ({ p, d: distanceMeters({ lat, lng }, p) })).filter(x => x.d <= NEAR_M).sort((a, b) => a.d - b.d)
    // Taken somewhere Bloom has no name for: no name is said.
    return spots.length ? { name: spots[0].p.name, kind: spots[0].p.kind || '' } : null
  }
  const s = [...stops].reverse().find(s => s && s.start <= at && at <= (s.end ?? s.lastAt + 0.75 * HOUR))
  if (!s?.name || s.trip) return null
  return { name: s.name, kind: s.kind || '', ...(s.end == null && at > s.lastAt + 0.25 * HOUR ? { near: true } : {}) }
}

// The name you gave it, the last time Bloom read a photo this way and you ate it.
export function learnedName(entries, name) {
  const key = plain(name)
  if (!key) return ''
  const hit = Object.values(entries || {}).filter(r => r?.guess && r.checked?.includes('food') && Number.isFinite(r.eatenAt) && !r.foodNameMissing && plain(r.guess.food) === key)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]
  return hit && plain(hit.food) !== key ? hit.food : ''
}

// The calories and nutrients the reader gave for one portion, from a photo or a
// word. Nothing for shared dishes, or when it wasn't sure what it was.
export function nutritionFrom(read) {
  if (!read || !['meal', 'package'].includes(read.kind) || read.shared || read.sure === 'low') return null
  return nutritionOf({ ...read.nutrients, kcal: [read.kcalLow, read.kcalHigh], portion: read.portion })
}

// The whole entry, as a draft for photoRecord (lib/foodIntake.js).
//   read: what parse-meal said, or null when the photo wasn't read
//   facts: photoFacts() of the file   source: 'camera' when it was taken just now
export function guessFood({ id, read = null, facts = {}, addedAt, source = 'import', nights = [], entries = {}, stops = [], places = [] }) {
  const stored = Number.isFinite(facts.takenAt) && facts.takenAt <= addedAt ? facts.takenAt : null
  const timeFrom = stored != null ? 'photo' : source === 'camera' ? 'camera' : 'added'
  const at = stored ?? addedAt, known = timeFrom !== 'added'
  const { slot, clues } = known ? guessSlot({ at, nights, entries, read, skipId: id }) : { slot: read?.size === 'meal' || !read ? 'meal' : 'snack', clues: [] }
  const place = known ? placeAt({ at, lat: facts.lat, lng: facts.lng, stops, places }) : null
  const isFood = !!read && read.kind !== 'none'
  const food = isFood ? (learnedName(entries, read.name) || read.name) : ''
  const clear = isFood && !!food && read.kind === 'meal' && !read.shared && ['high', 'medium'].includes(read.sure)
  return {
    id, food, slot, photoAt: at, photoSource: source, eatenAt: clear && known ? at : null, timeFrom,
    place: place?.name || '', placeNear: !!place?.near, nutrition: nutritionFrom(read), box: read?.box || null, inferred: true, checked: [],
    guess: { photo: id, food: isFood ? read.name : '', slot, clues, place: place?.name || '', kind: read?.kind || '', clear },
  }
}
