// src/lib/meals.js
// ─────────────────────────────────────────────────────────────
// Did you eat? Bloom can only say what it was told, so it looks for anything
// that says a meal happened, in the window that meal belongs to:
//
//   a meal task ticked by you (Breakfast, Lunch). The clock's tick inside a
//     block such as Work is not a meal;
//   a finished entry that names a meal or eating ("Eating out at Caribou
//     Coffee", which the place log writes, or "Pizza from Casey's" ticked at
//     lunchtime when its title says lunch);
//   a note, check-in or journal entry that says you had it ("had lunch",
//     "ate lunch", "lunch was…").
//
// A day with none of that is "no lunch recorded", which is all Bloom can say:
// not that you skipped it. Only days you used Bloom count (a tick, a mood, a
// note), since a day with nothing logged says nothing about lunch either; and
// only weekdays, unless you planned the meal that day.
//
// mealGaps() turns that into a question: when lunch wasn't recorded on at
// least 3 of your last 5 such days, including the latest, Bloom asks, once a
// week. The same for breakfast. It doesn't depend on there being a Lunch task:
// there may not be one.
//
// Pure: tests/meals.test.mjs.
// ─────────────────────────────────────────────────────────────
import { weekKey, patternSnoozed } from './patterns.js'

// The windows, in minutes after midnight. A meal logged in its window counts
// for it; an entry named for the meal counts whatever its time.
export const SLOTS = [
  { id: 'breakfast', title: 'Breakfast', word: /\b(breakfast|brunch)\b/i, from: 5 * 60, to: 10 * 60 + 30,
    said: /\b(had|ate|eat|eating|got|grabbed|made|finished)\b[^.!?]{0,20}\b(breakfast|brunch)\b|\b(breakfast|brunch)\s+(was|is|today)\b/i },
  { id: 'lunch', title: 'Lunch', word: /\blunch\b/i, from: 10 * 60 + 30, to: 15 * 60 + 30,
    said: /\b(had|ate|eat|eating|got|grabbed|made|finished)\b[^.!?]{0,20}\blunch\b|\blunch\s+(was|is|today)\b/i },
]
// A title that names eating. A meal word used for something else at that time
// ("MCAT lunch reading", "Lunch & Q&A session") is not a meal.
const EATING = /\b(breakfast|brunch|lunch|dinner|supper|snack|meal|eating out|ate)\b/i
const NOT_EATING = /\b(reading|quiz|study|studying|walk|seminar|meeting|session|talk|lecture|class|q&a|call)\b/i
export const isMealTitle = (title) => EATING.test(String(title || '')) && !NOT_EATING.test(String(title || ''))

// Which meal on the day each thing you ate belongs to, so Breakfast shows what
// breakfast was. Vivian (2026-12-27), of a photo logged before the task was made:
// they "should like be associated somehow even tho I logged the pic first and
// breakfast after". Nothing is saved: it's worked out from the two as they are
// now, so the order never matters, and changing either one's time is enough.
//   tasks: [{ id, title, start, end }] in minutes of the day
//   foods: the food log; from: the day's midnight, to: the next one (ms)
// → Map(task id → its entries, earliest first)
const SAME_NAME = 150, ANY_NAME = 30   // how far off it may be, in minutes
const NAMES = { breakfast: /\b(breakfast|brunch)\b/i, lunch: /\b(lunch|brunch)\b/i, dinner: /\b(dinner|supper)\b/i, snack: /\bsnacks?\b/i }
export function foodOnTasks(tasks, foods, from, to) {
  const out = new Map(), meals = (tasks || []).filter(t => Number.isFinite(t?.start) && isMealTitle(t.title))
  const eaten = Object.values(foods || {}).filter(f => f && f.eatenAt >= from && f.eatenAt < to).sort((a, b) => a.eatenAt - b.eatenAt)
  for (const f of eaten) {
    const at = (f.eatenAt - from) / 60000
    let best = null
    for (const t of meals) {
      const off = at < t.start ? t.start - at : Math.max(0, at - Math.max(t.end || 0, t.start))
      const named = Object.keys(NAMES).filter(k => NAMES[k].test(t.title)), same = named.includes(f.slot)
      // Lunch isn't part of Breakfast, however close. "Meal" and "Snack" can be part of any.
      if (!same && named.length && NAMES[f.slot] && f.slot !== 'snack') continue
      if (off > (same ? SAME_NAME : ANY_NAME)) continue
      if (!best || (same && !best.same) || (same === best.same && off < best.off)) best = { t, off, same }
    }
    if (best) out.set(best.t.id, [...(out.get(best.t.id) || []), f])
  }
  return out
}

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const minsInDay = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
const weekday = (key) => { const [y, m, d] = key.split('-').map(Number); const w = new Date(y, m - 1, d).getDay(); return w >= 1 && w <= 5 }
// A weekday, or a day the meal was planned as a task.
const counts = (key, slot, items) => weekday(key) || (items || []).some(t => t?.kind === 'recurring' && slot.word.test(String(t.title || '')) && isMealTitle(t.title))
const endOfSlot = (key, slot) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime() + slot.to * 60000 }

