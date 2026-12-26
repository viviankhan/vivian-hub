// A symptom across a repeating dose, and what's kept between looks. All made up.
import { cycles, sparse, key, at, TODAY, DAYS7 } from './evidenceMonth.mjs'
import { findings, quietLine } from '../src/lib/evidence/findings.js'
import { makeKeeper, keepLast, readLast } from '../src/lib/evidence/kept.js'
import { CYCLE, slowDoses } from '../src/lib/evidence/doseCycle.js'
import { medAdherence } from '../src/lib/recall.js'
import { setCoverage, clearCoverage } from '../src/lib/coverage.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)) } }
const cyc = (r) => r.all.filter(f => f.family === 'cycle'), count = (o, n = 20) => { let k = 0; for (let s = 1; s <= n; s++) k += cyc(findings(cycles({ seed: s, ...o }))).length > 0; return k }
const lots = { perWeek: 4, confirm: 0.8, checkins: 0.8 }

const real = findings(cycles({ seed: 4, n: 12, effect: 2.5, ...lots })), f = cyc(real)[0], e = f?.evidence
ok('a dose that is a step in a daily medicine is found, with its own interval', slowDoses(real.episodes).length === 1 && slowDoses(real.episodes)[0].every === 7 && slowDoses(real.episodes)[0].name === 'Zentrol')
ok('said in cycles, on the scale it was recorded on, with no cause', /^In \d+ cycles with entries to compare, shoulder pain was rated higher (in the day before Zentrol was due than earlier in the cycle|once 6 days or more had passed since a confirmed dose of Zentrol than in the days soon after it) \([\d.]+ vs [\d.]+ of 10\)\.$/.test(f?.say) && !/because|causes|wear|flare|%/.test(f.say), f?.say)
ok('one finding for a symptom, not one for each question', cyc(real).length === 1)
ok('behind it: cycles, dates, coverage, scale, what else differed, and which doses were confirmed', e && e.n >= CYCLE.min && e.cycles.length === e.n && e.dates.with.length === e.nWith && /cycles|confirmed doses/.test(e.coverage) && /unknown/.test(e.denominator) && e.doses.due >= e.doses.timed && Array.isArray(e.differs), e)
ok('every due day on one weekday: it says these can’t be told apart', e?.sameWeekday === true && /^Every due day here is the same day of the week, so these records can’t tell/.test(f.note))
{
  const seven = count({ n: 12, weekday: DAYS7.indexOf(DAYS7[(new Date(key(3) + 'T12:00:00').getDay())]), ...lots }), ten = count({ n: 12, every: 10, weekday: 4, ...lots })
  ok('a bad weekday alone looks the same for a weekly dose, which is why it’s said; for one every 10 days it isn’t found', seven >= 12 && ten <= 1, [seven, ten])
  ok('below 6 cycles nothing recurring is said', count({ n: 5, effect: 4, ...lots }) === 0)
  ok('nothing real, 8, 12 and 20 cycles as thin as real ones', [8, 12, 20].every(n => count({ n }) <= 2) && count({ n: 12, wander: 0.9 }) <= 2, [8, 12, 20].map(n => count({ n })))
  ok('real, when there’s enough to see it', count({ n: 12, effect: 2.5, ...lots }) >= 18 && count({ n: 20, effect: 2.5 }) >= 15, [count({ n: 12, effect: 2.5, ...lots }), count({ n: 20, effect: 2.5 })])
}
{
  const m = cycles({ seed: 4, n: 12, effect: 2.5, ...lots }), more = { ...m, data: { ...m.data, episodes: m.data.episodes.flatMap(x => [x, { ...x, id: x.id + 'b' }, { ...x, id: x.id + 'c' }]) } }
  const a = findings(more).all.find(x => x.id === f.id), b = findings(m).all.find(x => x.id === f.id); ok('the same day logged three times is one day', a?.evidence.nWith === b.evidence.nWith && a.evidence.n === b.evidence.n && Math.abs(a.evidence.with - b.evidence.with) < 1e-9)
  const none = findings({ ...m, data: { ...m.data, dayNotes: {}, completions: {} } }), s = cyc(none)[0]; ok('no dose confirmed: nothing about time since one, and none is filled in', !s || (s.id.endsWith(':due') && s.evidence.doses.taken === 0 && s.evidence.doses.unanswered > 0), s?.id)
  const apart = findings({ ...m, data: { ...m.data, effects: [...m.data.effects, { id: 'fy', name: 'Knee pain' }], episodes: m.data.episodes.map((x, i) => (i % 2 ? { ...x, effectId: 'fy' } : x)) } }); ok('two symptoms are never pooled', cyc(apart).every(x => !(/shoulder/.test(x.say) && /knee/.test(x.say))) && new Set(cyc(apart).map(x => x.set)).size === cyc(apart).length)
  const late = findings(cycles({ seed: 4, n: 14, effect: 2.5, late: 0.6, ...lots })), d = late.episodes.filter(x => x.kind === 'dose' && x.late > 86400000 * 0.5); ok('a dose taken days late keeps its own due day, and is taken', d.length > 0 && d.every(x => x.status === 'done' && x.takenAt - x.due === x.late && x.date === d.find(y => y.id === x.id).date))
}
// ── The day itself ──
{
  const dow = DAYS7[new Date(TODAY + 'T12:00:00').getDay()], given = (note, episodes = [], comp = {}) => ({ missing: 'no', today: TODAY, now: at(TODAY, 21), goals: [], data: { commitments: [], recurring: [{ id: 'm', label: '8:00 PM — Pills', freq: 'daily', startDate: key(20), subtasks: [{ id: 'z', text: 'Zentrol 25 mg', days: [dow] }] }], medIds: { m: true }, completions: comp, dayNotes: note ? { [`${TODAY}_m~z`]: note } : {}, exceptions: {}, checkins: [], effects: [{ id: 'fx', name: 'Upper body pain' }], episodes } }), day = (...a) => findings(given(...a))
  const pain = (v) => [{ id: 'p', effectId: 'fx', start: at(TODAY, 9), intensity: v }], away = day({ unavailable: true, unavailableReason: 'notWithMe' }), both = day(null, pain(6)), q = quietLine(away, { today: TODAY })
  ok('said you don’t have it: that, once, and nothing to do about it', away.body[0].say === 'Zentrol is scheduled today. You marked it unavailable.' && q.say === away.body[0].say && q.id.endsWith(TODAY))
  ok('both recorded today: both facts, and no more', both.body[0].say === 'You recorded upper body pain today (6 of 10). Zentrol, scheduled every 7 days, was due today.' && !cyc(both).length && !/miss|late|skip/.test(both.body[0].say), both.body[0]?.say)
  ok('a mild one, or an unanswered dose alone, isn’t worth a line', !day(null, pain(2)).all.length && !day(null).all.length && quietLine(day(null), { today: TODAY }) === null)
  const one = (n, c, log = []) => findings({ ...given(n, [], c), log }).episodes.find(x => x.kind === 'dose' && x.date === TODAY && x.what === 'Zentrol'), st = (n, c) => one(n, c, [{ id: 'l', date: TODAY, label: 'Zentrol 25 mg', storageKey: `${TODAY}_m~z` }]).status
  ok('skipped, can’t take, taken and no answer are four different things', [st({ skipped: true }), st({ unavailable: true }), st(null, { [`${TODAY}_m~z`]: true }), st(null, { [`${TODAY}_m`]: true })].join() === 'skipped,unavailable,done,unknown')
  const Z = `${TODAY}_m~z`, both2 = { [Z]: true, [`${TODAY}_m`]: true }, auto = one(null, both2), mine = one(null, both2, [{ id: 'l', date: TODAY, storageKey: Z }]), timed = one({ takenAt: new Date(at(TODAY, 20)).toISOString() }, both2)
  ok('a weekly step ticked along with its medicine isn’t a confirmed dose; one you tapped or gave a time for is', auto.status === 'unknown' && auto.withTask && mine.status === 'done' && !mine.withTask && timed.status === 'done' && !timed.withTask, [auto, mine, timed].map(x => x.status))
  ok('nor is it one after the medicine is unticked', one(null, { [Z]: true, [`${TODAY}_m`]: false }).status === 'unknown')
  const g = given(null, [], { [`${key(10)}_m`]: true }); delete g.data.recurring[0].startDate; const due = findings(g).episodes.filter(x => x.kind === 'dose')
  ok('no start date: due days begin with the first thing recorded, not months before', due.length > 10 && due.every(x => x.date >= key(10)), due[0]?.date)
  const all = [real, away, both].flatMap(r => r.all.map(x => x.say + (x.note || ''))).join(' '); ok('never advice about a dose', !/\bshould\b|double|take it now|catch up|stop taking|ask your|wear/i.test(all))
  const near = findings({ ...cycles({ seed: 4, n: 12, effect: 2.5, ...lots }) }); ok('a cycle is only for the quiet line on the days it’s about', !quietLine(near, { today: TODAY })?.id.startsWith('cycle:'))
}
// ── One rule for a dose, the one Ask and Health use ──
{
  const report = (i) => medAdherence({ ...i.data, log: i.log || [] }, at(key(27), 0), at(key(-1), 0), i.now), tally = (i) => {
    const eps = findings(i).episodes.filter(x => x.kind === 'dose' && x.date >= key(27) && x.date <= TODAY && !(x.date === TODAY && ['open', 'unknown'].includes(x.status) && !x.withTask))
    return report(i).every(r => { const l = eps.filter(x => x.series.replace(/~$/, '') === r.id), n = (f) => l.filter(f).length; return l.length === r.due && n(x => x.status === 'done') === r.taken && n(x => x.withTask) === r.unconfirmed.length && n(x => x.status === 'unknown' && !x.withTask) === r.unanswered.length && n(x => x.status === 'skipped') === r.skipped.length })
  }
  ok('the same doses, answered the same way, as Ask and Health', [1, 2, 3, 4, 5].every(seed => tally(cycles({ seed, ...lots })) && tally(sparse({ seed }))))
  const dow = (n) => DAYS7[new Date(key(n) + 'T12:00:00').getDay()], moved = { missing: 'no', today: TODAY, now: at(TODAY, 21), log: [], data: { recurring: [{ id: 'm', label: '8:00 PM — Pills', freq: 'daily', startDate: key(40), subtasks: [{ id: 'z', text: 'Zentrol 25 mg', days: [dow(3)] }] }], medIds: { m: true }, commitments: [], completions: {}, dayNotes: { [`${key(9)}_m~z`]: { skipped: true } }, exceptions: {}, checkins: [], effects: [], episodes: [] } }
  const z = (i) => findings(i).episodes.filter(x => x.kind === 'dose' && x.what === 'Zentrol' && x.date <= TODAY)
  ok('its day was changed: what you said stays on its own day, and no missed ones are made up', z(moved).map(x => `${x.date} ${x.status}`).join() === `${key(9)} skipped`, z(moved).map(x => `${x.date} ${x.status}`)); ok('and the two agree on that too', tally(moved))
  const copy = { ...moved, data: { ...moved.data, dayNotes: { [`${key(10)}_m~z`]: { skipped: true } }, commitments: [{ id: `occ-m-${key(3)}`, text: 'Pills', date: key(3), time: '21:00', done: false, subtasks: [{ id: 'z', text: 'Zentrol 25 mg', days: [dow(3)], done: true }] }] } }, one = z({ ...copy, log: [{ id: 'l', date: key(3), storageKey: `occ-m-${key(3)}~z` }] }).filter(x => x.date === key(3))
  ok('one changed day of a medicine keeps its weekly dose, once', one.length === 1 && one[0].status === 'done' && one[0].every === 7 && z(copy).find(x => x.date === key(3)).withTask, one)
}
// ── A history that was cut short ──
{
  const m = cycles({ seed: 4, n: 12, effect: 2.5, ...lots }), empty = (r) => ['all', 'body', 'mind', 'goals', 'across', 'past'].every(p => !r[p].length)
  const cut = findings({ ...m, missing: 'yes' }), wait = findings({ ...m, missing: 'reading' }); ok('cut short, or not read yet: nothing is said, and it says which', cut.held === 'yes' && wait.held === 'reading' && empty(cut) && empty(wait) && !real.held && quietLine(cut, { today: TODAY }) === null)
  const { missing: _, ...bare } = m; clearCoverage(); ok('it asks for itself, so nobody can forget to', findings(bare).held === 'reading')
  for (const n of ['completions', 'log', 'commitments', 'recurring_tasks', 'place_events']) setCoverage(n, { status: 'complete' })
  const k = makeKeeper(), whole = k(bare); ok('all in: the same findings', !whole.held && JSON.stringify(whole.all) === JSON.stringify(real.all))
  setCoverage('log', { status: 'partial' }); const less = k(bare); setCoverage('log', { status: 'complete' }); ok('one list is cut short while it’s open: held at once, and back when it’s whole', less.held === 'yes' && JSON.stringify(k(bare).all) === JSON.stringify(whole.all))
  setCoverage('kv:day_notes', { status: 'unknown' }); ok('a record that couldn’t be read counts too', findings(bare).held === 'yes'); clearCoverage()
  const box = { d: {}, getItem(x) { return this.d[x] ?? null }, setItem(x, v) { this.d[x] = v }, removeItem(x) { delete this.d[x] } }, me = { account: 'one', today: TODAY, box }
  keepLast(whole, me); const was = box.d.bloom_insights_last; keepLast(cut, me); ok('it never replaces what was saved from the whole history', box.d.bloom_insights_last === was)
}
// ── Another time zone: the clock moves, the due day stays the local one ──
{
  const m = cycles({ seed: 4, n: 12, effect: 2.5, ...lots }), a = findings(m).episodes.filter(x => x.kind === 'dose'); ok('a due day is the day where you are, at the time set', a.every(x => x.due == null || new Date(x.due).getHours() === 20))
  const night = findings({ ...m, data: { ...m.data, episodes: [{ id: 'n', effectId: 'fx', start: at(key(1), 23, 55), end: at(TODAY, 1), intensity: 5 }] } }).episodes.find(x => x.kind === 'symptom'); ok('pain that runs past midnight belongs to the day it began', night.date === key(1) && night.actual.mins === 65)
}
// ── Kept between looks ──
{
  const k = makeKeeper(), m = sparse(), time = (f) => { const t = performance.now(), r = f(); return [r, performance.now() - t] }
  findings(sparse({ seed: 9 })); const [a, t1] = time(() => k(m)), [b, t2] = time(() => k({ ...m, data: { ...m.data } })), today = { ...m, data: { ...m.data, checkins: [...m.data.checkins, { id: 'new', ts: new Date(at(TODAY, 11)).toISOString(), mood: 5, moodFine: 5 }] } }, [c, t3] = time(() => k(today))
  console.log(`  first ${t1.toFixed(0)} ms, nothing changed ${t2.toFixed(2)} ms, only today changed ${t3.toFixed(0)} ms`)
  ok('nothing changed: the very same result', a === b && t2 < 5); ok('only today changed: the same as working it all out', c !== a && JSON.stringify(c.all) === JSON.stringify(findings(today).all))
  const id = m.data.commitments.find(x => x.done && x.date < key(20)).id, undone = { ...m, data: { ...m.data, completions: { ...m.data.completions, [id]: false }, commitments: m.data.commitments.map(x => (x.id === id ? { ...x, done: false } : x)) } }; ok('a change to an earlier day is seen at once', JSON.stringify(k(undone).all) === JSON.stringify(findings(undone).all))
  const said = { ...m, corrections: { 'title:climbing': 'choir' } }; ok('so is a correction', JSON.stringify(k(said).all) === JSON.stringify(findings(said).all))
  const box = { d: {}, getItem(x) { return this.d[x] ?? null }, setItem(x, v) { this.d[x] = v }, removeItem(x) { delete this.d[x] } }, me = { account: 'one', today: TODAY, box }
  keepLast(a, me); const [last, t4] = time(() => readLast(me)); ok(`saved for the first moment after opening (${(box.getItem('bloom_insights_last').length / 1024).toFixed(0)} KB, ${t4.toFixed(1)} ms)`, last.across.length === a.across.length && last.saved && t4 < 10)
  ok('one you’ve put away since isn’t in it', readLast({ ...me, putAway: (x) => x === a.all[0].id }).across.concat(last.goals).filter(x => x.id === a.all[0].id).length <= 1 && !['body', 'mind', 'goals', 'across'].some(p => readLast({ ...me, putAway: (x) => x === a.all[0].id })[p].some(x => x.id === a.all[0].id)))
  ok('not for another account, and it’s gone after', readLast({ ...me, account: 'two' }) === null && box.getItem('bloom_insights_last') === null); keepLast(a, me); ok('nor on another day', readLast({ ...me, today: key(-1) }) === null)
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
