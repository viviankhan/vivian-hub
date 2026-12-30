import assert from 'node:assert/strict'
import { guestSpots, placeGuest, inDayOrder, orderSteps, orderBack, stepOnDay, putStep, takeStep, dropStep, undropStep, restoreStep, stepDates, stepRule, withStepRule, tickedWithIt, tickedByHand } from '../src/lib/stepList.js'
import { computeTimeEntries } from '../src/lib/insights.js'
const a = { id:'a', text:'A' }, b = { id:'b', text:'B' }, n = { id:'n', text:'New' }
assert.deepEqual(putStep([a, b], 'a', n), [a, n, b])
const has = [a, b, n]
assert.equal(putStep(has, 'a', n), has)            // already there: the same list
assert.deepEqual(takeStep([a, n, b], n), [a, b])
// Undo after someone else renamed B, ticked A and added C: all of that stays.
assert.deepEqual(takeStep([{ ...a, done:true }, n, { ...b, text:'B2' }, { id:'c', text:'C' }], n), [{ ...a, done:true }, { ...b, text:'B2' }, { id:'c', text:'C' }])
const renamed = [a, { ...n, text:'New, renamed' }]
assert.equal(takeStep(renamed, n), renamed)        // changed since: left alone
assert.equal(stepOnDay({ ...n, only:'2026-12-16' }, '2026-12-17'), false)
assert.equal(stepOnDay({ ...n, only:'2026-12-16' }, '2026-12-16'), true)
assert.equal(stepOnDay({ ...n, from:'2026-12-16' }, '2026-12-15'), false)
assert.equal(stepOnDay({ ...n, from:'2026-12-16' }, '2026-12-20'), true)
assert.equal(stepOnDay({ ...n, days:['friday'] }, '2026-12-18'), true)
assert.equal(stepOnDay({ ...n, days:['friday'] }, '2026-12-17'), false)
// A step's own repeat, the same rule a task has.
{
  const shower = { id:'s', text:'Shower' }, day = '2026-12-16', shows = (s, ds) => ds.map(d => stepOnDay(s, '2026-12-' + d) ? d : '--').join(' ')
  const every2 = withStepRule(shower, { freq:'daily', interval:2 }, shower, day)
  assert.equal(shows(every2, ['14', '15', '16', '17', '18', '19', '20']), '14 15 16 -- 18 -- 20')   // the days before it was set stay
  assert.deepEqual(stepDates(every2), { repeat: every2.repeat })                                       // saved again as it is
  assert.equal(shows(withStepRule(shower, { freq:'daily', interval:2 }, null, day), ['14', '15', '16', '17', '18']), '-- -- 16 -- 18')
  const monthly = withStepRule(shower, { freq:'monthly' }, shower, day)
  assert.deepEqual(['2026-12-17', '2027-01-16', '2027-01-17'].map(d => stepOnDay(monthly, d)), [false, true, false])
  // Changed again later, it still counts from when it was first set.
  assert.equal(withStepRule(every2, { ...stepRule(every2), interval:3 }, every2, '2026-12-24').repeat.since, day)
  // Weekdays and every day are kept as they always were.
  assert.deepEqual(withStepRule(every2, { freq:'weekly', days:['friday'] }, every2, day), { ...shower, days:['friday'] })
  assert.equal(stepRule(withStepRule(every2, { freq:'daily' }, every2, day)), null)
  // Weekdays before, then every other week: before it was set, the weekdays.
  const fri = { ...shower, days:['friday'] }, alt = withStepRule(fri, { freq:'weekly', interval:2, days:['friday'] }, fri, day)
  assert.equal(shows(alt, ['11', '17', '18', '25']), '11 -- 18 --')
  // Counted from the last time it was done.
  assert.equal(shows({ ...every2, last:[{ from:'2026-12-18', at:'2026-12-19' }] }, ['18', '19', '20', '21']), '18 -- -- 21')
}
// Removing one: just that day, or from it on. Its place, id and earlier days stay.
const D = '2026-12-16', on = (list, d) => list.filter(s => stepOnDay(s, d)).map(s => s.id).join('')
const abc = [a, { ...b, days:['monday', 'wednesday', 'thursday'] }, n]
const day1 = dropStep(abc, 'b', D, true), onward = dropStep(abc, 'b', D, false)
assert.deepEqual(['2026-12-14', D, '2026-12-17'].map(d => on(day1, d)), ['abn', 'an', 'abn'])
assert.deepEqual(['2026-12-14', D, '2026-12-17'].map(d => on(onward, d)), ['abn', 'an', 'an'])
assert.deepEqual(undropStep(day1, abc[1], D, true), abc)
assert.deepEqual(undropStep(onward, abc[1], D, false), abc)
assert.equal(dropStep(day1, 'b', D, false), day1)                       // already off that day
const twice = dropStep(day1, 'b', '2026-12-17', false)
assert.deepEqual(undropStep(twice, day1[1], '2026-12-17', false), day1)  // the first removal stays
const reworded = onward.map(s => s.id === 'b' ? { ...s, text:'B2' } : s)
assert.equal(undropStep(reworded, abc[1], D, false), reworded)
assert.deepEqual(stepDates(twice[1]), { gone:'2026-12-17', off:[D] })
assert.deepEqual(restoreStep([a, n], b, 'a'), [a, b, n])
assert.deepEqual(restoreStep([b, n], a, undefined), [a, b, n])
// A step's tick adds no time of its own in Insights: the task counts once.
const t = [{ id:'r', label:'08:00 — Morning', durationMins:20, subtasks:[a] }]
const one = computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true } }).length
assert.equal(computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true, '2026-12-16_r~a':true, '2026-12-16_r~s/a':false } }).length, one)
assert.equal(one, 1)
console.log('step days, exact Undo and single counting passed')

