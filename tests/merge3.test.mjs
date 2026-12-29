// Two devices editing the same saved value: neither undoes the other.
import assert from 'node:assert/strict'
import { merge3 } from '../src/lib/merge3.js'

// Task details: phone edits one task while the laptop had edited another.
const before = { a: { note: 'old' }, b: { note: 'b' } }
const after = { a: { note: 'phone edit' }, b: { note: 'b' } }
const cloud = { a: { note: 'old' }, b: { note: 'laptop edit' }, c: { note: 'laptop added' } }
assert.deepEqual(merge3(before, after, cloud), { a: { note: 'phone edit' }, b: { note: 'laptop edit' }, c: { note: 'laptop added' } })

// Nothing changed elsewhere: the save is exactly this device's value.
assert.deepEqual(merge3(before, after, before), after)

// A removal on this device sticks; one the other device didn't touch.
assert.deepEqual(merge3({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2, c: 3 }), { a: 1, c: 3 })
// Removed here but changed there: the other device's newer version stays.
assert.deepEqual(merge3({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 9 }), { a: 1, b: 9 })

// Both changed different fields of the same task: both kept.
assert.deepEqual(merge3({ x: { t: 1, n: 'a' } }, { x: { t: 2, n: 'a' } }, { x: { t: 1, n: 'b' } }), { x: { t: 2, n: 'b' } })
// Both changed the same field: this device's newer edit wins.
assert.deepEqual(merge3({ x: { t: 1 } }, { x: { t: 2 } }, { x: { t: 3 } }), { x: { t: 2 } })

// Templates (a list with ids): edited in place, other device's new one kept, order kept.
const tb = [{ id: 't1', name: 'Gym' }, { id: 't2', name: 'Read' }]
const ta = [{ id: 't1', name: 'Climb' }, { id: 't2', name: 'Read' }, { id: 't4', name: 'Walk Prince' }]
const tc = [{ id: 't1', name: 'Gym' }, { id: 't2', name: 'Read' }, { id: 't3', name: 'Laundry' }]
assert.deepEqual(merge3(tb, ta, tc).map(t => t.name), ['Climb', 'Read', 'Laundry', 'Walk Prince'])
// A template deleted here goes, even with another device's additions.
assert.deepEqual(merge3(tb, [tb[1]], tc).map(t => t.id), ['t2', 't3'])

// The account gives fields back in its own order: that isn't another device's change, so a removal sticks.
const one = { id: 'l1', at: 5, items: ['a'], note: undefined }, back = { at: 5, id: 'l1', items: ['a'] }
assert.deepEqual(merge3({ looks: [one] }, {}, { looks: [back] }), {})
assert.deepEqual(merge3({ d1: { items: ['a'], looks: [one] } }, { d1: { items: [] }, d2: { items: ['a'], looks: [one] } }, { d1: { looks: [back], items: ['a'] } }), { d1: { items: [] }, d2: { items: ['a'], looks: [one] } })
assert.deepEqual(merge3({ looks: [one] }, {}, { looks: [{ ...back, at: 6 }] }), { looks: [{ ...back, at: 6 }] })
assert.deepEqual(merge3({ m: [{ b: 1, a: 2 }] }, { m: [] }, { m: [{ a: 2, b: 1 }, { a: 3 }] }), { m: [{ a: 3 }] })

// Mind blob: a meal answered on the phone and a song feeling added on the laptop both stay.
const mb = { meals: [{ at: 1, slot: 'lunch' }], songArt: {}, rules: { askBody: true } }
const ma = { meals: [{ at: 1, slot: 'lunch' }, { at: 5, slot: 'dinner' }], songArt: {}, rules: { askBody: true } }
const mc = { meals: [{ at: 1, slot: 'lunch' }], songArt: { 'A — B': 'p1' }, rules: { askBody: false } }
assert.deepEqual(merge3(mb, ma, mc), { meals: [{ at: 1, slot: 'lunch' }, { at: 5, slot: 'dinner' }], songArt: { 'A — B': 'p1' }, rules: { askBody: false } })
// Both added meals: both kept, no duplicates.
assert.deepEqual(merge3({ m: [1] }, { m: [1, 2] }, { m: [1, 3] }), { m: [1, 3, 2] })
assert.deepEqual(merge3({ m: [1] }, { m: [1, 2] }, { m: [1, 2] }), { m: [1, 2] })

// Nothing saved yet in the cloud: this device's value.
assert.deepEqual(merge3({}, { a: 1 }, null), { a: 1 })
console.log('merge3: all cases pass')
