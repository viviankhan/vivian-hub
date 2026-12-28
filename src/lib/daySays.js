// What Insights has to say about one day, for the medal's synopsis at the fire
// (CampLife.jsx). Vivian (2026-12-28), of "You got to Breakfast, Grit and 11
// more.", "You logged Car ride." and "Everything you planned is done.": "crappy
// ending messages. Insights should help with that".
//
// So a line is said only when it's news: this day held up against her own other
// days. A count she already knows, or a list of what she did, isn't. A day with
// nothing that stands out has no line from here.
//
//   daySays({ date, entries, checkins, goals, theories, feedback, ... }) → [text]  best first, two at most, never two about the same thing
//     entries   lib/insights.js computeEntries        checkins  lib/moodLinks.js allMoods
//     theories, feedback   Insights' notebook (kv 'study')
//     the rest  whatever else lib/scientist.js dayTable reads
//
// The rules are Insights' own. A pattern is said only once it has held up on new
// days and is still true lately (scientist.js). Everything else is a plain
// comparison with the days recorded, and says since when. How many things got done is
// never one: how much she logs changes a lot, so more logged isn't more done. Only what went up is
// said here: a low day isn't brought back at bedtime.
//
// Pure: tests/daySays.test.mjs.
import { MOVE, dayTable, isPast, latelyOf, outdated, putAway, theoryHead } from './scientist.js'
import { dayKey, dur } from './study.js'
import { matchGoal } from './compass.js'
import { rated } from './ratingWords.js'

export const SAYS = { days: 5, back: 90, mins: 30, times: 3, gone: 7, row: 3, up: 1, most: 2 }
const has = (v) => v != null && Number.isFinite(v)
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * 86400000)
const apart = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)
const say = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
const part = (ms) => { const h = new Date(ms).getHours(); return h < 5 ? 'overnight' : h < 12 ? 'this morning' : h < 17 ? 'this afternoon' : 'tonight' }

// The last day before this one that was as high, among days with a record.
//   → { since } | { ever: how many days there are } | null when it isn't news
function highest(rows, v) {
  const last = rows.findLast(r => r.v >= v), after = last ? rows.filter(r => r.date > last.date) : rows
  if (after.length < SAYS.days) return null
  return last ? { since: last.date } : { ever: rows.length }
}

export function daySays({ date, entries = [], checkins = [], goals = [], theories = {}, feedback = {}, ...rest }) {
  const out = [], add = (about, text) => { if (!out.some(x => x.about === about)) out.push({ about, text }) }
  const held = Object.values(theories || {}).filter(t => t?.verdict === 'held' && !outdated(t) && !putAway(feedback, t.id))
  const table = dayTable({ ...rest, entries, checkins, goals, today: date, keep: held.flatMap(t => [t.driver, t.outcome]) })
  const row = table.at(-1), past = table.filter(r => r.date < date && r.date >= shift(date, -SAYS.back))

  // Something this day had that has kept going with feeling better.
  for (const t of held) {
    if (!['mood', 'energy', 'body'].includes(t.outcome) || !has(row?.[t.driver])) continue
    const on = t.cut == null ? row[t.driver] === 1 : row[t.driver] > t.cut, g = t.check || t, lately = latelyOf(t, table, date)
    if (on && g.with > g.without && lately.state === 'holds' && !isPast({ ...t, lately })) add(t.outcome, theoryHead(t, g))
  }

  // How it was rated, beside the other days rated.
  for (const [key, what] of [['mood', 'mood'], ['energy', 'energy'], ['body', 'body']]) {
    if (!(row?.[key] >= 3)) continue
    const best = highest(past.filter(r => has(r[key])).map(r => ({ date: r.date, v: r[key] })), row[key])
    if (best) add(key, `You rated your ${what} higher today than ${best.since ? `any day since ${say(best.since)}` : `on any of the ${best.ever} days before it`}.`)
  }
  const felt = (checkins || []).map(c => ({ at: Date.parse(c?.ts), v: Number(c?.moodFine ?? c?.mood) })).filter(c => Number.isFinite(c.at) && c.v > 0 && dayKey(c.at) === date).sort((a, b) => a.at - b.at)
  if (felt.length >= 2 && felt.at(-1).v >= 3 && felt.at(-1).v - felt[0].v >= SAYS.up && part(felt[0].at) !== part(felt.at(-1).at)) add('mood', `Your mood went from ${rated(felt[0].v)} ${part(felt[0].at)} to ${rated(felt.at(-1).v)} ${part(felt.at(-1).at)}.`)

  // Time toward each goal, and moving, beside the other days it was logged.
  const kinds = new Map()
  for (const e of entries || []) {
    if (!e?.date || e.date > date) continue
    const g = goals.find(x => x.id === matchGoal(e, goals)), move = String(e.title || '').match(MOVE)?.[0]
    // A goal that is really several things ("Body: climbing, moving, eating") is said by the thing itself.
    const name = g && !g.name.includes(':') ? g.name : move ? move[0].toUpperCase() + move.slice(1).toLowerCase() : null
    if (!name) continue
    const days = kinds.get(name) || kinds.set(name, new Map()).get(name)
    days.set(e.date, (days.get(e.date) || 0) + (Number(e.mins) || 0))
  }
  const about = []
  for (const [name, days] of kinds) {
    if (!days.has(date)) continue
    const mins = days.get(date), before = [...days].filter(([d]) => d < date).map(([d, v]) => ({ date: d, v })).sort((a, b) => a.date.localeCompare(b.date))
    if (before.length < SAYS.times) continue
    const timed = before.filter(d => d.v > 0), best = mins >= SAYS.mins ? highest(timed, mins) : null, last = before.at(-1).date
    let run = 1; while (days.has(shift(date, -run))) run++
    if (best) about.push([3, mins, `${name} got ${dur(mins)}, the most ${best.since ? `since ${say(best.since)}` : `of any day so far`}.`])
    else if (apart(last, date) >= SAYS.gone) about.push([2, mins, `${name}${mins >= SAYS.mins ? `, ${dur(mins)}` : ''}, the first you’ve logged since ${say(last)}.`])
    else if (run >= SAYS.row) about.push([1, mins, `${name}, ${run} days in a row.`])
  }
  about.sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 1).forEach(([, , text]) => add('time', text))

  return out.slice(0, SAYS.most).map(x => x.text)
}
