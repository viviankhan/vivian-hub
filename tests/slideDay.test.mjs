// The rest of the day follows (src/lib/slideDay.js): running late slides
// everything that isn't pinned, Work included; taking a flexible task off
// lets what follows move up.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const S = await import(resolve(REPO, 'src/lib/slideDay.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (h, m = 0) => h * 60 + m

// Dec 10 as planned at 7:45 AM: drive 8:20, bus 8:25, Work 8:30 to 5:40,
// Clock In 8:50 inside Work, walk to Bravo 8:55, coffee with Ann 9:00 (pinned),
// walk back 10:00, email 10:10, class 2:00 (pinned), Baustin 3:30 (pinned).
const day = () => [
  { id: 'drive', mins: at(8, 20), dur: 5, trip: true },
  { id: 'bus', mins: at(8, 25), dur: 25, trip: true },
  { id: 'work', mins: at(8, 30), dur: 550, isBlock: true },
  { id: 'clockin', mins: at(8, 50), dur: 5 },
  { id: 'walkBravo', mins: at(8, 55), dur: 5, trip: true },
  { id: 'coffee', mins: at(9), dur: 40, keeps: true },
  { id: 'walkBack', mins: at(10), dur: 10, trip: true },
  { id: 'email', mins: at(10, 10), dur: 20 },
  { id: 'class', mins: at(14), dur: 85, keeps: true },
  { id: 'baustin', mins: at(15, 30), dur: 30, keeps: true },
]

// Running 20 minutes late from the drive.
{
  const items = day()
  const ids = S.followersOf(items, { from: at(8, 20), pivotId: 'drive' })
  eq('followers: everything after the drive that is not pinned, Work included', ids, ['bus', 'work', 'clockin', 'walkBravo', 'walkBack', 'email'])
  const t = S.slideTargets(items, ids, 20)
  eq('the bus slides 20 min: a trip ending at the coffee stays timed to it', t.bus, at(8, 45))
  eq('Work slides 20 min with everything else', t.work, at(8, 50))
  eq('Clock In would land on the coffee, so it goes after it: a flexible task ends before a fixed one', t.clockin, at(9, 40))
  eq('the walk to coffee leads into it, so it is not stepped past the coffee', t.walkBravo, at(9, 15))
  eq('walk back slides by the same 20 (coffee is over by then)', t.walkBack, at(10, 20))
  eq('email slides by the same 20', t.email, at(10, 30))
  eq('pinned things are never moved', [t.coffee, t.class, t.baustin], [undefined, undefined, undefined])
}

// Something ticked by hand stays where it happened.
{
  const items = day().map(x => x.id === 'bus' ? { ...x, done: true } : x)
  const ids = S.followersOf(items, { from: at(8, 20), pivotId: 'drive' })
  eq('a ticked task does not follow', ids.includes('bus'), false)
}

// A block already under way (Work since 8:30) does not move when a task
// inside it runs late.
{
  const items = day()
  const ids = S.followersOf(items, { from: at(10), pivotId: 'walkBack' })
  eq('Work under way stays', ids.includes('work'), false)
  eq('email after the walk back follows', ids.includes('email'), true)
}

// A task pushed onto a pinned thing steps past it, and what was behind it
// is pushed along so the two don't end up on top of each other.
{
  const items = [
    { id: 'a', mins: at(13, 0), dur: 45 },
    { id: 'b', mins: at(13, 45), dur: 15 },
    { id: 'class', mins: at(14), dur: 85, keeps: true },
    { id: 'c', mins: at(15, 25), dur: 20 },
  ]
  const t = S.slideTargets(items, ['a', 'b', 'c'], 30)
  eq('a lands on class: after it', t.a, at(15, 25))
  eq('b lands on class too (it is no trip to it), so it goes after a', t.b, at(16, 10))
  eq('c would sit on a and b, which stepped aside: after them', t.c, at(16, 25))
  const trip = S.slideTargets(items.map(x => x.id === 'b' ? { ...x, trip: true } : x), ['a', 'b', 'c'], 30)
  eq('the walk to class leads into it, so it stays where the slide puts it', trip.b, at(14, 15))
}

