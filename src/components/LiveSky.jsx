// A painted sky: soft lit clouds, hills in haze, sun, stars, rain and snow, drawn
// by the phone's graphics chip a few times a second, and never the same twice.
// What it shows is lib/skyLook.js. A new look melts in over a second or two.
// Nothing flashes. With reduced motion it is one still picture; without WebGL it
// is the same colours as a plain gradient.
import { useEffect, useRef } from 'react'

const FRAG = `precision highp float;
uniform vec2 R; uniform float T, cover, fog, rain, snow, stars, sunOn, wind, moonOn, real, seen; uniform sampler2D map;
uniform vec3 top, mid, low, lit, shade, teal; uniform vec2 sun, moon;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
// Billows: rounded tops, like cumulus.
float puff(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * (1. - abs(2. * n(p) - 1.)); p = mat2(1.7, 1.1, -1.1, 1.7) * p + 7.7; a *= .5; } return s; }
// Heaps that sit in banks, with the rounded parts on top of a soft shape.
float cloud(vec2 p){ float base = fbm(p * vec2(.62, .8)); return base * .72 + puff(p * 1.35 + base * .5) * .4 * smoothstep(.28, .62, base) + .03; }
void main(){
  vec2 uv = gl_FragCoord.xy / R; float asp = R.x / R.y; vec2 q = vec2(uv.x * asp, uv.y);
  float y = uv.y; vec3 c = mix(low, mid, smoothstep(.12, .5, y)); c = mix(c, top, smoothstep(.42, 1.02, y));
  // stars and a faint river of them
  if (real > .5) { // the stars that are really there, already drawn (lib/realSky.js)
    float tw = .8 + .2 * n(q * 70. + vec2(T * .9, -T * .6));
    c += texture2D(map, uv).rgb * tw * seen * min(1.7, stars * 2.6);
  } else if (stars > .01) {
    float band = exp(-pow((q.x - .1 - q.y * .42 + .08 * n(q * 3.)) * 5., 2.)) * fbm(q * 6. + 2.);
    c += vec3(.36, .32, .55) * band * .42 * stars * smoothstep(.2, .6, y);
    for (int i = 0; i < 3; i++) { float k = 26. + float(i) * 24.; vec2 g = q * k + float(i) * 17.3, id = floor(g), f = fract(g) - .5; float r = h(id + float(i));
      vec2 o = (vec2(h(id + 3.1), h(id + 8.7)) - .5) * .6; float d = length(f - o), big = pow(h(id + 5.5), 9.);
      float tw = .72 + .28 * sin(T * (.4 + r) + r * 40.);
      c += step(.72, r) * stars * smoothstep(.18, .5, y) * tw * (exp(-d * d * (260. - big * 170.)) * (.35 + big) + big * .1 * exp(-d * d * 18.)) * mix(vec3(.8, .88, 1.), vec3(1., .92, .8), h(id + 1.7)); }
  }
  // light in the sky
  float sd = distance(q, sun * vec2(asp, 1.)); vec3 warm = mix(vec3(1., .82, .55), vec3(1., .95, .82), smoothstep(.2, .6, sun.y));
  c += sunOn * warm * (exp(-sd * 5.5) * .34 + exp(-sd * 15.) * .3); c = mix(c, vec3(1., .975, .9), sunOn * smoothstep(.066, .054, sd));
  float md = distance(q, moon * vec2(asp, 1.)); c += moonOn * vec3(.62, .66, .95) * (exp(-md * 7.) * .28 + exp(-md * 20.) * .2);
  // clouds: far ones small and slow, near ones large. Lit from where the light is.
  vec2 L = (sunOn > moonOn ? sun : moon) * vec2(asp, 1.) - q + vec2(0., .3); L /= length(L) + .3;
  for (int i = 0; i < 2; i++) {
    float near = float(i); vec2 p = q * vec2(2.7, 3.7) / (.72 + near * .5) + vec2(T * wind * (.006 + near * .008), near * 9.4 + 1.7);
    p.x += .35 * n(p * .7 + T * .012);
    float d = cloud(p), edge = mix(.72, .36, cover) + near * .03 + .14 * smoothstep(.62, .22, y) * (1. - cover);
    float a = smoothstep(edge, edge + .17, d); float b = cloud(p + L * .3);
    float light = clamp(.56 + (d - b) * 2.5, 0., 1.); light = mix(light, 1., .22 * (1. - smoothstep(edge, edge + .34, d)));
    vec3 cc = mix(shade, lit, light); cc = mix(cc, mix(c, low, .4), .34 * (1. - near)); cc += sunOn * warm * exp(-sd * 6.) * .2;
    c = mix(c, cc, a * (.74 + .22 * near) * smoothstep(.1, .3, y));
  }
  // rain: fine slanted threads at three depths
  if (rain > .01) for (int i = 0; i < 3; i++) { float k = float(i); vec2 p = q; p.x += p.y * (.05 + .1 * (wind - 1.)); p *= vec2(120. + k * 60., 3.4 + k * 1.1); float col = floor(p.x), r = h(vec2(col, k));
    p.y += T * (1.5 + r * .7) + r * 19.; float f = fract(p.y), on = step(1. - .5 * rain, h(vec2(col, floor(p.y) + k * 7.)));
    c += on * smoothstep(.5, .1, abs(fract(p.x) - .5)) * smoothstep(.0, .34, f) * smoothstep(.4, .34, f) * (.2 - k * .045) * vec3(.85, .93, 1.); }
  // hills, paler the further away
  for (int i = 0; i < 3; i++) { float k = float(i), e = .205 - k * .058 + (n(vec2(q.x * (2.2 + k) + k * 5.3 + 1., k)) - .5) * (.12 - k * .02);
    vec3 far = mix(mix(teal, shade, .55), low, .62 - k * .25); far = mix(far, low, .3 * smoothstep(e - .1, e, y)); far *= mix(1., .56 - k * .12, smoothstep(.3, .44, stars));
    c = mix(c, far, smoothstep(.0025, -.0025, y - e)); }
  if (snow > .01) { c = mix(c, vec3(.97, .98, 1.) * mix(1., .46, smoothstep(.2, .44, stars)), snow * .55 * smoothstep(.22, .02, y));
    for (int i = 0; i < 4; i++) { float k = float(i), z = 5. + k * 4.5; vec2 p = q * z; p.y += T * (.34 + .12 * k) ; p.x += sin(T * .3 + p.y * .7 + k) * .35 + k * 3.7; vec2 id = floor(p), f = fract(p) - .5;
      vec2 o = (vec2(h(id + k), h(id + 9.1)) - .5) * .7; float r = .05 + .06 * h(id + 4.4);
      c = mix(c, vec3(1.), step(1. - .6 * snow, h(id + 2.2 + k)) * smoothstep(r, r * (.15 + k * .12), length(f - o)) * (.9 - k * .12)); } }
  c = mix(c, mix(low, mid, .35), fog * (.26 + .5 * smoothstep(.75, .1, y + .22 * (fbm(q * vec2(1.6, 4.) + vec2(T * .02, 0.)) - .5))));
  c += (h(gl_FragCoord.xy + fract(T)) - .5) / 160.;
  gl_FragColor = vec4(c, 1.);
}`
const NAMES = ['T', 'cover', 'fog', 'rain', 'snow', 'stars', 'sunOn', 'wind', 'moonOn']
const COLORS = ['top', 'mid', 'low', 'lit', 'shade']
const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
// One of the theme's own colours, whatever it is written as.
export function themeRgb(name) {
  try {
    const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#4a9db5'
    return rgb(c.fillStyle)
  } catch { return rgb('#4a9db5') }
}
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const still0 = (look, sun, moon) => ({ ...Object.fromEntries(NAMES.map(k => [k, look[k] || 0])), ...Object.fromEntries(COLORS.map((k, i) => [k, rgb(look.colors[i])])), sunY: sun ?? -.12, moonY: moon ?? .8, moonOn: moon == null ? 0 : 1 })

