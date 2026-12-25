// What goes with what, across every part of life: each thing a day can hold
// against each way a day can go, the same day and the next, and each two
// things together. All of them are judged in one batch (lib/evidence/checks.js),
// so trying more raises the bar for all.
import { kindOf } from './days.js'
import { moments, changes, clock } from './moments.js'
import { shift } from './episodes.js'
import { judge, matched, foundOnDays, enough, CHECK } from './checks.js'

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export const BLOCK = 28, LOOK_BACK = 120
// The first day looked at. It moves once every 4 weeks.
export function firstDay(today) {
  const day = Math.floor(Date.parse(shift(today, -LOOK_BACK) + 'T12:00:00Z') / 86400000)
  return shift('1970-01-01', day - (day % BLOCK))
}
// The questions asked first: sleep, work, exercise and how much was planned, on
// how you felt and what got ticked. Picked because each is something a person
// can plan around and most have the most records, before looking at any.
const MAIN = new Set(['sleep>mood', 'sleep>energy', 'sleep>follow', 'work>mood', 'work>energy', 'work>follow', 'load>mood', 'load>follow', 'moved>mood', 'moved>energy'])
const PAIRED = ['sleep', 'work', 'moved', 'load']   // two at once only among these: every pair tried raises the bar for all

export function patterns(table, eps, { today }) {
  const { dates, causes, results, work } = table, first = firstDay(today), to = shift(today, -1), cands = []
  // Split at your own middle, from the earlier of the days that have it.
  const sides = causes.map(c => {
    const have = dates.filter(d => d >= first && c.by.has(d)), v = have.slice(0, foundOnDays(have.length)).map(d => c.by.get(d))
    if (v.length < CHECK.minSide * 2) return null
    const step = c.step || 15, cut = c.cut ? Math.round(median(v) / step) * step : 0
    return { ...c, cutAt: cut, x: (d) => { const n = c.by.get(d); return n == null ? null : c.under ? +(n < cut) : +(n > cut) } }
  }).filter(Boolean)
  const make = (parts, o, lag) => {
    const byWork = !parts.some(c => c.key === 'work')
    return { id: `${parts.map(c => c.key).join('+')}>${o.key}:${lag}`, parts, outcome: o, lag, main: !lag && parts.length === 1 && MAIN.has(`${parts[0].key}>${o.key}`), min: o.min, order: lag || parts.every(c => c.order === 'before') ? 'before' : 'same day',
      pairs: (from, to) => dates.filter(d => d >= from && d <= to).flatMap(d => {
        const y = o.by.get(d), xs = parts.map(c => c.x(lag ? shift(d, -lag) : d))
        return y == null || xs.some(x => x == null) ? [] : [{ date: d, y, x: +xs.every(x => x === 1), xs, kind: kindOf(d, work, { byWork }) }]
      }) }
  }
  // Two that come from the same ticks would go together whatever happened.
  const linked = (c, o, lag) => c.key === o.key || (!lag && c.logs && o.logs)
  for (const o of results) for (const lag of [0, 1]) {
    const usable = sides.filter(c => !linked(c, o, lag) && !(lag && !['work', 'moved', 'coffee'].includes(c.key)))
    for (const c of usable) cands.push(make([c], o, lag))
    // Two at once only when they're from different parts of life.
    if (!lag) usable.forEach((a, i) => usable.slice(i + 1).forEach(b => { if (a.blob !== b.blob && PAIRED.includes(a.key) && PAIRED.includes(b.key)) cands.push(make([a, b], o, lag)) }))
  }
  // When there are enough days with ratings before and after something, that's the
  // question to ask. The day's average can't tell "climbed, then felt better" from
  // "felt low, then climbed", so it isn't asked as well.
  const change = changes(eps, { from: first }), asked = new Set(change.filter(c => enough(c, first, to)).map(c => c.parts[0].key))
  for (let i = cands.length - 1; i >= 0; i--) if (cands[i].outcome.key === 'mood' && !cands[i].lag && cands[i].parts.some(c => asked.has(c.key))) cands.splice(i, 1)
  cands.push(...change, ...moments(eps, { from: first }), ...clock(eps, { from: first, today }))
  const r = judge(cands, { from: first, to, recentFrom: shift(today, -CHECK.recent) })
  // Two together is only worth saying when it beats each one alone, on the same days.
  const kept = r.kept.filter(k => {
    if (k.parts.length < 2) return true
    const ps = k.all, beats = [0, 1].every(i => { const alone = matched(ps.filter(p => p.xs[i] === 1)); return alone.nWith >= 3 && alone.nWithout >= 3 && Math.sign(alone.gap) === Math.sign(k.first.gap) && Math.abs(alone.gap) >= Math.abs(k.first.gap) / 2 })
    if (!beats) r.dropped.push({ id: k.id, why: 'one of the two explains it alone', nWith: k.first.nWith, nWithout: k.first.nWithout })
    return beats
  })
  // One of several songs (or apps) going with better ratings makes the others look
  // worse. That's one finding, said once: the surest of the set.
  const rankOf = (k) => [k.first.p, -Math.abs(k.first.gap), k.id], before = (a, b) => { const x = rankOf(a), y = rankOf(b), i = x.findIndex((v, i) => v !== y[i]); return i >= 0 && x[i] < y[i] }
  const out = kept.filter(k => {
    const twin = k.set && kept.find(o => o !== k && o.set === k.set && before(o, k))
    if (twin) { r.dropped.push({ id: k.id, why: `the other side of ${twin.id}`, nWith: k.first.nWith, nWithout: k.first.nWithout }); return false }
    const better = kept.find(o => o !== k && o.outcome === k.outcome && (o.parts.length > k.parts.length ? k.parts.every(c => o.parts.includes(c)) : o.parts.length === 1 && k.parts.length === 1 && o.parts[0] === k.parts[0] && o.first.p < k.first.p))
    if (better) r.dropped.push({ id: k.id, why: `said by ${better.id}`, nWith: k.first.nWith, nWithout: k.first.nWithout })
    return !better
  })
  return { found: out.map(k => finding(k, { first, today })), past: r.past.map(k => ({ ...finding(k, { first, today }), past: true, note: 'This held when it was checked, but the last two weeks went the other way.' })), dropped: r.dropped, tried: r.tried, possible: cands.length }
}

