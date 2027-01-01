// The Fixed tag from context clues, and what a new fixed thing replaces.
const F = await import('../src/lib/fixed.js'); const S = await import('../src/lib/sameEvent.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
console.log('— is it fixed? —')
eq('the switch wins over the label', [F.isFixed({ fixed: false, tag: 'meeting' }), F.isFixed({ fixed: true, tag: 'personal' })], [false, true])
eq('untouched: classes and meetings are, chores are not', [F.isFixed({ tag: 'class' }), F.isFixed({ tag: 'personal' })], [true, false])
console.log('— context clues —')
eq('by label', F.guessFixed({ title: 'Anything', cats: ['meeting'] }), true)
eq('by name', ['Okafor Lab Meeting', 'Immunology WIP Seminar Series', 'Mayo Clinic Rochester Holiday Reception', 'Dentist appointment', 'CTI'].map(t => F.guessFixed({ title: t })), [true, true, true, true, true])
eq('ordinary things stay movable', ['Walk Prince', 'Laundry', 'Stain (part 1)', 'Check email', 'Meet up prep'].map(t => F.guessFixed({ title: t })), [undefined, undefined, undefined, undefined, undefined])
eq('what the assistant said wins', [F.fixedFor({ title: 'Lab meeting', fixed: false }), F.fixedFor({ title: 'Laundry', fixed: true }), F.fixedFor({ title: 'Lab meeting' })], [false, true, true])
console.log('— a new fixed thing replaces its old copies —')
const day = [
  { id: 'a', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'b', text: 'imm 5100 — chapter 14', date: '2026-12-08', time: '15:00:00', durationMins: 60 },
  { id: 'c', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '09:00', durationMins: 60 },
  { id: 'd', text: 'Felix: continue the stain', date: '2026-12-08', time: '14:00', durationMins: 120 },
  { id: 'e', text: 'IMM 5100: Chapter 14', date: '2026-12-09', time: '14:00', durationMins: 120 },
  { id: 'f', text: 'IMM 5100: Chapter 14', date: '2026-12-08', time: null },
]
eq('same name, same day, overlapping (or no) time', S.findReplaced({ title: 'IMM 5100: Chapter 14', date: '2026-12-08', time: '14:00', durationMins: 120 }, day).map(c => c.id), ['a', 'b', 'f'])
eq('nothing without a name or a date', [S.findReplaced({ title: '', date: '2026-12-08' }, day).length, S.findReplaced({ title: 'x' }, day).length], [0, 0])
console.log('— one outing, two entries —')
const o = (items) => [...S.sameOutings(items)]
eq('Walk Prince goes inside the MCAT night walk', o([{ id: 'mcat', title: 'MCAT night walk: Dot structures', mins: 19 * 60 + 11, dur: 29 }, { id: 'prince', title: 'Walk Prince', mins: 20 * 60, dur: 20 }]), [['prince', 'mcat']])
eq('morning and evening walks pair with their own', o([{ id: 'am', title: 'MCAT morning walk', mins: 550, dur: 22 }, { id: 'p1', title: 'Walk Prince', mins: 435, dur: 20 }, { id: 'pm', title: 'MCAT night walk', mins: 1151, dur: 29 }, { id: 'p2', title: 'Walk Prince', mins: 1110, dur: 20 }]), [['p1', 'am'], ['p2', 'pm']])
eq('too far apart, or nothing in common: left alone', o([{ id: 'a', title: 'Walk Prince', mins: 435, dur: 20 }, { id: 'b', title: 'MCAT night walk', mins: 1151, dur: 29 }, { id: 'c', title: 'Stain (part 1)', mins: 690, dur: 150 }, { id: 'd', title: 'Felix: continue the stain', mins: 840, dur: 120 }]), [])
console.log('— slept in —')
const morning = [
  { id: 'rise', mins: 420, dur: 15 }, { id: 'walk', mins: 435, dur: 20 }, { id: 'bfast', mins: 455, dur: 15 },
  { id: 'clock', mins: 510, dur: 5 }, { id: 'work', mins: 510, dur: 540, isBlock: true },
  { id: 'class', mins: 840, dur: 120, tag: 'class' }, { id: 'meds', mins: 1200, dur: 15, byHand: true },
]
eq('woke at 7:57: the day slides an hour, class and hand-ticked things stay', F.wakeShiftPlan(morning, 477), { pivotId: 'rise', delta: 60, ids: ['rise', 'walk', 'bfast', 'clock', 'work'] })
eq('up on time, or barely late: nothing moves', [F.wakeShiftPlan(morning, 415), F.wakeShiftPlan(morning, 432)], [null, null])
eq('worked out fresh: woke 7:57, everything movable is an hour later; bedtime, class, hand-moved and nothing-before stay', [
  F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }, { id: 'bfast', base: 455, dur: 15 }, { id: 'work', base: 510, dur: 550, isBlock: true }, { id: 'class', base: 840, dur: 120, tag: 'class' }, { id: 'walk', base: 1110, dur: 20, moved: true }, { id: 'sleep', base: 1350, dur: 0 }], 477),
  F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], 425), F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], 800), F.wakeShifts([{ id: 'rise', base: 420, dur: 15 }], null),
], [{ rise: 480, bfast: 515, work: 570 }, {}, {}, {}])
eq('moved times that cannot be true are dropped: before waking, Work after you arrived, a work task before you got there', F.saneMoves(
  { bfast: 455, work: 644, thaw: 570, stain: 750, sleep: 1410 },
  [{ id: 'bfast', base: 455, dur: 15 }, { id: 'work', base: 510, dur: 550, isBlock: true, arrived: 584 }, { id: 'thaw', base: 510, dur: 180 }, { id: 'stain', base: 690, dur: 150 }, { id: 'sleep', base: 1350, dur: 0 }], 477),
  { stain: 750, sleep: 1410 })
