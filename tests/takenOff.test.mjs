// tests/takenOff.test.mjs — tasks Bloom cut from today wait in Inbox tasks.
import assert from 'node:assert/strict'
import { publishInboxTasks, publishTakenOff, takenOffEntry, inboxTasksSnapshot, inboxActions, OFF_PREFIX } from '../src/lib/inboxTasks.js'

let n = 0
const t = async (name, fn) => { await fn(); n++; console.log('ok -', name) }
const d = new Date()
const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const calls = []
publishInboxTasks([{ id: 'c-1', text: 'Order sunscreen', createdAt: '2026-12-01' }], {
  schedule: (id, ch) => calls.push(['app-schedule', id, ch]), done: (x) => calls.push(['app-done', x.id]), remove: (id) => calls.push(['app-remove', id]) })
const walk = takenOffEntry({ id: 'r-walk', title: 'Walk Prince', tag: 'personal', _dur: 30, _time: '07:15' }, today, 'cut')
const old = takenOffEntry({ id: 'r-old', title: 'Old', tag: '' }, '2000-01-01', 'cut')
publishTakenOff([walk, old], {
  putBack: (e) => calls.push(['put-back', e.taskId]), schedule: (e, ch) => { calls.push(['off-schedule', e.taskId, ch]); return true },
  done: (e) => calls.push(['off-done', e.taskId]), dismiss: (e) => calls.push(['off-dismiss', e.taskId]) })

await t('an entry keeps the task, its day and why', () => {
  assert.equal(walk.id, `${OFF_PREFIX}${today}:r-walk`)
  assert.equal(walk.text, 'Walk Prince'); assert.equal(walk.durationMins, 30); assert.deepEqual(walk.takenOff, { date: today, reason: 'cut' })
})
await t('today’s cut tasks come first in Inbox tasks', () => {
  const ids = inboxTasksSnapshot().map(x => x.id)
  assert.deepEqual(ids, [walk.id, 'c-1'])
})
await t('another day’s cut list is not shown', () => assert.ok(!inboxTasksSnapshot().some(x => x.taskId === 'r-old')))
const again = () => publishTakenOff([walk])
await t('giving a cut task a day goes to Today’s handler', async () => {
  again(); calls.length = 0; assert.equal(await inboxActions().schedule(walk.id, { date: today, time: '17:00' }), true)
  assert.deepEqual(calls, [['off-schedule', 'r-walk', { date: today, time: '17:00' }]])
})
await t('an undated task still goes to the app', () => {
  calls.length = 0; inboxActions().schedule('c-1', { date: today })
  assert.deepEqual(calls, [['app-schedule', 'c-1', { date: today }]])
})
await t('done and clear route by kind', () => {
  calls.length = 0
  again(); inboxActions().done(walk); inboxActions().done({ id: 'c-1' }); again(); inboxActions().remove(walk.id); inboxActions().remove('c-1')
  assert.deepEqual(calls, [['off-done', 'r-walk'], ['app-done', 'c-1'], ['off-dismiss', 'r-walk'], ['app-remove', 'c-1']])
})
await t('put back goes to Today, and the entry leaves the list', () => {
  again(); calls.length = 0; inboxActions().putBack(walk)
  assert.deepEqual(calls, [['put-back', 'r-walk']]); assert.ok(!inboxTasksSnapshot().some(x => x.takenOff))
})
await t('an empty cut list clears them', () => { publishTakenOff([]); assert.deepEqual(inboxTasksSnapshot().map(x => x.id), ['c-1']) })
await t('a failed or thrown save keeps the row; only one save may be pending', async () => {
  let resolve, count = 0
  publishTakenOff([walk], { schedule: () => {
    if (++count === 1) return new Promise(r => { resolve = r })
    if (count === 2) throw new Error('fixture')
    return true
  } })
  const first = inboxActions().schedule(walk.id, { date: today, time:'17:00' })
  assert.equal(await inboxActions().schedule(walk.id, {}), false)
  assert.ok(inboxTasksSnapshot().some(x => x.id === walk.id))
  resolve(false)
  assert.equal(await first, false)
  assert.ok(inboxTasksSnapshot().some(x => x.id === walk.id))
  await assert.rejects(inboxActions().schedule(walk.id, {}), /fixture/)
  assert.ok(inboxTasksSnapshot().some(x => x.id === walk.id))
  assert.equal(await inboxActions().schedule(walk.id, {}), true)
  assert.ok(!inboxTasksSnapshot().some(x => x.id === walk.id))
})
console.log(`${n} passed`)
