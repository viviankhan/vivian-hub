// A rating said in words, never as a number out of 5 (Vivian, 2026-12-25: "Don't
// show out of a number for mood, the number hardly matters. You need to
// extrapolate based on the number"). The words are the ones on the picker.
//
//   rated(v, key)      'good', or 'between okay and good' when it falls halfway
//   beside(b, a, key)  b's words, or 'a little lower' when they'd be a's words too
//   usual(rows, key, today)  this week beside your own last weeks, or null
//
// Pure: tests/ratingWords.test.mjs.
const WORDS = {
  mood: ['rough', 'low', 'okay', 'good', 'great'],
  energy: ['drained', 'tired', 'steady', 'lively', 'buzzing'],
  body: ['rough', 'not great', 'okay', 'good', 'great'],
}
const at = (v, key) => (WORDS[key] || WORDS.mood)[Math.max(1, Math.min(5, v)) - 1]
export function rated(v, key = 'mood') {
  const r = Math.round(Math.max(1, Math.min(5, v)) * 2) / 2
  return Number.isInteger(r) ? at(r, key) : `between ${at(r - .5, key)} and ${at(r + .5, key)}`
}
export const beside = (b, a, key = 'mood') => {
  if (a == null || rated(a, key) !== rated(b, key)) return rated(b, key)
  return Math.abs(a - b) < .05 ? 'the same' : `a little ${b > a ? 'higher' : 'lower'}`
}
// For a cut-off: 'above okay', 'okay or lower'.
export const under = (v, key = 'mood') => at(Math.floor(v), key)

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const shift = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayName = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
// The longer view, a month at a time, so a week isn't read as the whole story.
// Each month beside this one, never what a hard one was like. null until an
// earlier month has 5 rated days. The days rated aren't every day, so it says how many.
//   → { text, months: [{ month, n, avg }] }
export const LONG = { days: 5, same: 0.4 }
export function longRun(table, key, today, what = 'it') {
  const by = new Map(); for (const r of table) if (Number.isFinite(r[key]) && r.date <= today) by.set(r.date.slice(0, 7), [...(by.get(r.date.slice(0, 7)) || []), r[key]])
  const months = [...by].sort().map(([month, v]) => ({ month, n: v.length, avg: mean(v) })).filter(m => m.n >= LONG.days), now = months.at(-1)
  if (months.length < 2 || now.month !== today.slice(0, 7)) return null
  const name = (m) => new Date(m.month + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long' }), list = (l) => new Intl.ListFormat('en-US').format(l.map(name)), sides = { higher: [], lower: [], same: [] }
  for (const m of months.slice(0, -1)) sides[Math.abs(now.avg - m.avg) < LONG.same ? 'same' : now.avg > m.avg ? 'higher' : 'lower'].push(m)
  const said = [sides.same.length && `about the same as ${list(sides.same)}`, sides.higher.length && `higher than ${list(sides.higher)}`, sides.lower.length && `lower than ${list(sides.lower)}`].filter(Boolean)
  return { months, text: `Over the months: ${what} in ${name(now)} has been ${said.join(' and ')}. That’s from ${months.map(m => `${m.n} rated days in ${name(m)}`).join(', ')}.` }
}
export const USUAL = { span: 28,  week: 3, before: 8, same: 0.3, clear: 0.8 }
// → { days, avg, way: 'higher' | 'lower' | 'same' | null, little, high, low }
//   Your usual is the 4 weeks before this one. Longer than that is longRun's.
//   way is null when there aren't enough earlier days to know what is usual.
//   high and low are weekdays, only when one day stands alone at each end.
export function usual(table, key, today) {
  const has = (r) => Number.isFinite(r[key]), from = shift(today, -7)
  const now = table.filter(r => has(r) && r.date > from && r.date <= today), was = table.filter(r => has(r) && r.date <= from && r.date > shift(from, -USUAL.span))
  if (!now.length) return null
  const avg = mean(now.map(r => r[key])), gap = was.length ? avg - mean(was.map(r => r[key])) : 0, known = now.length >= USUAL.week && was.length >= USUAL.before
  const vals = now.map(r => r[key]), hi = Math.max(...vals), lo = Math.min(...vals), only = (v) => { const d = now.filter(r => r[key] === v); return d.length === 1 ? dayName(d[0].date) : null }
  const apart = now.length >= USUAL.week && hi - lo >= 1
  return { days: now.length, avg, way: !known ? null : Math.abs(gap) < USUAL.same ? 'same' : gap > 0 ? 'higher' : 'lower', little: Math.abs(gap) < USUAL.clear, high: apart ? only(hi) : null, low: apart ? only(lo) : null }
}