// A long flexible task that runs into something fixed is split around it, with
// room to get there and back (lib/fixed.js splitAround). Vivian (2026-12-28),
// of a three-hour task (9:30 to 1:00) slid four minutes onto a fixed 1:00
// appointment, with no travel time left: "A flexible task should end before a
// fixed one". A made-up day: a data task, the dentist.
{
  const clinic = { key: 'loc:dentist', name: 'the dentist', kind: 'set' }
  const items = [
    { id: 'data', mins: at(9, 30), dur: 210 },
    { id: 'dentist', mins: at(13), dur: 30, keeps: true, place: clinic },
    { id: 'notes', mins: at(13, 30), dur: 30 },
  ]
  const plan = S.slidePlan(items, ['data', 'notes'], 4)
  eq('it starts where the slide puts it', plan.targets.data, at(9, 34))
  eq('and is split: the first part ends a trip before the dentist, the rest comes a trip after it', plan.splits,
    [{ id: 'data', before: { start: at(9, 34), dur: 191 }, after: { start: at(13, 45), dur: 19 }, wallId: 'dentist' }])
  eq('what followed steps past the rest of it', plan.targets.notes, at(14, 4))
  eq('slideTargets alone gives only the starts', S.slideTargets(items, ['data', 'notes'], 4), { data: at(9, 34), notes: at(14, 4) })
  // No place on the fixed thing: "room to spare" all the same (Vivian, 2026-12-28).
  eq('no place set: still a quarter hour each side', S.slidePlan(items.map(x => ({ ...x, place: undefined })), ['data'], 4).splits[0],
    { id: 'data', before: { start: at(9, 34), dur: 191 }, after: { start: at(13, 45), dur: 19 }, wallId: 'dentist' })
  // A short task, a meal, a trip, or something with someone isn't split: whole after, with room.
  const whole = (x, delta = 20) => S.slidePlan([{ id: 'x', mins: at(11, 40), dur: 70, ...x }, { id: 'dentist', mins: at(13), dur: 30, keeps: true, place: clinic }], ['x'], delta)
  eq('a meal goes whole to after it, with the trip back', [whole({ meal: true }).targets.x, whole({ meal: true }).splits.length], [at(13, 45), 0])
  eq('a task of under an hour, or with someone, or a dose, or a lab step, too', [whole({ dur: 50, mins: at(12) }), whole({ person: true }), whole({ med: true }), whole({ busy: true })].map(p => p.targets.x), [at(13, 45), at(13, 45), at(13, 45), at(13, 45)])
  eq('too little of it before the fixed thing (under half an hour): whole after', [whole({}, 60).splits.length, whole({}, 60).targets.x], [0, at(13, 45)])
  eq('enough of it before: split', whole({}).splits[0], { id: 'x', before: { start: at(12), dur: 45 }, after: { start: at(13, 45), dur: 25 }, wallId: 'dentist' })
  // Already on the fixed thing where it is (slid there before this rule): `fix` splits it in place, moving nothing else.
  const on = [{ id: 'data', mins: at(11, 34), dur: 210 }, { id: 'dentist', mins: at(13), dur: 30, keeps: true, place: clinic }, { id: 'later', mins: at(16), dur: 30 }]
  const fixed = S.slidePlan(on, [], 0, { fix: ['data'] })
  eq('fixed in place: the same start, split around the dentist', [fixed.targets, fixed.splits], [{ data: at(11, 34) }, [{ id: 'data', before: { start: at(11, 34), dur: 71 }, after: { start: at(13, 45), dur: 139 }, wallId: 'dentist' }]])
  eq('one planned to start during the fixed thing is left there', S.slidePlan([{ id: 'notes', mins: at(13, 10), dur: 60 }, { id: 'dentist', mins: at(13), dur: 30, keeps: true }], [], 0, { fix: ['notes'] }), { targets: { notes: at(13, 10) }, splits: [] })
  eq('nothing to fix: nothing', S.slidePlan(on, [], 0), { targets: {}, splits: [] })
  // The rest of it lands clear of the next fixed thing too.
  const two = S.slidePlan([{ id: 'data', mins: at(9, 30), dur: 210 }, { id: 'dentist', mins: at(13), dur: 30, keeps: true }, { id: 'class', mins: at(13, 30), dur: 60, keeps: true }], ['data'], 30)
  eq('the rest comes after the class that follows the dentist', two.splits[0].after, { start: at(14, 30), dur: 45 })
}

// Something planned during a pinned thing (notes during class) stays during it.
{
  const items = [
    { id: 'class', mins: at(14), dur: 85, keeps: true },
    { id: 'notes', mins: at(14, 10), dur: 20 },
  ]
  eq('already inside a pinned thing: only slides', S.slideTargets(items, ['notes'], 15).notes, at(14, 25))
}

