// How links hold over months, the days around them, and how they join (src/lib/threads.js).
import { chainsOf, monthsOf, salience, timingOf } from '../src/lib/threads.js'
import { gapOf, pairsFor, study } from '../src/lib/scientist.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const T = '2026-12-26', key = (i) => { const d = new Date(T + 'T12:00:00'); d.setDate(d.getDate() - i); return d.toLocaleDateString('en-CA') }
let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
// Wrote about an exam, and the next day a lower mood, and the day after that less energy.
const D = Array.from({ length: 300 }, (_, i) => ({ i, x: r() < .4 ? 1 : 0 })), at = (i) => D[i]?.x ?? 0
const table = D.map(d => ({ date: key(d.i), weekend: false, exam: d.x, mood: (at(d.i + 1) ? 2 : 4) + r() * .4, energy: (at(d.i + 2) ? 2 : 4) + r() * .4 })).reverse()
const T1 = (driver, outcome, lag, cut = null) => { const t = { id: `t:${driver}>${outcome}:${lag}`, driver, outcome, lag, cut }; return { ...t, ...gapOf(pairsFor(table, t)) } }
const a = T1('exam', 'mood', 1), b = T1('mood', 'energy', 1, 3)
{ const m = monthsOf(a, table, T); ok('a link that lasts is there every month it can be read', m.length >= 9 && m.every(x => x.way === 1), m)
  const turned = table.map(row => (row.date < key(100) ? { ...row, mood: 6 - row.mood } : row)), z = monthsOf(a, turned, T)
  ok('and the months it wasn’t so are said', z.some(x => x.way === 0) && z.at(-1).way === 1, z)
  ok('a steadier one of the same strength counts for more', salience(1, m) > salience(1, z)); ok('nothing recorded, no months', monthsOf(a, [], T).length === 0) }
{ const t = timingOf(a, table, T), top = t.reduce((x, y) => (y.size > x.size ? y : x)); ok('the days around it show when it comes', t.length === 5 && top.lag === 1 && t.find(x => x.lag === -1).size < .3, t) }
{ const c = chainsOf([a, b], table, T); ok('links join where one ends and the next starts, with the direction kept', c.length === 1 && c[0].way === -1 && c[0].days === 2, c.map(x => [x.id, x.way]))
  const broken = table.map(row => ({ ...row, energy: 3 + r() * .2 })); ok('not when the ends don’t go together in the days', chainsOf([a, b], broken, T).length === 0)
  ok('nor from one that didn’t hold up', chainsOf([{ ...a, verdict: 'dropped' }, b], table, T).length === 0) }
{ const t0 = Date.now(), now = Date.parse(T + 'T12:00:00'), checkins = D.map(d => ({ ts: new Date(Date.parse(key(d.i) + 'T20:00:00')).toISOString(), mood: at(d.i + 1) ? 2 : 4, energy: 3 })), journal = D.slice(1).map(d => ({ at: Date.parse(key(d.i) + 'T21:00:00'), text: d.x ? 'Qualifying exam again.' : r() < .5 ? 'Bus ride home.' : 'Quiet kitchen.' }))
  const p = study({ today: T, now, checkins, journal, data: { checkins }, entries: [] }, {}), e = p.theories.find(t => /exam/.test(t.driver) && t.outcome === 'mood')
  ok('from raw records: strongest, over months', e && e.months.length >= 9 && e.salience === Math.max(...p.theories.map(t => t.salience)), p.theories.map(t => [t.id, t.salience]))
  ok('the weaker ones are kept apart', Array.isArray(p.others) && p.others.every(o => !p.theories.some(t => t.driver === o.driver && t.outcome === o.outcome)))
  console.log('  took', Date.now() - t0, 'ms') }
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