// One day's evidence for one meal.
//   items: what was on the day (App's scheduledOn: { title, startMs, done, assumed, kind })
//   texts: [{ at: ms, text }] notes, check-ins and journal entries from that day
// → { had: bool, how: 'ticked' | 'logged' | 'wrote' | null, task: the meal task if it was on the day and not had }
export function mealOn(slot, items = [], texts = []) {
  let task = null
  for (const t of items) {
    const title = String(t?.title || '')
    if (!isMealTitle(title)) continue
    const at = Number.isFinite(t.startMs) ? minsInDay(t.startMs) : null
    const named = slot.word.test(title)
    const inWindow = at != null && at >= slot.from && at < slot.to
    if (!named && !inWindow) continue
    // Ticked by you, not by the clock.
    if (t.done && !t.assumed) return { had: true, how: t.kind === 'commitment' ? 'logged' : 'ticked', task: null }
    if (named && t.kind === 'recurring' && !task) task = t
  }
  // Words that say it was had: "had lunch", "ate breakfast", "lunch was…".
  // "No lunch", "skipped lunch", "didn't have lunch" say the opposite.
  const not = new RegExp(`\\b(no|skip|skipped|skipping|miss|missed|missing|didn'?t|did not|without|forgot)\\b[^.!?]{0,15}${slot.word.source}|${slot.word.source}[^.!?]{0,6}\\b(skipped|missed)\\b`, 'i')
  for (const x of texts) { const t = String(x?.text || ''); if (slot.said.test(t) && !not.test(t)) return { had: true, how: 'wrote', task: null } }
  // "A meal" of no named kind, or a food photo nobody has settled, at that time
  // of day: the first is a meal, the second leaves it unknown.
  let unsure = false
  for (const x of texts) {
    const at = typeof x?.at === 'number' ? x.at : Date.parse(x?.at)
    if (!Number.isFinite(at)) continue
    const m = minsInDay(at)
    if (m < slot.from || m >= slot.to) continue
    if (x.text === 'ate a meal') return { had: true, how: 'wrote', task: null }
    if (x.text === 'food photo, not confirmed') unsure = true
  }
  return { had: false, how: null, task, unsure }
}

//   days:     { 'YYYY-MM-DD': items } (App's scheduledOn for each day)
//   textsOn(date) → [{ at, text }]
//   activeOn(date) → whether you used Bloom that day
//   conditionsOn(date) → names of conditions logged that day
//   answered: mind.answered (`pattern:meal-<id>:<week>`, `pattern:meal-<id>:off`)
// → [{ id: 'meal-lunch', slot, title, meal: true, noTask, key, keys, misses: [{ date, task }], of, clockTicked, conditions }]
export function mealGaps(days, { now = Date.now(), lastN = 5, minMissed = 3, textsOn = () => [], activeOn = () => true, conditionsOn = () => [], answered = {}, slots = SLOTS } = {}) {
  const week = weekKey(now)
  const out = []
  const dates = Object.keys(days || {}).sort()
  for (const slot of slots) {
    const id = 'meal-' + slot.id
    const key = `pattern:${id}:${week}`
    if (key in (answered || {}) || `pattern:${id}:off` in (answered || {}) || patternSnoozed(answered, id, now)) continue
    const looked = []
    for (const date of dates) {
      if (endOfSlot(date, slot) > now || !activeOn(date) || !counts(date, slot, days[date])) continue
      const seenOn = mealOn(slot, days[date], textsOn(date))
      if (!seenOn.unsure) looked.push({ date, ...seenOn })
    }
    const recent = looked.slice(-lastN)
    if (recent.length < minMissed) continue
    const misses = recent.filter(d => !d.had)
    if (misses.length < minMissed || recent[recent.length - 1].had) continue
    const seen = new Map()
    for (const m of misses) for (const name of new Set(conditionsOn(m.date) || [])) seen.set(name, [...(seen.get(name) || []), m.date])
    out.push({
      id, slot: slot.id, title: slot.title, meal: true, noTask: !misses.some(m => m.task), key, keys: [key],
      misses: misses.map(m => ({ date: m.date, task: m.task || null })), of: recent.length,
      // Days the timeline ticked the meal by the clock (inside Work, say).
      clockTicked: misses.filter(m => m.task && m.task.done && m.task.assumed).length,
      conditions: [...seen].filter(([, ds]) => ds.length >= 2).map(([name, ds]) => ({ name, dates: ds })),
    })
  }
  return out.sort((a, b) => b.misses.length / b.of - a.misses.length / a.of)
}

// Per-day meal record for a stretch, for the health profile.
// → [{ slot, title, days: n days looked at, had: n, missedDates: [...], hadDates: [...] }]
export function mealRecord(days, { now = Date.now(), textsOn = () => [], activeOn = () => true, slots = SLOTS } = {}) {
  const dates = Object.keys(days || {}).sort()
  return slots.map(slot => {
    const looked = dates.filter(d => endOfSlot(d, slot) <= now && activeOn(d) && counts(d, slot, days[d])).map(d => ({ date: d, ...mealOn(slot, days[d], textsOn(d)) })).filter(x => !x.unsure)
    return { slot: slot.id, title: slot.title, days: looked.length, had: looked.filter(x => x.had).length, missedDates: looked.filter(x => !x.had).map(x => x.date), hadDates: looked.filter(x => x.had).map(x => x.date) }
  }).filter(r => r.days)
}

export { keyOf as mealDayKey }
