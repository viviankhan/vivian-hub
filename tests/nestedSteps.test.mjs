import assert from 'node:assert/strict'
import { nestedStepOn, nestedFor, pendingNestedSteps, chooseNestedReuse, removeNested, restoreNested, hideNestedOn, showNestedOn, listedSteps, splitNested, unsplitNested } from '../src/lib/nestedSteps.js'
import { pendingTodos } from '../src/lib/todoCatch.js'
const d = '2026-12-14', n = '2026-12-15', prev = '2026-12-13'
const subs = { s: [
  { id:'old', text:'Old' },
  { id:'a', text:'Keep A', day:d, reuse:'pending' },
  { id:'b', text:'Keep B', day:d, reuse:'pending' },
  { id:'c', text:'Keep C', day:prev, reuse:'pending' },
] }
assert.equal(nestedStepOn({ day:d,reuse:'task' },n),true) // a moved one-off keeps its checklist
assert.deepEqual(pendingNestedSteps(subs,d).map(c=>c.id), ['a','b'])
// Never asked (still pending from an earlier day): kept. Only "This
// occurrence only" keeps a step to its own day.
assert.deepEqual(subs.s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a','b','c'])
const some = chooseNestedReuse(subs,d,new Set(['a']))
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a','c'])
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,d)).map(c=>c.id), ['old','a','b','c'])
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,prev)).map(c=>c.id), ['old','c'])
assert.deepEqual(pendingNestedSteps(some,d), [])
assert.deepEqual(pendingNestedSteps(chooseNestedReuse(subs,d,new Set(),new Set(['a'])),d).map(c=>c.id), ['b'])
assert.deepEqual(chooseNestedReuse(subs,d,new Set()).s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','c'])
assert.deepEqual(chooseNestedReuse(subs,d,new Set(['a','b'])).s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a','b','c'])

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
console.log('hiding a nested step for one day passed')
