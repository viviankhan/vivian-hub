// Memories (src/lib/memories.js): a report you said was right is kept with the
// days it was drawn from; the same report saved again replaces it.
import assert from 'node:assert/strict'
import { normalizeMemories, remember, forget, isRemembered, memorySpan } from '../src/lib/memories.js'
import { normalizeMind, pruneMind, normalizePatternNotes } from '../src/lib/mind.js'

let list = remember([], { ref: 'meal-lunch:mood', text: 'On days with no lunch recorded…', from: '2026-11-12', to: '2026-12-09' }, 1000)
assert.equal(list.length, 1)
assert.equal(isRemembered(list, 'meal-lunch:mood'), true)
assert.equal(memorySpan(list[0]), 'Nov 12 – Dec 9')
list = remember(list, { ref: 'fx-low:mood', text: 'When low mood is active…', from: '2026-11-20', to: '2026-12-10' }, 2000)
assert.deepEqual(list.map(m => m.ref), ['fx-low:mood', 'meal-lunch:mood'], 'newest first')
list = remember(list, { ref: 'meal-lunch:mood', text: 'Updated words', from: '2026-11-20', to: '2026-12-16' }, 3000)
assert.equal(list.length, 2, 'the same report replaces the old one')
assert.deepEqual([list[0].text, list[0].from, list[0].to], ['Updated words', '2026-11-12', '2026-12-16'], 'keeps where it started')
list = forget(list, list[0].id)
assert.deepEqual(list.map(m => m.ref), ['fx-low:mood'])
assert.deepEqual(normalizeMemories([{ id: 'x', text: '  ' }, null, { text: 'no id' }]), [], 'empty or broken entries are dropped')

// Kept in the synced blob, and not aged out.
const m = pruneMind({ memories: list, patternNotes: { 'meal-lunch': [{ at: 1, dates: ['2026-12-03', 'bad'], read: '  Busy week ', remind: true }, { at: 2, read: '' }] } }, Date.now())
assert.equal(m.memories.length, 1)
assert.deepEqual(m.patternNotes, { 'meal-lunch': [{ at: 1, dates: ['2026-12-03'], read: 'Busy week', remind: true }] }, 'an empty answer is not kept')
assert.deepEqual(normalizeMind(null).memories, [])
assert.deepEqual(normalizePatternNotes('junk'), {})
console.log('memories: all cases pass')
