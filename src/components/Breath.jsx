// What a cloud at the campfire says when it's tapped (words: lib/cloudSays.js). The words are made
// of its own weather: they rise from it, gather over the trees, and leave the way that feeling
// would. Vivian (2026-12-28): "a short few words and Typography that represents the cloud's
// characterization". With reduced motion they are only written, and fade.
import { useEffect, useRef } from 'react'
const SERIF = "'Cormorant Garamond', Georgia, serif", SANS = "'DM Sans', sans-serif"
// face: the lettering. shake, wave: how it holds. go: how it leaves, [sideways, down, spread].
const V = {
  sadness: { font: `400 40px ${SERIF}`, sag: 20, go: [0, 170, 6], streak: 7 }, m1: { font: `400 40px ${SERIF}`, sag: 20, go: [0, 170, 6], streak: 7 }, m2: { font: `400 39px ${SERIF}`, sag: 6, go: [0, 60, 14] },
  anger: { font: `700 38px ${SANS}`, caps: true, tall: 1.3, shake: 1.6, go: [0, -20, 330] }, anxiety: { font: `300 36px ${SANS}`, shake: 1.5, each: true, go: [0, 0, 120] },
  excitement: { font: `600 40px ${SERIF}`, wave: 7, quick: 5, go: [0, -210, 150] }, m5: { font: `600 41px ${SERIF}`, wave: 5, quick: 3.2, go: [0, -150, 90] },
  loneliness: { font: `300 25px ${SANS}`, track: 12, go: [30, -6, 30] }, contentment: { font: `400 41px ${SERIF}`, track: 3, wave: 4, quick: 1.1, go: [26, -34, 26] }, m4: { font: `500 41px ${SERIF}`, wave: 3, quick: 1.4, go: [24, -30, 24] },
  pride: { font: `600 48px ${SERIF}`, track: 2, glow: 1.8, go: [0, -60, 60] }, gratitude: { font: `italic 500 43px ${SERIF}`, glow: 1.5, go: [0, -70, 34] }, hope: { font: `400 42px ${SERIF}`, rise: 26, go: [10, -130, 24] },
  regret: { font: `italic 400 42px ${SERIF}`, fade: .65, go: [70, 6, 16] }, overwhelm: { font: `600 46px ${SERIF}`, track: -4, shake: .5, go: [0, 60, 90] }, disgust: { font: `500 36px ${SANS}`, skew: -.24, go: [170, 0, 30] },
  moon: { font: `400 42px ${SERIF}`, wave: 1.5, quick: .8, glow: 1.5, go: [0, -16, 20] }, m3: { font: `500 40px ${SERIF}`, go: [18, -26, 22] },
}
const IN = 1.7, HOLD = 6.2, OUT = 2.2
export default function Breath({ says, from, top }) {
  const box = useRef(null), { big, small, voice, color } = says
  useEffect(() => {
    const el = box.current, x = el.getContext('2d'), W = el.clientWidth, H = el.clientHeight, K = Math.min(2, devicePixelRatio || 1); if (!x || !W) return
    el.width = W * K; el.height = H * K
    const v = V[voice] || V.m3, quiet = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, text = v.caps ? big.toUpperCase() : big; let raf = 0, dead = false
    const go = () => { if (dead) return
      // written once, off the page, to know where its dots belong
      const page = document.createElement('canvas'); page.width = W * K; page.height = H * K; const q = page.getContext('2d', { willReadFrequently: true }); q.scale(K, K); q.font = v.font; if ('letterSpacing' in q) q.letterSpacing = `${v.track || 0}px`; q.textBaseline = 'alphabetic'
      const lines = ['']; for (const w of text.split(' ')) { const t = lines.at(-1) ? `${lines.at(-1)} ${w}` : w; if (q.measureText(t).width > W - 64 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t }
      const wide = Math.max(...lines.map(l => q.measureText(l).width)), k = Math.min(1, (W - 48) / wide), lead = 44 * (v.tall || 1), n = Math.max(1, text.length - 1), tone = getComputedStyle(el).color; let i = 0
      const letters = lines.flatMap((l, row) => { const lw = q.measureText(l).width; return [...l].map((ch, j) => { const at = i++ / n; return { ch, at, x: W / 2 + (q.measureText(l.slice(0, j)).width - lw / 2) * k, y: top + 34 + row * lead + (v.sag || 0) * at * at - (v.rise ? v.rise * (at - .5) : 0) } }) })
      const set = (g, l, dx = 0, dy = 0) => { g.save(); g.translate(l.x + dx, l.y + dy); g.transform(k, 0, (v.skew || 0), k * (v.tall || 1), 0, 0); g.fillText(l.ch, 0, 0); g.restore() }
      q.fillStyle = '#fff'; for (const l of letters) set(q, l)
      const px = q.getImageData(0, 0, page.width, page.height).data, dots = [], step = Math.max(2, Math.round(1.7 * K)), y0 = Math.max(0, Math.floor((top - 20) * K)), y1 = Math.min(page.height, Math.ceil((top + 60 + lines.length * lead) * K))
      for (let y = y0; y < y1; y += step) for (let X = 0; X < page.width; X += step) if (px[(y * page.width + X) * 4 + 3] > 110) dots.push({ x: X / K, y: y / K, a: Math.random() * 6.283, r: Math.random(), l: letters.reduce((b, l, m) => (l.x <= X / K + 1 && Math.abs(l.y - y / K) < lead ? m : b), 0) })
      const [gx, gy, gs] = v.go, t0 = performance.now(), cream = '#fff6e2', foot = Math.max(...letters.map(l => l.y)) + 30
      const draw = (t) => {
        x.setTransform(K, 0, 0, K, 0, 0); x.clearRect(0, 0, W, H); const out = Math.max(0, (t - HOLD) / OUT), here = Math.min(1, Math.max(0, (t - .75) / 1.1)) * Math.max(0, 1 - out * 2.6)
        const hold = (l, m) => { const s = quiet ? 0 : v.shake || 0, id = v.each ? m : 0, tick = Math.floor(t * 22); return [s * Math.sin(tick * 12.9 + id * 78.2), s * Math.sin(tick * 4.1 + id * 37.7) + (quiet ? 0 : (v.wave || 0) * Math.sin(t * (v.quick || 1) - l.at * 5))] }
        const move = letters.map(hold)
        // the letters themselves, soft, so they can always be read
        x.font = v.font; x.shadowColor = tone; x.shadowBlur = 16 * K * (v.glow || 1); x.fillStyle = cream; letters.forEach((l, m) => { x.globalAlpha = here * .82 * (v.fade ? 1 - l.at * v.fade : 1); set(x, l, ...move[m]) }); x.shadowBlur = 0
        if (small) { x.globalAlpha = here * .8; x.font = `italic 400 19px ${SERIF}`; x.fillStyle = cream; x.textAlign = 'center'; x.fillText(small, W / 2, foot + 8); x.textAlign = 'left' }
        if (quiet) return
        x.globalCompositeOperation = 'lighter'; x.fillStyle = tone
        for (const d of dots) { const e = Math.min(1, Math.max(0, (t - d.r * .7) / (IN - .7))), s = 1 - (1 - e) ** 3, m = move[d.l] || [0, 0], bow = Math.sin(Math.PI * s) * (26 + d.r * 50) * Math.cos(d.a), o = out > 0 ? Math.max(0, out - d.r * .25) : 0, far = o * o * .6 + o * .4
          const X = from[0] + (d.x - from[0]) * s + bow + m[0] + far * (gx + Math.cos(d.a) * gs), Y = from[1] + (d.y - from[1]) * s + m[1] + far * (gy + Math.sin(d.a) * gs * .7), a = e <= 0 ? 0 : (s < 1 ? .55 : .3 + .3 * Math.sin(t * 2.4 + d.a)) * Math.max(0, 1 - o * 1.15); if (a <= 0) continue
          x.globalAlpha = a; x.fillRect(X, Y, 1.15 + d.r * .7, o && v.streak ? 1.2 + v.streak * Math.min(1, o * 3) : 1.15 + d.r * .7) }
        x.globalCompositeOperation = 'source-over'
      }
      const loop = (ms) => { const t = (ms - t0) / 1000; draw(t); if (t < HOLD + OUT) raf = requestAnimationFrame(loop) }; raf = requestAnimationFrame(loop) }
    Promise.all([document.fonts?.load(v.font, text), document.fonts?.load(`italic 400 19px ${SERIF}`, small || 'a')]).then(go, go)
    return () => { dead = true; cancelAnimationFrame(raf) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  return <><canvas ref={box} className="breath" style={{ color }} aria-hidden="true" /><p className="sr-only" role="status" data-testid="sky-says" data-voice={voice}>{big}. {small}</p></>
}
export const BREATH_MS = (HOLD + OUT) * 1000
