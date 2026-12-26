// src/lib/care.js
// ─────────────────────────────────────────────────────────────
// Looking after you, from what you log. The rest of Bloom mostly asks
// questions so it can learn; this part uses what it already has:
//
//   "Have you eaten?"  when you logged hungry and no meal is recorded since,
//       or when the afternoon or evening comes with no meal recorded that day;
//   "An easier day?"   in the morning after a rough stretch (low moods, or
//       tiring conditions such as Sleepy or Under the weather, on two of the
//       last three days, or one of them and a short night). It offers to set
//       some of today's plans aside, to the inbox; nothing moves without a tap;
//   "A break?"         when a long sitting with Claude or ChatGPT is under way
//       and your own moods have run lower after long ones (lib/moodLinks.js);
//   "This week"        what was recorded over the last seven days, one row a
//       day: moods, the night before, meals, conditions, plans done.
//
// Everything said is what was recorded. Bloom doesn't say why, doesn't say
// how you should feel, and says "recorded" where it only knows what it was
// told: a meal you didn't log is "no meal recorded", not "you skipped it".
//
// It asks at most CARE_A_DAY times a day, only between 8 AM and 10 PM, never
// after you've said goodnight to Bloom that night, and never within an hour of
// the last one. Keys live in mind.answered (`care:<date>:<kind>`), so an
// answer holds on every device; `care:<date>:off` stops it for the day.
//
// Pure: tests/care.test.mjs.
// ─────────────────────────────────────────────────────────────
import { SLOTS, mealOn } from './meals.js'

export const CARE_A_DAY = 2
export const CARE_FROM_HOUR = 8
export const CARE_TO_HOUR = 22
const HOUR = 3600000
const MIN = 60000

// Dinner, in the same shape as the breakfast and lunch windows in meals.js.
export const DINNER = {
  id: 'dinner', title: 'Dinner', word: /\b(dinner|supper)\b/i, from: 16 * 60 + 30, to: 22 * 60,
  said: /\b(had|ate|eat|eating|got|grabbed|made|finished|cooked)\b[^.!?]{0,20}\b(dinner|supper)\b|\b(dinner|supper)\s+(was|is|tonight)\b/i,
}
export const MEALS = [...SLOTS, DINNER]

// Conditions that make a day harder on a body. Matched by id for the built-in
// ones and by name for ones you made.
const TIRING_IDS = new Set(['fx-fatigue', 'fx-sick', 'fx-pain', 'fx-migraine', 'fx-nausea'])
const TIRING_NAME = /\b(sleepy|tired|fatigue|fatigued|exhausted|sick|under ?(the )?weather|pain|migraine|headache|nause)/i
export const isTiring = (fx) => !!fx && (TIRING_IDS.has(fx.id) || TIRING_NAME.test(String(fx.name || '')))
export const isHunger = (fx) => !!fx && /\b(hungry|hunger|starving|starved)\b/i.test(String(fx.name || ''))

// Plans that stay put on an easier day: ones with other people or a place,
// a meal, sleep, or a block. The rest can be set aside. A medication (dose) and
// a plan with Fixed time, a person or any place on it (stays) are known from
// the task itself, whatever it is called.
const FIXED_WORDS = /\b(meeting|meet|class|lecture|seminar|lab|coffee|call|appointment|appt|doctor|dentist|therapy|exam|test|shift|interview|happy hour|dinner with|lunch with|chat|talk|flight|train|bus|pick ?up|drop ?off)\b/i
const KEEP_WORDS = /\b(breakfast|brunch|lunch|dinner|supper|snack|meal|eat|sleep|bed|wind ?down|meds?|pills?|water|shower)\b/i
export const isFixed = (t) => !!(t && (t.block || t.place || t.stays || FIXED_WORDS.test(String(t.title || ''))))
export const isKeep = (t) => !!(t && (t.dose || KEEP_WORDS.test(String(t.title || ''))))

