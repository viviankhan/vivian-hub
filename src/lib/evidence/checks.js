// The one place a comparison is judged. Every "these go together" in Insights
// passes all of these, or isn't said:
//
//   one row a day      A day counts once on each side, however many ratings or
//                      tasks it had: ten ratings on one day are one day.
//   like with like     Days are only compared with days of their own kind (a
//                      work day or not) from the same two weeks, so neither the
//                      week's shape nor a slow drift can pass for a pattern.
//                      Anything with nothing like it to compare with isn't used.
//   enough days        minSide on each side when found, holdSide when checked
//   big enough         at least the outcome's own smallest worthwhile gap, and
//                      minSd of its usual spread
//   not luck           Shuffling within each kind, then Benjamini and Hochberg's
//                      rule over EVERY comparison tried. The few questions worth
//                      asking first (`main`) share half of the allowance and all
//                      the others share the other half, so the two together
//                      still allow no more than `fdr`. Which are first is fixed
//                      in the code, never chosen by how they came out.
//   true later too     Found only on the earlier days that have both records,
//                      then checked once on the later ones: the same way, at
//                      least half the gap, and again unlikely by shuffling
//   still so           Not the other way round in the last `recent` days. Too
//                      few days to tell is not a contradiction. One that is
//                      contradicted goes to `past`, as history.
export const CHECK = {
  minSide: 8,      // 8 a side: below that two odd days move an average by a quarter of its gap
  holdSide: 5,     // the smallest split (5 and 5) where shuffling can reach p = 0.05 with room
  minSd: 0.5,      // half a day-to-day spread: what's usually called a medium difference
  fdr: 0.1,        // of the patterns kept in the first step, about 1 in 10 may be luck
  holdP: 0.05,     // and each must then pass this alone, on days it wasn't found on
  keep: 0.5,       // the later gap has to be at least this much of the first
  first: 0.65,     // at most this share of the days is for finding; the rest is for checking
  recent: 14, recentSide: 3,
  shuffles: 4000,  // enough to tell p = 0.0005 apart, which 100+ comparisons need
}
// How many of a comparison's days are for finding. It goes up in steps of a
// quarter, not daily: moving the line each day would let a fluke in sooner or
// later. Records of different kinds began at different times, so each
// comparison has a line of its own.
export function foundOnDays(n) {
  let s = 0
  for (let k = CHECK.minSide * 2; k <= n * CHECK.first; k = Math.round(k * 1.25)) s = k
  return s
}
// Rows from the same day, side and kind become one, at their average.
export function perDay(rows) {
  const by = new Map()
  for (const r of rows) { const k = `${r.date}|${r.x}|${r.kind}`; by.set(k, [...(by.get(k) || []), r]) }
  return [...by.values()].map(l => ({ ...l[0], y: mean(l.map(r => r.y)), ...(l[0].raw == null ? {} : { raw: mean(l.map(r => r.raw)) }), times: l.length }))
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))) }