// Un-ticking a task opens the steps its tick ticked, and keeps the ones you tapped.
{
  const day = '2026-12-26_r~', ticks = { [day + 'a']: true, [day + 'b']: true, [day + 'c']: false }
  assert.deepEqual(tickedWithIt(['a', 'b', 'c', 'd'].map(x => day + x), ticks, [{ storageKey: day + 'a' }]), [day + 'b'])
  const was = [{ id:'a', done:true, withTask:true }, { id:'b', done:true, withTask:true }]
  assert.deepEqual(tickedByHand([{ ...was[0], done:false }, was[1]], was), [{ id:'a', done:false }, was[1]])
  assert.deepEqual(tickedByHand(was, was), was)
}

// Dragged into another order: one day only, or for good. A step for other days keeps its place.
{
  const ids = (l) => l.map(s => s.id).join(''), list = ['a','b','x','c'].map(id => ({ id, text:id })), day = '2026-12-28'
  const today = orderSteps(list, ['c','a','b'], day)
  assert.equal(ids(inDayOrder(today, day)), 'cabx')
  assert.equal(ids(inDayOrder(today, '2026-12-29')), 'abxc')
  assert.deepEqual(stepDates(today[0]), { at:{ [day]:1 } })
  const good = orderSteps(today, ['c','a','b'])
  assert.equal(ids(good), 'caxb')
  assert.equal(good.some(s => s.at), false)
  assert.deepEqual(orderBack(good, today), today)
  assert.deepEqual(orderBack(today, list), list)
  assert.equal(orderSteps(list, ['nope']), list)
}

// Something from the inventory goes back where it was put, on days it's added.
{
  const day = '2026-12-28', inv = [{ id:'sh', text:'Shower' }, { id:'mask', text:'Mask' }], own = ['d','w','fri','p'].map(id => ({ id }))
  const first = guestSpots(inv, [`inv-sh-${day}`, 'd', 'w', 'p'], day)
  assert.deepEqual(first, [{ id:'sh', text:'Shower', after:'' }, inv[1]])
  assert.equal(guestSpots(first, [`inv-sh-${day}`, 'w', 'd', 'p'], day), first)
  assert.equal(guestSpots(inv, ['d', `inv-sh-${day}`], day)[0].after, 'd')
  const put = (after) => placeGuest(['d','w','p','S'], 'S', after, own).join('')
  assert.deepEqual([put(''), put('d'), put('fri'), put(undefined), put('gone')], ['Sdwp', 'dSwp', 'dwSp', 'dwpS', 'dwpS'])
}

// Rename one step (from Focus, or the ⋯ on Today): only that one, and only its words.
{
  const { nameStep } = await import('../src/lib/stepList.js')
  const hid = { id:'a', text:'A', off:['2026-12-20'] }
  assert.deepEqual(nameStep([hid, b], 'a', ' Floss '), [{ ...hid, text:'Floss' }, b])
  const list = [a, b]
  assert.equal(nameStep(list, 'a', 'A'), list)       // the same words: the same list
  assert.equal(nameStep(list, 'zz', 'New'), list)    // not there: the same list
  assert.equal(nameStep(list, 'a', '  '), list)      // nothing typed: the same list
  // Undo is the same call with the old words, which puts nothing else back.
  assert.deepEqual(nameStep(nameStep([a, b], 'a', 'Floss'), 'a', 'A'), [a, b])
}

// The clock leaves a task with a step open alone.
{
  const { stepsWait } = await import('../src/lib/stepList.js')
  const s = (...d) => d.map((done, i) => ({ id: 's' + i, text: 'Step ' + i, done }))
  assert.equal(stepsWait(s(false, false)), true)          // 0 of 2
  assert.equal(stepsWait(s(true, false)), true)           // 1 of 2
  assert.equal(stepsWait(s(true, true)), false)
  assert.equal(stepsWait([]), false)
  assert.equal(stepsWait([{ id: 'x', text: ' ' }]), false)
  assert.equal(stepsWait(s(false, false), undefined, { autoComplete: true }), false)   // its own switch
  assert.equal(stepsWait(s(true, false), undefined, { autoComplete: true }), true)
}
