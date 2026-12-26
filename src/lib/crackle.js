// The sound of the campfire in sleep mode, made here rather than played from a file:
// a low, breathing rush, small crackles in clusters, and now and then a soft pop.
//   fireLoop(rate, secs, rnd)  → samples that join end to start without a click
//   playCrackle(level)         → { level(v), stop() }, or null where sound can't play
// The loop is long and nothing in it is regular, so it doesn't seem to repeat.
// fireLoop is pure: tests/crackle.test.mjs.
import { audio } from './sounds.js'

export const LOOP_S = 40
export function fireLoop(rate = 22050, secs = LOOP_S, rnd = Math.random) {
  const n = Math.round(rate * secs), over = Math.round(rate * 1.5), bed = new Float32Array(n + over), out = new Float32Array(n), turn = Math.PI * 2 / n
  // Noise with the top taken off it, twice, and what's below hearing taken out.
  const soft = 1 - Math.exp(-2 * Math.PI * 420 / rate), low = 1 - Math.exp(-2 * Math.PI * 60 / rate); let a = 0, b = 0, c = 0
  for (let i = 0; i < bed.length; i++) { a += (rnd() * 2 - 1 - a) * soft; b += (a - b) * soft; c += (b - c) * low; bed[i] = b - c }
  // It swells slowly, in whole turns of the loop. The end runs over into the start.
  for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1, v = bed[i] * Math.sqrt(k) + (i < over ? bed[n + i] * Math.sqrt(1 - k) : 0); out[i] = v * .27 * (1 + .28 * Math.sin(i * turn * 3) + .2 * Math.sin(i * turn * 7 + 1)) }
  // One crackle: a tick of noise that rings briefly. A tail past the end goes on at the start.
  const tick = (at, loud, hz, ms) => { const len = Math.round(rate * ms * 5 / 1000), w = 2 * Math.PI * hz / rate, r = Math.exp(-1000 / (rate * ms)), i0 = Math.floor(at * rate); let y1 = 0, y2 = 0
    for (let i = 0; i < len; i++) { const x = i < rate * .0015 ? rnd() * 2 - 1 : 0, y = x + 2 * r * Math.cos(w) * y1 - r * r * y2; y2 = y1; y1 = y; out[(i0 + i) % n] += y * loud * Math.sin(w) } }
  for (let t = rnd(); t < secs; t += .25 - Math.log(1 - rnd() * .98) * .8) {
    const many = 1 + Math.floor(rnd() * rnd() * 9); let at = t
    for (let i = 0; i < many; i++) { tick(at, .03 + .13 * rnd() ** 3, 1400 + rnd() * 3600, .6 + rnd() * 1.6); at += .012 + rnd() * .11 }
  }
  for (let t = 2 + rnd() * 3; t < secs; t += 4 + rnd() * 7) tick(t, .13 + rnd() * .07, 420 + rnd() * 500, 4 + rnd() * 5)
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= .8 / top
  return out
}

let kept = null
export function playCrackle(level = 1) {
  const a = audio(); if (!a) return null
  try {
    if (!kept) { const s = fireLoop(); kept = a.createBuffer(1, s.length, 22050); kept.getChannelData(0).set(s) }
    const src = a.createBufferSource(), gain = a.createGain(), to = (v, s) => { gain.gain.cancelScheduledValues(a.currentTime); gain.gain.setTargetAtTime(v, a.currentTime, s) }, loud = (v) => .3 * Math.max(.35, Math.min(1, v))
    src.buffer = kept; src.loop = true; gain.gain.value = 0; src.connect(gain); gain.connect(a.destination); src.start(0, Math.random() * LOOP_S); to(loud(level), .9)
    return { level: (v) => to(loud(v), 2), stop: () => { to(0, .15); try { src.stop(a.currentTime + 1) } catch { /* already stopped */ } } }
  } catch { return null }
}
const KEY = 'bloom_fire_sound'   // on this device; off until you turn it on
export const crackleOn = () => { try { return localStorage.getItem(KEY) === 'on' } catch { return false } }
export const setCrackleOn = (on) => { try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private window */ } }
