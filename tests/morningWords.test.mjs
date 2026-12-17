// Good morning's line (src/lib/morningWords.js): one a morning, the same on
// every device, her own mantra in the rotation, never empty.
import { AFFIRMATIONS, morningLine } from '../src/lib/morningWords.js'
let fail = 0
const ok = (name, cond, got) => { console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : ' — got ' + JSON.stringify(got)}`); if (!cond) fail++ }
ok('the same line for the same day', morningLine('2026-12-17') === morningLine('2026-12-17'))
ok('a different line the next day', morningLine('2026-12-17') !== morningLine('2026-12-18'))
const mantra = 'I am grateful to pursue knowledge, to discipline my body, to be relied upon, and to be kind.'
const days = Array.from({ length: AFFIRMATIONS.length + 1 }, (_, i) => morningLine(`2027-01-${String(i + 1).padStart(2, '0')}`, mantra))
ok('her own line comes round', days.includes(mantra), days)
ok('every line is filled in', days.every(l => typeof l === 'string' && l.length > 5), days)
ok('a bad date still gives a line', morningLine('', '').length > 5)
if (fail) { console.log(`\n${fail} failed`); process.exit(1) } else console.log('\nall passed')
