import assert from 'node:assert/strict'
import { mcatSnapshot } from '../src/lib/mcatSnapshot.js'
const now = Date.parse('2026-12-14T17:00:00Z')
const current = { mode:'on', updated:'2026-12-14T13:00:00Z', total:150, done:12, due:11 }
assert.equal(mcatSnapshot(current,now).mode?.label,'On track')
for (const mode of [undefined, '', 'unrecognized', 'toString', '__proto__']) {
  assert.equal(mcatSnapshot({...current,mode},now).state,'invalid')
  assert.equal(mcatSnapshot({...current,mode},now).mode,null)
}
for (const updated of [undefined, 'junk', '2026-12-14', '2026-12-15T12:00:00Z']) {
  assert.equal(mcatSnapshot({...current,updated},now).mode,null)
}
const older=mcatSnapshot({...current,updated:'2026-12-13T22:00:00Z'},now)
assert.equal(older.state,'stale')
assert.equal(older.mode,null)
assert.deepEqual(older.counts,{done:12,due:11,total:150})
assert.equal(mcatSnapshot({...current,done:151},now).state,'invalid')
assert.equal(mcatSnapshot({...current,total:0},now).counts,null)
assert.equal(mcatSnapshot(null,now).state,'missing')
console.log('MCAT: missing, invalid, future-dated and stale snapshots never claim current pacing')
