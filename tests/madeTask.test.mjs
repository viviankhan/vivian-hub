import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { noteMade, wasMade, takeMade, firstValue } from '../src/lib/madeTask.js'

noteMade('a', { held: { label: 'Water the fern' } })
assert.equal(wasMade('a'), true)
assert.equal(takeMade('a').held.label, 'Water the fern')
assert.equal(takeMade('a'), null, 'a sheet comes back once')
assert.equal(takeMade('never'), null)
for (let i = 0; i < 40; i++) noteMade('t' + i, {})
assert.equal(wasMade('t0'), false); assert.equal(wasMade('t39'), true)

// What it held wins, empty or off included; otherwise the sheet starts as usual.
assert.equal(firstValue({ time: '' }, 'time', '09:00')(), '')
assert.equal(firstValue({ block: false }, 'block', true)(), false)
assert.equal(firstValue({ time: '' }, 'date', () => '2030-01-02')(), '2030-01-02')
assert.equal(firstValue(null, 'date', 'x')(), 'x')

// Everything the sheet notes is read back by a field of it, and the other way round.
const src = readFileSync(new URL('../src/components/AddItemModal.jsx', import.meta.url), 'utf8')
const noted = src.match(/const held = \{([^}]*)\}/)[1].split(',').map(s => s.split(':')[0].trim()).filter(Boolean).sort()
const read = [...src.matchAll(/firstValue\(refill, '(\w+)'/g)].map(m => m[1]).sort()
assert.deepEqual(noted, read)
console.log('Undo a new task: all passed')
