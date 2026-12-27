import assert from 'node:assert/strict'
import { moveBy } from '../src/lib/aboveKeys.js'
assert.equal(moveBy(560, [110]), 440, 'a box low on the screen comes up under the title bar')
assert.equal(moveBy(40, [110]), -80, 'one behind the title bar comes down')
assert.equal(moveBy(560, [110], 200), 350, 'and never above what can be seen')
console.log('aboveKeys ok')
