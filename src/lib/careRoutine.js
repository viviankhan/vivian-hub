// src/lib/careRoutine.js
// ─────────────────────────────────────────────────────────────
// The night routine: teeth, face, meds, a shower, dinner, clothes set out for
// tomorrow, a workout. Vivian (2026-12-09): "I need check ins to see if I
// brushed my teeth, washed my face, took meds, showered, or ate dinner", "did
// I set out the clothes for tomorrow? Did I work out?", and "it learns when to
// ask and what's the most effective time to ask."
//
//   CARE_ITEMS     — what is asked about, and a first guess at when
//   careAskMin     — when to ask about one item, learned from past nights
//   nextCareAsk    — the one question due now, or null
//   careNight      — what a night's record says: done, not done, not answered
//   careMemory     — a past night said back: how you took care of yourself, or
//                    what you skipped and how you checked in that night
//
// A night is the evening's date: answers given after midnight and before 5 AM
// belong to the evening before (eveningOf).
//
// Stored in the mind blob (lib/mind.js):
//   care     — { 'YYYY-MM-DD': { [id]: { done: bool, at: ms } } }
//   careAsks — { 'YYYY-MM-DD': { [id]: [{ at: ms, said: 'yes' | 'later' | 'no' }] } }
//
// Pure: tests/careRoutine.test.mjs.
// ─────────────────────────────────────────────────────────────

import { atHour, shiftDay, dayKeyOf } from './sleep.js'

const MIN = 60000
// `from` is the first guess, in minutes after noon (480 = 8 PM), used until
// there are three nights to learn from. `match` is a task or subtask title that
// IS this thing ("Shower", "Brush teeth"), so a yes ticks it there; a title
// that only mentions it ("Pick up meds") is left alone. Meds never tick
// anything: doses are confirmed by the dose check (lib/medCheck.js).
export const CARE_ITEMS = [
  { id: 'dinner',  label: 'Ate dinner',       did: 'ate dinner',                  base: 'eat dinner',                  ask: 'Have you eaten dinner yet?',             from: 360 , match: /^\s*(eat )?dinner\s*$/i },
  { id: 'workout', label: 'Worked out',       did: 'worked out',                  base: 'work out',                    ask: 'Did you work out today?',                from: 420 , match: /^\s*(work ?out|gym|exercise)\s*$/i },
  { id: 'shower',  label: 'Showered',         did: 'showered',                    base: 'shower',                      ask: 'Have you showered yet?',                 from: 480 , match: /^\s*(take a )?shower\s*$/i },
  { id: 'meds',    label: 'Took meds',        did: 'took your meds',              base: 'take your meds',              ask: 'Have you taken your meds tonight?',      from: 540 , match: null },
  { id: 'clothes', label: 'Clothes set out',  did: 'set out clothes for the day', base: 'set out clothes for the day', ask: 'Have you set out clothes for tomorrow?', from: 540 , match: /^\s*(set|lay) out (my )?clothes( for tomorrow)?\s*$/i },
  { id: 'face',    label: 'Washed face',      did: 'washed your face',            base: 'wash your face',              ask: 'Have you washed your face yet?',         from: 570 , match: /^\s*(wash (my )?face|skin ?care)\s*$/i },
  { id: 'teeth',   label: 'Brushed teeth',    did: 'brushed your teeth',          base: 'brush your teeth',            ask: 'Have you brushed your teeth yet?',       from: 570 , match: /^\s*(brush (my )?teeth|floss)\s*$/i },
]
export const CARE_IDS = CARE_ITEMS.map(i => i.id)
const byId = Object.fromEntries(CARE_ITEMS.map(i => [i.id, i]))
export const careItem = (id) => byId[id] || null

// After "Not yet", ask again this much later; at most this many times a night.
export const CARE_AGAIN_MIN = 45
export const CARE_ASKS_A_NIGHT = 3
// Never a barrage (Vivian, 2026-12-09: "It should NEVER feel intrusive or like
// a barrage of questions"): one question at a time, at least this long after
// the last one, and no more than this many a night in all.
export const CARE_GAP_MIN = 40
export const CARE_QUESTIONS_A_NIGHT = 4
// The night ends here (minutes after noon: 5 AM).
const NIGHT_END = 17 * 60
// How far back to learn from.
const LEARN_NIGHTS = 21

// The evening a moment belongs to: before 5 AM it is still the night before.
export const eveningOf = (ms) => (new Date(ms).getHours() < 5 ? shiftDay(dayKeyOf(ms), -1) : dayKeyOf(ms))
// Minutes after noon of the evening `date` (1 AM is 780).
const sinceNoon = (date, ms) => Math.round((ms - atHour(date, 12)) / MIN)
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2) }

// When to ask about `id` on the evening `date`, in minutes after noon.
//  1. Learned: a quarter of an hour before the time you usually say yes, from
//     the nights you said yes (at least three).
//  2. Then moved by how asking has gone: when you said "not yet" more often
//     than yes at the first ask, it was too early, so it moves later; when you
//     said yes straight away every time, it stays.
//  3. Else the first guess.
export function careAskMin({ id, date, care = {}, asks = {} } = {}) {
  const item = byId[id]
  if (!item) return null
  const done = [], first = []
  for (let i = 1; i <= LEARN_NIGHTS; i++) {
    const d = shiftDay(date, -i)
    const rec = care?.[d]?.[id]
    if (rec && rec.done && Number.isFinite(rec.at)) done.push(sinceNoon(d, rec.at))
    const a = asks?.[d]?.[id]
    if (Array.isArray(a) && a[0] && a[0].said) first.push(a[0].said)
  }
  let at = done.length >= 3 ? median(done) - 15 : item.from
  const laters = first.filter(s => s === 'later').length, yeses = first.filter(s => s === 'yes').length
  if (laters > yeses) at += Math.min(60, 15 * (laters - yeses))
  return Math.max(0, Math.min(NIGHT_END - 30, at))
}

