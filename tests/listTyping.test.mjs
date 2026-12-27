// Lists in a text box carry on after Enter (lib/listTyping.js). "|" is the caret.
import assert from 'node:assert/strict'
import { carryList } from '../src/lib/listTyping.js'
const enter = s => {
  const at = s.indexOf('|'), v = s.slice(0, at) + '\n' + s.slice(at + 1)
  const r = carryList(v, at + 1)
  return r && r.value.slice(0, r.caret) + '|' + r.value.slice(r.caret)
}
assert.equal(enter('Movies I want to watch:|'), null, 'plain words just get a new line')
assert.equal(enter('- Ringing Bell|'), '- Ringing Bell\n- |')
assert.equal(enter('Movies:\n• A|'), 'Movies:\n• A\n• |')
assert.equal(enter('1. A|'), '1. A\n2. |')
assert.equal(enter('  9) A|'), '  9) A\n  10) |')
assert.equal(enter('- A\n- |'), '- A\n|', 'an empty one ends the list')
assert.equal(enter('1. A\n2. |\nmore'), '1. A\n|\nmore')
assert.equal(enter('- milk| eggs'), '- milk\n- | eggs')
assert.equal(enter('1. A|\n2. B\n3. C\nend'), '1. A\n2. |\n3. B\n4. C\nend', 'the ones under it are renumbered')
assert.equal(enter('|- A'), null, 'a line put in above a list')
assert.equal(enter('-5 outside|'), null)
assert.equal(enter('2026. A year|'), null)
console.log('12 passed')
