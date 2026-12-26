// The coin jar at the bottom of Today (components/Ground.jsx, jarScene.js, lib/coinJar.js): what's
// ticked drops in once, it buys the medal, a coin says its name, and the weather gets into it.
import { chromium } from 'playwright'
import { serve } from './_oneLine.mjs'
process.env.TZ = 'America/Chicago'
const app = await serve(), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), SHOTS = process.env.SHOTS || ''
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
// what: hours before now → { temp, wet, snow, code }
async function open(now, what, still = false, tasks = []) {
  const h = { time: [] }, put = (k, v) => (h[k] ||= []).push(v), t0 = now - 60 * 3600000
  for (let i = 0; i < 100; i++) { const q = { temp: 12, wet: 0, snow: 0, code: 2, ...what(60 - i) }; h.time.push((t0 + i * 3600000) / 1000); put('temperature_2m', q.temp); put('apparent_temperature', q.temp); put('precipitation_probability', q.wet ? 95 : 0); put('precipitation', q.wet); put('snowfall', q.snow); put('weather_code', q.code); put('cloud_cover', 60); put('wind_speed_10m', 8); put('wind_gusts_10m', 12); put('uv_index', 1); put('is_day', 1) }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2, timezoneId: 'America/Chicago', reducedMotion: still ? 'reduce' : 'no-preference' })
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith('https://api.open-meteo.com/') ? r.fulfill({ json: { hourly: h, daily: { sunrise: [now / 1000 - 20000], sunset: [now / 1000 + 20000] } }, headers: { 'access-control-allow-origin': '*' } }) : u.startsWith(new URL(app.url).origin) ? r.continue() : r.abort() })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => ok('page error', false, e.message)); await page.clock.install({ time: new Date(now) }); await page.goto(app.url)
  await page.evaluate(tasks => { localStorage.clear(); localStorage.setItem('vivian_commitments', JSON.stringify(tasks)); localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'p', name: 'Home', lat: 44, lng: -92.5 }])) }, tasks)
  await page.goto(app.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
  const g = page.getByTestId('ground'), seen = () => g.evaluate(e => { const r = e.getBoundingClientRect(); return innerHeight - 84 - r.top - (r.height - 84) + 96 })
  return { ctx, page, g, seen, down: async () => { for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(60) } await page.waitForTimeout(400) }, shot: (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }),
    // How high the pile is at the left and the right, in px, from the picture itself.
    sides: () => g.evaluate(c => { const x = c.getContext('2d'), k = c.width / c.clientWidth, at = (px) => { const d = x.getImageData(px * k, 0, 1, c.height).data; for (let y = 0; y < c.height; y++) if (d[y * 4 + 3] > 150 && d[Math.min(c.height - 1, y + 30) * 4 + 3] > 150) return (c.height - y) / k; return 0 }, avg = (a) => [0, 9, 18, 27, 36].reduce((s, o) => s + at(a + o), 0) / 5; return [avg(20), avg(c.clientWidth - 60)] }),
    tilt: (gamma) => page.evaluate(g => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma: g, beta: 40 })), gamma) }
}

