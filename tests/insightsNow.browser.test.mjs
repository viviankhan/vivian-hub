// Insights in the real app, for records that once made it say something untrue or
// draw something out of reach. Made-up records only.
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
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = [], WIDTHS = [[320, 640], [390, 844], [430, 932]]
const HOME = `http://127.0.0.1:${server.address().port}${BASE}`
const shot = async (p, name, sel) => { if (!process.env.SHOT_DIR) return
  await p.evaluate(() => { document.querySelector('.bottom-nav').style.visibility = 'hidden' })
  const o = { path: `${process.env.SHOT_DIR}/${name}.png` }
  if (sel) await p.locator(sel).first().screenshot(o); else await p.screenshot({ ...o, fullPage: true })
  await p.evaluate(() => { document.querySelector('.bottom-nav').style.visibility = '' }) }
const key = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const iso = (i, h) => new Date(2026, 11, 20 - i, h).toISOString()
const range = (a, b) => Array.from({ length: a - b + 1 }, (_, k) => a - k)
// One mood and one thing logged a day, `mood(i)` and `gym(i)` for the day i days ago.
const days = (list, mood, gym, more = () => ({})) => ({
  wellness_checkins: list.map(i => ({ id: 'm' + i, date: key(i), mood: mood(i), emotions: [], photos: [], note: '', ts: iso(i, 20), ...more(i) })),
  time_logs: list.map(i => ({ id: 'l' + i, date: key(i), title: gym(i) ? 'Climbing' : 'Laundry', mins: 60, createdAt: iso(i, 18) })), wellness_episodes: [], commitments: [] })
const start = async ([width, height], data, opts = {}) => {
  const p = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce', ...opts })).newPage()
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/portrait could not/.test(m.text())) errors.push(m.text()) })
  await p.route(u => u.hostname !== '127.0.0.1', r => r.abort())
  await p.clock.install({ time: new Date(2026, 11, 20, 15) })
  await p.goto(HOME, { waitUntil: 'networkidle' })
  await p.evaluate(d => { for (const [k, v] of Object.entries(d)) localStorage.setItem('vivian_' + k, JSON.stringify(v)) }, data)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1000)
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.getByTestId('lv-go-you').waitFor(); await p.waitForTimeout(900)
  return p
}
const theories = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vivian_study') || '{}').theories || {})
const inside = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

// ── Checked 49 days ago, and the other way round for the last 35 days ──
const gym = (i) => i % 3 === 0, ID = 't:moved>mood:0'
const split = (a, b) => { const l = range(a, b); return { from: key(a), to: key(b), eligible: l.length, total: l.length, withDates: l.filter(gym).map(key), withoutDates: l.filter(i => !gym(i)).map(key), against: [], againstWithout: [] } }
const held = { [ID]: { id: ID, driver: 'moved', outcome: 'mood', lag: 0, cut: null, with: 5, without: 3, nWith: 10, nWithout: 20, gap: 2, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: key(71), days: { ...split(100, 71), also: [], sources: ['logged by you'] },
  verdict: 'held', checkedOn: key(49), check: { with: 5, without: 3, nWith: 7, nWithout: 14, gap: 2, days: split(70, 50) } } }
const was = (i) => (gym(i) ? 5 : 3), turned = (i) => (i > 35 ? was(i) : gym(i) ? 1 : 5), study = (feedback = {}) => ({ study: { since: key(110), theories: held, feedback } })
await Promise.all(WIDTHS.map(async (size) => {
  const w = size[0], p = await start(size, { ...days(range(100, 1), turned, gym), ...study() }), lead = p.getByTestId('portrait-lead'), said = await lead.innerText()
  ok(`${w}px: a pattern that turned round is said as past, with both sets of days`, /tended to be better on days you logged exercise\.\s+That hasn’t been true lately\.\s+Nov 23 to Dec 19\s+On days you logged exercise, you rated your mood 1\/5 on 9 days, compared with 5\/5 on 18 other comparable days\.\s+Oct 11 to Oct 31\s+On days you logged exercise, you rated your mood 5\/5 on 7 days, compared with 3\/5 on 14 other/.test(said), said)
  const page = await p.getByTestId('study').innerText()
  ok(`${w}px: nothing on the page says it’s so now`, !/keeps showing up|mood tends to be better on days you log exercise/i.test(page), page.slice(0, 900))
  ok(`${w}px: and the map has no line for it`, await p.locator('[data-testid=lv-knot]').evaluateAll(b => b.every(x => !/mood.*exercise/.test(x.getAttribute('aria-label')))))
  await shot(p, `reversed-${w}-headline`)
  await lead.getByText('See the days', { exact: true }).click()
  const parts = await lead.locator('[data-testid^="evidence-"]').evaluateAll(e => e.map(x => [x.dataset.testid, x.querySelectorAll('.lv-side i').length]))
  ok(`${w}px: its days are in three separate parts, each with its own dots`, JSON.stringify(parts) === JSON.stringify([['evidence-lately', 27], ['evidence-check', 21], ['evidence-found', 30]]), JSON.stringify(parts))
  await shot(p, `reversed-${w}-detail`, '#lv-lead')
  ok(`${w}px: what was saved is unchanged, and it fits`, JSON.stringify((await theories(p))[ID]) === JSON.stringify(held[ID]) && await inside(p))
  await p.context().close()
}))
{
  const few = await start([390, 844], { ...days([...range(100, 28), 3, 6, 9, 10, 11, 13, 14, 16], was, gym), ...study() })
  const before = few.getByTestId('portrait-before')
  ok('too few recent days: not the headline and no line, but still there to open', !/exercise/.test(await few.locator('#you-lead-title').innerText()) && await few.getByTestId('lv-knot').count() === 0 && await before.count() === 1)
  await before.locator('summary').first().click(); await before.locator('.lv-row').click()
  const t = await before.innerText()
  ok('and it says so, with the counts', /There aren’t enough recent days to say/.test(t) && /3 days when you logged exercise, and 5 other comparable days\./.test(t) && /Oct 11 to Oct 31/.test(t), t.slice(0, 500))
  await shot(few, 'few-390')
  await few.context().close()
  const away = await start([390, 844], { ...days(range(100, 1), turned, gym), ...study({ [ID]: 'no' }) }), page = await away.getByTestId('study').innerText()
  ok('one you said is wrong stays put away: no headline, no line, no notice', !/mood tend|true lately|enough recent/i.test(page) && await away.locator('[data-testid=lv-knot]').count() === 0, page.slice(0, 600))
  await away.context().close()
  const still = await start([390, 844], { ...days(range(100, 1), was, gym), ...study() })
  ok('checked long ago and still so: headline, solid line, and the newer numbers', /This keeps showing up\s+Your mood tends to be better on days you log exercise\.\s+On days you logged exercise, you rated your mood 5\/5 on 9 days/.test(await still.getByTestId('portrait-lead').innerText()) && await still.locator('.lv-strand:not(.early)').count() === 1, await still.getByTestId('portrait-lead').innerText())
  await still.context().close()
}
// ── end ──
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
