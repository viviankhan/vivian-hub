import assert from 'node:assert/strict'
import { addFromEditor, orderNested, orderNestedBack, alikeSteps, insideIds, nestedStepOn, nestedFor, removeNested, restoreNested, hideNestedOn, showNestedOn, listedSteps, splitNested, unsplitNested, splitUntouched, keepWhole, renameNested } from '../src/lib/nestedSteps.js'
import { pendingTodos } from '../src/lib/todoCatch.js'
const d = '2026-12-14', n = '2026-12-15', prev = '2026-12-13'
const subs = { s: [
  { id:'old', text:'Old' },
  { id:'a', text:'Keep A', day:d, reuse:'pending' },
  { id:'b', text:'Keep B', day:d, reuse:'pending' },
  { id:'c', text:'Keep C', day:prev, reuse:'pending' },
] }
assert.equal(nestedStepOn({ day:d,reuse:'task' },n),true) // a moved one-off keeps its checklist
// Never asked (still pending from an earlier day): kept. Only "This
// occurrence only" keeps a step to its own day.
assert.deepEqual(subs.s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a','b','c'])

// Rise and Shine (series r-1796277592646) and its one-day copies. Before Dec
// 17 a copy showed only what was saved under its own id, so a step added on
// the series or on another copy (Floss under Brush teeth) was missing there.
const SER = 'r-1796277592646', C14 = 'occ-r-1796277592646-2026-12-14', C17 = 'occ-r-1796277592646-2026-12-17'
const floss = { id:'ss-mxhmk6xm', text:'Floss and mouthwash and tongue scrape' }
const bed = { id:'ss-mxhmc6ka', text:'Make bed' }
const names = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.map(c => c.text)]))
const real = {
  [SER]: { 's-water':[bed], 's-teeth':[floss] },
  [C14]: { 's-teeth':[{ ...floss, day:'2026-12-14', reuse:'task' }] },
  [C17]: { 's-water':[{ ...bed, day:'2026-12-17', reuse:'task' }] },
}
assert.deepEqual(names(nestedFor(real, C17, '2026-12-17')), { 's-water':['Make bed'], 's-teeth':['Floss and mouthwash and tongue scrape'] })
assert.deepEqual(names(nestedFor(real, SER, '2026-12-18')), { 's-water':['Make bed'], 's-teeth':['Floss and mouthwash and tongue scrape'] })
// Added only on the Dec 14 copy: shows on the series and on later copies, not on earlier days.
const onCopy = { [C14]: { 's-teeth':[{ ...floss, day:'2026-12-14', reuse:'task' }] }, [C17]: { 's-water':[{ ...bed, day:'2026-12-17', reuse:'task' }] } }
assert.deepEqual(names(nestedFor(onCopy, C17, '2026-12-17'))['s-teeth'], ['Floss and mouthwash and tongue scrape'])
assert.deepEqual(names(nestedFor(onCopy, SER, '2026-12-18'))['s-teeth'], ['Floss and mouthwash and tongue scrape'])
assert.equal(nestedFor(onCopy, SER, '2026-12-13')['s-teeth'], undefined)
// Kept to its own day on a copy: not anywhere else.
const once = { [C14]: { 's-face':[{ id:'x1', text:'Eye cream', day:'2026-12-14', reuse:'once' }] } }
assert.deepEqual(nestedFor(once, C17, '2026-12-17'), {})
assert.deepEqual(names(nestedFor(once, C14, '2026-12-14')), { 's-face':['Eye cream'] })
// Pending on the series from Dec 14, never answered: still there on Dec 17's copy.
const pend = { [SER]: { 's-teeth':[{ ...floss, day:'2026-12-14', reuse:'pending' }] } }
assert.deepEqual(names(nestedFor(pend, C17, '2026-12-17')), { 's-teeth':['Floss and mouthwash and tongue scrape'] })
// The same step saved twice (same words, new id) shows once.
const twice = { [SER]: { 's-water':[bed] }, [C17]: { 's-water':[{ id:'ss-new', text:'make  bed', day:'2026-12-17', reuse:'task' }] } }
assert.equal(nestedFor(twice, C17, '2026-12-17')['s-water'].length, 1)
// An unrelated task with a similar id keeps its own.
assert.deepEqual(nestedFor({ 'r-17962775926461': { 's-water':[bed] } }, C17, '2026-12-17'), {})
const t = Date.parse('2026-12-14T12:00:00Z')
const entry = { text:'I need to buy milk', id:'ss-' + t.toString(36) }
const pending = { stepSubs:{ host:{ s:[entry] } }, tasks:[{ id:'host', done:true }], today:d, nowMs:t }
assert.equal(pendingTodos(pending).length,1)
assert.equal(pendingTodos({ ...pending, stepSubs:{ host:{ s:[{ ...entry, day:d, reuse:'once' }] } } }).length,0)
console.log('nested step date, reuse and catcher checks passed')

