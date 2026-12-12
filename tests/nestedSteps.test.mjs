import assert from 'node:assert/strict'
import { nestedStepOn, pendingNestedSteps, chooseNestedReuse } from '../src/lib/nestedSteps.js'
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
assert.deepEqual(subs.s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old'])
const some = chooseNestedReuse(subs,d,new Set(['a']))
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a'])
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,d)).map(c=>c.id), ['old','a','b'])
assert.deepEqual(some.s.filter(c=>nestedStepOn(c,prev)).map(c=>c.id), ['old','c'])
assert.deepEqual(pendingNestedSteps(some,d), [])
assert.deepEqual(pendingNestedSteps(chooseNestedReuse(subs,d,new Set(),new Set(['a'])),d).map(c=>c.id), ['b'])
assert.deepEqual(chooseNestedReuse(subs,d,new Set()).s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old'])
assert.deepEqual(chooseNestedReuse(subs,d,new Set(['a','b'])).s.filter(c=>nestedStepOn(c,n)).map(c=>c.id), ['old','a','b'])
const t = Date.parse('2026-12-14T12:00:00Z')
const entry = { text:'I need to buy milk', id:'ss-' + t.toString(36) }
const pending = { stepSubs:{ host:{ s:[entry] } }, tasks:[{ id:'host', done:true }], today:d, nowMs:t }
assert.equal(pendingTodos(pending).length,1)
assert.equal(pendingTodos({ ...pending, stepSubs:{ host:{ s:[{ ...entry, day:d, reuse:'once' }] } } }).length,0)
console.log('nested step date, reuse and catcher checks passed')
