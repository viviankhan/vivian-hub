// src/lib/ambient.js
// ─────────────────────────────────────────────────────────────
// The music under the morning session: a slow, warm drone made on the device,
// so there is no file to download and it works offline.
//
// It is written out as a short WAV that loops, and played through an ordinary
// <audio> element rather than the Web Audio graph, because on an iPhone that
// is the kind of sound that keeps playing with the ringer switch off.
//
// The loop is seamless by construction: every tone (and every slow swell on
// it) completes a whole number of cycles in the loop's length, so the last
// sample runs straight into the first.
// ─────────────────────────────────────────────────────────────

const TAU = Math.PI * 2

// An open D chord with a ninth on top, low and soft. [Hz, loudness].
const PAD = [
  [73.42, 0.55], [110.0, 0.5], [146.83, 0.6], [185.0, 0.34], [220.0, 0.42],
  [293.66, 0.3], [329.63, 0.2], [440.0, 0.12], [554.37, 0.05],
]

function wav(left, right, rate) {
  const n = left.length
  const buf = new ArrayBuffer(44 + n * 4)
  const v = new DataView(buf)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, n * 4, true)
  for (let i = 0, o = 44; i < n; i++, o += 4) {
    v.setInt16(o, Math.max(-1, Math.min(1, left[i])) * 32767, true)
    v.setInt16(o + 2, Math.max(-1, Math.min(1, right[i])) * 32767, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

// The looping drone. ~2 MB for 32 seconds; made once per session.
export function makePadWav({ seconds = 32, rate = 16000 } = {}) {
  const n = seconds * rate
  const L = new Float32Array(n), R = new Float32Array(n)
  PAD.forEach(([hz, amp], i) => {
    // Snap to a whole number of cycles in the loop; a twin a hair sharp gives
    // the slow shimmer.
    const cycles = Math.round(hz * seconds), twin = cycles + 5 + (i % 3)
    const swellL = 1 + (i % 4), swellR = 2 + ((i + 1) % 3)
    const pL = i * 1.7, pR = i * 2.9
    for (let k = 0; k < n; k++) {
      const x = k / n
      const tone = Math.sin(TAU * cycles * x) + 0.6 * Math.sin(TAU * twin * x + pL)
      L[k] += amp * tone * (0.62 + 0.38 * Math.sin(TAU * swellL * x + pL))
      R[k] += amp * tone * (0.62 + 0.38 * Math.sin(TAU * swellR * x + pR))
    }
  })
  let peak = 0
  for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]))
  const g = peak ? 0.42 / peak : 1
  for (let k = 0; k < n; k++) { L[k] *= g; R[k] *= g }
  return wav(L, R, rate)
}

// One soft bell, for the end of the session.
export function makeBellWav({ seconds = 5, rate = 16000 } = {}) {
  const n = seconds * rate
  const L = new Float32Array(n), R = new Float32Array(n)
  const parts = [[587.33, 1, 1.1], [1174.66, 0.5, 1.8], [1760.0, 0.28, 2.6], [2349.3, 0.14, 3.6]]
  for (let k = 0; k < n; k++) {
    const t = k / rate
    let s = 0
    for (const [hz, amp, decay] of parts) s += amp * Math.sin(TAU * hz * t) * Math.exp(-t * decay)
    const attack = Math.min(1, t / 0.012)
    L[k] = R[k] = s * attack * 0.3
  }
  return wav(L, R, rate)
}

// Start the drone. Must be called from a tap (browsers only let sound start
// from one). Returns { stop(), ring(), setOn(bool) }; every method is safe to
// call when sound couldn't start.
export function startAmbient({ on = true } = {}) {
  let pad = null, bell = null, urls = [], fade = null
  try {
    const padUrl = URL.createObjectURL(makePadWav()), bellUrl = URL.createObjectURL(makeBellWav())
    urls = [padUrl, bellUrl]
    pad = new Audio(padUrl); pad.loop = true
    bell = new Audio(bellUrl)
    // Unlock the bell now, inside the tap, so it can ring by itself later.
    bell.volume = 0
    bell.play().then(() => { bell.pause(); bell.currentTime = 0; bell.volume = 1 }).catch(() => { try { bell.volume = 1 } catch {} })
    if (on) {
      // Where volume can be set (not on iPhone, which only has its buttons),
      // come in gently.
      try { pad.volume = 0 } catch {}
      pad.play().catch(() => {})
      let v = 0
      fade = setInterval(() => { v = Math.min(1, v + 0.04); try { pad.volume = v } catch {} if (v >= 1) { clearInterval(fade); fade = null } }, 120)
    }
  } catch { pad = null; bell = null }
  return {
    setOn(next) { if (!pad) return; if (next) pad.play().catch(() => {}); else pad.pause() },
    ring() { if (!bell) return; try { bell.currentTime = 0 } catch {} bell.play().catch(() => {}) },
    stop() {
      if (fade) clearInterval(fade)
      try { pad && pad.pause() } catch {}
      // Let a ringing bell finish before its file is released.
      setTimeout(() => { for (const u of urls) { try { URL.revokeObjectURL(u) } catch {} } }, 8000)
    },
  }
}
