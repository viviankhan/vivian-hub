// The weather outside, at the top of the page, where you can scroll away from it,
// and what it left on the ground at the very bottom (Ground.jsx). One of the motions you can
// pick in Settings → Look (lib/motion.js). Clouds, mist and sunlight are painted
// small and scaled up, a few times a second, so it is easy on the battery; rain,
// snow and stars are drifting pieces like the petals (SeasonalEffects.jsx).
// Nothing flashes, and what's under it stays readable. No forecast: nothing.
import { useEffect, useRef } from 'react'
import { nowWeather } from '../lib/weather.js'
import { useWeather } from '../lib/weatherStore.js'
import { skyNow } from '../lib/nightSky.js'
import { skyLook } from '../lib/skyLook.js'
import { themeRgb } from './LiveSky.jsx'
import { groundNow, hasGround } from '../lib/ground.js'
import { seasonAt } from '../lib/camp.js'
import Ground from './Ground.jsx'
import { Drift } from './SeasonalEffects.jsx'

const FRAG = `precision highp float;
uniform vec2 R; uniform float T, cover, fog, sunOn, wind, dusk; uniform vec3 teal, lav, peach;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; p = mat2(.8, .6, -.6, .8) * p; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
void main(){
  // A wash the page is multiplied by, like watercolour: white leaves it as it is, so words stay dark.
  vec2 uv = gl_FragCoord.xy / R, q = vec2(uv.x * R.x / R.y, uv.y); vec3 c = vec3(1.);
  vec2 sun = vec2(R.x / R.y * .86, 1.02); float sd = distance(q, sun);
  c = mix(c, mix(vec3(1., .86, .56), peach, .3), sunOn * (exp(-sd * 3.) * .62 + exp(-sd * 1.2) * .2 * (.6 + .5 * n(vec2(T * .06, 3.)))));
  for (int i = 0; i < 2; i++) { float k = float(i); vec2 p = q * vec2(2.3, 3.3) / (.78 + k * .5) + vec2(T * wind * (.012 + k * .01), k * 9.4);
    float d = fbm(p), b = fbm(p + vec2(.12, .3)), e = mix(.62, .4, cover), a = smoothstep(e, e + .14, d), light = clamp(.5 + (d - b) * 3.4, 0., 1.);
    vec3 shade = mix(mix(teal, vec3(.5, .68, .94), .62), lav, .4); shade = mix(shade, lav * vec3(.8, .8, .98), dusk * .7);
    c = mix(c, vec3(1.), a * light * .85);                       // the lit side: clean paper
    c = mix(c, shade, a * (1. - light) * .5 * smoothstep(.05, .7, uv.y)); }
  c = mix(c, mix(vec3(.86, .9, .95), teal, .12), fog * .75 * smoothstep(.34, .66, fbm(q * vec2(1.3, 3.2) + vec2(T * .025, 0.))));
  gl_FragColor = vec4(c, 1.);
}`

function Clouds({ look }) {
  const box = useRef(null), want = useRef(look); want.current = look
  useEffect(() => {
    const el = box.current, gl = el.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
    if (!gl) { el.style.display = 'none'; return }
    const pr = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s) }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { el.style.display = 'none'; return }
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const at = {}, u = (k) => (at[k] ??= gl.getUniformLocation(pr, k)), seed = Math.random() * 400, cur = {}
    let raf = 0, last = 0, colours = 0
    const size = () => { const k = 320 / Math.max(1, el.clientHeight); el.width = Math.max(2, Math.round(el.clientWidth * k)); el.height = 320; gl.viewport(0, 0, el.width, el.height) }
    size(); const see = new ResizeObserver(size); see.observe(el)
    const loop = (ms) => {
      raf = requestAnimationFrame(loop); if (ms - last < 80) return
      last = ms
      if (ms > colours) { colours = ms + 3000; for (const [k, v] of [['teal', '--teal'], ['lav', '--lavender'], ['peach', '--peach']]) gl.uniform3fv(u(k), themeRgb(v)) }
      for (const k of ['cover', 'fog', 'sunOn', 'wind', 'dusk']) { const to = want.current[k] || 0; cur[k] = cur[k] == null ? to : cur[k] + (to - cur[k]) * .06; gl.uniform1f(u(k), cur[k]) }
      gl.uniform2f(u('R'), el.width, el.height); gl.uniform1f(u('T'), seed + ms / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); see.disconnect() }
  }, [])
  return <canvas ref={box} className="wash" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}

// What's on the ground, for the bottom of Today (Ground.jsx).
// The coin jar stands there whatever the weather; with the Weather motion off, on bare ground.
const BARE = { snow: 0, water: 0, flowers: 0 }
export function WeatherGround({ weather = true, jar = null }) {
  const wx = useWeather(), now = Date.now(), w = wx.spot && nowWeather(wx.fc, now), g = w && groundNow(wx.fc, now, wx.spot.lat), on = weather && !!w && hasGround(g), there = on || !!jar
  // The page gets room for it past everything else, so it's only there if you go looking.
  useEffect(() => { document.documentElement.classList.toggle('has-ground', there); document.documentElement.classList.toggle('has-jar', !!jar); return () => document.documentElement.classList.remove('has-ground', 'has-jar') }, [there, !!jar])
  if (!there) return null
  if (!weather || !w) return <Ground ground={BARE} jar={jar} season={seasonAt(now, wx.spot?.lat)} />
  const wet = ['rain', 'storm', 'ice'].includes(w.kind)
  return <Ground ground={on ? g : BARE} jar={jar} season={seasonAt(now, wx.spot.lat)} temp={w.temp} storm={w.kind === 'storm'} sun={w.day && ['clear', 'partly'].includes(w.kind)} rain={wet ? (w.heavy ? 1 : .6) : 0} snowing={w.kind === 'snow' ? (w.heavy ? 1 : .7) : 0} wind={w.windy ? 1 : .3} />
}

export default function AppWeather() {
  const wx = useWeather(), now = Date.now(), w = wx.spot && nowWeather(wx.fc, now)
  if (!w) return null
  const out = skyNow(now, wx.spot), look = skyLook({ ...out, kind: w.kind, heavy: w.heavy, windy: w.windy }), dark = out.phase === 'night'
  return <>
    <Clouds look={{ ...look, dusk: dark ? 1 : out.phase === 'twilight' ? .5 : 0 }} />
    {look.rain > 0 && <Drift key="r" effect="rain" many={look.rain} />}
    {look.snow > 0 && <Drift key="s" effect="flurry" many={look.snow} />}
    {dark && look.stars > .5 && <Drift key="n" effect="stars" />}
    <i data-testid="weather-now" data-kind={w.kind} data-phase={out.phase} hidden />
  </>
}