// Taken off from a day on (Dec 25): earlier days keep it, every copy of the
// repeating task drops it, a step kept elsewhere is untouched, and Undo is exact.
{
  const all = { r:{ a:[{ id:'x', text:'Take shower' }, { id:'y', text:'Make bed' }], b:[{ id:'z', text:'Take shower' }] },
    'occ-r-2026-12-10':{ a:[{ id:'x2', text:'take  shower', day:'2026-12-10', reuse:'task' }] }, other:{ a:[{ id:'q', text:'Take shower' }] } }
  const off = removeNested(all, 'r', 'a', all.r.a[0], d)
  assert.deepEqual(nestedFor(off, 'r', n).a.map(c => c.id), ['y'])
  assert.deepEqual(nestedFor(off, 'r', d).a.map(c => c.id), ['y'])
  assert.deepEqual(nestedFor(off, 'r', prev).a.map(c => c.id), ['x', 'y'])
  assert.deepEqual(nestedFor(off, 'r', n).b.map(c => c.id), ['z'])
  assert.deepEqual(nestedFor(off, 'other', n).a.map(c => c.id), ['q'])
  assert.deepEqual(restoreNested(off, 'r', 'a', all.r.a[0], d), all)
}
console.log('taking a nested step off passed')

{
  assert.deepEqual(listedSteps('Floss and mouthwash and tongue scrape'), ['Floss', 'Mouthwash', 'Tongue scrape'])
  assert.deepEqual(listedSteps('Keys, wallet, and phone'), ['Keys', 'Wallet', 'Phone'])
  for (const one of ['Wash and dry', 'Take shower', 'Sandwich', 'Call the bank and ask about the card and then write it down']) assert.equal(listedSteps(one), null)
  const e = { id:'f', text:'Floss and mouthwash and tongue scrape' }
  const all = { r:{ a:[e] }, 'occ-r-2026-12-10':{ a:[{ ...e, id:'f2', day:'2026-12-10', reuse:'task' }] } }
  const cut = splitNested(all, 'r', 'a', e, d)
  assert.deepEqual(nestedFor(cut, 'r', n).a.map(c => c.text), ['Floss', 'Mouthwash', 'Tongue scrape'])
  assert.deepEqual(nestedFor(cut, 'r', prev).a.map(c => c.id), ['f'])
  assert.deepEqual(splitNested(cut, 'r', 'a', e, d), cut)     // twice: still three
  const whole = unsplitNested(cut, 'r', 'a', e, d)
  assert.deepEqual(nestedFor(whole, 'r', n).a, [{ ...e, whole:true }])
}
console.log('splitting a listed step passed')