// Blocks never step around what is inside them.
{
  const items = [
    { id: 'work', mins: at(8, 30), dur: 550, isBlock: true },
    { id: 'coffee', mins: at(9), dur: 40, keeps: true },
  ]
  eq('Work slides onto coffee without stepping', S.slideTargets(items, ['work'], 40).work, at(9, 10))
}

// Clock In (9:10, 5 min) deleted: the walk to Bravo at 9:15 moves up to 9:10;
// coffee is pinned, so nothing after it moves.
{
  const items = [
    { id: 'bus', mins: at(8, 45), dur: 25 },
    { id: 'work', mins: at(9, 10), dur: 470, isBlock: true },
    { id: 'walkBravo', mins: at(9, 15), dur: 5 },
    { id: 'coffee', mins: at(9, 20), dur: 40, keeps: true },
    { id: 'walkBack', mins: at(10), dur: 10 },
  ]
  const t = S.closeGapTargets(items, { at: at(9, 15), gap: 5, nowMins: at(8, 46), skipId: 'clockin' })
  eq('the walk to Bravo moves up into Clock In\'s time', t, { walkBravo: at(9, 10) })
}

// Moving up stops at a long free stretch, and never goes before now.
{
  const items = [
    { id: 'chore', mins: at(11), dur: 30 },
    { id: 'read', mins: at(11, 30), dur: 30 },
    { id: 'later', mins: at(13), dur: 30 },
  ]
  const t = S.closeGapTargets(items, { at: at(11), gap: 30, nowMins: at(10, 45) })
  // chore can only start at now (10:45), so it ends 11:15 and read follows it then, not on top of it.
  eq('the run moves up, the task after an hour free does not', t, { chore: at(10, 45), read: at(11, 15) })
  eq('nothing moves to before now', t.chore >= at(10, 45), true)
}

// A block that starts inside the run moves up with it.
{
  const items = [
    { id: 'drive', mins: at(8, 30), dur: 5 },
    { id: 'bus', mins: at(8, 35), dur: 25 },
    { id: 'work', mins: at(9), dur: 480, isBlock: true },
    { id: 'clockin', mins: at(9), dur: 5 },
  ]
  const t = S.closeGapTargets(items, { at: at(8, 30), gap: 15, nowMins: at(7) })
  eq('drive, bus, Work and Clock In all move up 15', t, { drive: at(8, 15), bus: at(8, 20), clockin: at(8, 45), work: at(8, 45) })
}

// Started early (bus got in early): the walk starts at 9:05 instead of 9:10,
// so it ends at 9:10. What follows moves up as far as coffee, which is pinned
// and stays put; nothing moves to before the walk's new end.
{
  const items = [
    { id: 'work', mins: at(9, 10), dur: 470, isBlock: true },
    { id: 'coffee', mins: at(9, 15), dur: 40, keeps: true },
    { id: 'back', mins: at(9, 55), dur: 10 },
  ]
  const t = S.closeGapTargets(items, { at: at(9, 15), gap: 5, nowMins: at(9, 10), skipId: 'walk' })
  eq('early start: coffee stays, nothing after it moves', t, {})
  const items2 = [
    { id: 'a', mins: at(9, 15), dur: 10 },
    { id: 'b', mins: at(9, 25), dur: 10 },
    { id: 'coffee', mins: at(9, 40), dur: 40, keeps: true },
  ]
  const t2 = S.closeGapTargets(items2, { at: at(9, 15), gap: 5, nowMins: at(9, 10) })
  eq('early start: the run before coffee moves up 5', t2, { a: at(9, 10), b: at(9, 20) })
}

// Nothing freed, nothing moves.
eq('no gap, no moves', S.closeGapTargets([{ id: 'a', mins: 600, dur: 10 }], { at: 590, gap: 0 }), {})

