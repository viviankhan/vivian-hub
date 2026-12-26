// What came right before a rating and what came after it. The time order is
// real here. Three kinds, each one row a day on each side:
//
//   changes   two mood ratings on one day, and what you did in between. Each
//             change starts from that day's own rating, so a good week or a bad
//             one can't pass for a pattern, and a few well-rated days are enough.
//   moments   songs and apps in the 2 hours before a rating, and after it
//   clock     what got ticked on one day, planned early against planned late
import { rated, beside, under } from '../ratingWords.js'
import { inUse, isPlan } from './days.js'
import { isMove } from './move.js'
import { perDay } from './checks.js'
import { dayKey } from '../study.js'
const HOUR = 3600000
export const WINDOW = 2 * HOUR, TOP = 4, TIMES = 10   // the 4 most frequent of each, if there at least 10 times
export const APART = [0.5 * HOUR, 8 * HOUR]           // two ratings closer than this are one mood; further apart, too much else happened
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sum = (a) => a.reduce((x, y) => x + y, 0)
const pct = (v) => `${Math.round(v * 100)}%`
const moods = (eps, from) => eps.filter(e => e.kind === 'rating' && e.value.mood != null && e.date >= from).sort((a, b) => a.at - b.at)
const mood = { key: 'mood', blob: 'mind', source: 'your check-ins' }

export function moments(eps, { from }) {
  const ratings = moods(eps, from), out = []
  if (ratings.length < 16) return out
  // Your own middle, of the earlier half.
  const mid = median(ratings.slice(0, ratings.length >> 1).map(r => r.value.mood))
  // The same time of day, in the same 4 weeks.
  const kind = (r) => `${new Date(r.at).getHours() < 15 ? 'day' : 'evening'}|${Math.floor(r.at / (28 * 24 * HOUR))}`
  for (const [type, keyOf, name, was, other] of [['play', e => e.key, e => `“${e.what}” by ${e.by}`, 'played', 'other music'], ['app', e => e.what, e => e.what, 'open', 'other apps']]) {
    const all = eps.filter(e => e.kind === type && e.date >= from).sort((a, b) => a.at - b.at), count = new Map()
    for (const e of all) count.set(keyOf(e), { n: (count.get(keyOf(e))?.n || 0) + 1, e })
    const top = [...count].filter(([, v]) => v.n >= TIMES).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, TOP)
    const seen = (a, b) => all.filter(e => e.at >= a && e.at < b).map(keyOf)
    const near = new Map(ratings.map(r => [r.id, { before: seen(r.at - WINDOW, r.at), after: seen(r.at, r.at + WINDOW) }]))
    const part = (k) => ({ key: `${type}:${k}`, blob: 'mind', source: type === 'play' ? 'plays your music service recorded' : 'app openings your phone reported' })
    const compared = `Ratings at the same time of day, in the same 4 weeks. A rating with ${type === 'play' ? 'no music' : 'no app'} recorded near it is left out, since that can’t be told from a time it wasn’t being recorded.`
    for (const [k, { e }] of top) {
      const rows = (side, a, b) => ratings.filter(r => r.date >= a && r.date <= b && near.get(r.id)[side].length)
      out.push({ id: `${type}:${k}>mood:before`, set: `${type}>mood`, parts: [part(k)], outcome: mood, lag: 0, order: 'before', min: 0.4, compared,
        pairs: (a, b) => perDay(rows('before', a, b).map(r => ({ date: r.date, y: r.value.mood, x: +near.get(r.id).before.includes(k), kind: kind(r) }))),
        say: (g) => `With ${name(e)} ${was} in the 2 hours before, your mood was ${rated(g.with)} on average, compared with ${beside(g.without, g.with)} after ${other}.` })
      out.push({ id: `mood>${type}:${k}:after`, set: `mood>${type}`, parts: [mood], outcome: part(k), lag: 0, order: 'before', min: 0.25, compared,
        pairs: (a, b) => perDay(rows('after', a, b).map(r => ({ date: r.date, y: +near.get(r.id).after.includes(k), x: +(r.value.mood > mid), kind: kind(r) }))),
        say: (g) => `In the 2 hours after a mood rating above ${under(mid)}, ${name(e)} was ${was} ${pct(g.with)} of the time, compared with ${pct(g.without)} after lower ones.` })
    }
  }
  return out
}

// When something was done: its own times, else when it was ticked, if that was
// the same day. Ticked in bulk at night, it says nothing about the afternoon.
const when = (e) => (e.actual?.end != null ? e.actual.end : e.tickedAt && dayKey(e.tickedAt) === e.date ? e.tickedAt : null)
// y less what the columns of X predict: ordinary least squares, one column at a time until settled.
function adjust(y, X) {
  let r = y.map(v => v - mean(y)); const C = X.map(c => c.map(v => v - mean(c)))
  for (let i = 0; i < 20; i++) for (const c of C) { const v = sum(c.map(x => x * x)); if (v) { const k = sum(c.map((x, j) => x * r[j])) / v; r = r.map((e, j) => e - k * c[j]) } }
  return r
}

