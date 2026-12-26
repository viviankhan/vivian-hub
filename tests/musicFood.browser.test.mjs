// Genres and food, end to end: a made-up listening record with genres, and a meal logged, detailed and listed.
import { openArea, openMore, openView } from './insightsView.mjs'
import { openOffer, offered } from './_offers.mjs'
import { openBlobMenu, moreHasNoFood } from './_blobMenu.mjs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/', PORT = 4401
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(PORT, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = []
const shot = async (p, name) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) }
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const slow = (i) => i % 5 < 2   // days with shoegaze
const listens = []
for (let i = 1; i <= 26; i++) if (i % 6) for (let n = 0; n < 6; n++) listens.push({ listened_at: Math.floor(new Date(2026, 11, 20 - i, 14, n * 5).getTime() / 1000), track_metadata: { artist_name: 'Band', track_name: `${slow(i) ? 'Slow' : 'Quick'} ${n}`, mbid_mapping: { recording_mbid: id((slow(i) ? 100 : 200) + n) } } })
listens.sort((a, b) => b.listened_at - a.listened_at)
const asked = []

const start = async (width, height, hour) => {
  const ctx = await browser.newContext({ viewport:{width,height}, serviceWorkers:'block', deviceScaleFactor: 2, hasTouch: true })
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/portrait could not/.test(m.text())) errors.push(m.text()) })
  await p.route('https://api.listenbrainz.org/**', r => {
    const u = new URL(r.request().url()), send = (b) => r.fulfill({ contentType:'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }, body: JSON.stringify(b) })
    if (r.request().method() === 'OPTIONS') return send({})
    if (u.pathname.endsWith('/metadata/recording/')) { const b = r.request().postDataJSON(); asked.push(b); return send(Object.fromEntries(b.recording_mbids.map(x => [x, { tag: { recording: [{ tag: +x.slice(-3) < 200 ? 'shoegaze' : 'dance-pop', count: 4, genre_mbid: id(1) }, { tag: 'seen live', count: 40 }] } }]))) }
    if (u.pathname.endsWith('/playing-now')) return send({ payload: { count: 0, playing_now: true, listens: [] } })
    const max = Number(u.searchParams.get('max_ts')) || Infinity, page = listens.filter(l => l.listened_at < max).slice(0, 100)
    return send({ payload: { count: page.length, listens: page } })
  })
  await p.clock.install({ time: new Date(2026, 11, 20, hour, 0) })
  await p.goto(`http://localhost:${PORT}${BASE}`, { waitUntil:'networkidle' })
  await p.evaluate(({ noon }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const checkins = [], date = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    for (let i = 0; i <= 26; i++) checkins.push({ id: 'm' + i, date: date(i), ts: new Date(2026, 11, 20 - i, i ? 17 : 9).toISOString(), mood: i % 5 < 2 ? 2 : 4, emotions: [], photos: [] })
    set('wellness_checkins', checkins); set('wellness_episodes', []); set('time_logs', []); set('commitments', []); set('recurring_tasks_v2', [])
    set('wellness_mind', { since: noon - 30 * 86400000, listenbrainz: { user: 'made-up' }, rules: { morning:false, goodnight:false, askLateNights:false, askCheckins:false, askApps:false, askBody:false, askLate:false, askMissed:false } })
    localStorage.setItem('vivian_last_tab', 'today')
  }, { noon: new Date(2026, 11, 20, 12).getTime() })
  await p.goto(`http://localhost:${PORT}${BASE}`, { waitUntil:'networkidle' }); await p.waitForTimeout(1500)
  return p
}
const entries = (p) => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('vivian_wellness_food_intake') || '{}')).map(v => typeof v === 'string' ? JSON.parse(v) : v))
const insights = async (p) => { await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.waitForTimeout(1500) }