// ps: [{ date, x: 0 | 1, y, kind, w? }]. Only kinds with both sides count.
export function matched(ps) {
  const by = new Map()
  for (const p of ps) by.set(p.kind, [...(by.get(p.kind) || []), p])
  const groups = [...by.values()].filter(g => g.some(p => p.x) && g.some(p => !p.x)), used = groups.flat()
  const a = used.filter(p => p.x), b = used.filter(p => !p.x)
  if (!a.length || !b.length) return { nWith: 0, nWithout: 0, daysWith: 0, daysWithout: 0, gap: 0, groups: [], used: [] }
  let sum = 0, weight = 0
  for (const g of groups) { const on = g.filter(p => p.x).map(p => p.y), off = g.filter(p => !p.x).map(p => p.y), w = on.length * off.length / g.length; sum += w * (mean(on) - mean(off)); weight += w }
  const days = (l) => new Set(l.map(p => p.date)).size
  return { nWith: a.length, nWithout: b.length, daysWith: days(a), daysWithout: days(b), with: mean(a.map(p => p.y)), without: mean(b.map(p => p.y)), gap: sum / weight, groups, used, a, b }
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

// Are there enough days to ask this at all? Known from the days alone, before any answer.
export function enough(c, from, to) {
  const all = c.pairs(from, to), days = [...new Set(all.map(p => p.date))].sort(), split = days[foundOnDays(days.length) - 1], m = matched(split ? all.filter(p => p.date <= split) : [])
  return m.daysWith >= CHECK.minSide && m.daysWithout >= CHECK.minSide
}
// cands: [{ id, main, min, pairs: (from, to) => rows, also?, …anything }]. from/to inclusive.
// `also(from, to)`: the same thing grouped another way, which must agree.
// → { kept: [cand + first, later, split], past: [the same, contradicted lately],
//     dropped: [{ id, why, … }], tried }
export function judge(cands, { from, to, recentFrom }) {
  const tried = [], dropped = []
  for (const c of cands) {
    const all = c.pairs(from, to), days = [...new Set(all.map(p => p.date))].sort(), split = days[foundOnDays(days.length) - 1]
    const m = matched(split ? all.filter(p => p.date <= split) : [])
    if (m.daysWith < CHECK.minSide || m.daysWithout < CHECK.minSide) { dropped.push({ id: c.id, why: 'too few comparable days', nWith: m.daysWith, nWithout: m.daysWithout, days: days.length }); continue }
    tried.push({ c, m, split, all, rest: all.filter(p => p.date > split), p: shuffled(m), spread: sd(m.used.map(p => p.y)) || 1e-9 })
  }
  const lucky = new Set([true, false].flatMap(main => [...stepUp(tried.filter(t => !!t.c.main === main), CHECK.fdr / 2)])), kept = [], past = []
  for (const t of tried) {
    const { c, m, p, split } = t, no = (why, more = {}) => dropped.push({ id: c.id, why, p, gap: m.gap, nWith: m.nWith, nWithout: m.nWithout, ...more })
    if (!lucky.has(t)) { no('could be luck, for the number of comparisons tried'); continue }
    if (Math.abs(m.gap) < c.min || Math.abs(m.gap) / t.spread < CHECK.minSd) { no('too small to matter'); continue }
    // What's shown has to point the same way as what was tested.
    const side = Math.sign(m.gap), shown = (g) => Math.sign(mean(g.a.map(p => p.raw ?? p.y)) - mean(g.b.map(p => p.raw ?? p.y)))
    if (shown(m) !== side) { no('depends on the kind of day'); continue }
    if (c.also) { const o = matched(c.also(from, to)); if (o.nWith >= CHECK.minSide && o.nWithout >= CHECK.minSide && o.gap * side < Math.abs(m.gap) * CHECK.keep) { no('what kind of task it was explains it'); continue } }
    const l = matched(t.rest), later = { gap: l.gap, nWith: l.nWith, nWithout: l.nWithout }
    if (l.daysWith < CHECK.holdSide || l.daysWithout < CHECK.holdSide) { no('not enough later days to check it yet', { later }); continue }
    const pLater = shuffled(l, { side }), out = { ...c, split, all: t.all, first: { ...m, p }, later: { ...l, p: pLater }, spread: t.spread }
    if (Math.sign(l.gap) !== side || shown(l) !== side || Math.abs(l.gap) < Math.abs(m.gap) * CHECK.keep || pLater > CHECK.holdP) { no('didn’t hold on later days', { later: { ...later, p: pLater } }); continue }
    const near = l.used.filter(x => x.date >= recentFrom), on = near.filter(x => x.x), off = near.filter(x => !x.x)
    if (on.length >= CHECK.recentSide && off.length >= CHECK.recentSide && Math.sign(mean(on.map(x => x.y)) - mean(off.map(x => x.y))) === -side) { no('the last two weeks went the other way', { later }); past.push(out); continue }
    kept.push(out)
  }
  return { kept, past, dropped, tried: tried.length }
}