export function changes(eps, { from }) {
  const ratings = moods(eps, from), gaps = []
  for (let i = 1; i < ratings.length; i++) { const a = ratings[i - 1], b = ratings[i]; if (a.date === b.date && b.at - a.at >= APART[0] && b.at - a.at <= APART[1]) gaps.push({ a, b, date: a.date, was: a.value.mood, now: b.value.mood }) }
  if (gaps.length < 16) return []
  const did = eps.filter(e => ['task', 'time', 'step'].includes(e.kind) && e.status === 'done' && e.date >= from), byDay = new Map()
  for (const e of did) byDay.set(e.date, [...(byDay.get(e.date) || []), e])
  const rated = new Set(gaps.map(g => g.date))
  const most = (f) => { const m = new Map(); for (const d of rated) for (const k of new Set((byDay.get(d) || []).flatMap(f))) m.set(k, (m.get(k) || 0) + 1); return [...m].filter(([, n]) => n >= TIMES).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k) }
  const goals = most(e => (e.purpose ? [e.purpose.id] : [])).slice(0, 3), people = most(e => (e.who || []).map(p => p.name)).slice(0, 2), goalName = (id) => did.find(e => e.purpose?.id === id).purpose.name
  const list = [
    { part: { key: 'moved', blob: 'body' }, is: e => isMove(e.what), what: 'exercise' },
    ...goals.map(id => ({ part: { key: 'for:' + id, blob: 'goals' }, is: e => e.purpose?.id === id, what: `something for ${goalName(id)}` })),
    ...people.map(n => ({ part: { key: 'who:' + n, blob: 'mind' }, is: e => (e.who || []).some(p => p.name === n), what: `something with ${n} in it` })),
  ]
  const off = (d) => ([0, 6].includes(new Date(d + 'T12:00:00').getDay()) ? 'off' : 'work')
  return list.map(({ part, is, what }) => ({
    id: `${part.key}>mood:change`, family: 'change', main: true, parts: [{ ...part, source: 'what you ticked or logged, and when' }], outcome: mood, lag: 0, order: 'before', min: 0.4,
    compared: 'Each change is from one mood rating to the next on the same day, 30 minutes to 8 hours apart. A low rating mostly rises by itself and a high one falls, so changes are compared after allowing for where they started and the time of day. A day counts once on each side.',
    pairs: (a, b) => {
      const rows = gaps.filter(g => g.date >= a && g.date <= b).flatMap(g => {
        const t = (byDay.get(g.date) || []).filter(is).map(when)
        const x = t.some(v => v != null && v > g.a.at && v <= g.b.at) ? 1 : t.some(v => v == null) ? null : 0   // done, but no telling when
        return x == null ? [] : [{ ...g, x }]
      })
      if (rows.length < 8) return []
      const h = rows.map(g => new Date(g.a.at).getHours()), y = adjust(rows.map(g => g.now - g.was), [rows.map(g => g.was), h, h.map(v => v * v)])
      return perDay(rows.map((g, i) => ({ date: g.date, x: g.x, raw: g.now - g.was, y: y[i], kind: off(g.date) })))
    },
    more: (g) => ({ times: { with: sum(g.a.map(p => p.times)), without: sum(g.b.map(p => p.times)) } }),
    say: (g) => { const w = mean(g.a.map(p => p.raw)), o = mean(g.b.map(p => p.raw)), move = (v) => (Math.abs(v) < 0.05 ? 'stayed about the same' : `${v > 0 ? 'rose' : 'fell'}${Math.abs(v) < 0.5 ? ' a little' : ''}`)
      return `Your mood rating ${move(w)} on average when you’d ticked ${what} since the one before it that day (${g.daysWith} days), and ${move(o)} when you hadn’t (${g.daysWithout} days).` },
  }))
}

// Planned before noon against planned from 5 PM, only on days that had both, so
// a day is compared with itself. The two may hold different kinds of task, so
// it also has to be true within tasks of one goal or label.
const EARLY = 12, LATE = 17
export function clock(eps, { from, today }) {
  const byDay = new Map()
  for (const e of eps) if (e.date >= from && e.date < today) byDay.set(e.date, [...(byDay.get(e.date) || []), e])
  const rows = [...byDay].flatMap(([date, l]) => (inUse(l, isPlan) ? l.filter(e => isPlan(e) && e.planned?.at).flatMap(e => { const h = new Date(e.planned.at).getHours(); return h >= EARLY && h < LATE ? [] : [{ date, x: +(h < EARLY), y: +(e.status === 'done'), kind: date, sort: e.purpose?.id || e.cats?.[0] || 'none' }] }) : []))
  const within = (a, b) => rows.filter(r => r.date >= a && r.date <= b), at = (g, x) => { const d = new Set((x ? g.a : g.b).map(p => p.date)), l = rows.filter(r => d.has(r.date) && r.x === x); return [l.filter(r => r.y).length, l.length] }, share = ([a, b]) => pct(a / b)
  return [{ id: 'clock>follow', family: 'works', main: true, parts: [{ key: 'clock', blob: 'goals', source: 'planned tasks' }], outcome: { key: 'follow', blob: 'goals', source: 'your ticks' }, lag: 0, order: 'before', min: 0.15,
    pairs: (a, b) => perDay(within(a, b)), also: (a, b) => within(a, b).map(p => ({ ...p, kind: p.sort })),
    note: 'What’s planned early may differ from what’s planned late in ways Bloom can’t see.',
    compared: 'Each day only with itself, on days that had both. Tasks of the same goal or label had to agree.',
    more: (g) => ({ tasks: { with: at(g, 1), without: at(g, 0) }, how: 'The share is every task on those days added up. Each day counted once in the check, with its own two shares.' }),
    say: (g) => `On days with both, you checked off more ${g.gap > 0 ? 'of what was planned before noon than from 5 PM on' : 'of what was planned from 5 PM on than before noon'}: ${share(at(g, g.gap > 0 ? 1 : 0))} vs ${share(at(g, g.gap > 0 ? 0 : 1))}.` }]
}