// Moved earlier (Blocking 1:00 to 12:35): only what sits before the next
// pinned thing follows it up. The stain handoff and the class are pinned, so
// lunch moves and nothing after class is offered.
{
  const items = [
    { id: 'lunch', mins: at(13, 50), dur: 10 },
    { id: 'handoff', mins: at(13, 45), dur: 5, keeps: true },
    { id: 'class', mins: at(14), dur: 85, keeps: true },
    { id: 'pubwalk', mins: at(16), dur: 10, trip: true },
    { id: 'happy', mins: at(16, 10), dur: 50, keeps: true },
    { id: 'bus', mins: at(17), dur: 25 },
  ]
  const t = S.pullUpTargets(items, { from: at(13), pivotId: 'blocking', delta: -25, nowMins: at(12, 35) })
  eq('earlier: stops at the handoff, which is pinned', t, {})
  const items2 = items.filter(x => x.id !== 'handoff')
  const t2 = S.pullUpTargets(items2, { from: at(13), pivotId: 'blocking', delta: -25, nowMins: at(12, 35) })
  eq('earlier: lunch moves up, nothing after class', t2, { lunch: at(13, 25) })
  const t3 = S.pullUpTargets([{ id: 'w', mins: at(16), dur: 10, trip: true }, { id: 'h', mins: at(16, 10), dur: 50, keeps: true }], { from: at(15, 30), delta: -20 })
  eq('earlier: the walk to a pinned event stays timed to it', t3, {})
}

// A task moving up may not land inside a hands-on lab step: blocking ends
// at 1:20 and the stain runs to the 1:45 handoff, so lunch can't go to 1:25.
{
  const items = [
    { id: 'stainstart', mins: at(13, 20), dur: 25, busy: true },
    { id: 'lunch', mins: at(13, 50), dur: 10 },
    { id: 'class', mins: at(14), dur: 85, keeps: true },
  ]
  const t = S.pullUpTargets(items, { from: at(13), pivotId: 'blocking', delta: -25, nowMins: at(12) })
  eq('earlier: the stain moves up with blocking and lunch follows it', t, { stainstart: at(12, 55), lunch: at(13, 25) })
  const t2 = S.pullUpTargets([{ id: 'stain', mins: at(13, 20), dur: 25, busy: true, done: true }, { id: 'lunch', mins: at(13, 50), dur: 10 }], { from: at(13), delta: -25 })
  eq('earlier: lunch lands after a lab step that stays', t2, { lunch: at(13, 45) })
}

// Work runs past 5:00 and it's 5:41: the bus home and the evening start at
// 5:45, when Work now ends. Pinned and ticked items don't count.
{
  const items = [
    { id: 'bus', mins: at(17), dur: 25, trip: true },
    { id: 'after', mins: at(17, 20), dur: 255, isBlock: true },
    { id: 'drive', mins: at(17, 25), dur: 10 },
    { id: 'meds', mins: at(22, 30), dur: 5, keeps: true },
  ]
  eq('catch up: the bus moves to when Work now ends', S.catchUpDelta(items, { from: at(17) - 0.5, pivotId: 'work', to: at(17, 45) }), 45)
  eq('catch up: nothing to move once the bus is at the end', S.catchUpDelta(items, { from: at(17) - 0.5, pivotId: 'work', to: at(17) }), 0)
  eq('catch up: only pinned items left', S.catchUpDelta([{ id: 'meds', mins: at(22, 30), keeps: true }], { from: at(17) - 0.5, to: at(17, 45) }), 0)
  eq('catch up: a ticked bus is skipped', S.catchUpDelta([{ id: 'bus', mins: at(17), done: true }, { id: 'drive', mins: at(18) }], { from: at(17) - 0.5, to: at(18, 10) }), 10)
}

