// The episodes, one row a day: what each day held and how it went, so days can
// be compared. A day with no record of something stays unknown. It is 0 only
// when that kind of thing was being recorded that day and this wasn't there.
//
// A column: { key, blob, on(cut) → what a day had, after "with", order, by: Map(date → number) }
//   blob    body | mind | goals: which part of life it belongs to
//   order   'before' (over before the day's ratings) or 'same day' (can't tell)
// An outcome also has `min` (smallest gap worth a word) and `say`.
import { shift, DAYS } from './episodes.js'
import { dur } from '../study.js'
import { MOVE } from '../scientist.js'

const COFFEE = /\b(coffee|espresso|latte|cappuccino|americano|cold brew|mocha|macchiato|flat white)\b/i
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const one = (v) => String(Math.round(v * 10) / 10)
export const FOLLOW_MIN = 2   // planned tasks a day needs before its share ticked says anything

// "Run" is exercise in "Run 5k" and "Run with Ann", not in "Run samples".
export const isMove = (s) => MOVE.test(String(s).replace(/\b(?:re-?)?run(?:ning)?\s+(?!with\b|at\b|in\b|on\b|around\b|by\b|to\b|outside\b|and\b|club\b|home\b|\d)\p{L}+/giu, ''))
// Was Bloom in use that day? A plan with no tick on a day with nothing else
// recorded may only mean it wasn't opened. The plans' own ticks don't count
// here: that would drop the days when nothing got ticked and keep the others.
export const inUse = (l, not = () => false) => l.some(e => !not(e) && (['rating', 'note', 'food', 'time', 'symptom'].includes(e.kind) || (['dose', 'task'].includes(e.kind) && ['done', 'skipped'].includes(e.status))))
export const isPlan = (e) => e.kind === 'task' && !e.routine && ['done', 'open', 'skipped'].includes(e.status)

