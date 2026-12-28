// The campfire's sound (src/lib/crackle.js): a short recording made long.
import { fireLoop, silentWav } from '../src/lib/crackle.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
let s = 77; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
// A stand-in for the recording: a quiet hiss, and a sharp crackle every third of a second.
const rate = 8000, src = new Float32Array(rate * 6.4).map((_, i) => (rnd() - .5) * .02 + (rnd() - .5) * Math.exp(-(i % 2700) / 60))
const x = fireLoop(src, rate, 60, rnd)
ok('a minute long, and never too loud', x.length === rate * 60 && x.every(v => Number.isFinite(v) && Math.abs(v) <= .851))
const peak = (a, b) => { let t = 0; for (let i = a; i < b; i++) t = Math.max(t, Math.abs(x[i % x.length])); return t }
const bits = Array.from({ length: 1200 }, (_, i) => peak(i * 400, i * 400 + 400)), hiss = [...bits].sort((a, b) => a - b)[200]
ok('the crackles are all through it', bits.filter(v => v > hiss * 6).length > 120, bits.filter(v => v > hiss * 6).length)
let gap = 0, run = 0; for (const v of bits) { run = v < hiss * .25 ? run + 1 : 0; gap = Math.max(gap, run) }
ok('no silences where the pieces join', gap === 0, gap)
const jump = Math.abs(x[0] - x[x.length - 1]); ok('the end meets the start without a click', jump < .1, jump)
const same = (d) => { let a = 0, b = 0, c = 0; for (let i = 0; i < rate * 20; i++) { const p = x[i], q = x[i + d]; a += p * q; b += p * p; c += q * q } return a / Math.sqrt(b * c) }
ok('it isn’t the same six seconds over and over', Math.max(...[-2, -1, 0, 1, 2].map(k => same(Math.round(rate * 6.4) + k))) < .5)
// The silence that loops beside the fire on an iPhone, so the ring/silent switch doesn't mute it.
const w = silentWav(.2), txt = (a, b) => String.fromCharCode(...w.slice(a, b)), u32 = (at) => new DataView(w.buffer).getUint32(at, true)
ok('a WAV file: RIFF, WAVE, fmt and data, 8 kHz 8-bit mono', txt(0, 4) === 'RIFF' && txt(8, 12) === 'WAVE' && txt(12, 16) === 'fmt ' && txt(36, 40) === 'data' && u32(24) === 8000 && new DataView(w.buffer).getUint16(34, true) === 8)
ok('a fifth of a second, its sizes right, and silent all through', w.length === 44 + 1600 && u32(40) === 1600 && u32(4) === w.length - 8 && w.slice(44).every(v => v === 128))
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
