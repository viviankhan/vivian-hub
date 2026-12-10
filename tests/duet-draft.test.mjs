// DUET's chat must turn one draft into exactly one message, however many times Send is
// tapped and however often a send is retried. These cases run the chat box's send logic
// against a pretend database that, like the real one, refuses a second row with the same id.
import assert from 'node:assert/strict'
import { makeDraft, isDuplicate } from '../duet/src/draft.js'

function pretendDatabase({ failNext = 0, storeThenFail = 0 } = {}) {
  const rows = new Map()
  return {
    rows,
    async insert(id, body) {
      await new Promise(r => setTimeout(r, 5))
      if (failNext > 0) { failNext--; throw new Error('Failed to fetch') }
      if (rows.has(id)) { const e = new Error('duplicate key value violates unique constraint "duet_messages_pkey"'); e.code = '23505'; throw e }
      rows.set(id, body)
      // The row is stored but the phone never hears back.
      if (storeThenFail > 0) { storeThenFail--; throw new Error('Network request timed out') }
    },
  }
}

let n = 0
const newId = () => `vk-test-${++n}`

// A double tap: the second tap lands while the first is still saving. One row is stored.
{
  const db = pretendDatabase()
  const d = makeDraft(newId)
  const [a, b] = await Promise.all([
    d.send('hello', id => db.insert(id, 'hello')),
    d.send('hello', id => db.insert(id, 'hello')),
  ])
  assert.deepEqual([a, b].sort(), ['ignored', 'sent'])
  assert.equal(db.rows.size, 1)
}

// A failed send keeps the same id, so tapping Send again stores the message once.
{
  const db = pretendDatabase({ failNext: 1 })
  const d = makeDraft(newId)
  assert.equal(await d.send('try me', id => db.insert(id, 'try me')), 'failed')
  const kept = d.id
  assert.ok(kept, 'the draft keeps its id after a failure')
  assert.equal(db.rows.size, 0)
  assert.equal(await d.send('try me', id => db.insert(id, 'try me')), 'sent')
  assert.equal(db.rows.size, 1)
  assert.ok(db.rows.has(kept))
}

// The message was stored but the answer was lost: the retry is refused as a duplicate,
// which counts as sent, and there is still only one row.
{
  const db = pretendDatabase({ storeThenFail: 1 })
  const d = makeDraft(newId)
  assert.equal(await d.send('lost answer', id => db.insert(id, 'lost answer')), 'failed')
  assert.equal(await d.send('lost answer', id => db.insert(id, 'lost answer')), 'sent')
  assert.equal(db.rows.size, 1)
}

// Changing the text after a failure makes it a new message with a new id.
{
  const db = pretendDatabase({ failNext: 1 })
  const d = makeDraft(newId)
  await d.send('first try', id => db.insert(id, 'first try'))
  const old = d.id
  d.edited()
  assert.equal(await d.send('second try', id => db.insert(id, 'second try')), 'sent')
  assert.equal(db.rows.size, 1)
  assert.ok(!db.rows.has(old))
}

// Two separate messages get two ids. Empty text is ignored.
{
  const db = pretendDatabase()
  const d = makeDraft(newId)
  await d.send('one', id => db.insert(id, 'one'))
  await d.send('two', id => db.insert(id, 'two'))
  assert.equal(db.rows.size, 2)
  assert.equal(await d.send('   ', id => db.insert(id, '')), 'ignored')
}

assert.ok(isDuplicate({ code: '23505' }))
assert.ok(!isDuplicate(new Error('Failed to fetch')))

console.log('duet draft: ok')
