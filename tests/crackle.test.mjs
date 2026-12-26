// The campfire's sound (src/lib/crackle.js).
import { fireLoop } from '../src/lib/crackle.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
let s = 77; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const rate = 22050, x = fireLoop(rate, 40, rnd), rms = (a, b) => Math.sqrt(x.slice(a, b).reduce((t, v) => t + v * v, 0) / (b - a))
ok('as long as asked, and never too loud', x.length === rate * 40 && x.every(v => Number.isFinite(v) && Math.abs(v) <= .801))
const steps = x.map((v, i) => Math.abs(v - x[(i + 1) % x.length])), usual = [...steps].sort((a, b) => a - b)[Math.floor(x.length * .99)]
ok('the end meets the start without a click', steps[x.length - 1] <= usual, `${steps[x.length - 1]} ${usual}`)
const bits = Array.from({ length: 800 }, (_, i) => Math.max(...x.slice(i * rate / 20, (i + 1) * rate / 20).map(Math.abs))), bed = [...bits].sort((a, b) => a - b)[200], pops = bits.filter(v => v > bed * 2.5).length
ok('mostly a soft rush, with crackles standing out of it', pops > 25 && pops < 420, `${pops} bed ${bed}`)
const secs = Array.from({ length: 40 }, (_, i) => rms(i * rate, (i + 1) * rate)); ok('it never goes silent', Math.min(...secs) > .01, Math.min(...secs))
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