export function dayColumns(eps, { today, days = DAYS - 1, workPlace = '' } = {}) {
  const dates = Array.from({ length: days }, (_, i) => shift(today, i - days)), on = new Map(dates.map(d => [d, []]))   // up to yesterday: today isn't over
  for (const e of eps) on.get(e.date)?.push(e)
  const col = (o, f) => ({ order: 'same day', ...o, by: new Map(dates.flatMap(d => { const v = f(on.get(d), d); return v == null || !Number.isFinite(v) ? [] : [[d, v]] })) })
  const did = (l) => l.filter(e => ['task', 'time'].includes(e.kind) && e.status === 'done'), plan = (l) => (inUse(l, isPlan) ? l.filter(isPlan) : [])
  const count = (f) => { const m = new Map(); for (const l of on.values()) for (const k of new Set(l.flatMap(f))) m.set(k, (m.get(k) || 0) + 1); return [...m].filter(([, n]) => n >= 10).sort((a, b) => b[1] - a[1]).map(([k]) => k) }

  // Minutes at work. A stop that never ended, or ran 20 hours, proves nothing.
  const w = String(workPlace || '').split(',')[0].trim().toLowerCase(), isWork = (e) => !!w && e.what.toLowerCase().includes(w)
  const stops = (l) => l.filter(e => e.kind === 'place'), sure = (e) => e.actual.mins != null && e.actual.mins < 1200
  const atWork = (l) => { const s = stops(l); if (!w || !s.length || s.some(e => isWork(e) && !sure(e))) return null; const at = s.filter(isWork); return at.length ? at.reduce((n, e) => n + e.actual.mins, 0) : s.filter(sure).reduce((n, e) => n + e.actual.mins, 0) >= 480 ? 0 : null }
  const work = col({ key: 'work', blob: 'goals', cut: true, on: (c) => `days with over ${dur(c)} at ${workPlace}`, source: 'where your phone checked in' }, atWork)

  const allSaid = eps.some(e => e.kind === 'night') && eps.every(e => e.kind !== 'night' || e.sure === 'said')
  const causes = [
    col({ key: 'sleep', blob: 'body', cut: true, under: true, order: 'before', on: (c) => `nights with under ${dur(c)} of ${allSaid ? 'sleep, by the times you gave' : 'phone inactivity'}`, source: 'when your phone went quiet, or the times you gave' }, l => l.find(e => e.kind === 'night')?.actual.mins),
    work,
    col({ key: 'load', blob: 'goals', cut: true, step: 1, order: 'before', on: (c) => `days with more than ${c} tasks planned`, source: 'planned tasks' }, l => plan(l).length || null),
    ...(eps.some(e => e.kind === 'event') ? [col({ key: 'events', blob: 'goals', cut: true, step: 1, order: 'before', on: (c) => `days with more than ${c} timed calendar event${c === 1 ? '' : 's'}`, source: 'your calendar' }, l => l.filter(e => e.kind === 'event' && e.at != null).length)] : []),
    col({ key: 'moved', blob: 'body', logs: true, on: () => 'days with exercise logged', source: 'what you ticked or logged' }, l => { const d = did(l); return d.length ? +d.some(e => isMove(e.what)) : null }),
    col({ key: 'coffee', blob: 'body', on: () => 'days with coffee logged', source: 'your food log' }, l => { const f = l.filter(e => e.kind === 'food'); return f.length ? +f.some(e => COFFEE.test(e.what)) : null }),
    ...count(l => (l.kind === 'app' ? [l.what] : [])).slice(0, 4).map(a => col({ key: 'app:' + a, blob: 'mind', cut: true, on: (c) => `days with ${a} open for over ${dur(c)}`, source: 'app openings your phone reported' }, l => { const x = l.filter(e => e.kind === 'app'); return x.length ? x.filter(e => e.what === a).reduce((n, e) => n + e.actual.mins, 0) : null })),
    ...count(e => (e.kind === 'task' && e.status === 'done' ? (e.who || []).map(p => p.name) : [])).slice(0, 4).map(n => col({ key: 'who:' + n, blob: 'mind', logs: true, on: () => `days with ${n} named in something you ticked`, source: 'what you ticked or logged' }, l => { const d = did(l); return d.length ? +d.some(e => (e.who || []).some(p => p.name === n)) : null })),
    ...count(e => (['task', 'time'].includes(e.kind) && e.status === 'done' && e.purpose ? [e.purpose.id] : [])).slice(0, 5).map(id => { const name = eps.find(e => e.purpose?.id === id).purpose.name; return col({ key: 'for:' + id, blob: 'goals', logs: true, on: () => `days with something ticked for ${name}`, source: 'what you ticked or logged' }, l => { const d = did(l); return d.length ? +d.some(e => e.purpose?.id === id) : null }) }),
  ]
  const rated = (key, blob, what) => col({ key, blob, min: 0.4, say: (g) => `${what} averaged ${g.gap < 0 ? 'lower' : 'higher'}: ${one(g.with)}/5 vs ${one(g.without)}/5`, source: 'your check-ins' }, l => { const v = l.filter(e => e.kind === 'rating' && e.value[key] != null).map(e => e.value[key]); return v.length ? mean(v) : null })
  const follow = col({ key: 'follow', blob: 'goals', logs: true, min: 0.15, source: 'planned tasks and your ticks' }, l => { const p = plan(l); return p.length >= FOLLOW_MIN ? p.filter(e => e.status === 'done').length / p.length : null })
  // The tasks themselves, so a share can be given as "9 of 20", not as an average of shares.
  follow.of = new Map(dates.map(d => { const p = plan(on.get(d)); return [d, [p.filter(e => e.status === 'done').length, p.length]] }))
  const ofAll = (ps) => ps.reduce(([a, b], p) => { const [x, y] = follow.of.get(p.date); return [a + x, b + y] }, [0, 0]), pct = ([a, b]) => `${Math.round(a / b * 100)}%`, share = (ps) => `${ps.filter(p => p.y).length} of ${ps.length} days`
  follow.say = (g) => `you checked off ${g.gap < 0 ? 'fewer' : 'more'} planned tasks: ${pct(ofAll(g.a))} vs ${pct(ofAll(g.b))}`
  follow.more = (g) => ({ tasks: { with: ofAll(g.a), without: ofAll(g.b) }, how: `The share is every task on those days added up. Each day counted once in the check, with its own share: ${Math.round(g.with * 100)}% on an average day with it, and ${Math.round(g.without * 100)}% without.` })
  // A symptom you logged on at least 8 days. No log on a day Bloom was in use counts as a day without.
  const sym = [...new Set(eps.filter(e => e.kind === 'symptom').map(e => e.what))].map(w => [w, new Set(eps.filter(e => e.kind === 'symptom' && e.what === w).map(e => e.date)).size]).filter(([, n]) => n >= 8).sort((a, b) => b[1] - a[1]).slice(0, 2)
    .map(([w]) => col({ key: 'sym:' + w, blob: 'body', min: 0.2, source: 'symptoms you logged', say: (g) => `you logged ${w.toLowerCase()} ${g.gap < 0 ? 'less' : 'more'} often: on ${share(g.a)} vs ${share(g.b)}` }, l => (l.some(e => e.kind === 'symptom' && e.what === w) ? 1 : inUse(l) ? 0 : null)))
  return { dates, causes, results: [rated('mood', 'mind', 'your mood rating'), rated('energy', 'body', 'your energy rating'), rated('body', 'body', 'your physical health rating'), follow, ...sym], work }
}

// A day's kind, for comparing like with like: a work day or not, by where the
// phone was, or by the calendar when that isn't known. With the two weeks it's in.
export function kindOf(date, work, { byWork = true } = {}) {
  const w = work.by.get(date), weekend = [0, 6].includes(new Date(date + 'T12:00:00').getDay())
  return `${byWork && w != null ? (w > 0 ? 'work' : 'off') : weekend ? 'off' : 'work'}|${Math.floor(Date.parse(date + 'T12:00:00Z') / 86400000 / 14)}`
}