// look: skyLook(). sun, moon: how high, 0 to 1, or null when it isn't up.
// real: { paper } draws those stars in place of made-up ones; null while they load, undefined for none.
// rise: the first look comes up out of the night, the sun with it.
export default function LiveSky({ look, sun = null, moon = null, rise = null, moonX = .5, real }) {
  const box = useRef(null), want = useRef(null), map = useRef(null), side = useRef(moonX)
  map.current = real; side.current = moonX
  want.current = still0(look, sun, moon)
  useEffect(() => {
    const el = box.current, gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) { el.style.display = 'none'; return }
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('sky', gl.getShaderInfoLog(s)); return s }
    const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }')); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { el.style.display = 'none'; return }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0)
    const at = {}, u = (k) => (at[k] ??= gl.getUniformLocation(pr, k)), quiet = still(), teal = themeRgb('--teal')
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3)); for (const [k, v] of [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v])
    let seen = 0, shown = null
    let cur = rise && !quiet ? { ...still0(rise, null, null) } : { ...want.current }, raf = 0, last = 0, seed = 40 + Math.random() * 400, t0 = performance.now()
    const size = () => { const k = Math.min(1.25, 900 / Math.max(1, el.clientHeight)); el.width = Math.max(2, Math.round(el.clientWidth * k)); el.height = Math.max(2, Math.round(el.clientHeight * k)); gl.viewport(0, 0, el.width, el.height) }
    size(); const see = new ResizeObserver(() => { size(); if (quiet) draw(performance.now()) }); see.observe(el)
    function draw(ms) {
      const dt = Math.min(.12, (ms - last) / 1000 || .03), to = want.current, k = quiet ? 1 : 1 - Math.exp(-dt * 1.5), slow = quiet ? 1 : 1 - Math.exp(-dt * .95)
      last = ms
      for (const n of Object.keys(to)) cur[n] = Array.isArray(to[n]) ? to[n].map((v, i) => cur[n][i] + (v - cur[n][i]) * k) : cur[n] + (to[n] - cur[n]) * (n === 'sunY' || n === 'moonY' ? slow : k)
      // A new map a minute later just takes the old one's place; one that faces another way fades in.
      const m = map.current, turned = m && shown && (Math.abs(m.map.face - shown.map.face) > 3 || m.w !== shown.w || m.h !== shown.h)
      if (m && m !== shown && (!turned || seen < .03 || quiet)) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m.paper); shown = m }
      seen += ((m && m === shown ? 1 : 0) - seen) * k
      gl.uniform1f(u('real'), m || m === null ? 1 : 0); gl.uniform1f(u('seen'), seen)
      gl.uniform2f(u('R'), el.width, el.height); gl.uniform1f(u('T'), quiet ? seed : seed + (ms - t0) / 1000)
      for (const n of NAMES) if (n !== 'T') gl.uniform1f(u(n), cur[n])
      for (const n of COLORS) gl.uniform3fv(u(n), n === 'top' || n === 'mid' ? cur[n].map((v, i) => v + (teal[i] - v) * .12) : cur[n])
      gl.uniform3fv(u('teal'), teal); gl.uniform2f(u('sun'), .5, cur.sunY); gl.uniform2f(u('moon'), side.current, cur.moonY)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = (ms) => { raf = requestAnimationFrame(loop); if (ms - last > 30) draw(ms) }
    if (quiet) draw(performance.now()); else raf = requestAnimationFrame(loop)
    el.redraw = () => quiet && draw(performance.now())
    return () => { cancelAnimationFrame(raf); see.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext() }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.redraw?.() })
  return <div className="ls" aria-hidden="true" data-testid="sky" data-look={look.name} data-sun={sun == null ? '' : '1'} data-moon={moon == null ? '' : '1'} data-rain={look.rain ? '1' : ''} data-snow={look.snow ? '1' : ''} style={{ background: `linear-gradient(${look.colors[0]}, ${look.colors[1]} 55%, ${look.colors[2]})` }}><canvas ref={box} /></div>
}
