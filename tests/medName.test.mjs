import assert from 'node:assert/strict'
import { namesMeds, medsToMark } from '../src/lib/medName.js'
for (const t of ['Take meds', 'Blue meds', 'Morning meds', 'Take my vitamins', '💊 Night pills', 'Take ibuprofen', 'Take 200 mg Zentrol', 'Birth control']) assert.equal(namesMeds(t), true, t)
for (const t of ['', 'Refill meds', 'Pick up pills', 'Refill LN2', 'Thaw media is low: make more or order it', 'Cell-Mediated Immunity', 'Read about vitamins', 'Take Ann to lunch', 'Take out trash', 'Dose cells with 5 mg', 'HR Medica', 'Give the dog meds']) assert.equal(namesMeds(t), false, t)
const today = '2026-12-27'
const got = medsToMark({ today, medIds: { said: true, no: false },
  recurring: [{ id: 'a', label: '9:20 PM — Take meds' }, { id: 'no', label: 'Take meds' }, { id: 'said', label: 'Take meds' }, { id: 'old', label: 'Take meds', endDate: '2026-12-07' }],
  commitments: [{ id: 'b', text: 'Blue meds', date: today }, { id: 'c', text: 'Take meds', date: '2026-12-10' }, { id: 'occ-a-2026-12-27', text: 'Take meds', date: today }, { id: 'd', text: 'Walk', date: today }] })
assert.deepEqual(got, [{ id: 'a', title: 'Take meds' }, { id: 'b', title: 'Blue meds' }])
const { listKind } = await import('../src/lib/listKind.js')
const kind = (title, ...items) => listKind({ title, items, isFood: x => /egg|rice|water|milk/i.test(x) })
assert.equal(kind('Take meds', 'Get water', 'Take meds', 'Zentrexate'), null)
assert.equal(kind('Take meds', 'Zentrosalazine', 'Vitamin D', 'Zinc'), 'med')
assert.equal(kind('Night', 'Zentrosalazine', 'Zinc'), 'med')
assert.equal(kind('Take meds', 'Zentrol'), 'med'); assert.equal(kind('Take meds'), 'med')
assert.equal(kind('Store', 'eggs', 'rice', 'spinach'), 'food'); assert.equal(kind('Groceries', 'foil'), 'food')
assert.equal(kind('Trip', 'charger', 'socks'), 'pack')
assert.equal(kind('Morning', 'Get water', 'Make eggs'), null); assert.equal(kind('Trip', 'charger', 'eggs'), null); assert.equal(kind('Read', 'magazine', 'paper'), null)
console.log('medication by name passed')
