// Everything Insights can say, from the records to a ranked list. The three
// blobs, Synthesize and the one quiet line all read this, so none can say
// something another wouldn't.
//
//   findings(input) → { body, mind, goals, across, all, left, tried }
//     body/mind/goals  what belongs to that part of life alone, best first
//     across           what joins two or more
//     past             patterns that held once and don't lately: history, never said as true now
//     left             what wasn't said, and why
//     conflicts        a note and a saved field that disagree. The field is used; nothing is guessed
//
// No two in a list are about the same things. The order is explained at orderOf.
//
// Pure: tests/evidence.test.mjs.
import { episodes } from './episodes.js'
import { sortOut } from './purpose.js'
import { dayColumns } from './days.js'
import { totals } from './totals.js'
import { patterns } from './patterns.js'

// Which kind comes first. A rating out of 10, minutes and a share of tasks have
// no common unit, so they're never added into one score. The order is by kind:
//   0  something you rated severe yourself, in the last two days
//   1  something named and still open, for someone or by a day
//   2  a pattern that held when it was checked again
//   3  a change from your own usual
//   4  the rest
// Then your goals in your own order, then how far from usual it is on its own
// scale, then how much is behind it.
export const orderOf = (f) => (f.first ? 0 : f.action >= 1 ? 1 : f.kind === 'pattern' ? 2 : ['progress', 'baseline', 'habit', 'dose', 'time', 'music'].includes(f.family) ? 3 : 4)
const by = (a, b) => orderOf(a) - orderOf(b) || Math.min(a.goal ?? 9, 9) - Math.min(b.goal ?? 9, 9) || (b.size || 0) - (a.size || 0) || (b.sure || 0) - (a.sure || 0) || a.id.localeCompare(b.id)

export function rank(list, left = [], { putAway = () => false } = {}) {
  const said = [], out = []
  for (const f of [...list].sort(by)) {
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
  const raw = episodes(input), eps = sortOut(raw, { goals, people, corrections }), table = dayColumns(eps, { today, workPlace })
  const t = totals(eps, table, { today, sleepNeedHours }), p = patterns(table, eps, { today }), left = [...t.quiet, ...p.dropped]
  const all = rank([...t.said, ...p.found], left, { putAway }), only = (b) => all.filter(f => f.blobs.length === 1 && f.blobs[0] === b)
  return { body: only('body'), mind: only('mind'), goals: only('goals'), across: all.filter(f => f.blobs.length > 1), all, left, conflicts: raw.problems.conflicts, tried: p.tried, possible: p.possible, past: p.past, episodes: eps }
}
