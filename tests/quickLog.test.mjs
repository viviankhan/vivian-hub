// One tap on a face or a condition, and the details added after (src/lib/quickLog.js).
import * as Q from '../src/lib/quickLog.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n    got ${JSON.stringify(a)}\n    want ${JSON.stringify(b)}`) }
const at = (d, h, m = 0, s = 0) => new Date(2026, 11, d, h, m, s).toISOString()
const now = new Date(2026, 11, 10, 15, 42)

console.log('\n— what the message says —')
const ci = (over = {}) => ({ id: 'ci-1', date: '2026-12-10', ts: at(10, 15, 42, 17), mood: 4, emotions: [], note: '', photos: [], ...over })
eq('the face and the time', Q.savedWords({ checkin: ci(), now }), 'Good, 3:42 PM')
eq('a stretch says both ends', Q.savedWords({ checkin: ci({ endTs: at(10, 16, 30) }), now }), 'Good, 3:42 PM to 4:30 PM')
eq('yesterday is named', Q.savedWords({ checkin: ci({ ts: at(9, 14) }), now }), 'Good, yesterday 2:00 PM')
eq('an older day by its date', Q.savedWords({ checkin: ci({ ts: at(4, 14) }), now }), 'Good, Dec 4, 2:00 PM')
eq('a condition by its name, one moment is one time', Q.savedWords({ episodes: [{ effectId: 'a', start: at(10, 9), end: at(10, 9) }], effects: [{ id: 'a', name: 'Migraine' }], now }), 'Migraine, 9:00 AM')
{
  const three = ['a', 'b', 'c'].map(effectId => ({ effectId, start: at(10, 9), end: null })), effects = [{ id: 'a', name: 'Migraine' }, { id: 'b', name: 'Tired' }]
  eq('two by name', Q.savedWords({ episodes: three.slice(0, 2), effects, now }), 'Migraine and Tired, 9:00 AM')
  eq('more are counted', [Q.savedWords({ episodes: three, effects, now }), Q.savedWords({ checkin: ci({ ts: at(10, 9) }), episodes: three, effects, now })], ['3 conditions, 9:00 AM', 'Good and 3 conditions, 9:00 AM'])
}

console.log('\n— details go on the same entry —')
const mood = (over = {}) => ({ mood: 4, fine: 4, health: null, energy: null, emotions: [], note: '', photos: [], ...over })
const base = { checkins: [ci({ via: 'check-in' }), ci({ id: 'ci-0' })], episodes: [], checkinId: 'ci-1', date: '2026-12-10' }
let out = Q.applyDetails({ ...base, mood: mood({ note: ' slept well ', energy: 3, health: 4 }), times: { start: '15:42', end: '' } })
eq('no second entry', out.checkins.length, 2)
eq('its words, health and energy are kept, and where it came from', [out.checkins[0].note, out.checkins[0].health, out.checkins[0].energy, out.checkins[0].energyPicked, out.checkins[0].via], ['slept well', 4, 3, true, 'check-in'])
eq('a time left alone keeps its second', out.checkins[0].ts, at(10, 15, 42, 17))
eq('the other entry is untouched', out.checkins[1], base.checkins[1])
out = Q.applyDetails({ ...base, mood: mood({ mood: 2, fine: 2.4 }), times: { start: '14:00', end: '15:30' } })
eq('the face and both times can change', [out.checkins[0].mood, out.checkins[0].moodFine, out.checkins[0].ts, out.checkins[0].endTs], [2, 2.4, at(10, 14), at(10, 15, 30)])
eq('and it opens again on what was saved', Q.draftFrom(JSON.parse(JSON.stringify(out.checkins[0]))), { mood: 2, fine: 2.4, health: null, energy: null, emotions: [], note: '' })
out = Q.applyDetails({ ...base, checkins: [ci({ photos: ['p1'], energy: 3 })], mood: mood({ photos: ['x'] }), savePhotos: p => p.map(x => 'saved-' + x) })
eq('photos add to the ones there, and an old unanswered energy stays unanswered', [out.checkins[0].photos, 'energyPicked' in out.checkins[0]], [['p1', 'saved-x'], false])

const cond = (effectId, over = {}) => ({ effectId, intensity: null, note: '', photos: [], ...over })
out = Q.applyDetails({ ...base, checkins: [ci({ date: '2026-12-09', ts: at(9, 14) })], date: '2026-12-09', mood: mood(), conditions: [cond('a', { intensity: 6, note: ' left side ' }), cond('b')], times: { start: '14:00', end: '' } })
eq('conditions added there each keep their own, at its time', out.episodes.map(e => [e.effectId, e.start, e.end, e.intensity, e.note]).sort(), [['a', at(9, 14), at(9, 14), 6, 'left side'], ['b', at(9, 14), at(9, 14), null, '']])
{
  const ids = (was, next) => Q.addedMoments(was, next).map(m => [m.checkin?.id || null, ...m.episodes.map(e => e.id)])
  const at = '2026-12-09T14:00:00.000Z', later = '2026-12-09T20:00:00.000Z'
  eq('what was added', ids({ checkins: [ci()], episodes: [] }, { checkins: [ci(), ci({ id: 'ci-9' })] }), [['ci-9']])
  eq('a mood and conditions saved together are one moment', ids({}, { checkins: [ci({ id: 'a', ts: at })], episodes: [{ id: 'e', effectId: 'fx-pain', start: '2026-12-09T14:00:00.004Z', end: null }, { id: 'f', effectId: 'b', start: '2026-12-09T14:00:00.005Z', end: null }] }), [['a', 'e', 'f']])
  eq('and so are conditions alone', ids({}, { episodes: [{ id: 'e', start: at }, { id: 'f', start: at }] }), [[null, 'e', 'f']])
  eq('then and now are two, earliest first', ids({}, { checkins: [ci({ id: 'now', ts: later }), ci({ id: 'then', ts: at })], episodes: [{ id: 'e', effectId: 'fx-pain', start: later, end: null }] }), [['then'], ['now', 'e']])
}

console.log(`\n${pass} passed, ${fail} failed\n`)
process.exit(fail ? 1 : 0)
