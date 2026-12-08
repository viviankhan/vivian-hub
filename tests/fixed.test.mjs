// The Fixed tag from context clues, and what a new fixed thing replaces.
const F = await import('../src/lib/fixed.js'); const S = await import('../src/lib/sameEvent.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
console.log('— is it fixed? —')
eq('the switch wins over the label', [F.isFixed({ fixed: false, tag: 'meeting' }), F.isFixed({ fixed: true, tag: 'personal' })], [false, true])
eq('untouched: classes and meetings are, chores are not', [F.isFixed({ tag: 'class' }), F.isFixed({ tag: 'personal' })], [true, false])
console.log('— context clues —')
eq('by label', F.guessFixed({ title: 'Anything', cats: ['meeting'] }), true)
eq('by name', ['Weyand Lab Meeting', 'Immunology WIP Seminar Series', 'Mayo Clinic Rochester Holiday Reception', 'Dentist appointment', 'CTI'].map(t => F.guessFixed({ title: t })), [true, true, true, true, true])
eq('ordinary things stay movable', ['Walk Prince', 'Laundry', 'Stain (part 1)', 'Check email', 'Meet up prep'].map(t => F.guessFixed({ title: t })), [undefined, undefined, undefined, undefined, undefined])
eq('what the assistant said wins', [F.fixedFor({ title: 'Lab meeting', fixed: false }), F.fixedFor({ title: 'Laundry', fixed: true }), F.fixedFor({ title: 'Lab meeting' })], [false, true, true])
console.log('— a new fixed thing replaces its old copies —')
const day = [
  { id: 'a', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'b', text: 'imm 5100 — chapter 14', date: '2026-12-08', time: '15:00:00', durationMins: 60 },
  { id: 'c', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '09:00', durationMins: 60 },
  { id: 'd', text: 'Jacob: continue the stain', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'e', text: 'IMM 5100: Chapter 14', date: '2026-12-09', time: '14:00', durationMins: 120 },
  { id: 'f', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: null },
]
eq('same name, same day, overlapping (or no) time', S.findReplaced({ title: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 }, day).map(c => c.id), ['a', 'b', 'f'])
eq('nothing without a name or a date', [S.findReplaced({ title: '', date: '2026-12-08' }, day).length, S.findReplaced({ title: 'x' }, day).length], [0, 0])
console.log('— one outing, two entries —')
const o = (items) => [...S.sameOutings(items)]
eq('Walk Prince goes inside the MCAT night walk', o([{ id: 'mcat', title: 'MCAT night walk: Dot structures', mins: 19 * 60 + 11, dur: 29 }, { id: 'prince', title: 'Walk Prince', mins: 20 * 60, dur: 20 }]), [['prince', 'mcat']])
eq('morning and evening walks pair with their own', o([{ id: 'am', title: 'MCAT morning walk', mins: 550, dur: 22 }, { id: 'p1', title: 'Walk Prince', mins: 435, dur: 20 }, { id: 'pm', title: 'MCAT night walk', mins: 1151, dur: 29 }, { id: 'p2', title: 'Walk Prince', mins: 1110, dur: 20 }]), [['p1', 'am'], ['p2', 'pm']])
eq('too far apart, or nothing in common: left alone', o([{ id: 'a', title: 'Walk Prince', mins: 435, dur: 20 }, { id: 'b', title: 'MCAT night walk', mins: 1151, dur: 29 }, { id: 'c', title: 'Stain (part 1)', mins: 690, dur: 150 }, { id: 'd', title: 'Jacob: continue the stain', mins: 840, dur: 120 }]), [])
console.log('— slept in —')
const morning = [
  { id: 'rise', mins: 420, dur: 15 }, { id: 'walk', mins: 435, dur: 20 }, { id: 'bfast', mins: 455, dur: 15 },
  { id: 'clock', mins: 510, dur: 5 }, { id: 'work', mins: 510, dur: 540, isBlock: true },
  { id: 'class', mins: 840, dur: 120, tag: 'class' }, { id: 'meds', mins: 1200, dur: 15, byHand: true },
]
eq('woke at 7:57: the day slides an hour, class and hand-ticked things stay', F.wakeShiftPlan(morning, 477), { pivotId: 'rise', delta: 60, ids: ['rise', 'walk', 'bfast', 'clock', 'work'] })
eq('up on time, or barely late: nothing moves', [F.wakeShiftPlan(morning, 415), F.wakeShiftPlan(morning, 432)], [null, null])
eq('worked out fresh: woke 7:57, everything movable is an hour later; class, hand-moved and nothing-before stay', [
  F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }, { id: 'bfast', base: 455, dur: 15 }, { id: 'work', base: 510, dur: 550, isBlock: true }, { id: 'class', base: 840, dur: 120, tag: 'class' }, { id: 'walk', base: 1110, dur: 20, moved: true }, { id: 'sleep', base: 1350, dur: 0 }], 477),
  F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], 425), F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], 800), F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], null),
], [{ rise: 480, bfast: 515, work: 570, sleep: 1410 }, {}, {}, {}])
eq('moved times that cannot be true are dropped: before waking, Work after you arrived, a work task before you got there', F.saneMoves(
  { bfast: 455, work: 644, thaw: 570, stain: 750, sleep: 1410 },
  [{ id: 'bfast', base: 455, dur: 15 }, { id: 'work', base: 510, dur: 550, isBlock: true, arrived: 584 }, { id: 'thaw', base: 510, dur: 180 }, { id: 'stain', base: 690, dur: 150 }, { id: 'sleep', base: 1350, dur: 0 }], 477),
  { stain: 750, sleep: 1410 })
