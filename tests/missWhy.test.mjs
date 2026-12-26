// Why something didn't get done, and when to ask (src/lib/missWhy.js).
import { guessWhy, nextWhy } from '../src/lib/missWhy.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const at = (h, m = 0, d = 15) => new Date(2026, 11, d, h, m).getTime(), D = '2026-12-15', iso = (...a) => new Date(at(...a)).toISOString()
const row = (id, title, s, e, x = {}) => ({ id, title, startMs: s, endMs: e, ...x })
const read = { id: 'read', date: D, title: 'Reading', startMs: at(17), endMs: at(17, 30), note: { notDone: true } }
const home = { key: 'home', name: 'Home', start: at(12), end: at(17, 12) }, trip = { key: null, trip: true, start: at(17, 12), end: at(17, 40) }
const g = (o = {}, m = read) => guessWhy(m, { now: at(18, 30), ...o })
// What the day already says.
ok('left soon after: short on time, and says what it saw', g({ stops: [home, trip] })?.id === 'short' && g({ stops: [home, trip] }).say === 'You’d left Home by 5:12 PM.', g({ stops: [home, trip] }))
ok('not when you left hours later, or were gone before it', !g({ now: at(22), stops: [{ ...home, end: at(20) }, { ...trip, start: at(20) }] }) && !g({ stops: [{ ...home, end: at(16) }, { ...trip, start: at(16) }] }))
ok('not when the place only blinked', !g({ stops: [home, { ...home, start: at(17, 13), end: null }] }))
const wall = (...r) => ({ plan: { [D]: r } }), lab = row('lab', 'Lab meeting', at(17, 35), at(18, 30)), lunch = row('late', 'Class', at(16), at(16, 55))
ok('packed on both sides', g(wall(lunch, lab))?.say === 'It was planned right between Class and Lab meeting.', g(wall(lunch, lab)))
ok('one side alone isn’t enough', !g(wall(lab)) && !g(wall(lunch)))
ok('nor is one you didn’t get to either, or a time block', !g(wall(lunch, { ...lab, notDone: true })) && !g(wall(lunch, { ...lab, block: true })))
ok('waits for where you went next', !g({ now: at(17, 45), stops: [home, trip] }))
ok('logged sick around then', g({ sick: [{ name: 'Nausea', at: at(16), end: Infinity }] })?.id === 'sick' && !g({ sick: [{ name: 'Nausea', at: at(8), end: at(9) }] }))
const walk = { ...read, id: 'walk', title: 'Walk Prince', startMs: at(7), endMs: at(7, 30) }
ok('a morning plan before the phone was used', g({ sessions: [{ app: 'X', s: at(10, 12), e: at(10, 20) }] }, walk)?.id === 'asleep' && !g({ sessions: [{ app: 'X', s: at(6, 50), e: at(7) }] }, walk))
ok('never a dose, never one with no time', !g({ stops: [home, trip] }, { ...read, dose: true }) && !g({ stops: [home, trip] }, { ...read, startMs: NaN }))
// When to ask.
const ask = (o = {}) => nextWhy({ misses: [read], now: at(18, 30), ...o })
ok('just being free isn’t enough', !ask())
ok('on the bus it is', ask({ riding: 'bus' })?.kind === 'why' && ask({ riding: 'bus' }).miss.id === 'read')
ok('not when the day already says why', !ask({ riding: 'bus', stops: [home, trip] }) && !ask({ riding: 'bus', misses: [{ ...read, note: { notDone: true, why: { id: 'short' } } }] }))
ok('not when you said the guess was wrong', !ask({ riding: 'bus', misses: [{ ...read, note: { notDone: true, whyNot: true } }] }))
ok('not when you wrote why, there or anywhere', !ask({ riding: 'bus', misses: [{ ...read, note: { notDone: true, text: 'Tired' } }] }) && !ask({ riding: 'bus', texts: [{ at: at(18), text: 'No reading today, mom called' }] }))
const s = (app) => [{ app, s: at(18, 10), e: at(18, 29) }]
ok('not in a work app, even on the bus', !ask({ riding: 'bus', sessions: s('Anki') }) && ask({ riding: 'bus', sessions: s('Instagram') }))
ok('Bloom being open doesn’t hide the work app', !ask({ riding: 'bus', sessions: [...s('Outlook'), { app: 'Bloom', s: at(18, 29), e: at(18, 30) }] }))
ok('never driving or biking', ['car', 'bike'].every(r => !ask({ riding: r, checkins: [{ ts: iso(18), mood: 1 }] })))
const often = [13, 14, 15].map(d => ({ ...read, date: `2026-12-${d}`, startMs: at(17, 0, d), endMs: at(17, 30, d) })), fine = { checkins: [{ ts: iso(18, 10), mood: 4 }] }
ok('when it keeps happening and you just checked in', ask({ misses: often, ...fine })?.miss.date === D && !ask(fine) && !ask({ misses: often }))
ok('not in the middle of a plan, or right before one', !ask({ misses: often, ...fine, plan: { [D]: [row('a', 'Gym', at(18), at(19))] } }) && !ask({ misses: often, ...fine, plan: { [D]: [row('a', 'Gym', at(18, 45), at(19))] } }))
const dose = { ...read, id: 'med', title: 'Take meds', dose: true, note: { skipped: true } }
ok('a dose, once it keeps happening; not if the card already asked', !ask({ misses: [dose] }) && ask({ misses: often.map(m => ({ ...dose, date: m.date, startMs: m.startMs, endMs: m.endMs })) }) && !ask({ riding: 'bus', misses: [{ ...dose, note: { skipped: true, askedWhy: true } }] }))
ok('not late at night', !ask({ riding: 'bus', now: at(23, 30) }))
// A place to vent.
const low = { checkins: [{ ts: iso(17, 50), mood: 1 }] }
ok('low, and free: a place to vent, even when the reason is known', ask({ ...low, riding: 'bus', stops: [home, trip] })?.kind === 'vent' && ask(low)?.kind === 'vent')
ok('not when you already wrote it out, are working, or nothing was missed', !ask({ ...low, texts: [{ at: at(18), text: 'ugh today' }] }) && !ask({ ...low, sessions: s('Slack') }) && !ask({ ...low, misses: [] }))
ok('not once the low is hours old', !ask({ checkins: [{ ts: iso(12), mood: 1 }] }))
// Once.
const K = `why:${D}_read`
ok('it stays up a while, then goes for good', ask({ asked: { [K]: { at: at(18) } } })?.kind === 'why' && !ask({ riding: 'bus', now: at(19, 30), asked: { [K]: { at: at(18) } } }))
ok('answered or turned down, it’s gone', !ask({ riding: 'bus', asked: { [K]: { at: at(18, 20), done: true } } }))
ok('one a day', !ask({ ...low, riding: 'bus', asked: { 'why:other': { at: at(9), done: true } } }))
ok('an old one isn’t dug up', !ask({ riding: 'bus', now: at(12, 0, 18) }))
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