const JAN = new Date(2027, 0, 12, 19).getTime(), APR = new Date(2027, 3, 14, 19).getTime()
const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const task = (now, id, text, time, mins = 30, done = true) => ({ id, text, date: day(now), time, durationMins: mins, done, createdAt: new Date(now - 9e7).toISOString() })
const lots = (now) => [task(now, 'a', 'Dishes', '08:00'), task(now, 'b', 'Lab', '09:00', 180), task(now, 'c', 'Groceries', '13:00', 60), task(now, 'd', 'Laundry', '14:30'), task(now, 'e', 'Water plants', '15:15'), task(now, 'f', 'Call the bank', '15:45'), task(now, 'g', 'Read', '16:30', 60), task(now, 'h', 'Tidy desk', '17:45'), task(now, 'z', 'Stretch', '18:30', 20, false)]
const PART = process.argv[2] || ''
const jar = (s) => s.page.getByTestId('coin-jar'), at = async (s, k) => jar(s).getAttribute(k)
if (!PART || PART === '1') { const s = await open(APR, () => ({ code: 1 }), false, lots(APR)); await s.down()
  ok('a coin for each finished task, none for the open one', await at(s, 'data-coins') === '8', await at(s, 'data-coins'))
  await s.page.waitForTimeout(700); await s.shot('jar-drop'); await s.page.waitForTimeout(3600); await s.shot('jar')
  const seen = () => s.page.evaluate(() => JSON.parse(localStorage.getItem('bloom_jar_seen') || '{}').ids?.length)
  ok('each one dropped in', await seen() === 8, await seen())
  // Settled, it stops drawing: a phone left on Today isn't kept busy.
  await s.page.waitForTimeout(2500); const draws = await s.g.evaluate(async c => { const x = c.getContext('2d'), was = x.clearRect; let n = 0, least = 99; x.clearRect = function (...a) { n++; return was.apply(this, a) }; for (let i = 0; i < 4; i++) { n = 0; await new Promise(r => setTimeout(r, 700)); least = Math.min(least, n) } delete x.clearRect; return least })
  ok('settled, it rests', draws === 0, draws)
  const was = +(await at(s, 'data-total')); ok('it buys a medal', !!(await at(s, 'data-stuff')), was)
  const medal = async () => { const m = await s.g.boundingBox(); await s.page.touchscreen.tap(m.x + m.width / 2, m.y + m.height - 84 - 100); await s.page.waitForTimeout(150) }
  await medal(); ok('tap the glass: what the medal is, and what’s next', / in \d+$/.test(await s.page.getByTestId('jar-word').innerText()), await s.page.getByTestId('jar-word').innerText()); await s.shot('jar-medal')
  await medal(); ok('and again closes it', await s.page.getByTestId('jar-word').count() === 0)
  const box = await s.g.boundingBox(); let named = ''
  for (const dy of [8, 14, 22, 30]) for (const dx of [0, -12, 14, 26]) { if (named) break; await s.page.touchscreen.tap(box.x + box.width / 2 + dx, box.y + box.height - 84 - dy); await s.page.waitForTimeout(120); if (await s.page.getByTestId('jar-word').getByRole('button').count()) named = await s.page.getByTestId('jar-word').innerText() }
  ok('tap a coin: its name', lots(APR).some(t => named.includes(t.text)), named); await s.shot('jar-coin')
  const b = s.page.getByTestId('jar-word').getByRole('button', { name: 'A lot' }); const on = await b.getAttribute('aria-pressed'); await b.tap(); await s.page.waitForTimeout(300)
  ok('and she can say it counts a lot', on === 'false' && +(await at(s, 'data-total')) > was && await b.getAttribute('aria-pressed') === 'true', [was, await at(s, 'data-total')]); await s.ctx.close() }
if (!PART || PART === '2') { const s = await open(APR, h => ({ wet: h <= 5 ? 2.4 : 0, code: h <= 5 ? 95 : 2 }), false, lots(APR)); await s.down(); await s.page.waitForTimeout(4200); await s.shot('jar-rain')
  for (let i = 0; i < 10; i++) { await s.tilt(-26); await s.page.waitForTimeout(110) } await s.shot('jar-rain-tilt'); ok('in a storm it floats, coins and all', await at(s, 'data-coins') === '8'); await s.ctx.close() }
if (!PART || PART === '3') { const s = await open(JAN, h => ({ temp: -5, snow: h <= 12 ? .6 : 0, wet: h <= 12 ? .86 : 0, code: h <= 12 ? 73 : 3 }), false, lots(JAN)); await s.down(); await s.page.waitForTimeout(4000); await s.shot('jar-snow'); ok('and it stands in the snow', await at(s, 'data-coins') === '8'); await s.ctx.close()
  const q = await open(APR, h => ({ wet: h > 9 && h <= 13 ? 2 : 0, code: h > 9 && h <= 13 ? 63 : 1 }), true, lots(APR)); await q.down(); await q.shot('jar-spring'); ok('with reduced motion they are just there', await at(q, 'data-coins') === '8'); await q.ctx.close()
  const e = await open(APR, () => ({}), false, []); await e.down(); await e.shot('jar-empty'); ok('nothing done: an empty jar, nothing bought', await at(e, 'data-coins') === '0' && await at(e, 'data-stuff') === ''); await e.ctx.close() }
await browser.close(); app.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
