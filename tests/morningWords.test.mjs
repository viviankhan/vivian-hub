// Good morning's line (src/lib/morningWords.js): only the person's own, exactly.
import { morningLine } from '../src/lib/morningWords.js'
import { normalizeMind, DEFAULT_MANTRA } from '../src/lib/mind.js'
let fail = 0
const ok = (name, cond, got) => { console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : ' — got ' + JSON.stringify(got)}`); if (!cond) fail++ }
ok('their own words, unchanged', morningLine('I can  take the next step — today.') === 'I can  take the next step — today.')
ok('none saved, no line', morningLine('  ') === '' && morningLine(null) === '')
ok('a line cleared in settings stays cleared', normalizeMind({ rules: { mantra: '' } }).rules.mantra === '')
ok('one never touched keeps the saved mantra', normalizeMind({ rules: {} }).rules.mantra === DEFAULT_MANTRA)
if (fail) { console.log(`\n${fail} failed`); process.exit(1) } else console.log('\nall passed')
