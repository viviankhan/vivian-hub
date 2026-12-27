// What Goals on Insights may name as progress in the last 7 days.
//
// The rule, from what Bloom already keeps and never from a list of chores:
//
//   Routine   something from a repeating task, something with the same name as
//             one, or something finished or logged on 3 or more different days
//             in the last 28.
//   A goal    one you saved. What counts toward it is what its own words or
//             project match, and your hours at work for the work-day goal.
//             Something that only shares a label with it counts when it isn't
//             routine: a chore can carry the same label as a goal.
//   A commitment   finished, planned once, not routine, and either marked
//             Fixed time or labelled as a class, meeting, deadline or urgent
//             (lib/fixed.js). One that counted toward a goal is said there.
//
// Time alone never makes something a goal. With neither of these there is no
// progress to say, and NO_PROGRESS is said instead.
//
//   goalProgress(input) → [{ id, head, sub, glance }], best first
//     week      the last 7 days' entries          all      every entry (lib/insights.js computeEntries)
//     rank      lib/compass.js rankTime()    goals    the saved goals, [] when none are saved
//
//   lastProgress(input) → the goals with nothing in those days, and when each last had some.
//                  They wait under More (`aside`), never among the last 7 days
//
//   goalMonths(input) → { goal id: a sentence }: on how many days each month something
//                  went toward it, beside how many days had anything logged at all, as
//                  how much is logged changes from month to month. Nothing when there's too little.
//
// Pure: tests/goalProgress.test.mjs.
import { matchGoal } from './compass.js'
import { fmtHours } from './insights.js'
import { dayKey } from './study.js'

export const NO_PROGRESS = 'No goal progress recorded in the last 7 days'
const ROUTINE_DAYS = 3
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
const day = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export function routineTest({ all = [], recurringTasks = [], today }) {
  const names = new Set((recurringTasks || []).map(t => norm(t?.title || t?.text)).filter(Boolean)), days = new Map()
  const from = dayKey(new Date(today + 'T12:00:00').getTime() - 27 * 86400000)
  for (const e of all || []) if (e?.date >= from && e.date <= today) { const n = norm(e.title); days.set(n, (days.get(n) || new Set()).add(e.date)) }
  return (e) => !!e.repeats || names.has(norm(e.title)) || (days.get(norm(e.title))?.size || 0) >= ROUTINE_DAYS
}

export function goalProgress({ week = [], all = week, rank = null, goals = [], recurringTasks = [], today }) {
  const routine = routineTest({ all, recurringTasks, today }), used = new Set(), out = []
  const byName = (e, g) => e.goal === g.id || matchGoal({ ...e, cat: '' }, goals) === g.id
  const rows = goals.map(g => {
    // Time is matched in lib/compass.js; something finished with no time on it is matched here.
    const found = [...(rank?.rows.find(r => r.id === g.id)?.entries || []), ...week.filter(e => !(Number(e.mins) > 0) && matchGoal(e, goals) === g.id)]
    const es = found.filter(e => byName(e, g) || !routine(e))
    es.forEach(e => used.add(e))
    return { g, es, mins: es.reduce((a, e) => a + (Number(e.mins) || 0), 0) }
  }).filter(r => r.es.length).sort((a, b) => b.mins - a.mins)
  for (const { g, es, mins } of rows) {
    const by = new Map(); for (const e of es) by.set(e.title, (by.get(e.title) || 0) + (Number(e.mins) || 0))
    const what = [...by].sort((a, b) => b[1] - a[1]).map(([t]) => t), days = new Set(es.map(e => e.date)).size
    out.push({ id: 'goal:' + g.id, mins, icon: g.icon || null, head: mins ? `You recorded ${fmtHours(mins)} toward ${g.name}.` : `You finished ${what.length === 1 ? `“${what[0]}”` : `${what.length} things`} toward ${g.name}.`,
      sub: `That was ${what.length === 2 ? what.join(' and ') : what.slice(0, 2).join(', ')}${what.length > 2 ? `, and ${what.length - 2} more` : ''}, on ${days} day${days === 1 ? '' : 's'} in the last 7 days.`,
      glance: mins ? { text: `${fmtHours(mins)} toward ${g.name} in the last 7 days`, short: `${g.name}, ${fmtHours(mins)} in 7 days`, name: g.name } : { text: `Progress on ${g.name} in the last 7 days`, short: `${g.name} in 7 days`, name: g.name } })
  }
  const kept = week.filter(e => e.once && e.set && !used.has(e) && !routine(e)).sort((a, b) => (a.date < b.date ? 1 : -1))
  for (const e of kept) out.push({ id: `kept:${e.date}:${norm(e.title)}`, mins: Number(e.mins) || 0, icon: e.icon || null, head: `You finished “${e.title}”.`, sub: `On ${day(e.date)}${Number(e.mins) > 0 ? `, ${fmtHours(e.mins)}` : ''}.`, glance: { text: `Finished ${e.title} in the last 7 days`, short: `Finished ${e.title}`, name: e.title } })
  return out
}

// When each goal last had something logged toward it, for the ones with nothing
// in the last 7 days. → [{ id, icon, head, sub, glance, last, ago }], the most recent first
export function lastProgress({ all = [], goals = [], today, not = [] }) {
  const seen = new Set(not), out = []
  for (const g of goals) { if (seen.has('goal:' + g.id)) continue
    const e = all.filter(x => x?.date && x.date <= today && matchGoal({ ...x, cat: '' }, goals) === g.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (!e) continue
    const ago = Math.round((new Date(today + 'T12:00:00') - new Date(e.date + 'T12:00:00')) / 86400000), when = `${ago} day${ago === 1 ? '' : 's'} ago`
    out.push({ id: 'goal:' + g.id, aside: true, mins: 0, icon: g.icon || null, last: e.date, ago: when, head: `The last progress you logged on ${g.name} was ${day(e.date)}.`, sub: `That was “${e.title}”, ${when}.`, glance: { text: `${g.name}, last ${when}`, short: `${g.name}, last ${when}`, name: g.name } }) }
  return out.sort((a, b) => b.last.localeCompare(a.last))
}

export const MONTHS = { back: 6, logged: 5, months: 3, days: 3 }
export function goalMonths({ all = [], goals = [], today }) {
  const past = all.filter(e => e?.date && e.date <= today), logged = new Map(), out = {}
  for (const e of past) { const m = e.date.slice(0, 7); logged.set(m, (logged.get(m) || new Set()).add(e.date)) }
  const months = [...logged.keys()].sort().slice(-MONTHS.back).filter(m => logged.get(m).size >= MONTHS.logged)
  if (months.length < MONTHS.months || months.at(-1) !== today.slice(0, 7)) return out
  const name = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long' }), list = (l) => new Intl.ListFormat('en-US').format(l)
  for (const g of goals) {
    // Hours at work count toward this one, and tasks alone would say far too little.
    if (g.atWork) continue
    const did = new Set(past.filter(e => e.goal === g.id || matchGoal({ ...e, cat: '' }, goals) === g.id).map(e => e.date)), n = months.map(m => [...did].filter(k => k.startsWith(m)).length)
    if (n.reduce((a, b) => a + b, 0) < MONTHS.days) continue
    out[g.id] = `Over the months, days with something toward it: ${list(months.map((m, i) => `${n[i] || 'none'} in ${name(m)}`))}. You logged anything at all on ${list(months.map(m => String(logged.get(m).size)))} days in those months.`
  }
  return out
}
