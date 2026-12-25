// The one place a comparison is judged. Every "these go together" in Insights
// passes all of these, or isn't said:
//
//   same kind of day   Days are only compared with days of their own kind (a
//                      work day or not) from the same two weeks, so neither the
//                      week's shape nor a slow drift can pass for a pattern. A
//                      day with nothing like it to compare with isn't used.
//   enough days        minSide on each side when found, holdSide when checked
//   big enough         at least the outcome's own smallest worthwhile gap, and
//                      minSd of the outcome's day-to-day spread
//   not luck           Shuffling days within their kind, then Benjamini and
//                      Hochberg's rule over EVERY comparison tried
//   true later too     Found only on the days up to `split`, then checked once
//                      on the days after it: the same way, at least half the
//                      gap, and again unlikely by shuffling
//   still so           Not the other way round in the last `recent` days
export const CHECK = {
  minSide: 8,      // 8 a side: below that two odd days move an average by a quarter of its gap
  holdSide: 5,     // the smallest split (5 and 5) where shuffling can reach p = 0.05 with room
  minSd: 0.5,      // half a day-to-day spread: what's usually called a medium difference
  fdr: 0.1,        // of the patterns kept in the first step, about 1 in 10 may be luck
  holdP: 0.05,     // and each must then pass this alone, on days it wasn't found on
  keep: 0.5,       // the later gap has to be at least this much of the first
  recent: 14, recentSide: 3,
  shuffles: 4000,  // enough to tell p = 0.0005 apart, which 100+ comparisons need
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))) }

// ps: [{ date, x: 0 | 1, y, kind, w? }]. Only kinds with both sides count.
export function matched(ps) {
  const by = new Map()
  for (const p of ps) by.set(p.kind, [...(by.get(p.kind) || []), p])
  const groups = [...by.values()].filter(g => g.some(p => p.x) && g.some(p => !p.x)), used = groups.flat()
  const a = used.filter(p => p.x), b = used.filter(p => !p.x)
  if (!a.length || !b.length) return { nWith: 0, nWithout: 0, gap: 0, groups: [], used: [] }
  let sum = 0, weight = 0
  for (const g of groups) { const on = g.filter(p => p.x).map(p => p.y), off = g.filter(p => !p.x).map(p => p.y), w = on.length * off.length / g.length; sum += w * (mean(on) - mean(off)); weight += w }
  return { nWith: a.length, nWithout: b.length, with: mean(a.map(p => p.y)), without: mean(b.map(p => p.y)), gap: sum / weight, groups, used, a, b }
}

const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
// How often shuffled days give a gap this big. `side`: 0 either way, else only that way.
export function shuffled(m, { times = CHECK.shuffles, side = 0, seed = 17 } = {}) {
  if (!m.groups.length) return 1
  const rand = rng(seed + m.used.length)
  const gs = m.groups.map(g => { const n1 = g.filter(p => p.x).length, n = g.length; return { y: g.map(p => p.y), n1, n, w: n1 * (n - n1) / n, sum: g.reduce((s, p) => s + p.y, 0) } })
  const weight = gs.reduce((s, g) => s + g.w, 0), real = side ? m.gap * side : Math.abs(m.gap), enough = Math.ceil(times * 0.1)
  let hits = 0
  for (let t = 0; t < times; t++) {
    let gap = 0
    for (const g of gs) {
      let on = 0
      for (let i = 0; i < g.n1; i++) { const j = i + Math.floor(rand() * (g.n - i)), v = g.y[j]; g.y[j] = g.y[i]; g.y[i] = v; on += v }
      gap += g.w * (on / g.n1 - (g.sum - on) / (g.n - g.n1))
    }
    gap /= weight
    // Once it's this common, more shuffles can't make it rare.
    if ((side ? gap * side : Math.abs(gap)) >= real - 1e-9 && ++hits >= enough) return hits / (t + 1)
  }
  return (hits + 1) / (times + 1)
}
export function stepUp(list, q) {
  const s = [...list].sort((a, b) => a.p - b.p)
  let bar = -1
  s.forEach((t, i) => { if (t.p <= q * (i + 1) / s.length) bar = i })
  return new Set(s.slice(0, bar + 1))
}

// cands: [{ id, min, pairs: (from, to) => ps, …anything }]. from/to inclusive.
// → { kept: [cand + first, later], dropped: [{ id, why, … }], tried }
export function judge(cands, { from, split, to, recentFrom, after }) {
  const tried = [], dropped = []
  for (const c of cands) {
    const m = matched(c.pairs(from, split)), no = (why) => dropped.push({ id: c.id, why, nWith: m.nWith, nWithout: m.nWithout })
    if (m.nWith < CHECK.minSide || m.nWithout < CHECK.minSide) { no('too few comparable days'); continue }
    tried.push({ c, m, p: shuffled(m), spread: sd(m.used.map(p => p.y)) || 1e-9 })
  }
  const lucky = stepUp(tried, CHECK.fdr), kept = []
  for (const t of tried) {
    const { c, m, p } = t, no = (why, more = {}) => dropped.push({ id: c.id, why, p, gap: m.gap, nWith: m.nWith, nWithout: m.nWithout, ...more })
    if (!lucky.has(t)) { no('could be luck, for the number of comparisons tried'); continue }
    if (Math.abs(m.gap) < c.min || Math.abs(m.gap) / t.spread < CHECK.minSd) { no('too small to matter'); continue }
    if (Math.sign(m.with - m.without) !== Math.sign(m.gap)) { no('depends on the kind of day'); continue }
    const l = matched(c.pairs(after, to)), side = Math.sign(m.gap)
    const later = { gap: l.gap, nWith: l.nWith, nWithout: l.nWithout }
    if (l.nWith < CHECK.holdSide || l.nWithout < CHECK.holdSide) { no('not enough later days to check it yet', { later }); continue }
    const pLater = shuffled(l, { side })
    if (Math.sign(l.gap) !== side || Math.sign(l.with - l.without) !== side || Math.abs(l.gap) < Math.abs(m.gap) * CHECK.keep || pLater > CHECK.holdP) { no('didn’t hold on later days', { later: { ...later, p: pLater } }); continue }
    const near = l.used.filter(x => x.date >= recentFrom), on = near.filter(x => x.x), off = near.filter(x => !x.x)
    if (on.length >= CHECK.recentSide && off.length >= CHECK.recentSide && Math.sign(mean(on.map(x => x.y)) - mean(off.map(x => x.y))) === -side) { no('the last two weeks went the other way', { later }); continue }
    kept.push({ ...c, first: { ...m, p }, later: { ...l, p: pLater }, spread: t.spread })
  }
  return { kept, dropped, tried: tried.length }
}
