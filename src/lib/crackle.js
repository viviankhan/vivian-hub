// The sound of the campfire in sleep mode: a real fire, recorded.
//   "fire" by dobroide, https://freesound.org/people/dobroide/sounds/4211/, CC BY 3.0
//   (https://creativecommons.org/licenses/by/3.0/), as shortened for the game Luanti.
//   Changed here: rumble taken out, and its pieces put in a new order (below).
// Whoever made it has to be named where people can see it: Settings → Morning & night.
// The first version made its own crackles; Vivian: "that... ain't fire crackling".
//
// The recording is only six seconds, so its pieces are laid end to end in a changing
// order, each a little faster or slower, and it doesn't seem to repeat.
//   fireLoop(samples, rate, secs, rnd)  → samples that join end to start without a click
//   playCrackle(level)                  → { level(v), stop() }, or null where sound can't play
//   unlock()                            → call from the tap itself: an iPhone's ring/silent switch mutes
//                                         what the Web Audio API plays, but not a playing <audio>, so a
//                                         silent one loops beside the fire (the usual way round it), and
//                                         the sound is woken inside the tap, the only place a phone lets it
//                                         start. Vivian (2026-12-28), with the sound on: "I can't hear the
//                                         campfire :(". Stopping the fire stops it too, so other apps' music
//                                         isn't held off.
//   silentWav(secs)                     → the bytes of that silence, a WAV file
// fireLoop and silentWav are pure: tests/crackle.test.mjs.
import { audio } from './sounds.js'

export const CREDIT = { text: 'Fire recorded by dobroide (CC BY 3.0, edited)', url: 'https://freesound.org/people/dobroide/sounds/4211/' }
export const LOOP_S = 60
export function fireLoop(src, rate = 44100, secs = LOOP_S, rnd = Math.random) {
  const n = Math.round(rate * secs), out = new Float32Array(n), fade = Math.round(rate * .09), bit = Math.round(rate * .01)
  // The quiet moments: where to cut, so no crackle is cut in half.
  const loud = []; for (let i = 0; i + bit <= src.length; i += bit) { let top = 0; for (let j = i; j < i + bit; j++) top = Math.max(top, Math.abs(src[j])); loud.push(top) }
  const calm = (at) => { let best = at, low = Infinity; for (let k = Math.max(0, at - 14); k < Math.min(loud.length, at + 15); k++) { const v = Math.max(loud[k], loud[k + 1] || 0, loud[k + 2] || 0); if (v < low) { low = v; best = k } } return best * bit }
  let at = 0, last = -1
  while (at < n) {
    const len = 1 + rnd() * 1.6, room = src.length / rate - len - .2; let from = rnd() * room
    if (last >= 0 && Math.abs(from - last) < room * .25) from = (from + room * .5) % room   // not the same moment twice running
    last = from
    const a = calm(Math.round(from * 100)), b = Math.min(src.length - 2, calm(Math.round((from + len) * 100)) + fade), pace = .94 + rnd() * .12, loudness = .75 + rnd() * .4
    let m = Math.floor((b - a) / pace); if (n - at - (m - fade) < rate) m = n - at + fade   // the last piece runs up to the start again
    for (let i = 0; i < m; i++) { const p = a + (i * pace) % (src.length - a - 2), q = Math.floor(p), k = p - q, w = Math.min(1, i / fade, (m - i) / fade); out[(at + i) % n] += (src[q] * (1 - k) + src[q + 1] * k) * Math.sin(w * Math.PI / 2) * loudness }
    at += m - fade
  }
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= .85 / (top || 1)
  return out
}

let kept = null
const load = (a) => (kept ||= fetch(new URL('../assets/campfire.mp3', import.meta.url)).then(r => { if (!r.ok) throw new Error('no sound'); return r.arrayBuffer() })
  .then(b => new Promise((yes, no) => a.decodeAudioData(b, yes, no)))
  .then(rec => { const s = fireLoop(rec.getChannelData(0), rec.sampleRate), buf = a.createBuffer(1, s.length, rec.sampleRate); buf.getChannelData(0).set(s); return buf })
  .catch(e => { kept = null; throw e }))
// A WAV file of nothing: 8 kHz, 8-bit, one channel, so a fifth of a second is 1.6 KB.
export function silentWav(secs = .2) {
  const rate = 8000, n = Math.max(1, Math.round(rate * secs)), b = new Uint8Array(44 + n), v = new DataView(b.buffer)
  const str = (at, t) => { for (let i = 0; i < t.length; i++) b[at + i] = t.charCodeAt(i) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true)
  b.fill(128, 44)   // 8-bit silence is the middle value, not 0
  return b
}
let hush = null
export function unlock() {
  const a = audio(); if (!a) return
  try {
    if (!hush) { hush = new Audio(URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' }))); hush.loop = true; hush.setAttribute('playsinline', ''); hush.preload = 'auto' }
    if (hush.paused) hush.play().catch(() => {})
  } catch { /* no <audio> here */ }
}
const hushUp = () => { try { hush?.pause() } catch { /* never started */ } }
export function playCrackle(level = 1) {
  const a = audio(); if (!a) return null
  const loud = (v) => .95 * Math.max(.35, Math.min(1, v)); let src = null, gain = null, want = level, over = false
  const to = (v, s) => { if (!gain) return; gain.gain.cancelScheduledValues(a.currentTime); gain.gain.setTargetAtTime(v, a.currentTime, s) }
  load(a).then(buf => {
    if (over) return
    src = a.createBufferSource(); gain = a.createGain(); src.buffer = buf; src.loop = true; gain.gain.value = 0; src.connect(gain); gain.connect(a.destination); src.start(0, Math.random() * LOOP_S); to(loud(want), .7)
  }).catch(() => {})
  return { level: (v) => { want = v; to(loud(v), 2) }, stop: () => { over = true; to(0, .15); hushUp(); try { src?.stop(a.currentTime + 1) } catch { /* already stopped */ } } }
}
const KEY = 'bloom_fire_sound'   // on this device; off until you turn it on
export const crackleOn = () => { try { return localStorage.getItem(KEY) === 'on' } catch { return false } }
export const setCrackleOn = (on) => { try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private window */ } }
