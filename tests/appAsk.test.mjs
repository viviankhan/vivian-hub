import assert from 'node:assert/strict'
import { appSessions } from '../src/lib/usage.js'
import { appAskFor } from '../src/lib/mind.js'

const now = new Date('2026-12-10T14:00:00Z').getTime(), today = '2026-12-10', min = 60000
const at = m => now + m * min
const signal = (app, what, m) => ({ kind:'signal', task_id:what+':'+app, at:new Date(at(m)).toISOString() })
const paired = (app, mins = 7, closed = -.2) => [signal(app, 'open', closed-mins), signal(app, 'close', closed)]
const ask = (signals, opts = {}) => appAskFor({ today, now, sessions:appSessions(signals), ...opts })
for (const app of ['Claude','ChatGPT','WhatsApp']) {
  const a = ask(paired(app))
  assert.equal(a?.app, app)
  assert.equal(a?.mins, 7)
  assert.equal(a?.estimated, false)
  assert.equal(ask([paired(app)[0]]), null)
  assert.equal(ask(paired(app, 4)), null)
  assert.equal(ask(paired(app), { answered:{[a.key]:now} }), null)
  assert.equal(ask(paired(app), { answered:{[`app:${today}:off`]:now} }), null)
  assert.equal(ask(paired(app), { rules:{askApps:false} }), null)
}
assert.equal(ask(paired('Books', 7)), null)
assert.equal(ask(paired('Books', 17))?.mins, 17)
assert.equal(ask([signal('Claude','open',-17), signal('Books','open',-.2)]), null)
assert.equal(ask([signal('Claude','open',-20), signal('Books','open',-3)])?.estimated, true)
assert.equal(ask(paired('Claude', 17, .2)), null)
assert.equal(ask(paired('Claude', 17, -183)), null)
assert.equal(ask([signal('Claude','open',-15), signal('Claude','open',-.2)]), null)
assert.equal(ask(paired('Claude', 7), {answered:Object.fromEntries([0,1,2,3,4].map(k=>[`app:${today}:old${k}`,now]))}), null)
console.log('31 app activity assertions passed')