// Made its own step for today only: tomorrow's is still inside (ChatGPT, Dec 25).
{
  const c1 = { id:'c1', text:'Take shower', day:prev, reuse:'future' }
  const all = { r:{ a:[c1] }, 'occ-r-2026-12-10':{ a:[{ ...c1, id:'c2', day:'2026-12-10', reuse:'task' }] } }
  const off = hideNestedOn(all, 'r', 'a', c1, d)
  assert.equal(nestedFor(off, 'r', d).a, undefined)
  assert.deepEqual(nestedFor(off, 'r', n).a.map(c => c.id), ['c1'])
  assert.deepEqual(nestedFor(off, 'r', prev).a.map(c => c.id), ['c1'])
  assert.deepEqual(showNestedOn(off, 'r', 'a', c1, d), all)
}
// Weekly on no particular day, inside a step: a week after its last tick, until it's ticked.
{
  const { nestedWithLast, setNestedRule } = await import('../src/lib/nestedSteps.js'), { withStepRule } = await import('../src/lib/stepList.js')
  const real = Date.now; Date.now = () => new Date(2026, 11, 30, 12).getTime()
  const c = { id: 'c', text: 'Zentrol' }, set = withStepRule(c, { freq: 'weekly', days: [] }, c, '2026-12-28')
  const kept = setNestedRule({ m: { s: [c] }, 'occ-m-2026-12-20': { s: [{ ...c, id: 'c2' }] } }, 'm', 's', c, set)
  assert.equal(kept.m.s[0].fromLast, '2026-12-28')
  const shows = (ticks, ds) => ds.filter(d => (nestedFor(nestedWithLast(kept, ticks), 'm', d).s || []).length)
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-05', '2027-01-06']
  assert.deepEqual(shows({}, week), ['2026-12-28', '2026-12-29', '2026-12-30', '2027-01-06'])
  assert.deepEqual(shows({ '2026-12-29_m~s/c': true }, week), ['2026-12-28', '2026-12-29', '2027-01-05'])
  assert.deepEqual(shows({ '2026-12-29_occ-m-2026-12-29~s/c2': true }, week), ['2026-12-28', '2026-12-29', '2027-01-05'])
  // A copy of one day leaves out what isn't due then, and nothing saved carries `last`.
  const ticks = { '2026-12-29_m~s/c': true }
  const one = (day) => addFromEditor(kept, 'm', day, { id: 'occ-m-' + day, day, scope: 'once', parents: ['s'], draft: {} }, nestedWithLast(kept, ticks))
  assert.equal(one('2026-12-30')['occ-m-2026-12-30'].s, undefined)
  assert.deepEqual(one('2026-12-29')['occ-m-2026-12-29'].s, [{ ...c, day: '2026-12-29', reuse: 'task' }])
  assert.ok(!JSON.stringify(one('2026-12-29')).includes('"last"'))
  Date.now = real
}
console.log('hiding a nested step for one day passed')

// Splitting is undone only while the pieces are as it left them; kept
// together, it is not offered again.
{
  const e = { id:'f', text:'Floss and mouthwash and tongue scrape', day:prev, reuse:'future' }
  const cut = splitNested({ r:{ a:[e] } }, 'r', 'a', e, d)
  assert.equal(splitUntouched(cut, 'r', 'a', e, d), true)
  const edited = { r:{ a:cut.r.a.map(c => c.id === 'f-2' ? { ...c, text:'Mint mouthwash' } : c) } }
  assert.equal(splitUntouched(edited, 'r', 'a', e, d), false)
  assert.equal(keepWhole({ r:{ a:[e] } }, 'r', 'a', e).r.a[0].whole, true)
}

// Typed inside a step in the task sheet: added, and nothing already there goes.
{
  const had = { r:{ a:[{ id:'x', text:'Floss', day:'2026-12-01', reuse:'task' }] } }
  const put = { day:'2026-12-10', parents:['a', 'b'], draft:{ a:[{ id:'y', text:'Rinse' }] } }
  assert.deepEqual(addFromEditor(had, 'r', '2026-12-10', { ...put, id:'r', scope:'task' }).r.a.map(c => c.id), ['x', 'y'])
  const split = addFromEditor(had, 'r', '2026-12-10', { ...put, id:'r2', scope:'future' })
  assert.deepEqual([split.r.a.length, split.r2.a.map(c => c.id).join(), split.r2.a[1].reuse], [1, 'x,y', 'future'])
}

{
  const subs = { r:{ a:[{ id:'x', text:'Calcium' }, { id:'y', text:'Folic acid', day:'2026-12-20', reuse:'future' }], b:[{ id:'z', text:'Ice' }] } }
  assert.deepEqual(insideIds(subs, 'r', ['a'], '2026-12-10'), ['r~a/x'])
  assert.deepEqual(insideIds(subs, 'r', ['a', 'b'], '2026-12-21'), ['r~a/x', 'r~a/y', 'r~b/z'])
}