// Pulling up must not stack two tasks onto the same minute (ChatGPT review #15).
{
  // Now is 2:10. Study 2:15 (15 min) and admin 2:30 (30 min) are pulled up by 30.
  const items = [{ id: 'study', mins: 135, dur: 15 }, { id: 'admin', mins: 150, dur: 30 }]
  const t = S.pullUpTargets(items, { from: 100, delta: -30, nowMins: 130 })
  eq('pull-up: study starts at now', t.study, 130)
  eq('pull-up: admin waits for study to end, not on top of it', t.admin, 145)
}
{
  // A finished lab step 1:40–2:10 sits in front; a 40-min gap closes after it.
  const items = [{ id: 'lab', mins: 100, dur: 30, busy: true, done: true }, { id: 'study', mins: 135, dur: 15 }, { id: 'admin', mins: 150, dur: 30 }]
  const t = S.closeGapTargets(items, { at: 135, gap: 40 })
  eq('close gap: study lands after the lab step', t.study, 130)
  eq('close gap: admin lands after study, not stacked', t.admin, 145)
}
{
  // Nothing moves later than where it was, and pinned stops still hold.
  const items = [{ id: 'a', mins: 120, dur: 30 }, { id: 'b', mins: 140, dur: 10 }, { id: 'pin', mins: 160, dur: 30, keeps: true }, { id: 'c', mins: 200, dur: 10 }]
  const t = S.pullUpTargets(items, { from: 100, delta: -10, nowMins: null })
  eq('pull-up: a moves 10 earlier', t.a, 110)
  eq('pull-up: b, which overlapped a before, may still move 10 earlier', t.b, 130)
  eq('pull-up: nothing past the pinned item moves', t.c, undefined)
}
// Manual edits are previews; the caller decides whether to apply any of them.
{
  const items = [
    { id:'old', mins:480, dur:30 }, { id:'replacement', mins:480, dur:60 },
    { id:'next', mins:510, dur:15 }, { id:'checked', mins:520, dur:10, done:true },
    { id:'pin', mins:600, dur:30, keeps:true }, { id:'later', mins:660, dur:10 },
  ]
  const pivot={id:'old',mins:480,dur:30,title:'Review',isBlock:true}
  eq('container end-only edit offers moving flexible followers, never the saved replacement', S.manualScheduleShift(items,{pivot,newMins:480,newDuration:60,newId:'replacement',nowMins:475}),{delta:30,targets:{next:540}})
  eq('durations and starts that did not change produce no choice',S.manualScheduleShift(items,{pivot,newMins:480,newDuration:30}),null)
  eq('manual start changes never include already started followers',S.manualScheduleShift([{id:'busy',mins:489,dur:55,started:true},{id:'next',mins:510,dur:15}],{pivot:{...pivot,isBlock:false},newMins:500,nowMins:500}),{delta:20,targets:{next:530}})
  eq('Sleep bedtime correction with unchanged wake time does not propose shifts',S.manualScheduleShift(items,{pivot:{...pivot,title:'Sleep'},newMins:490,newDuration:20}),null)
  // Vivian (2026-12-14): "I shifted morning routine down and walking prince didn't move".
  {
    const day=[{id:'walk',mins:500,dur:30},{id:'rise',mins:512,dur:30},{id:'over',mins:430,dur:20}]
    const morning={id:'morning',mins:420,dur:90,title:'Morning routine',isBlock:true}
    const r=S.manualScheduleShift(day,{pivot:morning,newMins:550,nowMins:508})
    eq('moving a block takes a task whose start has only gone by', r && r.targets.walk, 630)
    eq('…and an unticked task that sat inside it, even one that is over', r && r.targets.over, 560)
    eq('…and what follows', r && r.targets.rise, 642)
    eq('a task you started stays', S.manualScheduleShift([{id:'walk',mins:500,dur:30,started:true}],{pivot:{id:'rise',mins:470,dur:20},newMins:480,nowMins:508}), null)
    eq('a task that was over before now stays when the moved thing is not a block', S.manualScheduleShift([{id:'old',mins:470,dur:20},{id:'next',mins:520,dur:10}],{pivot:{id:'p',mins:500,dur:5},newMins:510,nowMins:508}), null)
  }
  eq('an edit entirely in the past cannot move future work',S.manualScheduleShift(items,{pivot,newMins:480,newDuration:40,nowMins:540}),null)
}

// Fixed describes followers, not whether a direct edit can offer choices.
{
  const pivot={id:'appointment',mins:540,dur:30,title:'Appointment',fixed:true}
  const items=[
    {id:'before',mins:525,dur:5}, {id:'first',mins:570,dur:10},
    {id:'other-fixed',mins:660,dur:20,keeps:true}, {id:'after-fixed',mins:720,dur:10},
    {id:'done',mins:800,dur:10,done:true},
  ]
  eq('editing fixed time still previews flexible work, but not beyond an unused gap',
    S.manualScheduleShift(items,{pivot,newMins:555,newDuration:30,nowMins:480}),
    {delta:15,targets:{first:585}})
  eq('moving a fixed pivot earlier only offers contiguous flexible work',
    S.manualScheduleShift(items,{pivot,newMins:525,newDuration:30,nowMins:480}),
    {delta:-15,targets:{first:555}})
  eq('a large fixed time move into free time leaves everything else alone',
    S.manualScheduleShift(items,{pivot,newMins:750,newDuration:30,nowMins:480}),
    null)
}