eq('nothing known about waking or arriving: every move is kept', F.saneMoves({ a: 400 }, [{ id: 'a', base: 420, dur: 15 }], null), { a: 400 })
console.log('— arrived late —')
eq('Work reached 74 min late: Clock In, the thaw and email follow; class, a hand-moved task and the evening stay', F.arrivalShifts(
  [{ id: 'work', planned: 510, end: 1060, delta: 74 }],
  [{ id: 'clock', base: 510 }, { id: 'thaw', base: 510 }, { id: 'email', base: 570 }, { id: 'class', base: 840, tag: 'class' }, { id: 'stain', base: 690, moved: true }, { id: 'walk', base: 1110 }, { id: 'work', base: 510 }, { id: 'bfast', base: 455 }],
), { clock: 584, thaw: 584, email: 644 })
console.log('— moved times follow you between devices —')
{
  const D = await import('../src/lib/dayMovesPure.js').catch(e => ({ err: String(e) }))
  if (D.newerDays) {
    const d = new Date(); const k = (off) => { const x = new Date(d); x.setDate(x.getDate() + off); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
    eq('a day changed elsewhere more recently replaces this device\'s; older and stale days do not', D.newerDays(
      { [k(0)]: { shifts: { a: 600 }, at: 200 }, [k(1)]: { shifts: {}, at: 50 }, [k(-9)]: { shifts: { z: 1 }, at: 999 } },
      { [k(0)]: { shifts: { a: 500 }, at: 100 }, [k(1)]: { shifts: { b: 1 }, at: 80 } }), [k(0)])
  } else console.log('  (dayMoves not loadable outside the app: ' + D.err.slice(0, 80) + ')')
}
console.log('— how is your body feeling? —')
{
  const Mi = await import('../src/lib/mind.js')
  const now = Date.parse('2026-12-08T15:00:00'), today = '2026-12-08'
  const ci = (h, mood) => ({ ts: new Date(Date.parse('2026-12-08T00:00:00') + h * 3600000).toISOString(), mood })
  const ask = (o) => Mi.bodyAskFor({ today, now, ...o })
  eq('a low mood logged lately asks', ask({ checkins: [ci(14, 1)] })?.kind, 'low')
  eq('an okay mood, or a low one hours ago, does not', [ask({ checkins: [ci(14, 3)] }), ask({ checkins: [ci(9, 1)] })], [null, null])
  eq('two rough signs in a day ask; one alone does not', [ask({ phone: { nightMins: 45, videoMins: 150 } })?.kind, ask({ phone: { nightMins: 45, videoMins: 0 } }), ask({ night: { sleepMins: 200 }, missed: 3 })?.kind], ['pattern', null, 'pattern'])
  eq('it says what it saw', ask({ night: { noSleep: true }, missed: 2 })?.reason, 'Today so far: no sleep last night, 2 planned things missed.')
  eq('once a day per reason, not after you just logged a condition, never when switched off', [
    ask({ checkins: [ci(14, 1)], answered: { 'body:2026-12-08:low': 1 } }),
    ask({ checkins: [ci(14, 1)], lastBodyMs: now - 3600000 }),
    ask({ checkins: [ci(14, 1)], rules: { askBody: false } }),
    ask({ checkins: [ci(14, 1)], answered: { 'body:2026-12-08:off': 1 } }),
  ], [null, null, null, null])
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
