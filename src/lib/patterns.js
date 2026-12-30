// src/lib/patterns.js
// ─────────────────────────────────────────────────────────────
// Something that keeps not happening. One missed lunch is a day; lunch missed
// on most of the days it was planned is a pattern, and Bloom says so, once a
// week, with the days it saw.
//
// A repeating task is looked at over its last few days (default: the last 5
// days it was planned and its time is over). It is a pattern when it wasn't
// done on at least 3 of them, including the most recent one.
//
// "Done" means ticked: by you, or by an answer. The timeline also ticks some
// tasks by the clock (anything inside a time block such as Work, routine
// steps, auto-complete), and for most tasks Bloom keeps trusting that. A meal
// is different: lunch inside Work is ticked by the clock whether or not you
// ate, so for a meal only your own tick counts.
//
// Pure: tests/patterns.test.mjs.
// ─────────────────────────────────────────────────────────────

export const MEAL_RE = /\b(lunch|breakfast|brunch|dinner|supper|meals?|eat|snack)\b/i
export const PATTERN_SNOOZE_MS = 2 * 3600000
export const patternSnoozeKey = (id) => `pattern:${id}:later`
export const patternSnoozed = (answered, id, now) => {
  const later = Number(answered?.[patternSnoozeKey(id)])
  return Number.isFinite(later) && later > 0 && now < later + PATTERN_SNOOZE_MS
}
export const isMeal = (t) => MEAL_RE.test(String(t?.title || ''))

// The Monday of the week `ms` falls in, as YYYY-MM-DD: a pattern is asked
// about at most once a week.
export function weekKey(ms) {
  const d = new Date(ms); d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

//   days:  { 'YYYY-MM-DD': [{ key, id, kind, date, title, startMs, endMs, done, hasRecord, assumed, block }] }
//          (App's scheduledOn for each day)
//   conditionsOn(date) → names of conditions logged that day (optional)
//   since:    when Bloom started watching; nothing before it is looked at
//   answered: mind.answered — `pattern:<id>:off` stops a task for good,
//             `pattern:<id>:<week>` for that week
// → [{ id, title, meal, key, keys, misses: [task], of, clockTicked, conditions: [{ name, dates }] }]
//   most misses first.
export function repeatPatterns(days, { now = Date.now(), since = 0, lastN = 5, minMissed = 3, conditionsOn = () => [], answered = {} } = {}) {
  const byId = new Map()
  for (const date of Object.keys(days || {}).sort()) {
    for (const t of days[date] || []) {
      if (!t || t.kind !== 'recurring' || t.block || !Number.isFinite(t.startMs)) continue
      const end = Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * 60000
      if (end > now || t.startMs < since) continue
      if (!byId.has(t.id)) byId.set(t.id, [])
      byId.get(t.id).push(t)
    }
  }
  const week = weekKey(now)
  const out = []
  for (const [id, all] of byId) {
    const recent = all.sort((a, b) => a.startMs - b.startMs).slice(-lastN)
    if (recent.length < minMissed) continue
    const meal = isMeal(recent[recent.length - 1])
    // Steps left open aren't a miss: an empty circle never is (lib/notDone.js).
    const notDone = (t) => meal ? !t.done || t.assumed : !t.done && !t.stepsOpen
    const misses = recent.filter(notDone)
    if (misses.length < minMissed || !notDone(recent[recent.length - 1])) continue
    const key = `pattern:${id}:${week}`
    if (key in (answered || {}) || `pattern:${id}:off` in (answered || {}) || patternSnoozed(answered, id, now)) continue
    // Conditions logged on two or more of those same days.
    const seen = new Map()
    for (const m of misses) for (const name of new Set(conditionsOn(m.date) || [])) seen.set(name, [...(seen.get(name) || []), m.date])
    const conditions = [...seen].filter(([, dates]) => dates.length >= 2).map(([name, dates]) => ({ name, dates }))
    out.push({
      id, title: recent[recent.length - 1].title, meal, key, keys: [key],
      misses, of: recent.length, clockTicked: misses.filter(m => m.assumed).length, conditions,
    })
  }
  return out.sort((a, b) => b.misses.length / b.of - a.misses.length / a.of)
}
