// Everything Insights can say, from the records to a ranked list. The three
// blobs, Synthesize and the one quiet line all read this, so none can say
// something another wouldn't.
//
//   findings(input) → { body, mind, goals, across, all, left, tried }
//     body/mind/goals  what belongs to that part of life alone, best first
//     across           what joins two or more
//     past             patterns that held once and don't lately: history, never said as true now
//     left             what wasn't said, and why
//
// Rank: how big it is, how sure, how much it's about your goals (first ones
// first), whether there's something to do about it, how new. No two in a list
// about the same things.
//
// Pure: tests/evidence.test.mjs.
import { episodes } from './episodes.js'
import { sortOut } from './purpose.js'
import { dayColumns } from './days.js'
import { totals } from './totals.js'
import { patterns } from './patterns.js'

export const WEIGH = { size: 0.3, sure: 0.2, goal: 0.2, action: 0.2, joins: 0.1 }
export const scoreOf = (f) => WEIGH.size * (f.size || 0) + WEIGH.sure * (f.sure || 0) + WEIGH.goal * (f.goal == null || f.goal > 8 ? 0 : 1 / (1 + f.goal / 2)) + WEIGH.action * (f.action || 0) + WEIGH.joins * (f.blobs.length > 1 ? 1 : 0)

export function rank(list, left = [], { putAway = () => false } = {}) {
  const said = [], out = []
  for (const f of list.map(f => ({ ...f, score: scoreOf(f) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))) {
    if (putAway(f.id)) { left.push({ id: f.id, why: 'you put it away' }); continue }
    // The same things again, said another way.
    const same = said.find(a => (a.kind === f.kind || (a.pace && f.pace)) && f.about.every(k => a.about.includes(k)))
    if (same) { left.push({ id: f.id, why: 'already said by one above it' }); continue }
    said.push(f); out.push(f)
  }
  return out
}

export function findings(input) {
  const { today, goals = [], people = [], corrections = {}, workPlace = '', putAway, sleepNeedHours } = input
  const eps = sortOut(episodes(input), { goals, people, corrections }), table = dayColumns(eps, { today, workPlace })
  const t = totals(eps, table, { today, sleepNeedHours }), p = patterns(table, eps, { today }), left = [...t.quiet, ...p.dropped]
  const all = rank([...t.said, ...p.found], left, { putAway }), only = (b) => all.filter(f => f.blobs.length === 1 && f.blobs[0] === b)
  return { body: only('body'), mind: only('mind'), goals: only('goals'), across: all.filter(f => f.blobs.length > 1), all, left, tried: p.tried, possible: p.possible, past: p.past, episodes: eps }
}
