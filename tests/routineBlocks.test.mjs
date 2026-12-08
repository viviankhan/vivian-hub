// Routines become time blocks (src/lib/routineBlocks.js), on Vivian's own routines.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const R = await import(resolve(REPO, 'src/lib/routineBlocks.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const wk = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const routines = [{ id: 'morning', name: 'Morning routine', tint: '#FBE79E' }, { id: 'rt-bills', name: 'Bills', tint: '#986783' }]
const rows = [
  { id: 'r-old', label: '6:20 AM — Rise and Shine', days: [], endDate: '2026-12-02', cat: 'personal' },
  { id: 'r-rise', label: '7:00 AM — Rise and Shine', days: [], endDate: null, cat: 'personal' },
  { id: 'r-walk', label: '7:15 AM — Walk Prince', days: wk, endDate: null, cat: 'personal' },
  { id: 'r-food', label: '7:35 AM — Breakfast', days: wk, endDate: null, cat: 'personal' },
  { id: 'r-rent', label: 'Rent Due', days: [], endDate: null, cat: 'bills' },
  { id: 'r-sleep', label: '10:30 PM — Sleep Tight', days: [], endDate: null, cat: 'sleep' },
  { id: 'r-other', label: '9:00 AM — Email', days: wk, endDate: null, cat: 'career' },
]
const meta = {
  'r-old': { routine: 'morning', freq: 'daily' }, 'r-rise': { routine: 'morning', freq: 'daily' },
  'r-walk': { routine: 'morning', durationMins: 20 }, 'r-food': { routine: 'morning', durationMins: 15 },
  'r-rent': { routine: 'rt-bills', freq: 'monthly', monthDay: 5 }, 'r-sleep': { routine: 'night', freq: 'daily' }, 'r-other': {},
}
const plan = R.routineBlocksPlan({ routines, rows, meta, today: '2026-12-08' })
eq('the morning routine becomes one block over its steps', plan.blocks.map(b => [b.id, b.label, b.durationMins, b.days, b.freq, b.color, b.block, b.startDate]),
  [['r-blk-morning', '7:00 AM — Morning routine', 50, [], 'daily', '#FBE79E', true, '2026-12-08']])
eq('a step that has ended doesn’t stretch it', plan.blocks[0].label.startsWith('7:00 AM'), true)
eq('a routine with nothing timed makes no block', plan.blocks.some(b => b.id === 'r-blk-rt-bills'), false)
eq('every filing is dropped, even to a routine that no longer exists', plan.unfile, ['r-old', 'r-rise', 'r-walk', 'r-food', 'r-rent', 'r-sleep'])
const wkOnly = R.routineBlocksPlan({ routines, rows: rows.filter(r => r.id !== 'r-rise' && r.id !== 'r-old'), meta, today: '2026-12-08' })
eq('weekday-only steps give a weekday block', [wkOnly.blocks[0].days, wkOnly.blocks[0].freq, wkOnly.blocks[0].label, wkOnly.blocks[0].durationMins], [wk, 'weekly', '7:15 AM — Morning routine', 35])
eq('no routines, nothing to do', R.routineBlocksPlan({ routines: [], rows, meta: {}, today: '2026-12-08' }), { blocks: [], unfile: [] })
eq('times read and written the same way', [R.labelMins('12:05 AM — x'), R.labelMins('12:30 PM — x'), R.labelMins('~9:10 PM x'), R.labelMins('Rent'), R.minsLabel(0), R.minsLabel(750)], [5, 750, 1270, null, '12:00 AM', '12:30 PM'])
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
