// The ground at the very bottom of Today: what fell, found only by scrolling to the end (components/Ground.jsx).
import { chromium } from 'playwright'
import { serve } from './_oneLine.mjs'
process.env.TZ = 'America/Chicago'
const app = await serve(), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), SHOTS = process.env.SHOTS || ''
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
// what: hours before now → { temp, wet, snow, code }
async function open(now, what, still = false) {
  const h = { time: [] }, put = (k, v) => (h[k] ||= []).push(v), t0 = now - 60 * 3600000
  for (let i = 0; i < 100; i++) { const q = { temp: 12, wet: 0, snow: 0, code: 2, ...what(60 - i) }; h.time.push((t0 + i * 3600000) / 1000); put('temperature_2m', q.temp); put('apparent_temperature', q.temp); put('precipitation_probability', q.wet ? 95 : 0); put('precipitation', q.wet); put('snowfall', q.snow); put('weather_code', q.code); put('cloud_cover', 60); put('wind_speed_10m', 8); put('wind_gusts_10m', 12); put('uv_index', 1); put('is_day', 1) }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2, timezoneId: 'America/Chicago', reducedMotion: still ? 'reduce' : 'no-preference' })
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith('https://api.open-meteo.com/') ? r.fulfill({ json: { hourly: h, daily: { sunrise: [now / 1000 - 20000], sunset: [now / 1000 + 20000] } }, headers: { 'access-control-allow-origin': '*' } }) : u.startsWith(new URL(app.url).origin) ? r.continue() : r.abort() })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => ok('page error', false, e.message)); await page.clock.install({ time: new Date(now) }); await page.goto(app.url)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'p', name: 'Home', lat: 44, lng: -92.5 }])) })
  await page.goto(app.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
  const g = page.getByTestId('ground'), seen = () => g.evaluate(e => { const r = e.getBoundingClientRect(); return innerHeight - 84 - r.top - (r.height - 84) + 96 })
  return { ctx, page, g, seen, down: async () => { for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(60) } await page.waitForTimeout(400) }, shot: (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }),
    // How high the pile is at the left and the right, in px, from the picture itself.
    sides: () => g.evaluate(c => { const x = c.getContext('2d'), k = c.width / c.clientWidth, at = (px) => { const d = x.getImageData(px * k, 0, 1, c.height).data; for (let y = 0; y < c.height; y++) if (d[y * 4 + 3] > 150 && d[Math.min(c.height - 1, y + 30) * 4 + 3] > 150) return (c.height - y) / k; return 0 }, avg = (a) => [0, 9, 18, 27, 36].reduce((s, o) => s + at(a + o), 0) / 5; return [avg(20), avg(c.clientWidth - 60)] }),
    tilt: (gamma) => page.evaluate(g => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma: g, beta: 40 })), gamma) }
}
const JAN = new Date(2027, 0, 12, 14).getTime(), APR = new Date(2027, 3, 14, 14).getTime()
{ const s = await open(JAN, h => ({ temp: -5, snow: h <= 12 ? .6 : 0, wet: h <= 12 ? .86 : 0, code: h <= 12 ? 73 : 3 }))
  ok('at the top of Today, no sign of the ground', await s.g.evaluate(e => e.getBoundingClientRect().bottom - 84 - 90 >= innerHeight - 84), await s.g.evaluate(e => e.getBoundingClientRect().bottom))
  ok('the weather scrolls away with the top', await s.page.locator('.wash').evaluate(e => getComputedStyle(e.closest('[data-motion=weather]').firstElementChild).position) === 'absolute')
  await s.down(); ok('at the very bottom, snow has piled up', +(await s.g.getAttribute('data-snow')) > .4, await s.g.getAttribute('data-snow')); await s.shot('g-snow')
  const a = await s.sides(); for (let i = 0; i < 12; i++) { await s.tilt(38); await s.page.waitForTimeout(120) } const b = await s.sides(); ok('tilted, it slides to the low side', b[1] - b[0] > a[1] - a[0] + 15, [a, b]); await s.shot('g-snow-tilt'); await s.ctx.close() }
{ const s = await open(APR, h => ({ wet: h <= 5 ? 2.2 : 0, code: h <= 5 ? 63 : 2 })); await s.down(); await s.shot('g-rain')
  const a = await s.sides(); for (let i = 0; i < 10; i++) { await s.tilt(-30); await s.page.waitForTimeout(110) } const b = await s.sides(); ok('rain makes a puddle, and it sloshes', b[0] - b[1] > a[0] - a[1] + 15, [a, b]); await s.shot('g-rain-tilt')
  await s.g.tap({ position: { x: 200, y: 120 } }); await s.page.waitForTimeout(120); await s.shot('g-splash'); await s.ctx.close() }
{ const s = await open(APR, h => ({ wet: h > 9 && h <= 13 ? 2 : 0, code: h > 9 && h <= 13 ? 63 : 1 })); await s.down(); await s.page.waitForTimeout(3200); ok('spring, after a shower: flowers', +(await s.g.getAttribute('data-flowers')) > .8); await s.shot('g-spring'); const tall = await s.g.evaluate(c => { const k = c.width / c.clientWidth, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 200) return (c.height - y) / k; return 0 }); ok('they stand well above the puddle', tall > 150, tall); await s.ctx.close() }
{ const s = await open(APR, () => ({})); ok('nothing fell: only the coin jar there, on bare ground', await s.g.getAttribute('data-snow') === '0.00' && await s.g.getAttribute('data-water') === '0.00' && await s.page.getByTestId('coin-jar').count() === 1); await s.ctx.close() }
await browser.close(); app.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
