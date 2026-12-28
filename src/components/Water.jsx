// The puddle by the campfire, leaned over (Daybreak.jsx SleepMode). It isn't a page: the scene
// tips up and the same trees, fire and sky are upside down in the water, with the coming day
// written on its surface. Vivian (2026-12-28): "The campfire puddle glimpses the coming day's
// horoscope prediction and astrological charts."
// What it says and where the planets are is lib/astro.js. The water is painted by the phone's
// graphics chip; without WebGL, or with reduced motion, it is the same picture, still.
import { useEffect, useMemo, useRef, useState } from 'react'
import { themeRgb } from './LiveSky.jsx'

const FRAG = `precision highp float;
uniform vec2 R; uniform float T, open, still; uniform sampler2D pic, ink;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 q = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y) / R.x; float deep = R.y / R.x;
  // the bank: uneven, and soft where the water meets it
  float bank = .05 + .045 * n(vec2(q.x * 3.1, 2.)) + .018 * n(vec2(q.x * 13., 7.)) + .05 * pow(abs(q.x - .5) * 2., 3.);
  float in_ = smoothstep(bank, bank + .022, q.y);
  // slow swell, finer far off, and rings that spread from where it was touched
  float near = clamp(q.y / deep, 0., 1.), k = mix(34., 13., near);
  vec2 w = vec2(n(vec2(q.x * 3., q.y * k - T * .5)) - .5, n(vec2(q.x * 4. + 9., q.y * k * .8 - T * .42)) - .5);
  vec2 d = (q - vec2(.56, .2)) * vec2(1., 1.7); float r = length(d), age = still > .5 ? 9. : T, ring = sin(r * 62. - age * 5.) * exp(-r * 2.2) * exp(-age * .5) * smoothstep(age * .3 + .05, age * .3 - .05, r);
  vec2 off = w * vec2(.017, .012) * (1. - still) + normalize(d + .0001) * ring * .013;
  vec2 u = vec2(q.x, q.y / deep), s = off * vec2(1., 1. / deep);
  vec3 c = texture2D(pic, u + s).rgb; vec4 t = texture2D(ink, u + s * .42);
  c = c * mix(.8, .95, near) + vec3(.012, .016, .04);
  float glint = smoothstep(.36, .5, w.y + w.x * .4); c += glint * vec3(.5, .56, .8) * .16 * (1. - near * .5);
  c = c * (1. - t.a * .25) + t.rgb;
  float lip = smoothstep(bank + .05, bank + .012, q.y) * in_; c = mix(c, c * .45, lip * .7);
  float a = in_ * open; gl_FragColor = vec4(c * a, a);
}`
const BODY = { Sun: ['#ffd27a', 7], Moon: ['#f4f0e2', 6.4], Mercury: ['#e9d9c4', 3.2], Venus: ['#fff3c9', 4.6], Mars: ['#ff9f6e', 3.8], Jupiter: ['#ffdcae', 4.8], Saturn: ['#f4dc9f', 4.2], Uranus: ['#a9e4e6', 3], Neptune: ['#9db4ff', 3], Pluto: ['#cbb0e6', 2.6], Rising: ['#ffffff', 3] }
const quiet = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const wrap = (x, text, wide) => { const out = ['']; for (const w of text.split(' ')) { const t = out.at(-1) ? `${out.at(-1)} ${w}` : w; if (x.measureText(t).width > wide && out.at(-1)) out.push(w); else out[out.length - 1] = t } return out }
// The zodiac as the sky has it: a long low arc, the sign that's rising at the left.
const along = (deg, W, H) => { const k = deg / 360, x = W * (.07 + k * .86); return [x, H * .84 - Math.sin(Math.PI * k) * H * .13] }
function apart(list) {
  const s = [...list].sort((a, b) => a.deg - b.deg)
  for (let k = 0; k < 30; k++) for (let i = 1; i < s.length; i++) { const g = 15 - (s[i].deg - s[i - 1].deg); if (g > 0) { s[i - 1].deg = Math.max(2, s[i - 1].deg - g / 2); s[i].deg = Math.min(358, s[i].deg + g / 2) } }
  return s
}

