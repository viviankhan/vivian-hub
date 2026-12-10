// Unit tests for src/lib/afterWork.js. Run: node tests/afterWork.test.mjs
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'
const here = dirname(fileURLToPath(import.meta.url))
const A = await import(pathToFileURL(resolve(here, '../src/lib/afterWork.js')).href)
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n    got ', JSON.stringify(got), '\n    want', JSON.stringify(want)) }
}
const at = (h, m = 0) => h * 60 + m

// Home at 7:00, bed routine at 11: reading, walk and dinner go back in order,
// stepping round IMM prep (pinned, 7:30) and meds (10:30).
{
  const tasks = [
    { id: 'read', mins: at(17, 45), dur: 30 },
    { id: 'walk', mins: at(18, 15), dur: 30 },
    { id: 'dinner', mins: at(18, 45), dur: 45 },
  ]
  const walls = [{ mins: at(19, 30), dur: 45 }, { mins: at(22, 30), dur: 5 }]
  eq('home at 7: all three fit around IMM prep', A.refillPlan(tasks, { from: at(19), until: at(23), walls }),
    { placed: { read: at(19), walk: at(20, 15), dinner: at(20, 45) }, left: [] })
  eq('home at 9:30: only what fits before 11 goes back', A.refillPlan(tasks, { from: at(21, 30), until: at(23), walls }),
    { placed: { read: at(21, 30), walk: at(22) }, left: ['dinner'] })
  eq('home after bedtime: nothing goes back', A.refillPlan(tasks, { from: at(23, 10), until: at(23), walls }),
    { placed: {}, left: ['read', 'walk', 'dinner'] })
  eq('a shorter task after one that does not fit still goes in',
    A.refillPlan([{ id: 'long', mins: 1, dur: 90 }, { id: 'short', mins: 2, dur: 20 }], { from: at(22), until: at(23) }),
    { placed: { short: at(22) }, left: ['long'] })
  eq('no bedtime known: nothing is placed', A.refillPlan(tasks, { from: at(19), until: null }),
    { placed: {}, left: ['read', 'walk', 'dinner'] })
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