console.log('— “I ate”, and the details later —')
const page = await start(390, 844, 14)
const log = page.getByRole('dialog', { name: 'Log food', exact: true }), eat = log, yes = (p) => p.getByRole('button', { name: 'Save', exact: true })
await openOffer(page, 'eat')
ok('with nothing recorded, Bloom asks once', await eat.isVisible())
await shot(page, 'eat')
await yes(page).click(); await page.waitForTimeout(600)
let list = await entries(page)
ok('Save with no words is “I ate”: one entry with the time and no guesses', list.length === 1 && list[0].foodNameMissing && list[0].slot === 'lunch' && list[0].eatenAt > 0 && list[0].servings === null && list[0].labelKcal === null, JSON.stringify(list))
ok('and isn’t written in the old list as well', !(await page.evaluate(() => (JSON.parse(localStorage.getItem('vivian_wellness_mind') || '{}').meals || []).length)))
ok('it isn’t asked again', !(await eat.isVisible()))
ok('the ⋯ menu has no Log food', await moreHasNoFood(page))
await openBlobMenu(page); await page.waitForTimeout(300); await shot(page, 'menu')
await page.getByRole('button', { name: 'Log food', exact: true }).click()
await log.waitFor()
ok('Log food opens that entry, so it isn’t logged twice', /^Lunch · 2:0\d PM$/.test(await page.getByTestId('food-when').innerText()) && await log.getByText(/^Adding to the lunch you logged at 2:0\d PM\.$/).isVisible() && (await log.getByLabel('Food', { exact: true }).inputValue()) === '')
await shot(page, 'food')
await log.getByLabel('Food', { exact: true }).fill('Lentil soup')
await log.getByText('More', { exact: true }).click(); await log.getByText('Package label', { exact: true }).click()
await log.getByLabel('Label servings eaten').fill('1.5'); await log.getByLabel('Calories per serving', { exact: true }).fill('200')
await log.getByRole('checkbox', { name: /I checked the package/ }).check()
await shot(page, 'food-open')
await log.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(400)
list = await entries(page)
ok('the same entry now has the food', list.length === 1 && list[0].food === 'Lentil soup' && !list[0].foodNameMissing, JSON.stringify(list))
ok('and the sheet is gone', !(await log.count()))

console.log('— genres on You —')
await insights(page)
ok('only song ids were sent', asked.length > 0 && asked.every(a => Object.keys(a).sort().join() === 'inc,recording_mbids' && !JSON.stringify(a).includes('made-up')))
await openView(page, 'music')
const cur = page.getByTestId('you-currents'), said = await cur.innerText().catch(() => '')
ok('genres that kept turning up are drawn, with the days they rest on', /shoegaze\s+on \d+ of 22 days with music recorded/.test(said) && /dance-pop/.test(said) && !/seen live/.test(said), said)
ok('beside the mood logged on them', /On \d+ days with shoegaze and a mood entry, your mood was low on average, compared with good on \d+ days with other music recorded/.test(said), said)
ok('and how many plays have a genre', /known for 132 of 132 plays/.test(said), said)
await cur.scrollIntoViewIfNeeded(); await shot(page, 'currents')
await openArea(page, 'synth'); await openMore(page).catch(() => {})
await page.locator('.lv-say', { hasText: /shoegaze tends/i }).first().click()
const you = await page.getByTestId('study').evaluate(e => { e.querySelectorAll('details').forEach(d => { d.open = true }); return e.innerText })
ok('the pattern is one being checked, not a claim', /Shoegaze tends to show up on your lower-mood days\./i.test(you) && /shoegaze showed up in your music, you rated your mood low/.test(you) && !/can’t compare genres/.test(you), you.slice(0, 600))
ok('nothing runs off the side', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

console.log('— food on Mind & body —')
await openView(page, 'body'); await page.waitForTimeout(800)
const food = await page.getByTestId('hp-food').innerText().catch(() => '')
ok('what you logged is listed with its estimate', /Lentil soup/.test(food) && /about 300 kcal/.test(food), food)
await page.getByTestId('hp-food').scrollIntoViewIfNeeded().catch(() => {}); await shot(page, 'hp-food')

const small = await start(320, 640, 14)
await openOffer(small, 'eat'); await yes(small).click().catch(() => {}); await insights(small)
await openView(small, 'music'); await small.getByTestId('you-currents').scrollIntoViewIfNeeded(); await shot(small, 'currents-320')
ok('it fits the smallest phone', await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
ok('no page errors', errors.length === 0, errors.join(' | '))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