const pad = (n) => String(n).padStart(2, '0')
export const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const shiftKey = (key, n) => { const [y, m, d] = key.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n, 12).getTime()) }
const startOfKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
const weekdayName = (key) => new Date(startOfKey(key) + 12 * HOUR).toLocaleDateString('en-US', { weekday: 'long' })
export const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export const hmText = (mins) => (mins < 60 ? `${mins} min` : mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)}h`)
const listWords = (xs) => (xs.length <= 1 ? xs.join('') : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const moodOf = (c) => Number(c?.moodFine ?? c?.mood)

// ── One day, as recorded ───────────────────────────────────────
//   items: scheduledOn(date)  texts: [{ at, text }]  checkins, episodes, effects as stored
// → { date, moods: [n], low: bool, conditions: [name], tiring: [name], meals: { breakfast, lunch, dinner }, done, planned }
export function dayFacts({ date, items = [], texts = [], checkins = [], episodes = [], effects = [], now = Date.now() }) {
  const moods = (checkins || []).filter(c => c && c.date === date).map(moodOf).filter(Number.isFinite)
  const avg = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null
  // Low: the day's moods ran low on average, or one of them was Rough.
  const low = moods.length > 0 && (avg <= 2.5 || Math.min(...moods) <= 1.5)
  const a = startOfKey(date), b = a + 24 * HOUR
  const on = new Set()
  for (const e of episodes || []) {
    const s = Date.parse(e?.start), en = e?.end ? Date.parse(e.end) : now
    if (Number.isFinite(s) && s < b && en >= a) on.add(e.effectId)
  }
  const fx = (effects || []).filter(f => on.has(f.id))
  const meals = {}, unsureMeals = {}
  for (const slot of MEALS) { const m = mealOn(slot, items, texts); meals[slot.id] = m.had; if (m.unsure) unsureMeals[slot.id] = true }
  const plans = (items || []).filter(t => t && !t.block && Number.isFinite(t.startMs) && (t.endMs ?? t.startMs) <= now)
  return {
    date, moods, avg, low,
    conditions: fx.map(f => f.name), tiring: fx.filter(isTiring).map(f => f.name),
    meals, unsureMeals, done: plans.filter(t => t.done && !t.assumed).length, planned: plans.length,
  }
}

// ── A rough stretch? ───────────────────────────────────────────
//   facts: dayFacts for the day before yesterday, yesterday and today (any order)
//   lastNight: { sleepMins } from lib/sleep.js, or null
// → { days: [date], lines: [string] } | null
export function roughStretch({ facts = [], today, lastNight = null }) {
  const window = [shiftKey(today, -2), shiftKey(today, -1), today]
  const hard = facts.filter(f => window.includes(f.date) && (f.low || f.tiring.length)).sort((x, y) => (x.date < y.date ? -1 : 1))
  const short = !!lastNight && (lastNight.noSleep || (Number.isFinite(lastNight.sleepMins) && lastNight.sleepMins < 6 * 60))
  if (hard.length < 2 && !(hard.length >= 1 && short)) return null
  const lines = hard.map(f => {
    const what = [f.low ? 'a low mood' : '', ...f.tiring].filter(Boolean)
    return `${f.date === today ? 'Today so far' : weekdayName(f.date)}: ${listWords(what)} logged.`
  })
  if (short) lines.push(lastNight.noSleep ? 'Last night: Bloom saw no stretch of sleep.' : `Last night: about ${hmText(Math.round(lastNight.sleepMins))} between your last phone use and your first this morning.`)
  return { days: hard.map(f => f.date), lines }
}

// What an easier day could set aside: today's plans still ahead that aren't
// fixed (other people, a place, a block) and aren't meals, sleep or meds.
//   items: scheduledOn(today)
// → { keep: [item], aside: [item] }
export function easierDay(items = [], now = Date.now()) {
  const ahead = (items || []).filter(t => t && !t.done && Number.isFinite(t.startMs) && t.startMs > now).sort((a, b) => a.startMs - b.startMs)
  return { keep: ahead.filter(t => isFixed(t) || isKeep(t)), aside: ahead.filter(t => !isFixed(t) && !isKeep(t)) }
}

// ── The next care ask, if any ──────────────────────────────────
//   today: 'YYYY-MM-DD'   hour: local hour
//   answered: mind.answered   saidGoodnight: goodnight said for the night that is under way
//   todayFacts: dayFacts(today)   hungry: { at: ms } the latest hungry logged today, or null
//   mealSince(ms): whether a meal is recorded after that moment
//   rough: roughStretch() or null   aside: easierDay().aside
//   active: whether you used Bloom today   breakAsk: lib/moodLinks.js breakAsk() or null
// → { kind: 'eat' | 'easy' | 'break', key, keys, slot?, title, reason, ... } | null
export function careFor({
  today, now = Date.now(), hour = new Date(now).getHours(), answered = {}, on = true, saidGoodnight = false,
  todayFacts = null, hungry = null, mealSince = () => false, rough = null, aside = [], active = true, breakAsk = null,
} = {}) {
  if (!on || !today || saidGoodnight) return null
  if (hour < CARE_FROM_HOUR || hour >= CARE_TO_HOUR) return null
  const mine = Object.entries(answered || {}).filter(([k]) => k.startsWith(`care:${today}:`))
  if (mine.some(([k]) => k === `care:${today}:off`)) return null
  if (mine.length >= CARE_A_DAY) return null
  const last = Math.max(0, ...mine.map(([, at]) => Number(at) || 0))
  if (last && now - last < HOUR) return null
  const open = (k) => !(k in (answered || {}))
  const eatOff = `care:${today}:eat-off` in (answered || {})
  const mk = (kind, id, extra) => ({ kind, key: `care:${today}:${id}`, keys: [`care:${today}:${id}`], ...extra })

  // Hungry, logged within the last three hours, and no meal recorded since.
  if (!eatOff && hungry && now - hungry.at < 3 * HOUR && now >= hungry.at && !mealSince(hungry.at)) {
    const id = `hungry-${Math.floor(hungry.at / MIN)}`
    if (open(`care:${today}:${id}`)) return mk('eat', id, { slot: slotAt(now), reason: `You logged hungry at ${clock(hungry.at)}, and no meal is recorded since.` })
  }
  // The morning after a rough stretch: an easier day, if there is something to set aside.
  if (rough && hour < 12 && aside.length >= 2 && open(`care:${today}:easy`)) {
    return mk('easy', 'easy', { lines: rough.lines })
  }
  // A long sitting with Claude or ChatGPT under way, when a found link says
  // moods run lower after long sittings (lib/moodLinks.js breakAsk).
  if (breakAsk && !(`care:${today}:break-off` in (answered || {})) && open(`care:${today}:${breakAsk.id}`)) {
    return mk('break', breakAsk.id, { lines: breakAsk.lines })
  }
  if (!eatOff && active && todayFacts) {
    // A food photo still to be settled stands in the way of asking.
    const m = { ...(todayFacts.meals || {}), ...(todayFacts.unsureMeals || {}) }
    const mins = hour * 60 + new Date(now).getMinutes()
    if (mins >= 13 * 60 + 30 && mins < 16 * 60 && !m.breakfast && !m.lunch && open(`care:${today}:lunch`)) {
      return mk('eat', 'lunch', { slot: 'lunch', reason: 'No breakfast or lunch is recorded today.' })
    }
    if (mins >= 19 * 60 + 30 && mins < 21 * 60 + 30 && !m.dinner && open(`care:${today}:dinner`)) {
      return mk('eat', 'dinner', { slot: 'dinner', reason: !m.breakfast && !m.lunch ? 'No meals are recorded today.' : 'No dinner is recorded today.' })
    }
  }
  return null
}

// The meal a moment belongs to, for the "I ate" entry's name.
export function slotAt(ms) {
  const mins = new Date(ms).getHours() * 60 + new Date(ms).getMinutes()
  const hit = MEALS.find(s => mins >= s.from && mins < s.to)
  return hit ? hit.id : 'snack'
}
export const MEAL_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }

// ── Your answer to "Have you eaten?" ─────────────────────────
// The answer is a note Bloom keeps, not a task: nothing appears on the day.
// Typing "no" or "not yet" in the box is a no, whichever button you press.
export const saysNotYet = (what) => /^\s*(no+|nope|nah|not yet|not really|nothing|none|haven'?t|have not|didn'?t|did not|no food)\b/i.test(String(what || ''))
// Kept for two weeks, newest last.
export function addMeal(meals, rec, now = Date.now()) {
  const keep = (Array.isArray(meals) ? meals : []).filter(m => m && Number.isFinite(m.at) && m.at > now - 14 * 86400000)
  return [...keep, { at: rec.at, slot: rec.slot || 'snack', ...(rec.what ? { what: String(rec.what).slice(0, 60) } : {}) }]
}
// The day's answers as words the meal checks read ("ate dinner"), so an
// answered meal still counts as eaten.
export function mealTexts(meals, day) {
  return (Array.isArray(meals) ? meals : []).filter(m => m && Number.isFinite(m.at) && keyOf(m.at) === day)
    .map(m => ({ at: m.at, text: m.slot === 'snack' ? 'ate a snack' : `ate ${m.slot}` }))
}

// ── Reminders that reach you with Bloom closed ─────────────────
// The same two meal asks, queued for later today, for notifications. Bloom
// can only say what is recorded when the reminder is queued, so the words say
// "recorded". Logging a meal (or answering) takes the reminder back out the
// next time Bloom is open.
// → [{ id, at, name, body, url }]
export function carePushes({ today, now = Date.now(), answered = {}, on = true, todayFacts = null, active = true, base = '/' } = {}) {
  if (!on || !today || !todayFacts || !active) return []
  const a = answered || {}
  if (`care:${today}:off` in a || `care:${today}:eat-off` in a) return []
  if (Object.keys(a).filter(k => k.startsWith(`care:${today}:`)).length >= CARE_A_DAY) return []
  const day0 = startOfKey(today), m = { ...(todayFacts.meals || {}), ...(todayFacts.unsureMeals || {}) }
  const out = []
  const lunchAt = day0 + (13 * 60 + 30) * MIN, dinnerAt = day0 + (19 * 60 + 45) * MIN
  if (lunchAt > now && !m.breakfast && !m.lunch && !(`care:${today}:lunch` in a)) {
    out.push({ id: `care:${today}:lunch`, at: lunchAt, name: 'Bloom', body: 'No breakfast or lunch recorded yet today. Have you eaten?', url: `${base}?care=1` })
  }
  if (dinnerAt > now && !m.dinner && !(`care:${today}:dinner` in a)) {
    out.push({ id: `care:${today}:dinner`, at: dinnerAt, name: 'Bloom', body: 'No dinner recorded yet today. Have you eaten?', url: `${base}?care=1` })
  }
  return out
}

// ── This week ──────────────────────────────────────────────────
//   facts: dayFacts for each of the last 7 days, oldest first
//   nights: lib/sleep.js nights ({ date: evening it began, bedMs, wakeMs, sleepMins, noSleep })
// → { rows: [{ date, day, moods, low, night, meals, conditions, done, planned }], totals }
export function weekView({ facts = [], nights = [] }) {
  const nightBy = new Map((nights || []).map(n => [n.date, n]))
  const rows = facts.map(f => {
    const n = nightBy.get(shiftKey(f.date, -1)) || null
    return {
      date: f.date, day: new Date(startOfKey(f.date) + 12 * HOUR).toLocaleDateString('en-US', { weekday: 'short' }),
      moods: f.moods, avg: f.avg, low: f.low,
      night: n ? { bedMs: n.bedMs ?? null, wakeMs: n.wakeMs ?? null, sleepMins: Number.isFinite(n.sleepMins) ? n.sleepMins : null, noSleep: !!n.noSleep } : null,
      meals: f.meals, conditions: f.conditions, done: f.done, planned: f.planned,
    }
  })
  const withMood = rows.filter(r => r.moods.length)
  const slept = rows.map(r => r.night?.sleepMins).filter(Number.isFinite)
  return {
    rows,
    totals: {
      checkins: rows.reduce((n, r) => n + r.moods.length, 0),
      lowDays: rows.filter(r => r.low).length,
      moodDays: withMood.length,
      nights: slept.length,
      avgSleep: slept.length ? Math.round(slept.reduce((a, b) => a + b, 0) / slept.length) : null,
      mealDays: rows.filter(r => Object.values(r.meals || {}).some(Boolean)).length,
    },
  }
}
