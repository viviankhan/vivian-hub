// The motions over the app: weather by default, several at once, the last tapped in front.
import { chromium } from 'playwright'
import { serve } from './_oneLine.mjs'
process.env.TZ = 'America/Chicago'
const app = await serve(), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
const SHOTS = process.env.SHOTS || ''
const T = new Date(2026, 11, 9, 0).getTime()
const CODE = { clear: 0, cloudy: 3, rain: 63, snow: 73, fog: 45 }
const forecast = (kind) => { const h = { time: [] }, put = (k, v) => (h[k] ||= []).push(v)
  for (let i = 0; i < 72; i++) { const wet = kind === 'rain' || kind === 'snow'; h.time.push(T / 1000 + i * 3600); put('temperature_2m', 3); put('apparent_temperature', 1); put('precipitation_probability', wet ? 90 : 0); put('precipitation', wet ? 1 : 0); put('snowfall', kind === 'snow' ? 1 : 0); put('weather_code', CODE[kind]); put('cloud_cover', kind === 'clear' ? 0 : 90); put('wind_speed_10m', 9); put('wind_gusts_10m', 18); put('uv_index', 1); put('is_day', 1) }
  return { hourly: h, daily: { sunrise: [T / 1000 + 27960], sunset: [T / 1000 + 59880] } } }
async function open({ kind = 'cloudy', hour = 11, set = {}, still = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2, timezoneId: 'America/Chicago', reducedMotion: still ? 'reduce' : 'no-preference' })
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith('https://api.open-meteo.com/') ? r.fulfill({ json: forecast(kind), headers: { 'access-control-allow-origin': '*' } }) : u.startsWith(new URL(app.url).origin) ? r.continue() : r.abort() })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => ok('page error', false, e.message))
  await page.clock.install({ time: new Date(T + hour * 3600000) }); await page.goto(app.url)
  await page.evaluate(({ set, T }) => { localStorage.clear(); localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'p', name: 'Home', lat: 44, lng: -92.5 }])); const s = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v)); s('wellness_mind', { since: T - 9e8, rules: { morning: false, askMissed: false, askCheckins: false } })
    s('commitments', [['a', 'Lab meeting', '10:30', 60], ['b', 'Write up results', '13:00', 90], ['c', 'Laundry', '16:00', 30]].map(([id, text, time, durationMins]) => ({ id, text, date: '2026-12-09', time, durationMins, cat: '', done: false }))); for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v) }, { set, T })
  await page.goto(app.url, { waitUntil: 'networkidle' }); await page.waitForTimeout(2200)
  return { ctx, page, order: () => page.locator('[data-motion]').evaluateAll(l => l.map(x => x.dataset.motion).join()), shot: (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png` }) }
}
{
  const { ctx, page, order, shot } = await open({ kind: 'snow' })
  ok('by default: the theme’s own, with the weather over it', await order() === 'bubbles,weather', await order()); await shot('w-snow')
  ok('it never blocks a tap', await page.evaluate(() => { let n = 0; for (let y = 60; y < 800; y += 37) for (let x = 10; x < 390; x += 31) if (document.elementFromPoint(x, y)?.closest('[data-motion]')) n++; return n }) === 0)
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click(); await page.getByTestId('settings-list').locator('b', { hasText: /^Look$/ }).click(); await page.waitForTimeout(400)
  await page.getByTestId('motion-petals').scrollIntoViewIfNeeded(); await page.getByTestId('motion-petals').tap(); await page.waitForTimeout(200)
  ok('the next one tapped is in front', await order() === 'bubbles,weather,petals', await order()); await shot('w-picks')
  await page.getByTestId('motion-weather').tap(); await page.getByTestId('motion-weather').tap(); await page.waitForTimeout(200)
  ok('off and on again brings it forward', await order() === 'bubbles,petals,weather', await order())
  await page.getByRole('button', { name: 'Winter', exact: true }).tap(); await page.waitForTimeout(200)
  ok('a new theme brings its own motion, in the same place', await order() === 'snow,petals,weather', await order())
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); ok('and it’s kept', await order() === 'snow,petals,weather', await order())
  await ctx.close()
}
for (const [kind, hour] of [['cloudy', 11], ['rain', 11], ['clear', 11], ['clear', 21], ['fog', 11]]) { const { ctx, page, shot } = await open({ kind, hour, set: { bloom_motions: '["weather"]' } }); const w = page.getByTestId('weather-now'); ok(`${kind} at ${hour}: the real one`, await w.getAttribute('data-kind') === kind && await w.getAttribute('data-phase') === (hour > 17 ? 'night' : 'day')); await shot(`w-${kind}-${hour}`); await ctx.close() }
{ const a = await open({ set: { bloom_effects: 'off' } }); ok('motion already turned off stays off', await a.page.locator('[data-motion]').count() === 0); await a.ctx.close()
  const b = await open({ still: true }); ok('reduced motion: nothing moves', await b.page.locator('[data-motion]').count() === 0); await b.ctx.close() }
await browser.close(); app.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
