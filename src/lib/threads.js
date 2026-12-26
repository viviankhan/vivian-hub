// How links hold over time and join up. Vivian (2026-12-26): "pick out the most
// salient connections while also recording the other correlations and piecing
// together the cause and effects across the full spectrum of data that's
// temporally related and even longitudinal over greater periods".
//
//   monthsOf(t, long)     → [{ from, to, way }] oldest first: each 30 days on its
//                           own. way: 1 the same way, 0 not, null too few days
//   timingOf(t, table)    → [{ lag, size }] the difference from the day before to
//                           three days after, as a share of the biggest
//   salience(force, months) → how strong it is, times how steadily it came back
//   chainsOf(theories, table) → [{ id, steps: [t, t], way }] where what one ends in
//                           is what the next starts from, and the ends go together
//                           in the days themselves
//
// An order in time is a clue to a cause, never proof of one.
// Pure: tests/threads.test.mjs.
import { gapOf, isPast, pairsFor, shuffleP } from './scientist.js'

export const THREADS = { month: 30, months: 12, side: 3, chain: 5, chainP: .1 }
const back = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function monthsOf(t, long, today) {
  const ps = pairsFor(long, t, { before: today }), way = Math.sign(t.with - t.without), out = []
  for (let i = THREADS.months - 1; i >= 0; i--) {
    const from = back(today, (i + 1) * THREADS.month), to = back(today, i * THREADS.month + 1), l = ps.filter(p => p.date >= from && p.date <= to)
    const nWith = l.filter(p => p.x === 1).length, g = nWith >= THREADS.side && l.length - nWith >= THREADS.side ? gapOf(l) : null
    out.push({ from, to, way: g ? (Math.sign(g.gap) === way ? 1 : 0) : null })
  }
  while (out.length && out[0].way == null) out.shift()
  return out
}
export function timingOf(t, table, today) {
  const way = Math.sign(t.with - t.without), v = [-1, 0, 1, 2, 3].map(lag => { const ps = pairsFor(table, { ...t, lag }, { before: today }), g = gapOf(ps); return { lag, gap: g && g.nWith >= THREADS.side && g.nWithout >= THREADS.side ? Math.max(0, g.gap * way) : null } })
  const top = Math.max(...v.map(x => x.gap || 0)) || 1
  return v.map(x => ({ lag: x.lag, size: x.gap == null ? null : x.gap / top }))
}
export function salience(force, months = []) {
  const known = months.filter(m => m.way != null), same = known.filter(m => m.way).length
  return force * (same + 1) / (known.length + 2) * 1.5
}
export function chainsOf(theories, table, today) {
  const live = theories.filter(t => t.verdict !== 'dropped' && !isPast(t)), out = []
  for (const a of live) for (const b of live) {
    if (a.id === b.id || a.outcome !== b.driver || b.outcome === a.driver || a.outcome === b.outcome) continue
    // The second starts from a higher rating, so a first that ends lower turns it round.
    const way = Math.sign(a.with - a.without) * Math.sign(b.with - b.without), ps = pairsFor(table, { ...a, outcome: b.outcome, lag: a.lag + b.lag }, { before: today }), g = gapOf(ps)
    if (!g || g.nWith < THREADS.chain || g.nWithout < THREADS.chain || Math.sign(g.gap) !== way || shuffleP(ps, 400) > THREADS.chainP) continue
    out.push({ id: a.id + '+' + b.id, steps: [a, b], way, days: a.lag + b.lag, size: Math.min(a.salience || 0, b.salience || 0) })
  }
  // One for each ending: the strongest way there.
  const seen = new Set(); return out.sort((x, y) => y.size - x.size).filter(c => { const k = c.steps[1].id + c.way; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 2)
}
