// A morning that runs into something that keeps its time: found, and the
// wake-up time that fits it worked out.
const M = await import('../src/lib/morningFit.js')
const C = await import('../src/lib/clashes.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }

// Thursday Dec 10 as Bloom had it at 1:30 AM: a later night had slid the
// morning an hour, into a 9:00 coffee with Ann (a one-off, not marked fixed),
// which became a block because breakfast landed inside it.
const thursday = [
  { id: 'blk-morning', mins: 510, dur: 30, title: 'Morning routine', isBlock: true },
  { id: 'rise', mins: 510, dur: 30, title: 'Rise and Shine' },
  { id: 'walk', mins: 530, dur: 30, title: 'Walk Prince' },
  { id: 'coffee', mins: 540, dur: 60, title: 'Coffee with Rosa Hale', oneOff: true, isBlock: true, auto: true },
  { id: 'bfast', mins: 560, dur: 15, title: 'Breakfast' },
  { id: 'work', mins: 660, dur: 465, title: 'Work', isBlock: true },
  { id: 'clockin', mins: 665, dur: 10, title: 'Clock in' },
]
console.log('— finding it —')
const r = M.morningRunIn(thursday)
eq('the morning runs into the coffee', r && [r.wake.id, r.event.id, r.last.id, r.last.end], ['rise', 'coffee', 'bfast', 575])
eq('it has to start 35 minutes earlier: up at 7:55', r && [r.delta, r.wakeTo, r.canFit], [35, 475, true])
eq('the walk and breakfast come along, and the Morning routine block', r && r.moves, [
  { id: 'rise', from: 510, to: 475 }, { id: 'walk', from: 530, to: 495 }, { id: 'bfast', from: 560, to: 525 }, { id: 'blk-morning', from: 510, to: 475 },
])
eq('work and clock-in are not part of the morning', r && r.chain.includes('clockin'), false)
const after = thursday.map(t => { const m = r.moves.find(x => x.id === t.id); return m ? { ...t, mins: m.to } : t })
  .map(t => t.id === 'coffee' ? { ...t, isBlock: false, auto: false } : t)
eq('moved, the morning ends at 9:00 and nothing is flagged', M.morningRunIn(after), null)

console.log('— what counts —')
const plain = [{ id: 'rise', mins: 450, dur: 30, title: 'Rise and Shine' }, { id: 'bfast', mins: 485, dur: 15, title: 'Breakfast' }]
eq('a morning that ends before the coffee is fine', M.morningRunIn([...plain, { id: 'coffee', mins: 540, dur: 60, title: 'Coffee', oneOff: true }]), null)
eq('a class marked fixed counts', M.morningRunIn([...plain, { id: 'class', mins: 490, dur: 60, title: 'Lecture', fixed: true }])?.event.id, 'class')
eq('a quick one-off errand does not (it is not an event)', M.morningRunIn([...plain, { id: 'call', mins: 490, dur: 10, title: 'Call pharmacy', oneOff: true }]), null)
eq('a repeating task that is not fixed just joins the morning', M.morningRunIn([...plain, { id: 'meds', mins: 490, dur: 10, title: 'Meds' }]), null)
eq('a work block that is not fixed is not a wall', M.morningRunIn([...plain, { id: 'work', mins: 490, dur: 400, title: 'Work', isBlock: true }]), null)
eq('a gap of more than 15 minutes ends the morning', M.morningRunIn([...plain, { id: 'read', mins: 530, dur: 60, title: 'Read' }, { id: 'class', mins: 560, dur: 60, title: 'Class', fixed: true }]), null)
eq('already up: nothing to move', M.morningRunIn([{ ...plain[0], done: true }, plain[1], { id: 'class', mins: 490, dur: 60, title: 'Lecture', fixed: true }]), null)
eq('with no wake-up name, the first morning task is the wake-up', M.wakeTaskOf([{ id: 'gym', mins: 360, dur: 60, title: 'Gym' }, { id: 'x', mins: 1300, dur: 30, title: 'Sleep' }])?.id, 'gym')
eq('a wake-up named one is picked over an earlier task', M.wakeTaskOf([{ id: 'meds', mins: 420, dur: 5, title: 'Meds' }, { id: 'rise', mins: 430, dur: 30, title: 'Rise and Shine' }])?.id, 'rise')
eq('a 3 AM wake-up is too early to offer', M.morningRunIn([{ id: 'rise', mins: 250, dur: 60, title: 'Wake up' }, { id: 'x', mins: 270, dur: 15, title: 'Pack' }, { id: 'flight', mins: 290, dur: 120, title: 'Flight', fixed: true }])?.canFit, false)
eq('an earlier run that would hit a fixed thing cannot fit', M.morningRunIn([
  { id: 'gym', mins: 400, dur: 50, title: 'Gym class', fixed: true },
  { id: 'rise', mins: 450, dur: 30, title: 'Rise and Shine' }, { id: 'appt', mins: 470, dur: 60, title: 'Dentist', fixed: true },
])?.canFit, false)
eq('keep-as-is is keyed by both and their times', M.morningKeepKey(r), 'wake:rise@510>coffee@540')

console.log('— it starts when Bloom is opened —')
const planned = [
  { id: 'blk', title: 'Morning routine', base: 420, at: 420, dur: 90, isBlock: true }, { id: 'rise', title: 'Rise and Shine', base: 420, at: 420, dur: 30 },
  { id: 'walk', title: 'Walk Prince', base: 435, at: 435, dur: 30 }, { id: 'night', title: 'Night routine', base: 1290, at: 1290, dur: 80, isBlock: true },
]
eq('opened at 8:49: the wake-up, the walk and their block start then; the evening stays', M.morningOpenShifts(planned, [529, 560]), { blk: 530, rise: 530, walk: 545 })
eq('opened early, or not at all: as planned', [M.morningOpenShifts(planned, [405, 529]), M.morningOpenShifts(planned, [])], [{}, {}])
eq('a look in the small hours does not count as opening it', M.morningOpenShifts(planned, [250, 529]).rise, 530)
eq('already slid by a late waking: nothing more', M.morningOpenShifts(planned.map(t => ({ ...t, at: t.base + 110 })), [529]), {})
const work = { id: 'work', title: 'Work', base: 510, at: 510, dur: 500, isBlock: true }, thaw = { id: 'thaw', title: 'Thaw', base: 520, at: 520, dur: 60 }, lab = { id: 'lab', title: 'Lab meeting', base: 780, at: 780, dur: 60, fixed: true }, read = { id: 'read', title: 'Read papers', base: 660, at: 660, dur: 30 }
eq('Work due by then, and where you were isn’t known: left alone', M.morningOpenShifts([...planned, { ...work, away: () => false }], [529]), {})
eq('already at Work: left alone', M.morningOpenShifts([...planned, { ...work, away: () => false, begun: 505 }], [529]), {})
eq('not at Work yet: the whole day moves together, but not the meeting or bedtime', M.morningOpenShifts([...planned, { ...work, away: () => true }, thaw, lab, read], [529]), { blk: 530, rise: 530, walk: 545, work: 620, thaw: 630, read: 770 })
eq('got to Work later: it goes by when you got there', M.morningOpenShifts([...planned, { ...work, away: () => true, begun: 585 }, read], [529]), { blk: 530, rise: 530, walk: 545, read: 770 })
eq('started or ticked after opening: it doesn’t jump back', M.morningOpenShifts(planned.map(t => ({ ...t, begun: t.id === 'rise' ? 532 : null, done: t.id === 'rise' })), [529]), { blk: 530, rise: 530, walk: 545 })
eq('you moved it yourself: left alone', M.morningOpenShifts(planned.map(t => ({ ...t, moved: t.id === 'rise' })), [529]), {})

console.log('— the overlap fix stays clear of an event —')
// Walk Prince starts before Rise and Shine ends. Pushing the walk to 9:00
// would land it on the coffee, so Rise and Shine moves earlier instead.
const items = [
  { id: 'rise', mins: 510, dur: 30, title: 'Rise and Shine' },
  { id: 'walk', mins: 530, dur: 30, title: 'Walk Prince' },
]
eq('without the event: the walk moves to 9:00', C.planClashFix(items, 'walk', 'rise'), { moves: [{ id: 'walk', from: 530, to: 540 }] })
eq('with the coffee at 9: Rise and Shine moves to 8:20', C.planClashFix(items, 'walk', 'rise', { walls: [{ id: 'coffee', mins: 540, dur: 60 }] }), { moves: [{ id: 'rise', from: 510, to: 500 }] })
eq('with nowhere earlier to go, the old fix is still offered', C.planClashFix([{ id: 'rise', mins: 510, dur: 30, fixed: true }, items[1]], 'walk', 'rise', { walls: [{ id: 'coffee', mins: 540, dur: 60 }] }), { moves: [{ id: 'walk', from: 530, to: 540 }] })

console.log('— a late night: the morning goes later, as far as there is room —')
{
  const day0 = new Date('2026-03-04T00:00:00').getTime(), t = (m) => day0 + m * 60000
  const home = { lat: 40, lng: -75 }, office = { lat: 40.03, lng: -75 }
  const row = (id, title, at, dur, x = {}) => ({ id, title, kind: 'recurring', startMs: t(at), endMs: t(at + dur), ...x })
  const day = [row('sleep', 'Sleep', 10, 410, { block: true, fixed: true }), row('blk', 'Morning routine', 420, 90, { block: true }), row('rise', 'Rise and Shine', 420, 22, { done: true, assumed: true }), row('walk', 'Walk the dog', 435, 30, { place: home, done: true, assumed: true }), row('work', 'Work', 510, 500, { block: true, place: office })]
  const go = (o = {}) => M.laterMorning({ rows: day, day0, asleep: t(90), need: 480, ...o }), at = (r) => r && r.to
  eq('asleep at 1:30: as late as the walk and the trip to Work allow', [at(go()), go().sleep], [450, 360])
  eq('the whole morning goes together, and its block still ends by Work', [go().shifts.rise, go().shifts.walk, go().shifts.blk, go().shifts['len:blk'], go().shifts.work], [450, 465, 450, 60, undefined])
  eq('only as late as the sleep needs', at(go({ asleep: t(-45) })), 435)
  eq('enough sleep already: nothing moves', go({ asleep: t(-120) }), null)
  eq('a day with nothing after it: all of the sleep', at(go({ rows: day.slice(0, 4) })), 570)
  eq('never past the latest you want to be up, even on a free day', [at(go({ rows: day.slice(0, 4), latest: 450 })), go({ latest: 420 })], [450, null])
  eq('a wake-up planned later than that is left where it is', go({ latest: 400 }), null)
  const meet = row('meet', 'Lab meeting', 540, 60, { fixed: true }), thaw = row('thaw', 'Thaw', 520, 20), free = day.slice(0, 4), late = { asleep: t(240), latest: 450 }
  eq('under 5 hours even so: up to the fixed meeting, less getting ready and the trip to Work it sits in', at(go({ ...late, rows: [...day, thaw, meet] })), 480)
  eq('… Work moves with it, and what lands on the meeting goes after it', (s => [s.work, s.thaw, s.meet])(go({ ...late, rows: [...day, thaw, meet] }).shifts), [540, 600, undefined])
  eq('… the morning’s block still holds the morning', go({ ...late, rows: [...day, thaw, meet] }).shifts['len:blk'], 60)
  eq('… with nothing fixed: 4 hours later at most, never more sleep than you need', [at(go({ ...late, rows: day })), at(go({ ...late, asleep: t(180), rows: free }))], [660, 660])
  eq('… something put on that day counts as fixed', at(go({ ...late, rows: [...free, row('c', 'Coffee', 540, 30, { kind: 'commitment' })] })), 480)
  eq('… Work marked fixed holds it', at(go({ ...late, rows: day.map(r => (r.id === 'work' ? { ...r, fixed: true } : r)) })), 450)
  eq('… a time you set yourself is never moved', [go({ ...late, shifts: { rise: 420 } }), go({ ...late, shifts: { work: 510 } }).shifts.work], [null, 510])
  eq('5 hours or more: 7:30 still holds', at(go({ asleep: t(150), latest: 450, rows: free })), 450)
  eq('your real trip, when it is longer', at(go({ trips: [{ from: home, to: office, mins: 30 }] })), 435)
  eq('how long it really takes you, when that is longer', at(go({ lengthOf: (id) => (id === 'rise' ? 55 : null) })), 440)
  eq('something put on that day is never moved or run into', go({ rows: [...day, row('c', 'Coffee', 475, 30, { kind: 'commitment' })] }), null)
  eq('a fixed wake-up, or one you moved: left alone', [go({ rows: day.map(r => (r.id === 'rise' ? { ...r, fixed: true } : r)) }), go({ shifts: { rise: 420 } })], [null, null])
  eq('already ticked by hand: nothing', go({ rows: day.map(r => (r.id === 'rise' ? { ...r, assumed: false } : r)) }), null)
  eq('up already: nothing', go({ asleep: t(430) }), null)
  const had = { other: 700 }, made = go({ shifts: had }).shifts
  eq('it knows its own moves from yours', [M.movedForSleep(made, 'rise'), M.movedForSleep({ ...made, rise: 480 }, 'rise'), M.movedForSleep(made, 'other')], [true, false, false])
  eq('Undo puts it back, and keeps what you moved since', [M.undoLater(made, made, had), M.undoLater({ ...made, walk: 500, more: 9 }, made, had)], [{ other: 700 }, { other: 700, walk: 500, more: 9 }])
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
