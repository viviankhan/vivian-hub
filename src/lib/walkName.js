// src/lib/walkName.js
// ─────────────────────────────────────────────────────────────
// A walk your phone logged takes the name you give your own walks. When your
// days plan "Walk Prince" (or "Quick walk with Prince"), a walk logged from
// your check-ins is "Walk Prince", not a plain "Walk".
//
//   titles: the titles planned on the day (and the day before), newest last
// → 'Walk Prince', or null when no walk with someone is planned
//
// Pure: tests/walkName.test.mjs.
// ─────────────────────────────────────────────────────────────

// Words that follow "walk" without being who you walk with.
const NOT_A_NAME = new Set(['to', 'back', 'home', 'the', 'and', 'with', 'in', 'out', 'over', 'up', 'down', 'around', 'mcat', 'quiz', 'night', 'morning', 'evening', 'break', 'time'])

const pattern = /\b[Ww]alk(?:ing|s|ed)?\s+(?:[Ww]ith\s+)?([A-Z][a-z]+)\b/g

export function walkName(titles = []) {
  const count = new Map()
  for (const raw of titles || []) {
    const title = String(raw || '')
    for (const m of title.matchAll(pattern)) {
      const name = m[1]
      if (NOT_A_NAME.has(name.toLowerCase())) continue
      count.set(name, (count.get(name) || 0) + 1)
    }
  }
  let best = null
  for (const [name, n] of count) if (!best || n > best.n) best = { name, n }
  return best ? `Walk ${best.name}` : null
}

// The logged walk's title: "Walk" becomes your name for it; other rides stay.
export const loggedTitle = (title, titles) => (title === 'Walk' ? walkName(titles) || title : title)

// A walk your phone logged while a walk you planned was on is that walk, not a
// second one. Walk/Jog at 7:47 for 30 minutes, ticked; a walk seen from 7:54 to
// 8:04: Bloom used to add "Walk · 10 min" under it, from your check-ins. Vivian
// (2026-12-28), of that row: "there's no way for me to make those first 2 tasks
// in the app". So when at least half of a logged walk falls inside something
// planned whose name says walking, running or hiking, no task is added for it.
//   activity: { title, start (ms), mins } from activityLogs (placeKinds.js)
//   planned:  the day's items, { title, startMs, endMs, block }
// → the planned item it was, or null
const ON_FOOT = /\b(walk\w*|jog\w*|run|runs|running|hik(e|es|ing)|stroll\w*)\b/i
export function plannedWalk(activity, planned = []) {
  if (!activity || activity.title !== 'Walk' || !Number.isFinite(activity.start)) return null
  const s = activity.start, e = s + Math.max(0, Number(activity.mins) || 0) * 60000
  if (!(e > s)) return null
  return (planned || []).find(t => {
    if (!t || t.block || !ON_FOOT.test(String(t.title || '')) || !Number.isFinite(t.startMs) || !Number.isFinite(t.endMs)) return false
    const inside = Math.min(e, t.endMs) - Math.max(s, t.startMs)
    return inside * 2 >= e - s
  }) || null
}

// The same for a drive you logged yourself: "Drive Home" from 4:43 PM, and the
// phone's check-ins showing a car from 4:45. Bloom put a "Car ride" over it
// (Dec 30). It is that drive when they start within 15 minutes of each other and
// at least half of the ride falls inside it. One with no end time (`openTimer`)
// that is still going holds whatever comes after its start. Only one you really
// did counts (ticked, or timed); a drive that was only planned doesn't hide the ride.
//   planned: the day's items, { title, startMs, endMs, done, openTimer, block }
const DRIVING = /\b(driv(e|es|ing)|drove)\b/i
export function ownDrive(activity, planned = []) {
  if (!activity || activity.title !== 'Car ride' || !Number.isFinite(activity.start)) return null
  const s = activity.start, e = s + Math.max(0, Number(activity.mins) || 0) * 60000
  if (!(e > s)) return null
  return (planned || []).find(t => {
    if (!t || t.block || !(t.done || t.openTimer) || !DRIVING.test(String(t.title || '')) || !Number.isFinite(t.startMs)) return false
    if (Math.abs(t.startMs - s) > 15 * 60000) return false
    const end = t.openTimer && !t.done ? Infinity : t.endMs
    return (Math.min(e, end) - Math.max(s, t.startMs)) * 2 >= e - s
  }) || null
}