{
  const pivot={id:'rise',mins:480,dur:20}
  const items=[{id:'morning',mins:480,dur:90,isBlock:true},{id:'walk',mins:510,dur:20},
    {id:'breakfast',mins:535,dur:20},{id:'untouched',mins:600,dur:20}]
  eq('Rise and Shine carries its morning container, free minutes absorb the ripple',
    S.manualScheduleShift(items,{pivot,newMins:510}),{delta:30,targets:{morning:510,walk:530,breakfast:550}})
  eq('a container opening reached by the new window moves without occupying its empty span',
    S.manualScheduleShift([{id:'morning',mins:510,dur:90,isBlock:true},{id:'buffered',mins:600,dur:5}],
      {pivot,newMins:500}),{delta:20,targets:{morning:520}})
  eq('a fully sufficient buffer prevents unrelated shifts',
    S.manualScheduleShift(items.slice(1),{pivot,newMins:490}),null)
  eq('editing a later child never drags the whole container',
    S.manualScheduleShift([{id:'morning',mins:470,dur:90,isBlock:true},{id:'earlier',mins:475,dur:10}],
      {pivot:{id:'later',mins:500,dur:10},newMins:520}),null)
  eq('a fixed pivot can still push affected flexible tasks without moving other fixed slots',
    S.manualScheduleShift([{id:'next',mins:500,dur:20},{id:'fixed',mins:520,dur:15,keeps:true},
      {id:'alsoAffected',mins:535,dur:10},{id:'unaffected',mins:600,dur:5}],
      {pivot:{...pivot,fixed:true},newMins:495}),{delta:15,targets:{next:535,alsoAffected:555}})
}
console.log('— Sleep ends at your next task (Dec 17) —')
{
  const sleep = { start: at(0, 10), end: at(7) }
  eq('a routine moved to 5:30 ends Sleep at 5:30', S.sleepEndAt(sleep, [at(5, 30), at(7), at(13)]), at(5, 30))
  eq('the next task at 7:00, as planned: unchanged', S.sleepEndAt(sleep, [at(7), at(13)]), null)
  eq('nothing until 8:00: Sleep runs on to 8:00', S.sleepEndAt(sleep, [at(8), at(13)]), at(8))
  eq('nothing until 1 PM: left at 7:00', S.sleepEndAt(sleep, [at(13)]), null)
  eq('meds at bedtime, in Sleep’s first hour, don’t end it', S.sleepEndAt(sleep, [at(0, 30), at(7)]), null)
  eq('nothing else that day: unchanged', S.sleepEndAt(sleep, []), null)
}
console.log('— In the middle of it: what it runs into waits for it (Dec 28) —')
{
  // Rise and Shine 7:04 for 22 min, in Focus; Walk Prince 7:19; breakfast 8:00; Lab meeting 8:30 (pinned); Work 9:14 (a block).
  const morning = () => [
    { id: 'rise', mins: at(7, 4), dur: 22 },
    { id: 'walk', mins: at(7, 19), dur: 30 },
    { id: 'breakfast', mins: at(8), dur: 30 },
    { id: 'lab', mins: at(8, 30), dur: 60, keeps: true },
    { id: 'work', mins: at(9, 14), dur: 540, isBlock: true },
    { id: 'early', mins: at(6, 30), dur: 10 },
  ]
  eq('on time at 7:19 (the routine ends 7:26): Walk Prince goes right after it, at 7:30',
    S.runsIntoTargets(morning(), { pivotId: 'rise', start: at(7, 4), end: at(7, 26) }), { walk: at(7, 30) })
  eq('at 7:36, still on it: Walk Prince to 7:40; breakfast, which it now runs into, would end on the lab meeting, so it goes after that',
    S.runsIntoTargets(morning(), { pivotId: 'rise', start: at(7, 4), end: at(7, 37) }), { walk: at(7, 40), breakfast: at(9, 30) })
  eq('the lab meeting keeps its time, and Work is a frame: neither moves', (() => {
    const t = S.runsIntoTargets(morning(), { pivotId: 'rise', start: at(7, 4), end: at(7, 37) }); return [t.lab, t.work, t.early] })(), [undefined, undefined, undefined])
  eq('once they are where that put them, the same reading moves nothing more',
    S.runsIntoTargets(morning().map(x => x.id === 'walk' ? { ...x, mins: at(7, 40) } : x.id === 'breakfast' ? { ...x, mins: at(9, 30) } : x), { pivotId: 'rise', start: at(7, 4), end: at(7, 37) }), {})
  eq('a task you already started is not moved',
    S.runsIntoTargets(morning().map(x => x.id === 'walk' ? { ...x, started: true } : x), { pivotId: 'rise', start: at(7, 4), end: at(7, 26) }), {})
  eq('nothing to say when it has not run past its start', S.runsIntoTargets(morning(), { pivotId: 'rise', start: at(7, 4), end: at(7, 4) }), {})
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
