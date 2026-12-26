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
//     held             null, or why nothing is said: 'reading' (not loaded yet) or 'yes'
//                      (a list was cut short or couldn't be read, lib/coverage.js). Counts
//                      and patterns from part of a history would both be wrong, so the
//                      lists are empty then. `missing` in the input stands in for asking.
//
// No two in a list are about the same things. The order is explained at orderOf.
//
// Pure: tests/evidence.test.mjs.
import { episodes, shift } from './episodes.js'
import { sortOut } from './purpose.js'
import { dayColumns } from './days.js'
import { totals } from './totals.js'
import { patterns } from './patterns.js'
import { doseCycles, doseToday } from './doseCycle.js'
import { missing, EVIDENCE } from '../coverage.js'

// Which kind comes first. A rating out of 10, minutes and a share of tasks have
// no common unit, so they're never added into one score. The order is by kind:
//   0  something you rated severe yourself, in the last two days
//   1  something named and still open, or about a dose due today
//   2  a pattern that held when it was checked again
//   3  a change from your own usual
//   4  the rest
// Then your goals in your own order, then how far from usual it is on its own
// scale, then how much is behind it.
export const orderOf = (f) => (f.first ? 0 : f.action >= 1 || f.today ? 1 : f.kind === 'pattern' ? 2 : ['progress', 'baseline', 'habit', 'dose', 'time', 'music'].includes(f.family) ? 3 : 4)
const by = (a, b) => orderOf(a) - orderOf(b) || Math.min(a.goal ?? 9, 9) - Math.min(b.goal ?? 9, 9) || (b.size || 0) - (a.size || 0) || (b.sure || 0) - (a.sure || 0) || a.id.localeCompare(b.id)

// Of these, one is enough: five tasks that all run long are one thing to know.
const ONE = new Set(['time', 'steps', 'open', 'habit', 'theme'])
export function rank(list, left = [], { putAway = () => false } = {}) {
  const said = [], out = []
  for (const f of [...list].sort(by)) {
    if (putAway(f.id)) { left.push({ id: f.id, why: 'you put it away' }); continue }
    // The same things again, said another way.
    const same = said.find(a => (a.kind === f.kind || (a.pace && f.pace)) && f.about.every(k => a.about.includes(k)))
    if (same) { left.push({ id: f.id, why: 'already said by one above it' }); continue }
    if (ONE.has(f.family) && said.some(a => a.family === f.family)) { left.push({ id: f.id, why: 'one of its kind is enough' }); continue }
    said.push(f); out.push(f)
  }
  return out
}

// Changes only when something before today does, or what sorts it does.
function stampOf(past, extra) {
  let h = 0x811c9dc5, h2 = 7
  const put = (s) => { for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h2 = (h2 * 31 + s.charCodeAt(i)) | 0 } }
  for (const e of past) put(`${e.id}|${e.kind}|${e.what}|${e.date}|${e.at}|${e.status}|${e.tickedAt}|${e.actual?.mins}|${e.actual?.end}|${e.planned?.at}|${e.purpose?.id}|${e.cats}|${e.act}|${e.value && typeof e.value === 'object' ? `${e.value.mood},${e.value.energy},${e.value.body}` : e.value}|${(e.who || []).map(p => p.name)}\n`)
  put(extra)
  return `${h >>> 0}.${h2 >>> 0}.${past.length}`
}

// `memo` is an object the caller keeps. The patterns are only looked for again
// when a day before today has changed, or the day has.
export function findings(input, memo = {}) {
  const { today, goals = [], people = [], corrections = {}, workPlace = '', putAway, sleepNeedHours } = input
  const gone = input.missing ?? missing(EVIDENCE)
  if (gone !== 'no') return { held: gone, body: [], mind: [], goals: [], across: [], all: [], left: [{ id: 'all', why: gone === 'yes' ? 'some records haven’t loaded' : 'still loading' }], conflicts: [], tried: 0, possible: 0, past: [], episodes: [] }
  const raw = episodes(input), eps = sortOut(raw, { goals, people, corrections }), past = eps.filter(e => e.date < today), stamp = stampOf(past, `${today}|${workPlace}`)
  if (memo.stamp !== stamp) { const table = dayColumns(past, { today, workPlace }); Object.assign(memo, { stamp, table, p: patterns(table, past, { today }) }) }
  const { table, p } = memo
  const t = totals(eps, table, { today, sleepNeedHours }), c = doseCycles(eps, { today, table }), left = [...t.quiet, ...p.dropped, ...c.left]
  const all = rank([...t.said, ...doseToday(eps, { today }), ...c.found, ...p.found], left, { putAway }), only = (b) => all.filter(f => f.blobs.length === 1 && f.blobs[0] === b)
  return { held: null, body: only('body'), mind: only('mind'), goals: only('goals'), across: all.filter(f => f.blobs.length > 1), all, left, conflicts: raw.problems.conflicts, tried: p.tried + c.tried, possible: p.possible, past: p.past, episodes: eps }
}

// At most one, for the one quiet line on Today: only when today is the day for
// it. Its id has the day in it, so each is offered once. Whether it's shown is
// up to that line.
export function quietLine(r, { today }) {
  const f = r.all.find(f => f.today) || r.all.find(f => f.first) || r.all.find(f => f.family === 'cycle' && r.episodes.some(e => e.kind === 'dose' && e.series === f.due && (e.date === today || e.date === shift(today, 1)))) || r.all.find(f => f.family === 'commitment' && f.due === today)
  return f ? { id: `${f.id}@${today}`, say: f.say, finding: f } : null
}
