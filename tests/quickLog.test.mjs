// One tap on a face or a condition, and the details added after (src/lib/quickLog.js).
import * as Q from '../src/lib/quickLog.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n    got ${JSON.stringify(a)}\n    want ${JSON.stringify(b)}`) }
const at = (d, h, m = 0, s = 0) => new Date(2026, 11, d, h, m, s).toISOString()
const now = new Date(2026, 11, 10, 15, 42)

console.log('\n— which conditions show first —')
const fx = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, name: id.toUpperCase() }))
const ep = (effectId, end = at(9, 9)) => ({ id: `${effectId}-${Math.random()}`, effectId, start: at(9, 8), end })
eq('with nothing logged, your own order', Q.commonEffects(fx, []).map(f => f.id), ['a', 'b', 'c', 'd'])
eq('the ones logged most come first', Q.commonEffects(fx, [ep('f'), ep('f'), ep('c')]).map(f => f.id), ['f', 'c', 'a', 'b'])
eq('one still running, or removed, is left out', Q.commonEffects(fx.map(f => (f.id === 'b' ? { ...f, hidden: true } : f)), [ep('f', null), ep('b')]).map(f => f.id), ['a', 'c', 'd', 'e'])

console.log('\n— what the message says —')
const ci = (over = {}) => ({ id: 'ci-1', date: '2026-12-10', ts: at(10, 15, 42, 17), mood: 4, emotions: [], note: '', photos: [], ...over })
eq('the face and the time', Q.savedWords({ checkin: ci(), now }), 'Good, 3:42 PM')
eq('a stretch says both ends', Q.savedWords({ checkin: ci({ endTs: at(10, 16, 30) }), now }), 'Good, 3:42 PM to 4:30 PM')
eq('yesterday is named', Q.savedWords({ checkin: ci({ ts: at(9, 14) }), now }), 'Good, yesterday 2:00 PM')
eq('an older day by its date', Q.savedWords({ checkin: ci({ ts: at(4, 14) }), now }), 'Good, Dec 4, 2:00 PM')
eq('a condition by its name, one moment is one time', Q.savedWords({ episode: { start: at(10, 9), end: at(10, 9) }, effect: { name: 'Migraine' }, now }), 'Migraine, 9:00 AM')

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

const point = { id: 'ep-1', effectId: 'a', start: at(9, 14), end: at(9, 14), note: '', photos: [], intensity: null }
const cond = (over = {}) => ({ effectId: 'a', intensity: 6, note: 'left side', photos: [], ...over })
out = Q.applyDetails({ episodes: [point], epId: 'ep-1', date: '2026-12-09', condition: cond(), times: { start: '14:00', end: '' } })
eq('a condition kept as one moment stays one', [out.episodes.length, out.episodes[0].end, out.episodes[0].intensity, out.episodes[0].note], [1, at(9, 14), 6, 'left side'])
out = Q.applyDetails({ episodes: [point], epId: 'ep-1', date: '2026-12-09', condition: cond(), times: { start: '13:00', end: '' } })
eq('and moves whole', [out.episodes[0].start, out.episodes[0].end], [at(9, 13), at(9, 13)])
out = Q.applyDetails({ episodes: [point], epId: 'ep-1', date: '2026-12-09', condition: cond(), mood: mood({ mood: 2, fine: 2 }), times: { start: '14:00', end: '16:00' }, newId: () => 'ci-new' })
eq('given an end it is a stretch, and a mood added there goes at its time', [out.episodes[0].end, out.checkins.map(c => [c.id, c.date, c.ts, c.mood])], [at(9, 16), [['ci-new', '2026-12-09', at(9, 14), 2]]])
const running = { ...point, id: 'ep-2', end: null }
eq('one still going stays going', Q.applyDetails({ episodes: [running], epId: 'ep-2', date: '2026-12-09', condition: cond(), times: { start: '14:00', end: '' } }).episodes[0].end, null)
eq('ids of what was added', Q.addedIds({ checkins: [ci()], episodes: [] }, { checkins: [ci(), ci({ id: 'ci-9' })] }), { checkinId: 'ci-9', epId: null })

console.log(`\n${pass} passed, ${fail} failed\n`)
process.exit(fail ? 1 : 0)
