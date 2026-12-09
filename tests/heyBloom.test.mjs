// tests/heyBloom.test.mjs — what was said to "Hey Bloom" → a to-do and a day.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heyBloom, moodOkay } from '../src/lib/heyBloom.js'

let n = 0
const test = (name, fn) => { fn(); n++; console.log('  ✓ ' + name) }
const TUE = '2026-12-08'   // a Tuesday

test('a plain need lands tomorrow, without the lead-in', () => {
  assert.deepEqual(heyBloom('I need to buy paper towels', TUE), { text: 'Buy paper towels', date: '2026-12-09', when: 'tomorrow' })
})
test('other ways of saying it', () => {
  for (const s of ['Hey Bloom, I need to buy paper towels.', 'remind me to buy paper towels', "Don’t let me forget to buy paper towels", 'I have to buy paper towels', "I've got to buy paper towels", 'I gotta buy paper towels', 'add a task to buy paper towels', 'Can you remind me to buy paper towels', 'buy paper towels'])
    assert.equal(heyBloom(s, TUE).text, 'Buy paper towels', s)
})
test('a thing that only looks like a lead-in is kept', () => {
  assert.equal(heyBloom('Need more MACS buffer', TUE).text, 'Need more MACS buffer')
  assert.equal(heyBloom('Need', TUE).text, 'Need')
})
test('today and tonight stay on today', () => {
  assert.deepEqual(heyBloom('I need to call Mom tonight', TUE), { text: 'Call Mom', date: TUE, when: 'today' })
  assert.equal(heyBloom('email Lisa today', TUE).date, TUE)
})
test('tomorrow said out loud is still tomorrow', () => {
  assert.deepEqual(heyBloom('buy paper towels tomorrow morning', TUE), { text: 'Buy paper towels', date: '2026-12-09', when: 'tomorrow' })
})
test('a weekday is the next one, never today', () => {
  assert.deepEqual(heyBloom('I need to order antibodies on Friday', TUE), { text: 'Order antibodies', date: '2026-12-11', when: 'Friday' })
  assert.equal(heyBloom('lab meeting slides by Monday', TUE).date, '2026-12-14')
  assert.equal(heyBloom('laundry on Tuesday', TUE).date, '2026-12-15')
})
test('across a month and a year', () => {
  assert.equal(heyBloom('buy milk', '2026-12-31').date, '2027-01-01')
})
test('nothing said is nothing', () => {
  assert.equal(heyBloom('', TUE), null)
  assert.equal(heyBloom('  hey bloom  ', TUE).text, 'Hey bloom')
  assert.equal(heyBloom('tomorrow', TUE), null)
})
test('the deployed function carries the same rule', () => {
  const grab = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').match(/\/\/ <hey-bloom>([\s\S]*?)\/\/ <\/hey-bloom>/)[1].trim()
  assert.equal(grab('../supabase/functions/hey-bloom/index.ts'), grab('../src/lib/heyBloom.js'))
})
test('offers wait for an okay mood', () => {
  const ci = (ts, mood, moodFine) => ({ date: TUE, ts: `${TUE}T${ts}:00.000Z`, mood, ...(moodFine != null ? { moodFine } : {}) })
  assert.equal(moodOkay([], TUE), true)
  assert.equal(moodOkay([ci('15:00', 3)], TUE), true)
  assert.equal(moodOkay([ci('15:00', 4), ci('16:00', 2)], TUE), false)
  assert.equal(moodOkay([ci('16:00', 2), ci('17:00', 3)], TUE), true)
  assert.equal(moodOkay([ci('15:00', 1, 1.4)], TUE), false)
  assert.equal(moodOkay([{ date: '2026-12-07', ts: '2026-12-07T20:00:00.000Z', mood: 1 }], TUE), true)
})
console.log(`heyBloom: ${n} passed`)