// How often one comes: only on its days, from every screen that lists them; the sheet still shows it.
{
  const rule = { days:['monday'] }, had = { r:{ a:[{ id:'x', text:'Calcium', day:'2026-12-01', reuse:'task' }, { id:'y', text:'Iron' }] } }
  const save = { id:'r', day:'2026-12-20', parents:['a'], draft:{ a:[{ id:'z', text:'Zinc', repeat:{ freq:'daily', interval:2, startDate:'2026-12-20' } }] }, rules:{ a:{ x:{ text:'Calcium', ...rule } } } }
  const on = (subs, id, day, o) => (nestedFor(subs, id, day, o).a || []).map(c => c.id).join()
  const got = addFromEditor(had, 'r', '2026-12-20', { ...save, scope:'future' })
  assert.equal(on(got, 'r', '2026-12-21'), 'x,y')      // a Monday; Zinc is every 2 days
  assert.equal(on(got, 'r', '2026-12-22'), 'y,z')
  assert.equal(on(got, 'r', '2026-12-23', { all:true }), 'x,y,z')
  assert.deepEqual(insideIds(got, 'r', ['a'], '2026-12-23'), ['r~a/y'])
  const once = addFromEditor(had, 'r', '2026-12-20', { ...save, draft:{}, scope:'once' })
  assert.deepEqual([on(once, 'r', '2026-12-20'), on(once, 'r', '2026-12-22')], ['y', 'x,y'])
  // A copy made for one day shows there, and doesn't bring it back on days it skips.
  const copied = addFromEditor(got, 'r', '2026-12-21', { id:'occ-r-2026-12-21', day:'2026-12-21', scope:'once', parents:['a'], draft:{} })
  assert.deepEqual([on(copied, 'occ-r-2026-12-21', '2026-12-21'), on(copied, 'r', '2026-12-23')], ['x,y', 'y'])
}

// Dragged into another order: kept on each one, for every copy, and one added since comes last.
{
  const had = { r:{ a:[{ id:'x', text:'Floss' }, { id:'y', text:'Mouthwash' }, { id:'z', text:'Brush' }] }, 'occ-r-2026-12-10':{ a:[{ id:'w', text:'Tongue scrape', day:'2026-12-10', reuse:'task' }] } }
  const on = (subs, id, day) => (nestedFor(subs, id, day).a || []).map(c => c.id).join()
  const order = { a:[{ id:'z', text:'Brush' }, { id:'w', text:'Tongue scrape' }, { id:'n', text:'Rinse' }, { id:'x', text:'Floss' }, { id:'y', text:'Mouthwash' }] }
  const save = { day:'2026-12-20', parents:['a'], draft:{ a:[{ id:'n', text:'Rinse' }] }, order }
  const all = addFromEditor(had, 'r', '2026-12-20', { ...save, id:'r', scope:'task' })
  assert.equal(on(all, 'r', '2026-12-21'), 'z,w,n,x,y')
  assert.equal(on({ ...all, r:{ a:[{ id:'late', text:'Gum' }, ...all.r.a] } }, 'r', '2026-12-21'), 'z,w,n,x,y,late')
  // Just that day: every other day keeps its order.
  const once = addFromEditor(had, 'r', '2026-12-20', { ...save, id:'occ-r-2026-12-20', scope:'once' })
  assert.equal(on(once, 'occ-r-2026-12-20', '2026-12-20'), 'z,w,n,x,y')
  assert.equal(on(once, 'r', '2026-12-21'), on(had, 'r', '2026-12-21'))
  const later = addFromEditor(had, 'r', '2026-12-20', { ...save, id:'r2', scope:'future' })
  assert.equal(on(later, 'r2', '2026-12-21'), 'z,n,x,y')
  assert.equal(on(later, 'r', '2026-12-19'), on(had, 'r', '2026-12-19'))
}

// Dragged in Focus for one day: only that day changes, on copies too, and it can be put back.
{
  const had = { r:{ a:[{ id:'x', text:'Floss', pos:0 }, { id:'y', text:'Brush', pos:1 }] } }, on = (subs, id, day) => nestedFor(subs, id, day).a.map(c => c.id).join()
  const got = orderNested(had, 'r', 'a', [{ id:'y', text:'Brush' }, { id:'x', text:'Floss' }], '2026-12-28')
  assert.deepEqual([on(got, 'r', '2026-12-28'), on(got, 'occ-r-2026-12-28', '2026-12-28'), on(got, 'r', '2026-12-29')], ['y,x', 'y,x', 'x,y'])
  assert.deepEqual(orderNestedBack(got, had, 'r', 'a'), had)
  const good = orderNested(got, 'r', 'a', [{ id:'x', text:'Floss' }, { id:'y', text:'Brush' }])
  assert.equal(on(good, 'r', '2026-12-28'), 'x,y')
}