eq('nothing known about waking or arriving: every move is kept', F.saneMoves({ a: 400 }, [{ id: 'a', base: 420, dur: 15 }], null), { a: 400 })
eq('the morning container opens before Rise and Shine but follows it to the new time', F.wakeShifts([
  { id:'morning', base:415, dur:90, isBlock:true },
  { id:'rise', base:420, dur:20 },
  { id:'walk', base:440, dur:25 },
  { id:'earlier', base:360, dur:5, isBlock:true },
], 520), { morning:515, rise:520, walk:540 })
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
  eq('it says what it saw', ask({ night: { noSleep: true }, missed: 2 })?.reason, 'Today so far: no sleep last night, 2 things you didn’t get to.')
  eq('not within half an hour of the last answer, then it asks', [ask({ checkins: [ci(14.95, 1)] }), ask({ checkins: [ci(14.45, 1)] })?.kind], [null, 'low'])
  eq('the phone after midnight and the short sleep are one late night, so not two signs', ask({ phone: { nightMins: 90, videoMins: 0 }, night: { sleepMins: 200 } }), null)
  const night = Date.parse('2026-12-16T00:31:00')
  const at = (iso) => [{ ts: new Date(Date.parse(iso)).toISOString(), mood: 3 }]
  eq('just answered: within half an hour only', [Mi.justCheckedIn(at('2026-12-16T00:29:00'), night), Mi.justCheckedIn(at('2026-12-15T23:59:00'), night), Mi.justCheckedIn([], night)], [true, false, false])
  const event = { ts:'2026-12-15T22:00:00', retrospective:true, answeredAt:'2026-12-16T00:29:00' }
  eq('an older event answer uses its answer time, not the time in the log', Mi.justCheckedIn([event], night), true)
  eq('a legacy event without an answer time is not treated as freshly answered', Mi.justCheckedIn([{ ts:'2026-12-16T00:29:00', retrospective:true }], night), false)
  eq('an event answer expires after half an hour', Mi.justCheckedIn([event], Date.parse('2026-12-16T00:59:00')), false)
  const both = { checkins: [ci(14, 1)], night: {noSleep: true}, missed: 2 }
  const offered = ask(both)
  eq('low mood and rough day share one prompt', [offered.key, ask({ ...both, checkins: [] }).key], ['body:2026-12-08:check-in', 'body:2026-12-08:check-in'])
  eq('one answer consumes both reasons, including an older app answer', [
    ask({ ...both, answered: { [offered.key]: now } }),
    ask({ ...both, answered: { 'body:2026-12-08:pattern': now } }),
  ], [null, null])
  eq('persisted Later waits two hours and does not block tomorrow', [
    ask({ ...both, answered: { 'body:2026-12-08:later': now - 3600000 } }),
    ask({ ...both, answered: { 'body:2026-12-08:later': now - 7200000 } })?.kind,
    ask({ ...both, today: '2026-12-09', now: now + 86400000, answered: { [offered.key]: now } })?.kind,
  ], [null, 'low', 'pattern'])
  eq('once a day, not after you just logged a condition, never when switched off', [
    ask({ checkins: [ci(14, 1)], answered: { 'body:2026-12-08:low': 1 } }),
    ask({ checkins: [ci(14, 1)], lastBodyMs: now - 3600000 }),
    ask({ checkins: [ci(14, 1)], rules: { askBody: false } }),
    ask({ checkins: [ci(14, 1)], answered: { 'body:2026-12-08:off': 1 } }),
  ], [null, null, null, null])
}
console.log('— a bus is a ride with a wait in it —')
{
  const D = await import('../src/lib/dayPath.js'); const K = await import('../src/lib/placeKinds.js')
  const t = (h, m) => new Date(2026, 11, 8, h, m).getTime()
  const stops = [
    { key: 'home', name: 'Home', lat: 45.4216, lng: -87.8743, start: t(0, 0), end: t(9, 19) },
    { key: '', name: '', lat: 45.4329, lng: -87.8817, start: t(9, 19), end: t(9, 25), trip: true },
    { key: '', name: '', lat: 45.4399, lng: -87.8896, start: t(9, 25), end: t(9, 34) },
    { key: '', name: '', lat: 45.4129, lng: -87.8617, start: t(9, 34), end: t(9, 44), trip: true },
    { key: 'work', name: 'Harborview Building', lat: 45.3929, lng: -87.8487, start: t(9, 44), end: null },
  ]
  const rows = D.dayPath(stops, { from: t(0, 0), to: t(24, 0), now: t(11, 0), modeOf: (s) => (s.trip ? 'car' : ''), modeLabel: (m) => ({ car: 'In the car', bus: 'On the bus' }[m]) })
  const ride = rows.find(r => r.kind === 'travel')
  eq('this morning: one journey, read as the bus, with its wait', [rows.filter(r => r.kind === 'travel').length, ride.mode, ride.label, ride.mins, ride.waited], [1, 'bus', 'On the bus', 25, 9])
  eq('logged whole, and only once it has been over a while', [K.activityLogs(rows, { dateKey: '2026-12-08', now: t(9, 50) }).length, K.activityLogs(rows, { dateKey: '2026-12-08', now: t(11, 0) }).map(a => [a.title, a.mins])], [0, [['Bus ride', 25]]])
  const car = D.dayPath([stops[0], { ...stops[1], end: t(9, 44) }, stops[4]], { from: t(0, 0), to: t(24, 0), now: t(11, 0), modeOf: (s) => (s.trip ? 'car' : ''), modeLabel: (m) => m })
  eq('a ride straight through stays a car', car.find(r => r.kind === 'travel').mode, 'car')
}
console.log('— a long drive with a quiet stretch —')
{
  const P = await import('../src/lib/placeStamps.js'), D = await import('../src/lib/dayPath.js'), K = await import('../src/lib/placeKinds.js')
  const t = (h, m) => new Date(2026, 11, 8, h, m).getTime()
  const home = { name: 'Home', lat: 45, lng: -90, radius: 100 }
  // About 90 km/h north toward home, a check-in every five minutes, then 26 with none.
  const drive = [0, 5, 10, 15, 20, 25, 51].map(m => ({ kind: 'ping', at: new Date(t(17, m)).toISOString(), lat: 45 - (60 - m) * 0.0135, lng: -90 }))
  const logs = (events, now) => K.activityLogs(D.dayPath(P.checkinStops(events, [home], { now }), { from: t(0, 0), to: t(24, 0), now, modeOf: () => 'car' }), { dateKey: '2026-12-08', now }).map(a => [a.title, a.mins])
  eq('quiet for 20 minutes on the road: not logged yet', logs(drive.slice(0, 6), t(17, 45)), [])
  eq('quiet for longer than a trip can be: logged', logs(drive.slice(0, 6), t(18, 15)), [['Car ride', 25]])
  const arrived = [...drive, { kind: 'ping', at: new Date(t(18, 0)).toISOString(), lat: 45, lng: -90 }]
  eq('home: the whole drive, once', logs(arrived, t(18, 20)), [['Car ride', 60]])
}
console.log('— what was that for? —')
{
  const Mi = await import('../src/lib/mind.js')
  const now = Date.parse('2026-12-08T15:00:00'), today = '2026-12-08', m = (mins) => now - mins * 60000
  const ask = (sessions, answered = {}, rules) => Mi.appAskFor({ today, now, sessions, answered, ...(rules ? { rules } : {}) })
  const long = [{ app: 'ChatGPT', s: m(60), e: m(40) }, { app: 'ChatGPT', s: m(38), e: m(20) }, { app: 'Claude', s: m(15), e: m(12) }]
  const a = ask(long)
  eq('a quarter of an hour or more in one app, just ended: asked once, with its length', [a?.app, a?.mins, Math.round((now - a.e) / 60000)], ['ChatGPT', 38, 20])
  const app = (name, labels) => Mi.appAskFor({ today, now, sessions: [{ app: name, s: m(60), e: m(20) }], labels })?.app
  eq('videos and scrolling, or an app whose answer is always the same, aren’t asked about', [
    app('TikTok'), app('Instagram'), app('Claude', { Claude: { 'Bloom dev': 4, Reading: 1 } }), app('Claude', { Claude: { 'Bloom dev': 2, Reading: 2 } })], [undefined, undefined, undefined, 'Claude'])
  eq('short uses, one still going, one already asked, or switched off: not asked', [ask([{ app: 'Claude', s: m(15), e: m(12) }]), ask([{ app: 'ChatGPT', s: m(40), e: m(1) }]), ask(long, { [a.key]: 1 }), ask(long, {}, { askApps: false })], [null, null, null, null])
}
console.log('— running behind, with something fixed ahead —')
{
  // Tomorrow: woke an hour late; seminar 10–11 and reception 11–3 are fixed.
  const tasks = [
    { id: 'rise', dur: 15, tag: 'personal' }, { id: 'walk', dur: 20, tag: 'personal' }, { id: 'bfast', dur: 15, tag: 'personal' },
    { id: 'comps', dur: 60, tag: 'career' }, { id: 'email', dur: 15, tag: 'career' }, { id: 'meds', dur: 15, tag: 'health', med: true }, { id: 'work', dur: 550, tag: 'career', isBlock: true },
  ]
  const fixed = [{ start: 600, end: 660 }, { start: 660, end: 900 }]
  const slid = { rise: 480, walk: 495, bfast: 515, comps: 570, email: 630, meds: 640, work: 570 }
  const plan = F.stepAround(slid, tasks, fixed)
  eq('what lands on the seminar goes to after the fixed things, one after another; nothing that fits is touched', plan, { rise: 480, walk: 495, bfast: 515, comps: 900, email: 960, meds: 975, work: 570 })
  // Woke at 9:30: the morning itself now lands on the seminar.
  eq('a walk and breakfast that land on it move to after it, in order, and none is taken off', F.stepAround({ rise: 570, walk: 585, bfast: 605 }, tasks, fixed), { rise: 570, walk: 900, bfast: 920 })
  eq('nothing fixed that day: nothing changes', F.stepAround(slid, tasks, []), slid)
}
// Around an appointment: a long flexible task is split with room to spare (Vivian, 2026-12-28).
{
  const clinic = { key: 'loc:clinic', name: 'the clinic', kind: 'set' }, lab = { key: 'lab', name: 'the lab', kind: 'lab' }
  const far = { key: 'loc:far', lat: 44.0, lng: -92.5 }, here = { key: 'loc:here', lat: 44.02, lng: -92.5 }
  eq('room: the usual trip when only the fixed thing is somewhere, none when it has no place or is at the lab', [F.roomBetween(null, clinic), F.roomBetween(null, null), F.roomBetween(null, lab), F.roomBetween(lab, clinic)], [15, 0, 0, 15])
  eq('room: from the distance when both are known, none for the same place', [F.roomBetween(here, far), F.roomBetween(clinic, clinic)], [10, 0])
  const draw = { mins: 780, dur: 30 }   // the dentist at 1:00
  eq('a long task running into it: the first part ends a trip before, the rest comes a trip after', F.splitAround({ start: 574, dur: 210 }, draw, 15), { before: { start: 574, dur: 191 }, after: { start: 825, dur: 19 }, room: 15 })
  eq('mins works as the start too', F.splitAround({ mins: 574, dur: 210 }, draw, 0).before, { start: 574, dur: 206 })
  eq('the rest is never under five minutes', F.splitAround({ start: 572, dur: 210 }, draw, 0).after, { start: 810, dur: 5 })
  eq('not running into it: nothing', [F.splitAround({ start: 540, dur: 210 }, draw, 0), F.splitAround({ start: 790, dur: 60 }, draw, 0), F.splitAround({ start: 810, dur: 60 }, draw, 0)], [null, null, null])
  eq('under an hour, or under half an hour of it before: nothing', [F.splitAround({ start: 740, dur: 50 }, draw, 0), F.splitAround({ start: 760, dur: 90 }, draw, 0)], [null, null])
  eq('a trip, a meal, a dose, a lab step, a block, someone in it, or one told not to: nothing', ['trip', 'meal', 'med', 'busy', 'isBlock', 'person'].map(k => F.splitAround({ start: 574, dur: 210, [k]: true }, draw, 0)).concat([F.splitAround({ start: 574, dur: 210, split: false }, draw, 0)]), [null, null, null, null, null, null, null])
}
// Generic nudge, Mind & Body and notification entry share the same offer state.
{
  const Mi = await import('../src/lib/mind.js')
  const today = '2026-12-16', k = 'mood-offer:' + today, at = Date.now()
  const allow = (answered, now = at, showing = false) => Mi.automaticMoodAllowed({today, now, answered, showing})
  eq('initial mood offer allowed', allow({}), true)
  eq('relaunch does not repeat an ignored offer', allow({[k + ':shown']:at}, at + 60_000), false)
  eq('the visible sheet remains usable while open', allow({[k + ':shown']:at}, at + 60_000, true), true)
  eq('Later must expire before a new offer', [allow({[k + ':shown']:at,[k + ':later']:at+1},at+1000),allow({[k + ':shown']:at,[k + ':later']:at+1},at+7200001)], [false,true])
  eq('a saved or declined offer ends the daily slot', allow({[k + ':done']:at},at+8000000), false)
}

console.log('— after midnight is still that night —')
const { nightMins } = await import('../src/lib/dayMovesPure.js')
eq('an evening task moved to 12:23 AM is that night', nightMins(23, 1320), 1463)
eq('a morning task, an evening time, or nothing moved is left alone', [nightMins(23, 420), nightMins(1290, 1320), nightMins(300, 1320), nightMins(undefined, 1320)], [23, 1290, 300, undefined])
eq('and being up since 7 no longer drops it', F.saneMoves({ w: nightMins(23, 1320) }, [{ id: 'w', base: 1320, dur: 130 }], 450), { w: 1463 })
const { nextStepDay, stepOnDay } = await import('../src/lib/stepList.js')
const every2 = { id: 's', text: 'Water the fern', repeat: { freq: 'daily', interval: 2, since: '2026-12-26', startDate: '2026-12-26' } }
eq('every 2 days: not on the 31st, next on the 1st', [stepOnDay(every2, '2026-12-31'), nextStepDay(every2, '2026-12-31')], [false, '2027-01-01'])

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
