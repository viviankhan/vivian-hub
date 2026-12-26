// Good morning, goodnight and the weather, in the real app (components/Daybreak.jsx,
// DaybreakSettings.jsx, SeasonalEffects.jsx). The forecast is a made-up one: no
// request leaves this machine, and what would have been sent is checked.
import { chromium } from 'playwright'
import { serve } from './_oneLine.mjs'
process.env.TZ = 'America/Chicago'   // the same clock here as in the page
const app = await serve(), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)) } }
const SHOTS = process.env.SHOTS || '', shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }) }
const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()

// kind: 'snow' (9 to 1 both days) | 'clear' | 'rain' (all day)
function forecast(kind, from = T(8, 0)) {
  const h = { time: [] }, put = (k, v) => (h[k] ||= []).push(v)
  for (let i = 0; i < 24 * 8; i++) {
    const ms = from + i * 3600000, hr = new Date(ms).getHours(), on = kind === 'rain' || (kind === 'snow' && hr >= 10 && hr <= 13)
    h.time.push(ms / 1000); put('temperature_2m', kind === 'snow' ? -3 : 12); put('apparent_temperature', kind === 'snow' ? -8 : 10); put('precipitation_probability', on ? 85 : 0); put('precipitation', on ? 1 : 0)
    put('snowfall', on && kind === 'snow' ? .8 : 0); put('weather_code', on ? (kind === 'snow' ? 73 : 63) : kind === 'clear' ? 0 : 3); put('cloud_cover', kind === 'clear' ? 0 : 90); put('wind_speed_10m', 9); put('wind_gusts_10m', 18); put('uv_index', 1); put('is_day', hr > 7 && hr < 17 ? 1 : 0)
  }
  const days = [8, 9, 10, 11]
  return { hourly: h, daily: { sunrise: days.map(d => T(d, 7, 46) / 1000), sunset: days.map(d => T(d, 16, 38) / 1000) } }
}
async function open({ now = new Date(2026, 11, 9, 8, 10), kind = 'snow', rules = {}, mind = {}, more = [], still = false, place = true, query = '', greet = false, width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2, timezoneId: 'America/Chicago', reducedMotion: still ? 'reduce' : 'no-preference', permissions: ['geolocation'], geolocation: { latitude: 44.0221, longitude: -92.4699 } })
  const asked = []
  await ctx.route('**/*', r => {
    const u = r.request().url()
    if (u.startsWith('https://api.open-meteo.com/')) { asked.push({ u, h: r.request().headers() }); return kind === 'down' ? r.abort() : r.fulfill({ json: forecast(kind), headers: { 'access-control-allow-origin': '*' } }) }
    return u.startsWith(new URL(app.url).origin) ? r.continue() : r.abort()
  })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: now })
  await page.goto(app.url, { waitUntil: 'networkidle' })
  await page.evaluate(({ greet, rules, mind, more, place, at, now }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v)), iso = (ms) => new Date(ms).toISOString()
    localStorage.clear()
    for (const k of ['commitment_meta', 'recurring_exceptions', 'completions', 'recurring_meta']) set(k, {})
    set('recurring_tasks_v2', []); set('wellness_episodes', [])
    const c = (id, text, date, time, mins, done = false) => ({ id, text, date, time, durationMins: mins, cat: '', done })
    set('commitments', [c('a', 'Lab meeting', '2026-12-09', '09:30', 60), c('b', 'MCAT practice', '2026-12-09', '07:00', 60, true), c('d', 'Dentist appointment', '2026-12-09', '12:30', 45), c('e', 'Write up results', '2026-12-09', '16:00', 90), c('f', 'Laundry', '2026-12-09', '17:30', 30), ...more])
    set('wellness_checkins', [{ id: 'k1', date: '2026-12-09', ts: iso(at.am), mood: 4, energy: 3, health: 4, emotions: [] }, { id: 'k2', date: '2026-12-09', ts: iso(at.am + 60000), mood: 4, emotions: [] }])
    set('wellness_mind', { since: at.since, rules: { wakeTime: '07:26', askMissed: false, askCheckins: false, askLate: false, askBody: false, askApps: false, askLateNights: false, care: false, ...rules }, ...(greet ? {} : { mornings: { [new Date(now).toLocaleDateString('en-CA')]: { at: now - 60000, done: true } } }), ...mind })
    const visits = [[at.eve - 5400000, at.eve], [at.am, now - 60000]], presence = { seen: now - 60000, handled: 'gap-1', handledAt: now - 60000, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
    if (place) localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'p', name: 'Home', lat: 44.02216, lng: -92.46991 }]))
  }, { greet, rules, mind, more, place, now: now.getTime(), at: { am: T(9, 7, 20), eve: T(8, 23), since: T(1, 0) } })
  await page.goto(app.url + query, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
  return { ctx, page, asked, mind: () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind'))) }
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const step = async (p, id) => { for (let i = 0; i < 7; i++) { if (await p.evaluate(id => { if (document.querySelector('.db').dataset.page === id) return true; document.querySelector('[data-testid=flow-next]')?.click(); return false }, id)) break; await p.waitForTimeout(120) } await p.waitForTimeout(1500) }
// What a person can read on the page now: the words, without what's only for screen readers.
const read = (p) => p.locator('.fl-page.in').evaluate(el => { const c = el.cloneNode(true); c.querySelectorAll('.vh, .wx-credit, svg').forEach(x => x.remove()); document.body.append(c); const t = c.innerText.replace(/\s+/g, ' ').trim(); c.remove(); return t })
const few = async (p, name, most) => { const t = await read(p); ok(`${name}: ${most} words at most`, t.split(' ').filter(Boolean).length <= most, t) }
const inner = (p, id) => p.getByTestId(id).evaluate(el => el.scrollWidth - el.clientWidth)

const only = process.argv[2], part = (n) => !only || only === n
if (part('morning')) {
console.log('\n— good morning —')
{
  const { ctx, page, asked, mind } = await open({ greet: true, mind: { you: { nick: 'Sunny', pronouns: 'she/her' } } })
  ok('the old morning line is gone', !/grateful to pursue/.test(await page.locator('body').innerText()))
  await shot(page, 'm0-today')
  ok('asked once, for a rounded place, with nothing about you', asked.length === 1 && /latitude=44&longitude=-92\.5&/.test(asked[0].u) && !asked[0].h.referer && !asked[0].h.cookie, asked)
  if (await page.getByTestId('flow-back').count()) { await page.getByTestId('flow-back').tap(); await page.waitForTimeout(1200) }   // it may have gone on while this loaded
  await shot(page, 'm1-dawn')
  const sheet = page.getByTestId('morning'), here = () => sheet.getAttribute('data-page')
  ok('it opens by itself, and there is no card for it', await sheet.isVisible() && await page.getByTestId('morning-offer').count() === 0)
  ok('a page of its own for “Good morning”, by name, with nothing else', await here() === 'hello' && await read(page) === 'Good morning, Sunny', await read(page))
  ok('the sky is really painted', await page.locator('.ls canvas').evaluate(c => new Promise(done => requestAnimationFrame(() => { const k = document.createElement('canvas'); k.width = 8; k.height = 8; const x = k.getContext('2d'); const see = (n) => { x.drawImage(c, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; const on = d.some((v, i) => i % 4 < 3 && v > 20); on || !n ? done(on) : requestAnimationFrame(() => see(n - 1)) }; see(40) }))))
  await page.waitForTimeout(3200); await shot(page, 'm2-risen')
  if (await here() === 'quote') { await page.getByTestId('flow-back').tap(); await page.waitForTimeout(1000) }
  await page.waitForFunction(() => document.querySelector('.db')?.dataset.page === 'quote', null, { timeout: 7000 })
  const both = await page.locator('.fl-page').evaluateAll(l => l.map(x => [x.dataset.step, getComputedStyle(x).animationName]))
  ok('it fades into the quote by itself, one over the other', both.length === 2 && both.some(x => x.join() === 'hello,fl-gone') && both.some(x => x.join() === 'quote,fl-fade'), both)
  await page.waitForTimeout(1600); await shot(page, 'm2b-quote')
  ok('a quote with who said it', /(Lorde|hooks|Oliver|Morrison|Woolf)/.test(await page.getByTestId('morning-quote').innerText()))
  await page.waitForTimeout(3000); ok('which stays until you go on', await here() === 'quote')
  await page.getByTestId('flow-next').tap(); await page.waitForTimeout(1700)
  const wear = await page.getByTestId('outfit-art').locator('span').evaluateAll(l => l.map(x => { const r = [...x.querySelectorAll('svg > path, svg > g path, svg > g circle')].map(p => p.getBoundingClientRect()), b = { left: Math.min(...r.map(q => q.left)), right: Math.max(...r.map(q => q.right)), top: Math.min(...r.map(q => q.top)), bottom: Math.max(...r.map(q => q.bottom)) }; return { id: x.dataset.id, drawn: x.querySelectorAll('svg path').length, l: b.left, r: b.right, t: b.top, b: b.bottom } }))
  const over = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b
  ok('clothes for snow, each drawn', ['coat', 'boots', 'hat', 'gloves'].every(id => wear.some(w => w.id === id && w.drawn > 3)), wear.map(w => w.id))
  ok('layered: each one overlaps another', wear.every(a => wear.some(b => b !== a && over(a, b)))); ok('all of them on the screen', wear.every(w => w.l >= 0 && w.r <= 390 && w.t >= 0), wear)
  ok('one line for it, and her name isn’t said again', await page.getByTestId('wx-line').innerText() === 'Dress warm. Layer up.', await page.getByTestId('wx-line').innerText()); await few(page, 'weather', 7)
  ok('with today’s snow falling behind them', await page.getByTestId('sky').getAttribute('data-snow') === '1')
  ok('credit where it’s due', await sheet.getByRole('link', { name: 'Weather data by Open-Meteo.com' }).count() === 1)
  ok('nothing runs off the side', await inner(page, 'morning') <= 0 && await page.locator('.fl-page.in').evaluate(el => el.scrollWidth - el.clientWidth) <= 0)
  await shot(page, 'm3-weather')
  await page.getByTestId('wx-art').tap(); await page.waitForTimeout(500)
  const more = await page.getByTestId('wx-more').innerText(); ok('a tap says the rest', /Snow from about 9 AM to 1 PM/.test(more) && /Winter coat|Coat/.test(more), more); await shot(page, 'm3b-more'); await page.getByTestId('wx-art').tap()
  const swipe = (dx) => page.locator('.fl-page.in').evaluate((el, dx) => { const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 420 }), go = (n, x, on) => el.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: on ? [t(x)] : [], changedTouches: [t(x)] })); go('touchstart', 195, true); go('touchmove', 195 + dx, true); go('touchend', 195 + dx, false) }, dx)
  await swipe(-120); await page.waitForTimeout(1500)
  ok('a swipe left goes on', await here() === 'ahead', await here())
  await swipe(120); await page.waitForTimeout(900)
  ok('a swipe right goes back, and the side menu stays put', await here() === 'weather' && !(await page.locator('.nav.open, .sidebar.open').count()), await here())
  await page.getByTestId('flow-next').tap(); await page.waitForTimeout(1500)
  const beads = () => page.locator('.bead').evaluateAll(l => l.map(b => b.getAttribute('aria-label')))
  ok('the day as beads, in order, without what’s done', (await beads()).join('|') === 'Lab meeting, 9:30 AM|Dentist appointment, 12:30 PM|Write up results, 4 PM|Laundry, 5:30 PM', await beads())
  ok('one line, for the biggest thing', (await page.getByTestId('ahead-line').innerText()).replace('\u00a0', ' ') === 'Dentist appointment, 12:30 PM', await page.getByTestId('ahead-line').innerText()); await few(page, 'ahead', 6)
  await page.waitForTimeout(900); await shot(page, 'm4-ahead')
  const gaps = await page.locator('.bead').evaluateAll(l => l.map(b => b.getBoundingClientRect())).then(r => r.slice(1).map((b, i) => Math.hypot(b.x - r[i].x, b.y - r[i].y)))
  ok('no bead sits on another', gaps.every(g => g > 44), gaps)
  await page.locator('.bead').first().tap(); await page.waitForTimeout(200); ok('tap one to read it', (await page.getByTestId('ahead-line').innerText()).replace('\u00a0', ' ') === 'Lab meeting, 9:30 AM')
  await page.getByTestId('morning-done').tap(); await page.waitForTimeout(300)
  ok('Start the day closes it', !(await sheet.isVisible()) && !!(await mind()).mornings['2026-12-09'])
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(600)
  ok('and it doesn’t open again', await sheet.count() === 0)
  ok('the temperature is by the date', (await page.getByTestId('wx-chip').innerText()).trim() === '27°', await page.getByTestId('wx-chip').innerText().catch(() => 'none'))
  await page.getByTestId('wx-chip').tap(); await page.waitForTimeout(2600)
  ok('the temperature opens the weather', await page.getByTestId('weather-sheet').isVisible() && await page.getByTestId('outfit-art').isVisible())
  await shot(page, 'm5-weather-sheet')
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  ok('Escape closes it', await page.getByTestId('weather-sheet').count() === 0)
  ok('no sideways scroll', await wide(page) <= 0)
  await ctx.close()
}
{
  const { ctx, page, mind } = await open({ greet: true }), sheet = page.getByTestId('morning')
  const cdp = await ctx.newCDPSession(page)
  const pull = async (dy) => { const at = (y) => [{ x: 195, y }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(300) }); for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(300 + dy * k / 10) }); await page.waitForTimeout(40) } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(500) }
  await pull(40); ok('a small slip leaves it open', await sheet.isVisible())
  await step(page, 'weather'); await pull(150)
  ok('an unhurried swipe down closes it, from any page', await sheet.count() === 0 && !!(await mind()).mornings['2026-12-09'])
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900); ok('and it stays closed for the day', await sheet.count() === 0)
  await ctx.close()
  const x = await open({ greet: true }), b = await x.page.getByRole('button', { name: 'Close good morning' }).boundingBox()
  ok('an × in the top right', b.x > 320 && b.y < 40, b); await x.page.getByRole('button', { name: 'Close good morning' }).tap(); await x.page.waitForTimeout(400)
  ok('which closes it too', await x.page.getByTestId('morning').count() === 0); await x.ctx.close()
  const late = await open({ greet: true, now: new Date(2026, 11, 9, 15, 0) }); ok('it doesn’t open in the afternoon', await late.page.getByTestId('morning').count() === 0); await late.ctx.close()
}
{
  const { ctx, page } = await open({ query: '?morning=1', still: true, mind: { outfits: { '2026-12-09': { items: ['coat', 'dress'], note: 'the green one', at: 1 } } } })
  ok('its notification opens it', await page.getByTestId('morning').isVisible() && !page.url().includes('morning='))
  await step(page, 'weather')
  const put = await page.getByTestId('outfit-art').locator('span').evaluateAll(l => l.map(x => x.dataset.id))
  ok('last night’s pick is there, in her words', await page.getByTestId('wx-line').innerText() === 'the green one' && put.includes('coat') && put.includes('dress'), put)
  ok('and what the snow asks for that isn’t in it', put.includes('boots') && !put.includes('sweater'), put)
  const pic = () => page.locator('.ls canvas').screenshot().then(b => b.toString('base64')); const a = await pic(); await page.waitForTimeout(700)
  ok('with reduced motion the sky is still', a === await pic())
  await shot(page, 'm6-picked'); await ctx.close()
}
{
  const { ctx, page, asked } = await open({ place: false, query: '?morning=1' })
  await step(page, 'weather')
  ok('no place known: one button, and nothing is asked of anyone', asked.length === 0 && /Weather for where I am/.test(await page.getByTestId('wx-none').innerText()))
  await page.getByTestId('wx-here').tap(); await page.waitForTimeout(900)
  ok('one tap and the weather is there', asked.length === 1 && await page.getByTestId('wx').isVisible(), asked.map(a => a.u))
  await ctx.close()
  const d = await open({ kind: 'down', query: '?morning=1' })
  await step(d.page, 'weather'); const none = await d.page.getByTestId('wx-none').innerText(); await step(d.page, 'ahead')
  ok('no connection: it says so, and the rest is still there', /No forecast right now/.test(none) && await d.page.getByTestId('ahead').isVisible())
  await d.ctx.close()
}

}
if (part('sky')) {
console.log('\n— the sky is the one outside —')
{
  const { ctx, page } = await open({ kind: 'rain', now: new Date(2026, 11, 9, 11, 20) })
  ok('the weather stays off your pages', await page.locator('.ls, .hz-fall, .amb').count() === 0 && await page.getByTestId('wx-chip').isVisible()); await ctx.close()
}
for (const [now, phase, sun, moon] of [[new Date(2026, 11, 9, 5, 40), 'night', 0, ''], [new Date(2026, 11, 9, 7, 5), 'twilight', 0, ''], [new Date(2026, 11, 9, 10, 0), 'day', 1, ''], [new Date(2026, 11, 26, 6, 0), 'night', 0, '1']]) {
  const { ctx, page } = await open({ kind: 'clear', now, query: '?morning=1' }), sky = page.getByTestId('sky')
  const got = [({ night: 'night', dawn: 'twilight' })[await sky.getAttribute('data-look')] || 'day', +(await sky.getAttribute('data-sun')), await sky.getAttribute('data-moon')]
  ok('the moon isn’t on the words', !moon || await page.evaluate(() => { const a = document.querySelector('[data-testid=night-moon] circle:nth-of-type(2)').getBoundingClientRect(), b = document.querySelector('.db-hello h1').getBoundingClientRect(); return a.bottom < b.top || a.top > b.bottom }))
  ok(`good morning at ${now.getHours()}:${now.getMinutes()} on the ${now.getDate()}th: ${phase}, ${sun ? 'the sun' : 'no sun'}, ${moon ? 'the moon' : 'no moon'}`, got.join() === [phase, sun, moon].join(), got)
  await page.waitForTimeout(2600); await shot(page, `k-${now.getDate()}-${now.getHours()}`); await ctx.close()
}
}
if (part('night')) {
console.log('\n— goodnight —')
  const LATE = new Date(2026, 11, 9, 22, 56)
{
  const { ctx, page, mind } = await open({ now: LATE, rules: { parts: { night: { outfit: true } } }, mind: { mornings: { '2026-12-09': { at: 1, done: true } } } })
  await page.getByTestId('rail-bang').click(); await page.waitForTimeout(300)
  if (await page.getByTestId('nudge-skip').count()) await page.getByTestId('nudge-skip').click()
  await page.waitForTimeout(600)
  const pics = await page.getByTestId('goodnight-pictures').getAttribute('aria-label')
  ok('the day in pictures: mood, energy, what was finished', /Good/.test(pics) && /MCAT practice/.test(pics) && await page.getByTestId('goodnight-pictures').locator('.pic').count() >= 3, pics)
  await page.waitForTimeout(1200); await shot(page, 'n1-day')
  await few(page, 'the day', 14); await step(page, 'tomorrow'); await page.waitForTimeout(900); await shot(page, 'n1b-tomorrow')
  ok('tomorrow: its clothes, its sky and the first thing', await page.getByTestId('wx-line').innerText() === 'Layer up tomorrow.' && await page.getByTestId('outfit-art').isVisible() && await page.getByTestId('sky').getAttribute('data-snow') === '1', await read(page)); await few(page, 'tomorrow', 12)
  await step(page, 'outfit')
  await page.getByTestId('outfit').locator('[data-id=coat]').tap(); await page.getByTestId('outfit').locator('[data-id=boots]').tap()
  await page.getByTestId('outfit-more').tap(); await page.getByTestId('outfit').locator('[data-id=dress]').tap()
  await page.getByTestId('outfit-note').fill('green sweater dress'); await page.getByTestId('outfit-note').blur(); await page.waitForTimeout(300)
  const kept = (await mind()).outfits['2026-12-10']
  ok('an outfit in pictures and words is kept for tomorrow', kept.items.join() === 'coat,boots,dress' && kept.note === 'green sweater dress' && kept.shown.includes('gloves'), kept)
  await shot(page, 'n2-outfit'); ok('nothing runs off the side', await page.locator('.fl-page.in').evaluate(el => el.scrollWidth - el.clientWidth) <= 0)
  await step(page, 'quote'); await shot(page, 'n3-end')
  await page.getByTestId('goodnight-go').click(); await page.waitForTimeout(3400); await shot(page, 'n4-word')
  ok('stars, no sun, and no moon: it is new, and down', await page.getByTestId('sky').getAttribute('data-sun') === '' && await page.getByTestId('sky').getAttribute('data-moon') === '' && await page.getByTestId('goodnight-word').evaluate(el => getComputedStyle(el).opacity) === '1' && await page.getByTestId('goodnight-over').count() === 0)
  await page.locator('.fl-page.in[data-step=coin]').waitFor({ timeout: 6000 }); await page.waitForTimeout(1500); await shot(page, 'n5-coin')
  ok('then the coin, with Done', await page.getByTestId('goodnight-coin').isVisible() && await page.getByTestId('goodnight-close').isVisible())
  await ctx.close()
}
{
  const { ctx, page } = await open({ now: new Date(2026, 11, 23, 22, 56), kind: 'clear', mind: { you: { nick: 'Sunny' } } })
  await page.getByTestId('rail-bang').click(); await page.waitForTimeout(300); await page.getByTestId('nudge-skip').click(); await step(page, 'quote')
  await page.getByTestId('goodnight-go').click(); await page.waitForTimeout(3600); await shot(page, 'n6-moon')
  ok('“Sleep tight”, by name', /Sleep tight,\s*Sunny/.test(await page.getByTestId('goodnight-word').innerText()))
  ok('a night with the moon up: the moon, and what it is', await page.getByTestId('night-moon').isVisible() && /Full moon · supermoon/.test(await page.getByTestId('goodnight-over').innerText()), await page.getByTestId('goodnight-over').innerText().catch(() => 'none')); await ctx.close()
}
{
  const { ctx, page, mind } = await open({ now: LATE, rules: { parts: { night: { coin: false, sunset: false, checkin: false, quote: false } } } })
  await page.getByTestId('rail-bang').click(); await page.waitForTimeout(300)
  ok('without the check-in it goes straight to the day', await page.getByTestId('goodnight').isVisible() && await page.getByTestId('goodnight-quote').count() === 0)
  await step(page, 'tomorrow'); await page.getByTestId('goodnight-go').click(); await page.waitForTimeout(300)
  ok('without the coin there’s none, and the night is still said', await page.getByTestId('goodnight-coin').count() === 0 && await page.getByTestId('sky').count() === 0 && !(await mind()).badges?.['2026-12-09'] && 'goodnight:2026-12-09' in (await mind()).answered)
  await page.getByTestId('goodnight-close').click(); await page.waitForTimeout(300)
  ok('and it isn’t asked again', !(await page.getByTestId('rail-bang').isVisible())); await ctx.close()
}

}
if (part('menu')) {
console.log('\n— asking about tomorrow’s clothes —')
const PARTY = [{ id: 'z', text: 'Holiday party', date: '2026-12-10', time: '08:00', durationMins: 120, cat: '', done: false }]
const EVE = new Date(2026, 11, 9, 20, 40)
{
  const { ctx, page, mind } = await open({ now: EVE, more: PARTY })
  const all = async () => { const m = page.getByTestId('offer-more'); if (await m.count() && await m.getAttribute('aria-expanded') === 'false') await m.tap() }
  await all(); const ask = page.getByTestId('outfit-offer')
  ok('an early start and a party: asked, with why', /Holiday party is tomorrow, and it starts at 8 AM\./.test(await ask.innerText()), await ask.innerText().catch(() => 'not asked'))
  await shot(page, 'o1-ask'); await ask.getByTestId('offer-open').tap(); await page.waitForTimeout(300)
  ok('Add it and it’s in goodnight, not asked again', (await mind()).rules.parts.night.outfit === true && await ask.count() === 0); await ctx.close()
  const b = await open({ now: EVE }); ok('an ordinary tomorrow: not asked', await b.page.getByTestId('outfit-offer').count() === 0); await b.ctx.close()
  const no = await open({ now: EVE, more: PARTY, mind: { answered: { 'outfit-add:off': T(1, 0) } } }); ok('said no once: not asked', await no.page.getByTestId('outfit-offer').count() === 0); await no.ctx.close()
}

console.log('\n— the menu —')
for (const width of [320, 390]) {
  const { ctx, page, mind } = await open({ width, greet: true })
  await step(page, 'ahead'); await page.getByTestId('morning-edit').tap(); await page.waitForTimeout(400)
  const menu = page.getByTestId('daybreak-settings')
  ok(`${width}: Change what’s here opens the menu`, await menu.isVisible() && await page.getByTestId('morning').count() === 0)
  await shot(page, `s1-menu-${width}`)
  await page.getByTestId('db-morning-quote').tap(); await page.getByTestId('db-night-outfit').tap(); await page.waitForTimeout(200)
  let r = (await mind()).rules
  ok(`${width}: take the quote out, put the outfit in`, r.parts.morning.quote === false && r.parts.night.outfit === true, r.parts)
  ok(`${width}: every button is big enough to tap`, (await menu.locator('button').evaluateAll(l => l.filter(b => b.getBoundingClientRect().height < 34).map(b => b.textContent))).length === 0)
  ok(`${width}: nothing runs off the side`, await menu.evaluate(el => el.scrollWidth - el.clientWidth) <= 0 && await wide(page) <= 0)
  await page.getByTestId('db-show-morning').tap(); await page.waitForTimeout(300)
  ok(`${width}: Show it now, without the quote`, await page.getByTestId('morning').isVisible() && await page.getByTestId('morning-quote').count() === 0)
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  await page.getByTestId('wx-chip').tap(); await page.keyboard.press('Escape')
  await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('vivian_wellness_mind')); m.rules.weather = false; m.rules.morning = false; delete m.mornings; localStorage.setItem('vivian_wellness_mind', JSON.stringify(m)) })
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(700)
  ok(`${width}: both off: no line, no temperature`, await page.getByTestId('morning').count() === 0 && await page.getByTestId('wx-chip').count() === 0); r = null
  await ctx.close()
}
}
if (part('name')) {
console.log('\n— your name —')
for (const width of [320, 390]) {
  const { ctx, page, mind } = await open({ width })
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click(); await page.waitForTimeout(300); await page.getByText('Your name', { exact: true }).click(); await page.waitForTimeout(300)
  ok(`${width}: empty until filled in`, await page.getByTestId('call-nick').inputValue() === '' && await page.getByTestId('call-say').innerText() === 'Good morning')
  await page.getByTestId('call-nick').fill('Sunny'); await page.getByTestId('call-she').tap(); await page.waitForTimeout(300)
  let you = (await mind()).you; ok(`${width}: kept, and shown as it will be said`, you.nick === 'Sunny' && you.pronouns === 'she/her' && await page.getByTestId('call-say').innerText() === 'Good morning, Sunny', you)
  await shot(page, `y1-name-${width}`)
  await page.getByTestId('call-own').fill('ze/zir'); await page.waitForTimeout(200); you = (await mind()).you
  ok(`${width}: or pronouns of her own`, you.pronouns === 'ze/zir' && you.nick === 'Sunny' && await page.getByTestId('call-she').getAttribute('aria-pressed') === 'false', you)
  await page.getByTestId('call-nick').fill(''); await page.waitForTimeout(200); ok(`${width}: and taken out again`, (await mind()).you.nick === '')
  ok(`${width}: nothing runs off the side`, await wide(page) <= 0); await ctx.close()
}
}
if (part('sizes')) {
console.log('\n— every size —')
for (const [width, height, kind] of [[320, 568, 'rain'], [430, 932, 'clear'], [820, 1180, 'snow']]) {
  const { ctx, page } = await open({ width, height, kind, query: '?morning=1', mind: { you: { nick: 'Sunshine Bear' } } })
  for (const id of ['hello', 'quote', 'weather', 'ahead']) {
    if (id !== 'hello') await step(page, id)
    await page.waitForTimeout(id === 'hello' ? 2600 : 900); await shot(page, `z-${width}-${id}`)
    ok(`${width} ${id}: fits, side to side and top to bottom`, await page.locator('.fl-page.in').evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1), await page.locator('.fl-page.in').evaluate(el => [el.scrollWidth, el.clientWidth, el.scrollHeight, el.clientHeight]))
  }
  await ctx.close()
}
}
await browser.close(); app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