// Kept for good, the order reaches the same things inside another task's step
// (Dental hygiene in Rise and Shine and in Wind down); just today stays put.
{
  const had = {
    r:{ a:[{ id:'x', text:'Floss', day:'2026-12-25', reuse:'future' }, { id:'m', text:'Mouthwash' }, { id:'t', text:'Tongue scrape' }, { id:'b', text:'Brush teeth', day:'2026-12-03', reuse:'task' }, { id:'p', text:'Floss and mouthwash', gone:'2026-12-25' }] },
    'occ-r-2026-12-14':{ a:[{ id:'p', text:'Floss and mouthwash', day:'2026-12-14', reuse:'task', gone:'2026-12-25' }] },
    w:{ d:[{ id:'f2', text:'Floss' }, { id:'m2', text:'mouthwash' }, { id:'t2', text:'Tongue scrape', day:'2026-12-26', reuse:'future' }, { id:'b2', text:'Brush teeth' }], e:[{ id:'q', text:'Floss' }, { id:'r', text:'Mouthwash' }] },
    o:{ z:[{ id:'k', text:'Floss' }, { id:'l', text:'Brush teeth' }, { id:'n', text:'Mouthwash' }] },
  }
  const list = [{ id:'x', text:'Floss' }, { id:'b', text:'Brush teeth' }, { id:'t', text:'Tongue scrape' }, { id:'m', text:'Mouthwash' }]
  const on = (subs, id, sid) => (nestedFor(subs, id, '2026-12-28')[sid] || []).map(c => c.text).join()
  assert.deepEqual(alikeSteps(had, 'r', 'a'), [{ key:'w', stepId:'d' }])
  assert.deepEqual(alikeSteps(had, 'r', 'a', list.map(c => c.text)), [{ key:'w', stepId:'d' }])
  assert.deepEqual(alikeSteps(had, 'w', 'e'), [])   // two things, but no other step holds just those
  const good = orderNested(had, 'r', 'a', list)
  assert.equal(on(good, 'r', 'a'), 'Floss,Brush teeth,Tongue scrape,Mouthwash')
  assert.equal(on(good, 'w', 'd'), 'Floss,Brush teeth,Tongue scrape,mouthwash')
  assert.equal(on(good, 'w', 'e'), on(had, 'w', 'e'))   // not the same things
  assert.equal(on(good, 'o', 'z'), on(had, 'o', 'z'))
  assert.deepEqual(orderNestedBack(good, had, 'r', 'a'), had)
  const today = orderNested(had, 'r', 'a', list, '2026-12-28')
  assert.equal(on(today, 'r', 'a'), 'Floss,Brush teeth,Tongue scrape,Mouthwash')
  assert.equal(on(today, 'w', 'd'), on(had, 'w', 'd'))   // just today is this task's alone
  // Save in the task sheet, for every day, reaches it the same way.
  const saved = addFromEditor(had, 'r', '2026-12-28', { id:'r', day:'2026-12-03', scope:'task', parents:['a'], draft:{}, order:{ a: list } })
  assert.equal(on(saved, 'w', 'd'), 'Floss,Brush teeth,Tongue scrape,mouthwash')
}

