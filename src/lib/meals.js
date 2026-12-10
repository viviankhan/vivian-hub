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
import { weekKey } from './patterns.js'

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
  return { had: false, how: null, task }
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
    if (key in (answered || {}) || `pattern:${id}:off` in (answered || {})) continue
    const looked = []
    for (const date of dates) {
      if (endOfSlot(date, slot) > now || !activeOn(date) || !counts(date, slot, days[date])) continue
      looked.push({ date, ...mealOn(slot, days[date], textsOn(date)) })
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
// → [{ slot, title, days: n days looked at, had: n, missedDates: [...] }]
export function mealRecord(days, { now = Date.now(), textsOn = () => [], activeOn = () => true, slots = SLOTS } = {}) {
  const dates = Object.keys(days || {}).sort()
  return slots.map(slot => {
    const looked = dates.filter(d => endOfSlot(d, slot) <= now && activeOn(d) && counts(d, slot, days[d])).map(d => ({ date: d, ...mealOn(slot, days[d], textsOn(d)) }))
    return { slot: slot.id, title: slot.title, days: looked.length, had: looked.filter(x => x.had).length, missedDates: looked.filter(x => !x.had).map(x => x.date) }
  }).filter(r => r.days)
}

// What you already logged on the days a meal went unrecorded, so Bloom can show
// it back instead of asking how you are all over again.
//   dates: the days ('YYYY-MM-DD')
//   checkins: wellness check-ins ({ date, ts, mood, emotions, note, via })
//   moodLabel(v) → 'Low' …   emotionName(id) → 'Sadness' …
// → [{ date, moods: ['Low', 'Okay'], emotions: ['Sadness'], notes: ['…'] }]
// Notes are kept only when they mention eating or food. A check-in saved from
// one of these meal questions is not a mood from that day, so it is left out.
const FOOD = /\b(breakfast|brunch|lunch|dinner|supper|snack|meal|meals|eat|eats|ate|eating|food|hungry|hunger|appetite|starving)\b/i
export function loggedOnDays(dates, { checkins = [], moodLabel = (v) => String(v), emotionName = (id) => id } = {}) {
  return (dates || []).map(date => {
    const day = (checkins || []).filter(c => c && c.date === date && c.via !== 'pattern')
      .sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')))
    const moods = day.filter(c => c.mood != null).map(c => moodLabel(c.mood))
    const emotions = [...new Set(day.flatMap(c => c.emotions || []).map(emotionName).filter(Boolean))]
    const notes = day.map(c => String(c.note || '').trim()).filter(t => t && FOOD.test(t))
    return { date, moods, emotions, notes }
  })
}

// Mood on days with a meal recorded against days without, from your own
// check-ins. Only days Bloom looks at for that meal count (the same as
// mealRecord), and only days with a mood logged. Needs `minDays` of each.
//   moodsOn(date) → [1..5] the moods logged that day
// → { id, slot, title, without: { mean, days }, with: { mean, days }, from, to, delta } or null
export function mealMoodLink(days, { slot = SLOTS[1], now = Date.now(), textsOn = () => [], activeOn = () => true, moodsOn = () => [], minDays = 3 } = {}) {
  const dates = Object.keys(days || {}).sort()
  const looked = dates.filter(d => endOfSlot(d, slot) <= now && activeOn(d) && counts(d, slot, days[d]))
  const had = [], missed = []
  for (const d of looked) {
    const moods = (moodsOn(d) || []).filter(Number.isFinite)
    if (!moods.length) continue
    const m = moods.reduce((a, b) => a + b, 0) / moods.length
    ;(mealOn(slot, days[d], textsOn(d)).had ? had : missed).push({ date: d, m })
  }
  if (had.length < minDays || missed.length < minDays) return null
  const avg = (xs) => Math.round((xs.reduce((a, x) => a + x.m, 0) / xs.length) * 10) / 10
  const all = [...had, ...missed].map(x => x.date).sort()
  const without = { mean: avg(missed), days: missed.length }, withMeal = { mean: avg(had), days: had.length }
  return {
    id: `meal-${slot.id}:mood`, slot: slot.id, title: slot.title,
    without, with: withMeal, from: all[0], to: all[all.length - 1],
    delta: Math.round((without.mean - withMeal.mean) * 10) / 10,
  }
}

// The link in words: what was recorded, and nothing about why.
export function mealMoodText(link) {
  if (!link) return ''
  const meal = link.title.toLowerCase()
  const days = (n) => `${n} day${n === 1 ? '' : 's'}`
  return `On days with no ${meal} recorded, your mood averaged ${link.without.mean} (${days(link.without.days)}). On days with ${meal} recorded, ${link.with.mean} (${days(link.with.days)}).`
}

// The first free stretch in a window of a day: at least `minMins` long with
// no timed task in it. A time block (Work, say) is not busy: a meal can
// happen inside one. Before `now` doesn't count, so while you're in a free
// stretch it starts now.
//   items: the day (App's scheduledOn: { startMs, endMs, block })
//   from, to: minutes after midnight (11 AM to 1 PM is 660 to 780)
// → { startMs, endMs, mins } or null
export function freeGap(items, { date, from = 660, to = 780, minMins = 20, now = -Infinity } = {}) {
  const [y, m, d] = String(date || '').split('-').map(Number)
  if (!y) return null
  const day = new Date(y, m - 1, d).getTime()
  const winA = day + from * 60000, winB = day + to * 60000
  const busy = (items || [])
    .filter(t => t && !t.block && Number.isFinite(t.startMs))
    .map(t => [t.startMs, Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * 60000])
    .filter(([a, b]) => b > winA && a < winB)
    .sort((p, q) => p[0] - q[0])
  let at = Math.max(winA, Number.isFinite(now) ? Math.floor(now / 60000) * 60000 : winA)
  for (const [a, b] of [...busy, [winB, winB]]) {
    if (a - at >= minMins * 60000) return { startMs: at, endMs: Math.min(a, winB), mins: Math.round((Math.min(a, winB) - at) / 60000) }
    at = Math.max(at, b)
    if (at >= winB) break
  }
  return null
}

export { keyOf as mealDayKey }
