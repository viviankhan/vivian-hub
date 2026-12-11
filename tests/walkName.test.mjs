// A walk your phone logged takes the name you give your own walks
// (src/lib/walkName.js). Dec 10: the 8:10 PM walk showed as plain "Walk".
import assert from 'node:assert/strict'
import { walkName, loggedTitle } from '../src/lib/walkName.js'

const day = ['Quick walk with Prince', 'Walk to Bravo Espresso', 'Walk back to work', 'Bus to the lot',
  'Walk Prince + MCAT night walk', 'MCAT morning walk: Dot structures', '7:15 AM — Walk Prince']
assert.equal(walkName(day), 'Walk Prince')
assert.equal(walkName(['Walk to Bravo Espresso', 'Walk back to work', 'MCAT night walk']), null)
assert.equal(walkName([]), null)
assert.equal(walkName(['Walk Prince', 'Sleep Tight']), 'Walk Prince')   // the planned title alone, capital W
assert.equal(loggedTitle('Walk', day), 'Walk Prince')
assert.equal(loggedTitle('Car ride', day), 'Car ride')
assert.equal(loggedTitle('Walk', ['Lunch']), 'Walk')

console.log('walkName: ok')