// The one question due now on the evening `date`, or null.
//   items   — ids switched on
//   snoozed — { id: ms } "not yet" until then (this session)
// → { id, ask, label, atMs }
export function nextCareAsk({ date, now = Date.now(), items = CARE_IDS, care = {}, asks = {}, snoozed = {} } = {}) {
  if (!date) return null
  const mins = sinceNoon(date, now)
  if (mins >= NIGHT_END) return null
  const tonight = Object.values(asks?.[date] || {}).flat().filter(a => a && Number.isFinite(a.at))
  if (tonight.length >= CARE_QUESTIONS_A_NIGHT) return null
  if (tonight.some(a => now - a.at < CARE_GAP_MIN * MIN)) return null
  const due = []
  for (const id of items) {
    const item = byId[id]
    if (!item) continue
    if (care?.[date]?.[id]) continue                          // answered tonight
    const asked = asks?.[date]?.[id] || []
    if (asked.length >= CARE_ASKS_A_NIGHT) continue
    const last = asked[asked.length - 1]
    if (last && last.said === 'later' && now < last.at + CARE_AGAIN_MIN * MIN) continue
    if (snoozed?.[id] && now < snoozed[id]) continue
    const at = careAskMin({ id, date, care, asks })
    if (mins < at) continue
    due.push({ id, ask: item.ask, label: item.label, atMs: atHour(date, 12) + at * MIN })
  }
  return due.sort((a, b) => a.atMs - b.atMs)[0] || null
}

// The one next question, for a reminder with Bloom closed: the earliest moment
// any item may be asked under the same rules as in the app (its time, the 40
// minute gap, "not yet" waits, the nightly limits) → { id, at } or null.
export function nextCareReminder({ date, now = Date.now(), items = CARE_IDS, care = {}, asks = {} } = {}) {
  if (!date) return null
  const tonight = Object.values(asks?.[date] || {}).flat().filter(a => a && Number.isFinite(a.at))
  if (tonight.length >= CARE_QUESTIONS_A_NIGHT) return null
  const gapUntil = tonight.length ? Math.max(...tonight.map(a => a.at)) + CARE_GAP_MIN * MIN : 0
  let best = null
  for (const id of items) {
    if (!byId[id] || care?.[date]?.[id]) continue
    const asked = asks?.[date]?.[id] || []
    if (asked.length >= CARE_ASKS_A_NIGHT) continue
    const last = asked[asked.length - 1]
    const at = Math.max(atHour(date, 12) + careAskMin({ id, date, care, asks }) * MIN, gapUntil, last && last.said === 'later' ? last.at + CARE_AGAIN_MIN * MIN : 0, now + MIN)
    if (at >= atHour(date, 12) + NIGHT_END * MIN) continue
    if (!best || at < best.at) best = { id, at }
  }
  return best
}

// A night's record, in item order: { done: [labels], did: ['brushed your teeth'], not: [labels], open: [labels] }.
export function careNight({ date, items = CARE_IDS, care = {} } = {}) {
  const out = { done: [], did: [], not: [], open: [] }
  for (const id of items) {
    const item = byId[id], rec = care?.[date]?.[id]
    if (!item) continue
    if (!rec) out.open.push(item.label)
    else if (rec.done) { out.done.push(item.label); out.did.push(item.did) }
    else out.not.push(item.label)
  }
  return out
}

const list = (xs, and = 'and') => (xs.length <= 2 ? xs.join(` ${and} `) : `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}`)
const dayName = (date) => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })

// A past night said back, for the question about `id` (or for the whole
// routine when `id` is null). Only what was recorded:
//   - a night in the last two weeks you skipped it and checked in low (2 or
//     less): "Monday you didn’t shower, and you checked in at 2 of 5 that night."
//   - else last night, when you did it: "Last night you showered."
//   - else nothing ('').
//   checkins — [{ ts, mood, moodFine }]; only those that night count, 5 PM to
//   5 AM the next morning, so a low morning isn't said back as "that night".
export function careMemory({ id = null, date, care = {}, checkins = [], items = CARE_IDS } = {}) {
  const lowOn = (d) => {
    const [y, m, dd] = d.split('-').map(Number)
    const from = new Date(y, m - 1, dd, 17).getTime(), to = new Date(y, m - 1, dd + 1, 5).getTime()
    const ms = (checkins || []).filter(c => { const t = c && Date.parse(c.ts); return Number.isFinite(t) && t >= from && t < to }).map(c => c.moodFine ?? c.mood).filter(v => v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 1).map(Number)
    return ms.length ? Math.min(...ms) : null
  }
  const ids = id ? [id] : items
  for (let i = 1; i <= 14; i++) {
    const d = shiftDay(date, -i)
    const skipped = ids.filter(k => care?.[d]?.[k] && !care[d][k].done).map(k => byId[k]?.base).filter(Boolean)
    const low = lowOn(d)
    if (skipped.length && low != null && low <= 2) {
      const when = i === 1 ? 'Last night' : i < 7 ? dayName(d) : `On ${new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      return `${when} you didn’t ${list(skipped, 'or')}, and you checked in at ${Math.round(low)} of 5 that night.`
    }
  }
  const last = shiftDay(date, -1)
  const did = ids.filter(k => care?.[last]?.[k]?.done).map(k => byId[k]?.did).filter(Boolean)
  if (did.length) return `Last night you ${list(did)}.`
  return ''
}