export default function Water({ real, look, date, birth, onBirthday, onClose }) {
  const box = useRef(null), gone = useRef(null), [astro, setAstro] = useState(null), [pick, setPick] = useState(null), [size, setSize] = useState(null)
  useEffect(() => { let on = true; import('../lib/astro.js').then(m => on && setAstro(m)).catch(() => on && onClose()); return () => { on = false } }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = box.current, see = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); see.observe(el); return () => see.disconnect() }, [])
  const day = useMemo(() => { const [y, m, d] = date.split('-').map(Number), n = new Date(y, m - 1, d + 1); return { date: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, name: n.toLocaleDateString('en-US', { weekday: 'long' }) } }, [date])
  const read = useMemo(() => astro && astro.reading({ date: day.date, birth }), [astro, day.date, birth])
  const bodies = useMemo(() => { if (!read || !size) return []; const put = (l, own) => apart(l.map(p => ({ ...p, own, key: (own ? 'y' : 's') + p.id, deg: ((p.lon - read.turn) % 360 + 360) % 360 }))).map(p => { const [x, y] = along(p.deg, size.w, size.h); return { ...p, x, y: own ? y + size.h * .055 : y } }); return [...put(read.sky, false), ...put(read.yours, true)] }, [read, size])
  const say = pick || (read && { text: read.main, under: read.under })

  // What's in the water: the scene itself, turned over.
  const paint = () => {
    const { w, h } = size, c = document.createElement('canvas'), K = 1.5; c.width = w * K; c.height = h * K; const x = c.getContext('2d'); x.scale(K, K)
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, look.colors[2]); g.addColorStop(.42, look.colors[1]); g.addColorStop(1, look.colors[0]); x.fillStyle = g; x.fillRect(0, 0, w, h)
    const teal = themeRgb('--teal').map(v => Math.round(v * 255)); x.fillStyle = `rgba(${teal},.12)`; x.fillRect(0, 0, w, h)
    const scene = box.current.closest('.slp'), H = scene.clientHeight, shore = H * .86, squash = shore / h
    x.save(); x.scale(1, -1 / squash); x.translate(0, -shore)
    if (real?.paper) { x.globalCompositeOperation = 'lighter'; x.drawImage(real.paper, 0, 0, w, H); x.globalCompositeOperation = 'source-over' }
    if (real?.map) { x.strokeStyle = '#dfe5ff'; x.lineWidth = 1; for (const l of real.map.lines) { x.globalAlpha = l.name ? .42 : .14; x.stroke(new Path2D(l.d)) } x.globalAlpha = 1
      if (real.map.moon) { const [mx, my] = real.map.moon, q = x.createRadialGradient(mx, my, 0, mx, my, 90); q.addColorStop(0, '#fff8e4'); q.addColorStop(.2, '#fff8e4'); q.addColorStop(.24, '#cfd2ff66'); q.addColorStop(1, '#cfd2ff00'); x.fillStyle = q; x.fillRect(mx - 90, my - 90, 180, 180) } }
    const camp = scene.querySelector('.camp > canvas'); if (camp?.width) { const ch = camp.clientHeight; x.drawImage(camp, 0, H - ch, w, ch) }
    x.restore(); return c
  }
  const write = () => {
    const { w, h } = size, c = document.createElement('canvas'), K = 2; c.width = w * K; c.height = h * K; const x = c.getContext('2d'); x.scale(K, K); if (!say) return c
    x.textAlign = 'center'; const cream = '#fff6e2'
    // the arc of the zodiac, and its signs
    x.strokeStyle = '#dfe5ff'; x.lineWidth = .8; x.globalAlpha = .34; x.beginPath(); for (let d = 0; d <= 360; d += 6) x[d ? 'lineTo' : 'moveTo'](...along(d, w, h)); x.stroke()
    const at = pick || (read.top && bodies.find(b => !b.own && b.id === read.top.by))
    for (const b of bodies) { const [color, r] = BODY[b.id], lit = at && b.key === at.key, big = b.own ? 2.2 : r; x.globalAlpha = 1
      const q = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, big * (lit ? 7 : 4)); q.addColorStop(0, color); q.addColorStop(.2, color + '77'); q.addColorStop(1, color + '00'); x.fillStyle = q; x.globalAlpha = b.own ? .6 : .85; x.fillRect(b.x - 50, b.y - 50, 100, 100); x.globalAlpha = 1; x.fillStyle = color; x.beginPath(); x.arc(b.x, b.y, big, 0, 7); x.fill() }
    if (at) { x.font = "italic 500 17px 'Cormorant Garamond', Georgia, serif"; x.fillStyle = cream; x.globalAlpha = .92; const nm = pick?.own && at.id !== 'Rising' ? `your ${at.id}` : at.id === 'Rising' ? 'your rising sign' : at.id, half = x.measureText(nm).width / 2; x.fillText(nm, Math.min(w - half - 12, Math.max(half + 12, at.x)), at.y - 17) }
    // the day, on the water
    x.globalAlpha = 1; x.fillStyle = cream; x.shadowColor = '#0a0e2a'; x.shadowBlur = 14
    x.font = "italic 400 20px 'Cormorant Garamond', Georgia, serif"; const top = h * .33; if (!pick) x.fillText(day.name, w / 2, top)
    x.font = `500 ${Math.min(31, w * .078)}px 'Cormorant Garamond', Georgia, serif`; wrap(x, say.text, w * .8).forEach((l, i) => x.fillText(l, w / 2, top + 40 + i * 35))
    return c
  }
  useEffect(() => {
    if (!size?.w) return
    const el = gone.current, gl = el.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('water', gl.getShaderInfoLog(s)); return s }
    const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }')); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const at = (k) => gl.getUniformLocation(pr, k), U = Object.fromEntries(['R', 'T', 'open', 'still', 'pic', 'ink'].map(k => [k, at(k)])), tex = [0, 1].map(() => gl.createTexture())
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    const put = (i, c) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); for (const [k, v] of [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]) }
    const K = Math.min(1.5, devicePixelRatio || 1), slow = quiet(); el.width = size.w * K; el.height = size.h * K; gl.viewport(0, 0, el.width, el.height); gl.uniform1i(U.pic, 0); gl.uniform1i(U.ink, 1)
    let raf = 0, last = 0, drawn = 0; const t0 = performance.now(); put(0, paint()); put(1, words.current()); el.rewrite = () => { put(1, words.current()); if (slow) draw(performance.now()) }
    const draw = (ms) => { last = ms; const t = (ms - t0) / 1000; if (!slow && ms - drawn > 120) { drawn = ms; put(0, paint()) } gl.uniform2f(U.R, el.width, el.height); gl.uniform1f(U.T, t); gl.uniform1f(U.open, 1); gl.uniform1f(U.still, slow ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    const loop = (ms) => { raf = requestAnimationFrame(loop); if (ms - last > 32) draw(ms) }; if (slow) draw(performance.now()); else raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [size])   // eslint-disable-line react-hooks/exhaustive-deps
  const words = useRef(write); words.current = write
  useEffect(() => { document.fonts?.ready.then(() => gone.current?.rewrite?.()) }, [say?.text, pick, bodies])
  return <div ref={box} className="water" data-testid="pool" role="dialog" aria-label={`${day.name}’s horoscope`} onClick={e => { e.stopPropagation(); if (pick) setPick(null); else onClose() }}>
    <canvas ref={gone} aria-hidden="true" />
    {say && <p className="sr-only" role="status" data-testid="horoscope">{pick ? '' : `${day.name}. `}{say.text} {say.under}</p>}
    {bodies.map(b => <button key={b.key} type="button" data-body={b.key} aria-label={b.under} style={{ left: b.x, top: b.y }} onClick={e => { e.stopPropagation(); setPick(pick?.key === b.key ? null : b) }} />)}
    {read && !read.natal && !pick && <button type="button" className="water-ask" data-testid="pool-birthday" onClick={e => { e.stopPropagation(); onBirthday() }}><span>Your birthday</span></button>}
  </div>
}
