// Inside Insights in the real app: a pattern's days, finding a view by name, the
// dates of today, and that looking changes nothing. The front is insightBlobs.
// Made-up records only.
import { openArea, openAsk, openFirst, openView } from './insightsView.mjs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4457, r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = []
const watch = (p) => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/portrait could not/.test(m.text())) errors.push(m.text()) }) }
const shot = async (p, name, full = true) => { if (!process.env.SHOT_DIR) return
  // The bottom bar would sit across the middle of a whole-page picture.
  const bar = (v) => p.evaluate(v => { document.querySelector('.bottom-nav').style.visibility = v }, v)
  if (full) await bar('hidden')
  await p.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: full }); if (full) await bar('')
}
// Made-up records only: 35 days with two gaps, a symptom on some of them.
const seed = (extra = {}) => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const key = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const checkins = [], logs = [], episodes = []
  for (let i = 1; i < 36; i++) {
    const gym = i % 3 === 0
    if (![8, 9, 17].includes(i)) checkins.push({ id: 'm' + i, date: key(i), mood: gym ? 5 : 3, ...(i % 4 ? { energy: gym ? 4 : 2 } : {}), emotions: gym ? [] : ['anxiety'], note: i % 5 === 0 ? 'I want more freedom in how I spend my days.' : '', photos: [], ts: new Date(2026, 11, 20 - i, 20, 0).toISOString() })
    logs.push({ id: 'l' + i, date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, createdAt: new Date(2026, 11, 20 - i, 18, 0).toISOString() })
    if ([2, 3, 11, 19].includes(i)) episodes.push({ id: 'e' + i, effectId: 'fx-migraine', start: new Date(2026, 11, 20 - i, 10).toISOString(), end: new Date(2026, 11, 20 - i, 15).toISOString() })
  }
  set('wellness_checkins', checkins); set('wellness_episodes', episodes); set('time_logs', logs); set('commitments', [])
  for (const [k, v] of Object.entries(extra)) set(k, v)
  if (extra.bloom_use) localStorage.setItem('bloom_use_local', JSON.stringify(extra.bloom_use))
}
const openYou = async (p) => {
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(1200)
  for (let i = 0; i < 6 && await p.locator('.mind-scrim').isVisible(); i++) { await p.locator('.mind-scrim .mind-link').last().click(); await p.waitForTimeout(400) }
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.waitForTimeout(1200)
}
const start = async (width, height, extra, opts = {}) => {
  const p = await (await browser.newContext({ viewport:{width,height}, serviceWorkers:'block', deviceScaleFactor: 2, hasTouch: true, ...opts })).newPage()
  watch(p)
  await p.clock.install({ time: new Date(2026, 11, 20, 15, 0) })
  await p.goto(`http://localhost:4457${BASE}`, { waitUntil:'networkidle' })
  await p.evaluate(seed, extra); await openYou(p)
  return p
}

const day = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const theory = (driver, outcome, extra = {}) => ({ [`t:${driver}>${outcome}:0`]: { id: `t:${driver}>${outcome}:0`, driver, outcome, lag: 0, cut: null, with: 4.9, without: 3.1, nWith: 7, nWithout: 13, gap: 1.8, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: day(21), ...extra } })
const two = { study: { since: day(24), theories: { ...theory('moved', 'mood'), ...theory('moved', 'energy', { foundOn: day(1), with: 4, without: 2, gap: 2 }) } } }
const inView = (p, sel) => p.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top > -5 && r.top < innerHeight * 0.6 })

// Both sets of days, kept apart, with the ones that didn’t fit.
{
  const p = await start(390, 844, two), lead = await openFirst(p)
  await lead.getByText('See the days', { exact: true }).click()
  const parts = await lead.locator('[data-testid^="evidence-"]').evaluateAll(e => e.map(x => [x.dataset.testid, x.querySelector('h4').innerText, x.innerText]))
  ok('later days come first and the first ones are labelled apart', parts[0][1] === 'On later days' && parts[1][1] === 'When I first noticed this', JSON.stringify(parts))
  ok('each has its own dates, days that didn’t fit and coverage', parts.every(x => /Other comparable days \(\d+\)/.test(x[2]) && /When it didn’t fit/i.test(x[2]) && /\d+ of \d+ days?, /.test(x[2])), JSON.stringify(parts))
  const top = await lead.locator('.you-say').innerText(), n = (s) => s.match(/on (\d+) days, compared with .*? on (\d+) other/).slice(1).map(Number)
  const dots = await lead.getByTestId('evidence-check').locator('.lv-side i').count()
  ok('the numbers at the top are the later days only', dots === n(top)[0] + n(top)[1], `${top} / ${dots}`)
  await p.context().close()
}

// Finding something by its plain name.
{
  const p = await start(390, 844)
  const box = await openAsk(p)
  for (const [q, name] of [['screen time', 'Phone'], ['bedtime', 'Sleep and waking'], ['migraine', 'Health, mood and food'], ['songs', 'Music that kept turning up']]) { await box.fill(q); ok(`“${q}” finds ${name}`, (await p.getByTestId('lv-found').innerText()).includes(name)) }
  await box.fill('zebra crossing'); ok('nothing by that name shows nothing, and asking still works', await p.getByTestId('lv-found').locator('button').count() === 0 && await p.getByTestId('study-ask-go').isEnabled())
  await box.fill('bedtime'); await p.getByTestId('lv-found').getByText('Sleep and waking').click(); await p.waitForTimeout(900)
  ok('and goes straight to it', await p.locator('#lv-part-sleep .lv-part-in').isVisible() && await inView(p, '#lv-part-sleep') && await p.getByTestId('study-ask').count() === 0)
  await p.context().close()
}

// One check-in, made today.
{
  const now = await start(390, 844, { wellness_checkins: [{ id: 'a', date: day(0), mood: 4, emotions: [], photos: [], ts: new Date(2026, 11, 20, 9).toISOString() }], wellness_episodes: [], time_logs: [] })
  ok('today counts as soon as something is recorded: one day, one speck', /^Mind\. 1 of 28 days recorded\./.test(await now.getByTestId('lv-go-mind').getAttribute('aria-label')) && await now.locator('.bl-blob.mind .speck').count() === 1)
  const m = await openArea(now, 'mind'); ok('and it says one day, not an average over many', /1 day rated/.test(await m.innerText()), await m.innerText())
  await now.context().close()
}
// Looking doesn’t change what is saved.
{
  const p = await start(390, 844, two), keep = () => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => /wellness_checkins|wellness_episodes|time_logs|commitments|completions/.test(k)).sort().map(k => [k, localStorage.getItem(k)])))
  const before = await keep()
  for (const v of ['recent', 'sleep', 'places', 'records']) await openView(p, v)
  const l = await openArea(p, 'synth'); await l.locator('.lv-row').first().click()
  ok('looking around changes no records', await keep() === before)
  await p.context().close()
}
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
