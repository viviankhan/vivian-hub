// What goes with what, across every part of life: each thing a day can hold
// against each way a day can go, the same day and the next, and each two
// things together. All of them are judged in one batch (lib/evidence/checks.js),
// so trying more raises the bar for all.
import { kindOf } from './days.js'
import { moments } from './moments.js'
import { shift } from './episodes.js'
import { judge, matched, CHECK } from './checks.js'

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export const BLOCK = 28, ENOUGH_LATER = 21, LOOK_BACK = 120

// Where "found on" ends and "checked on" begins. It moves once every 4 weeks,
// not daily: looking again each day would let a fluke in sooner or later.
export function splitDay(today) {
  const day = Math.floor(Date.parse(shift(today, -ENOUGH_LATER) + 'T12:00:00Z') / 86400000)
  return shift('1970-01-01', day - (day % BLOCK))
}

export function patterns(table, eps, { today }) {
  const { dates, causes, results, work } = table, split = splitDay(today), first = shift(today, -LOOK_BACK)
  const early = dates.filter(d => d <= split), cands = []
  // Split at your own middle, from the earlier days only.
  const sides = causes.map(c => {
    const v = early.map(d => c.by.get(d)).filter(x => x != null)
    if (v.length < CHECK.minSide * 2) return null
    const cut = c.cut ? Math.round(median(v) / 15) * 15 : 0
    return { ...c, cutAt: cut, x: (d) => { const n = c.by.get(d); return n == null ? null : c.under ? +(n < cut) : +(n > cut) } }
  }).filter(Boolean)
  const make = (parts, o, lag) => {
    const byWork = !parts.some(c => c.key === 'work')
    return { id: `${parts.map(c => c.key).join('+')}>${o.key}:${lag}`, parts, outcome: o, lag, min: o.min, order: lag || parts.every(c => c.order === 'before') ? 'before' : 'same day',
      pairs: (from, to) => dates.filter(d => d >= from && d <= to).flatMap(d => {
        const y = o.by.get(d), xs = parts.map(c => c.x(lag ? shift(d, -lag) : d))
        return y == null || xs.some(x => x == null) ? [] : [{ date: d, y, x: +xs.every(x => x === 1), xs, kind: kindOf(d, work, { byWork }) }]
      }) }
  }
  // Two that come from the same ticks would go together whatever happened.
  const linked = (c, o, lag) => c.key === o.key || (!lag && c.logs && o.logs)
  for (const o of results) for (const lag of [0, 1]) {
    const usable = sides.filter(c => !linked(c, o, lag) && !(lag && c.order === 'before'))
    for (const c of usable) cands.push(make([c], o, lag))
    // Two at once only when they're from different parts of life.
    if (!lag) usable.forEach((a, i) => usable.slice(i + 1).forEach(b => { if (a.blob !== b.blob) cands.push(make([a, b], o, lag)) }))
  }
  cands.push(...moments(eps, { from: first, split }))
  const r = judge(cands, { from: first, split, after: shift(split, 1), to: shift(today, -1), recentFrom: shift(today, -CHECK.recent) })
  // Two together is only worth saying when it beats each one alone, on the same days.
  const kept = r.kept.filter(k => {
    if (k.parts.length < 2) return true
    const ps = k.pairs(first, shift(today, -1)), beats = [0, 1].every(i => { const alone = matched(ps.filter(p => p.xs[i] === 1)); return alone.nWith >= 3 && alone.nWithout >= 3 && Math.sign(alone.gap) === Math.sign(k.first.gap) && Math.abs(alone.gap) >= Math.abs(k.first.gap) / 2 })
    if (!beats) r.dropped.push({ id: k.id, why: 'one of the two explains it alone', nWith: k.first.nWith, nWithout: k.first.nWithout })
    return beats
  })
  const out = kept.filter(k => {
    const better = kept.find(o => o !== k && o.outcome === k.outcome && (o.parts.length > k.parts.length ? k.parts.every(c => o.parts.includes(c)) : o.parts.length === 1 && k.parts.length === 1 && o.parts[0] === k.parts[0] && o.first.p < k.first.p))
    if (better) r.dropped.push({ id: k.id, why: `said by ${better.id}`, nWith: k.first.nWith, nWithout: k.first.nWithout })
    return !better
  })
  return { found: out.map(k => finding(k, { split, first, today })), dropped: r.dropped, tried: r.tried, possible: cands.length, split }
}

function finding(k, { split, first, today }) {
  const { parts, outcome, lag, later: g } = k, blobs = [...new Set([...parts.map(c => c.blob), outcome.blob])]
  const when = k.say ? '' : `${lag ? 'The day after one' : 'On days'} with ${parts.map(c => c.on(c.cutAt)).join(' and ')}`
  const day = (list) => list.map(p => p.date).sort()
  return {
    id: k.id, family: k.say ? 'sequence' : parts.length > 1 ? 'combination' : lag || k.order === 'before' ? 'sequence' : 'pattern', kind: 'pattern', blobs, about: [...parts.map(c => c.key), outcome.key],
    say: k.say ? k.say(g) : `${when}, ${outcome.say(g)} on other similar days.`,
    note: `Found in the days up to ${split}, and still so on the days since. ${k.order === 'before' ? 'That came first.' : 'Bloom can’t tell which came first.'} It doesn’t show that one caused the other.`,
    evidence: { from: shift(split, 1), to: shift(today, -1), n: g.nWith + g.nWithout, nWith: g.nWith, nWithout: g.nWithout, with: g.with, without: g.without, p: g.p, dates: { with: day(g.a), without: day(g.b) },
      foundOn: { from: first, to: split, nWith: k.first.nWith, nWithout: k.first.nWithout, with: k.first.with, without: k.first.without, p: k.first.p }, sources: [...new Set([...parts.map(c => c.source), outcome.source])], order: k.order },
    size: Math.min(1, Math.abs(g.gap) / k.spread / 2), sure: Math.min(1, (g.nWith + g.nWithout) / 30), when: shift(today, -1),
  }
}