// Typing over the words of a step inside a step, in the task sheet ("Why the
// fuck can't I edit the text within the sub sub tasks???", 2026-12-28). A
// step's words were a box to type in; these were plain text.
{
  const R = 'r', C20 = 'occ-r-2026-12-20', C21 = 'occ-r-2026-12-21'
  const had = {
    [R]: { a:[{ id:'x', text:'Floss' }, { id:'b', text:'Brush teeth' }] },
    [C20]: { a:[{ id:'x2', text:'Floss', day:'2026-12-20', reuse:'task' }] },   // the same step, copied onto one day
    w: { d:[{ id:'k', text:'Floss' }] },                                        // another routine's own Floss
  }
  const on = (subs, id, day, sid = 'a') => (nestedFor(subs, id, day)[sid] || []).map(c => c.text).join()
  // For good: the task and its copies, by id or by the same words; never another task's.
  const named = renameNested(had, R, 'a', { id:'x', text:'Floss' }, 'Floss well')
  assert.equal(on(named, R, '2026-12-28'), 'Floss well,Brush teeth')
  assert.equal(on(named, C20, '2026-12-20'), 'Floss well,Brush teeth')
  assert.equal(named[C20].a[0].text, 'Floss well')        // the copy's own entry changed too, so no "Floss" beside "Floss well"
  assert.equal(on(named, 'w', '2026-12-28', 'd'), 'Floss')
  assert.equal(renameNested(had, R, 'a', { id:'x', text:'Floss' }, '   '), had)   // nothing typed: no change
  // Save in the task sheet, every day: { stepId: { id: { text, was } } }.
  const all = addFromEditor(had, R, '2026-12-28', { id:R, day:'2026-12-01', scope:'task', parents:['a'], draft:{}, texts:{ a:{ x:{ text:'Floss well', was:'Floss' } } } })
  assert.equal(on(all, R, '2026-12-28'), 'Floss well,Brush teeth')
  assert.equal(on(all, C20, '2026-12-20'), 'Floss well,Brush teeth')
  // Just this day: only that day's copy says it; the series and other days keep the old words.
  const once = addFromEditor(had, R, '2026-12-21', { id:C21, day:'2026-12-21', scope:'once', parents:['a'], draft:{}, texts:{ a:{ x:{ text:'Floss well', was:'Floss' } } } })
  assert.equal(on(once, C21, '2026-12-21'), 'Floss well,Brush teeth')
  assert.equal(on(once, R, '2026-12-28'), 'Floss,Brush teeth')
  assert.equal(on(once, C20, '2026-12-20'), 'Floss,Brush teeth')
  // This and later days (a new series): the new one has the new words, the old series keeps its own for the days before.
  const later = addFromEditor(had, R, '2026-12-21', { id:'r2', day:'2026-12-21', scope:'future', parents:['a'], draft:{}, texts:{ a:{ x:{ text:'Floss well', was:'Floss' } } } })
  assert.equal(on(later, 'r2', '2026-12-21'), 'Floss well,Brush teeth')
  assert.equal(on(later, R, '2026-12-20'), 'Floss,Brush teeth')
  // Typed and then emptied: not a rename.
  assert.deepEqual(addFromEditor(had, R, '2026-12-28', { id:R, day:'2026-12-01', scope:'task', parents:['a'], draft:{}, texts:{ a:{ x:{ text:'', was:'Floss' } } } }), { ...had, [R]: { ...had[R] } })
}
console.log('changing the words of a nested step passed')
// Rename one nested step: the same words under the same step change on the
// task's series and its one-day copies too, as removing does.
{
  const S = 'r-1', C = 'occ-r-1-2026-12-20', other = 'r-2'
  const before = {
    [S]: { teeth: [{ id:'f1', text:'Floss' }, { id:'m1', text:'Mouthwash' }] },
    [C]: { teeth: [{ id:'f2', text:'floss', day:'2026-12-20', reuse:'task' }] },
    [other]: { teeth: [{ id:'f3', text:'Floss' }] },
  }
  const after = renameNested(before, C, 'teeth', { id:'f2', text:'floss' }, ' Floss well ')
  assert.deepEqual(after[S].teeth.map(c => c.text), ['Floss well', 'Mouthwash'])
  assert.deepEqual(after[C].teeth.map(c => c.text), ['Floss well'])
  assert.deepEqual(after[other].teeth.map(c => c.text), ['Floss'])   // another task's: left alone
  assert.equal(after[C].teeth[0].id, 'f2')                            // the same step, so its ticks and times stay
  assert.deepEqual(renameNested(before, C, 'teeth', { id:'f2', text:'floss' }, 'floss'), before)   // its own words: nothing changes
  assert.equal(renameNested(before, C, 'teeth', { id:'f2', text:'floss' }, ''), before)
  assert.deepEqual(renameNested(before, C, 'teeth', { id:'nope', text:'Nothing here' }, 'X'), before)
  // Undo is the same call back, by the words it has now.
  assert.deepEqual(renameNested(after, C, 'teeth', { id:'f2', text:'Floss well' }, 'Floss')[S].teeth.map(c => c.text), ['Floss', 'Mouthwash'])
}
