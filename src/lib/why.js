// Why two things might go together, from the records. Vivian (2026-12-26): "try
// to figure out 'why' for these correlations as well."
//
//   whyOf(theory, table) → [{ kind, driver?, text }], the likeliest first
//     first    the outcome was already that way that day, or the day before, so
//              it may be what came first
//     instead  something else fell on those days, and among days alike in it at
//              least half of the difference goes away
//     about    among the days you wrote, one subject goes with it more
//     still    something else fell on those days, but the difference stays
//
// These are things that could explain it, never proof. Nothing is saved.
// Pure: tests/why.test.mjs.
import { RULES, cap, cutOf, driverName, driversOf, gapOf, pairsFor, shuffleP, words } from './scientist.js'

const has = (v) => v != null && Number.isFinite(v), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const back = (key) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const already = (s) => s.replace(/\btends? to\b/, m => 'already ' + m)

export function whyOf(t, table, { today = '9999' } = {}) {
  const out = [], w = words(t), ps = pairsFor(table, t, { before: today }), all = gapOf(ps)
  if (!all || !all.gap) return out
  const way = Math.sign(all.gap), rows = new Map(table.map(r => [r.date, r]))
  // 1. Was it that way first?
  if (t.driver !== t.outcome) for (const lag of t.lag ? [0, -1] : [-1]) {
    const q = pairsFor(table, { ...t, lag }, { before: today }), g = gapOf(q)
    if (!g || g.nWith < RULES.minSide || g.nWithout < RULES.minSide || Math.sign(g.gap) !== way || Math.abs(g.gap) < Math.abs(all.gap) / 2 || shuffleP(q, 400) > .05) continue
    out.push({ kind: 'first', rank: 3, text: `${cap(already(way > 0 ? w.o.up : w.o.down))} ${lag ? 'the day before' : 'on days'} ${w.do}. That may be what comes first.` }); break
  }
  // 2. Is it something else about those days?
  const dayOf = (p) => rows.get(t.lag ? back(p.date) : p.date)
  for (const d of driversOf(table)) {
    if ([t.driver, t.outcome, 'done'].includes(d.key)) continue
    const vals = table.map(r => r[d.key]).filter(has); if (vals.length < RULES.minSide * 2) continue
    const c = d.cut ? cutOf(vals) : 0, q = ps.map(p => ({ ...p, z: dayOf(p)?.[d.key] })).filter(p => has(p.z)).map(p => ({ ...p, z: p.z > c ? 1 : 0 }))
    const raw = gapOf(q); if (!raw || raw.nWith < RULES.minSide || raw.nWithout < RULES.minSide || Math.sign(raw.gap) !== way || Math.abs(raw.gap) < Math.abs(all.gap) / 2) continue
    const share = (x) => mean(q.filter(p => p.x === x).map(p => p.z)), apart = share(1) - share(0)
    if (Math.abs(apart) < .25) continue
    // Days alike in it, compared with each other, then the two put together.
    const parts = [0, 1].map(z => gapOf(q.filter(p => p.z === z))).filter(g => g && g.nWith >= 3 && g.nWithout >= 3); if (!parts.length) continue
    const of = (g) => g.nWith * g.nWithout / (g.nWith + g.nWithout), left = parts.reduce((n, g) => n + g.gap * of(g), 0) / parts.reduce((n, g) => n + of(g), 0) / raw.gap
    const name = driverName(d.key), comes = `Those days ${apart > 0 ? 'often' : 'less often'} had ${name}`
    if (left <= .5) out.push({ kind: 'instead', driver: d.key, rank: 2 + (1 - Math.max(0, left)) + Math.abs(apart) / 2, text: `${comes}${apart > 0 ? ' too' : ''}. That may be the reason instead.` })
    else if (left >= .8) out.push({ kind: 'still', driver: d.key, rank: Math.abs(apart), text: `${comes}${apart > 0 ? ' too' : ''}, but that doesn’t look like the reason.` })
  }
  // 3. For writing: what it was about.
  if (t.driver === 'wrote') for (const d of driversOf(table).filter(d => d.key.startsWith('said:'))) {
    const q = ps.filter(p => p.x === 1).map(p => ({ ...p, x: dayOf(p)?.[d.key] })).filter(p => has(p.x)), g = gapOf(q)
    if (!g || g.nWith < RULES.testSide || g.nWithout < RULES.testSide || Math.sign(g.gap) !== way || Math.abs(g.gap) < Math.abs(all.gap) / 2 || shuffleP(q, 400) > .1) continue
    out.push({ kind: 'about', driver: d.key, rank: 2.5, text: `It’s clearest on days you wrote about “${d.key.slice(5)}”.` })
  }
  out.sort((a, b) => b.rank - a.rank)
  // One of each kind, and only the likeliest that was ruled out.
  return ['first', 'instead', 'about', 'still'].map(k => out.find(x => x.kind === k)).filter(Boolean).sort((a, b) => b.rank - a.rank).slice(0, 3)
}