function finding(k, { first, today }) {
  const { split, parts, outcome, lag, later: g } = k, blobs = [...new Set([...parts.map(c => c.blob), outcome.blob])]
  const when = k.say ? '' : `${lag ? 'The day after' : parts[0].key === 'sleep' ? 'After' : 'On'} ${parts.map(c => c.on(c.cutAt)).join(' and ')}`
  const day = (list) => [...new Set(list.map(p => p.date))].sort(), more = (k.more || outcome.more)?.(g) || {}
  return {
    id: k.id, family: k.family || (k.say ? 'sequence' : parts.length > 1 ? 'combination' : lag || k.order === 'before' ? 'sequence' : 'pattern'), kind: 'pattern', blobs, about: [...parts.map(c => c.key), outcome.key],
    say: k.say ? k.say(g) : `${when}, ${outcome.say(g)}.`,
    note: `${k.note ? k.note + ' ' : ''}Found in the days up to ${split}, and still so on the days since. ${k.order === 'before' ? 'That came first.' : 'Bloom can’t tell which came first.'} It doesn’t show that one caused the other.`,
    evidence: { from: shift(split, 1), to: shift(today, -1), n: g.daysWith + g.daysWithout, nWith: g.daysWith, nWithout: g.daysWithout, with: g.with, without: g.without, p: g.p, dates: { with: day(g.a), without: day(g.b) },
      compared: k.compared || 'Each day only with others of its own kind, a work day or a day off, from the same two weeks. Days with a record missing, or nothing like them to compare with, are left out.', ...more,
      foundOn: { from: first, to: split, nWith: k.first.daysWith, nWithout: k.first.daysWithout, with: k.first.with, without: k.first.without, p: k.first.p }, sources: [...new Set([...parts.map(c => c.source), outcome.source])], order: k.order },
    size: Math.min(1, Math.abs(g.gap) / k.spread / 2), sure: Math.min(1, (g.daysWith + g.daysWithout) / 30), when: shift(today, -1),
  }
}
