// Flexible tasks making room for something new (lib/fitDay.js). Made-up days.
import { fitDay, noteFit, fitted, undoFit, fitTouched, inTheWay, sortUndo } from '../src/lib/fitDay.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(x)) }
const at = (h, m = 0) => h * 60 + m
const task = (id, mins, dur, o = {}) => ({ id, mins, dur, can: true, placedAt: 0, ...o })
const wall = (id, mins, dur, o = {}) => ({ id, mins, dur, wall: true, newAt: 100, ...o })
const run = (items, o = {}) => fitDay(items, { now: at(8), ...o })
const one = (r) => r.moves.map(m => [m.id, m.to]).join()

ok('a task under a new appointment goes to just after it', one(run([task('stretch', at(10), 20), wall('dentist', at(10), 60)])) === 'stretch,660')
ok('and clear of what is already there', one(run([task('stretch', at(10), 20), wall('dentist', at(10), 60), task('mail', at(11), 30)])) === 'stretch,690')
ok('two of them don’t land on each other', one(run([task('a', at(10), 20), task('b', at(10, 30), 30), wall('dentist', at(10), 60)])) === 'a,660,b,680')
ok('an overlap you planned yourself is left alone', !run([task('a', at(10), 20, { placedAt: 200 }), wall('dentist', at(10), 60)]).moves.length)
ok('two repeating things that always overlap are left alone', !run([task('a', at(10), 20), wall('class', at(10), 60, { newAt: 0 })]).moves.length)
ok('nothing that can’t move is moved: fixed, started, a dose', !run([task('a', at(10), 20, { can: false }), wall('dentist', at(10), 60)]).moves.length)
ok('nothing already begun or gone', !run([task('a', at(10), 20), wall('dentist', at(10), 60)], { now: at(10, 5) }).moves.length)
{
  const lab = { key: 'lab', name: 'the lab', kind: 'lab' }, out = { key: 'loc:clinic', name: 'Clinic', kind: 'set' }
  ok('time to get there is left between places', one(run([task('count', at(11), 30, { place: lab }), wall('dentist', at(10), 60, { place: out })])) === 'count,675')
  ok('the bus after it is not landed on', one(run([task('a', at(10), 30), wall('dentist', at(10), 60), wall('bus', at(11), 30, { newAt: 0 })])) === 'a,690')
}
{
  const block = { id: 'work', start: at(9), end: at(12) }
  ok('it stays inside the block it was in', one(run([task('a', at(10), 30, { block }), wall('visit', at(10), 60)])) === 'a,660')
  const r = run([task('a', at(10), 60, { block }), wall('visit', at(10), 90)])
  ok('no room there: nothing moves, and it is said', !r.moves.length && r.stuck[0]?.id === 'a', r)
}
ok('no further than three hours', run([task('a', at(10), 30), wall('long', at(10), 200)]).stuck.length === 1)
ok('not into the time the evening winds down', run([task('a', at(20), 60), wall('call', at(20), 60)], { until: at(21, 30) }).stuck.length === 1)
{
  const why = (items, o) => run(items, o).stuck[0]?.why, w = at(10)
  ok('it says what stopped it: the block, the search, or the day', why([task('a', w, 60, { block: { id: 'b', start: at(9), end: at(12) } }), wall('visit', w, 90)]) === 'block'
    && why([task('a', w, 30), wall('long', w, 200)]) === 'near' && why([task('a', at(20), 60), wall('call', at(20), 60)], { until: at(21, 30) }) === 'day')
}
ok('Work set aside on a possible day off is not free time (ChatGPT, comms #54)', run([task('a', at(9), 30), wall('dentist', at(8, 30), 60)], { holds: [{ mins: at(9), dur: 480 }] }).stuck.length === 1
  && one(run([task('a', at(9), 30), wall('dentist', at(8, 30), 60)])) === 'a,570')
{
  const items = [task('a', at(10), 20), wall('dentist', at(10), 60)], r = run(items)
  const day = { b: 700, ...noteFit({ a: 660 }, r.moves) }, again = run(items.map(x => x.id === 'a' ? { ...x, mins: 660, can: !fitTouched(day, 'a') } : x))
  ok('a second pass, or another device, moves nothing more', !again.moves.length && !again.stuck.length && fitTouched(day, 'a'))
  ok('what was moved can be read back', JSON.stringify(fitted(day)) === JSON.stringify([{ id: 'a', from: 600, to: 660, at: 600, by: null, seen: false }]), fitted(day))
  const u = undoFit(day, ['a'], () => 660)
  ok('undo puts it back, leaves the rest, and it isn’t moved again', u.back[0].to === 600 && u.shifts.a === undefined && u.shifts.b === 700 && fitTouched(u.shifts, 'a') && !fitted(u.shifts).length, u)
  ok('undo leaves alone what you moved since', !undoFit({ ...day, a: 720 }, ['a'], () => 720).back.length && undoFit({ ...day, a: 720 }, ['a'], () => 720).shifts.a === 720)
  const later = { ...noteFit({ ...day, c: 780 }, [{ id: 'c', from: 720, to: 780, wallMins: 720 }]), 'fitok:a': 1 }, two = undoFit(later, ['c'], id => later[id])
  ok('undoing the second move leaves the first one you said okay to (ChatGPT, comms #56)', two.back.length === 1 && two.back[0].id === 'c' && two.shifts.a === 660 && two.shifts['fit:a'] === 600 && two.shifts['fitok:a'] === 1, two)
  ok('one started or ticked since isn’t touched', !undoFit(later, ['c'], () => null).back.length && undoFit(later, ['c'], () => null).shifts.c === 780)
}
// ── Is the old time still free? One check for every Undo (ChatGPT, comms #58) ──
{
  const t = { id: 'a', mins: at(11, 30), dur: 20 }, w = (items, o = {}) => inTheWay(t, at(10), 20, { items: [t, ...items], ...o })
  ok('a free old time', w([wall('x', at(10, 20), 30), task('y', at(9, 30), 30)]) === null)
  ok('an appointment there', w([{ ...wall('x', at(10), 60), name: 'Dentist' }])?.name === 'Dentist')
  ok('something that starts earlier and runs into it', w([task('y', at(9), 70)])?.id === 'y')
  ok('something that starts just before its end', w([task('y', at(10, 15), 30)])?.id === 'y')
  ok('a subscribed calendar’s event, by name', w([], { holds: [{ mins: at(9, 45), dur: 30, name: 'Seminar' }] })?.name === 'Seminar')
  ok('a block it isn’t part of, but not the one it sits in', w([], { frames: [{ id: 'b', start: at(9), end: at(12), name: 'Work' }] })?.name === 'Work'
    && inTheWay({ ...t, block: { id: 'b' } }, at(10), 20, { frames: [{ id: 'b', start: at(9), end: at(12), name: 'Work' }] }) === null)
  ok('what keeps its time is named first', w([task('y', at(10), 10), wall('x', at(10, 10), 60)])?.id === 'x')
  const ctx = { items: [{ id: 'a', mins: at(11, 30), dur: 20 }, { id: 'b', mins: at(12), dur: 20 }, wall('x', at(10), 15)] }
  const m = (id, from) => ({ id, from, t: ctx.items.find(x => x.id === id) })
  ok('two undone together: the clear one goes back, the other is asked about', JSON.stringify(sortUndo([m('a', at(10)), m('b', at(10, 30))], ctx)) === '{"clear":["b"],"ask":["a"]}', sortUndo([m('a', at(10)), m('b', at(10, 30))], ctx))
  ok('one can’t go back to where the other is staying', JSON.stringify(sortUndo([m('a', at(10)), m('b', at(11, 30))], ctx)) === '{"clear":[],"ask":["a","b"]}', sortUndo([m('a', at(10)), m('b', at(11, 30))], ctx))
}
{
  const t = { id: 'a', mins: at(11, 30), dur: 20, place: { key: 'x', lat: 38, lng: -78 } }, far = { key: 'y', lat: 38.1, lng: -78 }
  ok('clear, but too little time to get there: said as that', (w => w?.why === 'travel' && w.after)(inTheWay(t, at(10), 20, { items: [wall('d', at(10, 25), 30, { place: far })] })))
  ok('a real overlap is named before a tight trip', inTheWay(t, at(10), 20, { items: [wall('d', at(10, 25), 30, { place: far }), task('y', at(10, 10), 10)] })?.id === 'y')
  ok('Work set aside is its own reason', inTheWay(t, at(10), 20, { holds: [{ id: 'w', maybe: true, name: 'Work', mins: at(9), dur: 480 }] })?.why === 'hold')
  const by = { name: 'Stretch', wallId: 'dentist', wall: 'Dentist' }, day = noteFit({}, [{ id: 'a', from: at(10), to: at(11), wallMins: at(10), by }])
  ok('what it made room for is kept by who it is', fitted(day)[0].by.wallId === 'dentist' && fitted(day)[0].by.name === 'Stretch')
  ok('and goes when it is undone', !Object.keys(undoFit(day, ['a'], () => at(11)).shifts).some(k => k.startsWith('fitby')))
  ok('a move kept before that has no cause to name', fitted({ 'fit:a': 600, 'fitto:a': 660, 'fitat:a': 600 })[0].by === null)
}
// A new appointment in the middle of a long task: split around it, with room (lib/fixed.js splitAround).
{
  const { noteSplit, splitParts, splitTouched, seenSplit, undoSplit, refitSplits, splitMins } = await import('../src/lib/fitDay.js')
  const clinic = { key: 'loc:dentist', name: 'the dentist', kind: 'set' }
  const r = run([task('data', at(9, 30), 210), wall('dentist', at(12, 50), 30, { place: clinic })])
  ok('the first part ends a trip before it, and the rest comes a trip after', JSON.stringify(r.moves) === JSON.stringify([{ id: 'data', from: at(9, 30), wallId: 'dentist', wallMins: at(12, 50), to: at(9, 30), split: { before: 185, at: at(13, 35), dur: 25 } }]), r.moves)
  ok('the rest lands clear of what is there', run([task('data', at(9, 30), 210), wall('dentist', at(12, 50), 30, { place: clinic }), task('mail', at(13, 35), 30)]).moves[0].split.at === at(14, 5))
  ok('a task ending at an appointment it has no place for is left as it is: Bloom never moves what fits', !run([task('data', at(9, 30), 210), wall('dentist', at(13), 30, { place: clinic })]).moves.length)
  ok('a short one, or a meal, moves whole as before', !run([task('a', at(12, 30), 50), wall('dentist', at(13), 30)]).moves[0].split && !run([task('lunch', at(12), 90, { meal: true }), wall('dentist', at(13), 30)]).moves[0].split)
  ok('a hands-on lab step is not split', !run([task('stain', at(12), 90, { spans: [{ s: at(12), e: at(13, 30) }] }), wall('dentist', at(13), 30)]).moves[0]?.split)
  ok('one already split or undone today is not touched again', !run([task('data', at(9, 30), 210, { can: !splitTouched({ 'partno:data': 1 }, 'data') }), wall('dentist', at(12, 50), 30)]).moves.length)
  const day = noteSplit({ x: 1 }, [{ id: 'data', before: 195, at: at(13, 45), dur: 15, by: { name: 'Data', wallId: 'dentist', wall: 'Dentist', at: at(13) } }])
  ok('the day keeps the parts', JSON.stringify(splitParts(day)) === JSON.stringify([{ id: 'data', before: 195, at: at(13, 45), dur: 15, by: { name: 'Data', wallId: 'dentist', wall: 'Dentist', at: at(13) }, seen: false }]), splitParts(day))
  ok('and knows it was touched', splitTouched(day, 'data') && !splitTouched(day, 'x'))
  // Moved since it was split: the parts follow. (Made-up day.)
  const cut = noteSplit({}, [{ id: 'q', before: 153, at: at(13, 45), dur: 57, by: { name: 'Q', wallId: 'w', wall: 'Dentist', at: at(13) } }])
  const appt = (h, m = 0) => ({ id: 'w', mins: at(h, m), dur: 30, keeps: true }), q = (h, m) => ({ id: 'q', mins: at(h, m), dur: 153 })
  const pts = (x) => x && splitParts(x).map(p => [p.before, p.at, p.dur])
  ok('nothing moved: nothing to do', refitSplits(cut, [q(10, 12), appt(13)], at(11)) === null)
  ok('started later: it still stops before the appointment', JSON.stringify(pts(refitSplits(cut, [q(11, 0), appt(13)], at(11)))) === JSON.stringify([[105, at(13, 45), 105]]))
  ok('the appointment moved: the parts go with it', JSON.stringify(pts(refitSplits(cut, [q(10, 12), appt(12)], at(11)))) === JSON.stringify([[93, at(12, 45), 117]]))
  ok('the appointment is gone: whole again, and free to split later', (() => { const x = refitSplits(cut, [q(10, 12)], at(11)); return !!x && !splitParts(x).length && !splitTouched(x, 'q') })())
  ok('the appointment has begun, or it is finished: left as it went', refitSplits(cut, [q(10, 12)], at(13, 5)) === null && refitSplits(cut, [{ ...q(11, 0), done: true }, appt(13)], at(11)) === null)
  ok('it wraps up when the rest of it ends', splitMins(cut, 'q', '10:12') === 270 && splitMins(cut, 'z', '10:12') === null)
  ok('seen stays a part', splitParts(seenSplit(day, ['data']))[0].seen === true)
  const back = undoSplit(day, ['data'])
  ok('undo makes it whole again, leaves the rest, and it is not split again today', !splitParts(back).length && back.x === 1 && splitTouched(back, 'data') && back['partno:data'] === 1, back)
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
