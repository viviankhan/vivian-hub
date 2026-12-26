// tests/firstUp.test.mjs — the last page of good morning.
import assert from 'node:assert/strict'
import { firstUpFrom } from '../src/lib/firstUp.js'
const it = (start, more = {}) => ({ key: 'rise', title: 'Rise and Shine', start, color: '#E0A33E', ...more })
assert.equal(firstUpFrom(it(530), 529).title, 'Rise and Shine')
assert.equal(firstUpFrom(it(500), 529).key, 'rise', 'already due')
assert.equal(firstUpFrom(it(800), 529), null, 'hours away')
assert.equal(firstUpFrom(it(570, { fixed: true }), 529), null, 'a meeting is not started early')
assert.equal(firstUpFrom(null, 529), null)
console.log('5 passed, 0 failed')
