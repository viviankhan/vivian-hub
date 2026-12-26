// Insights in the real app, for records that once made it say something untrue or
// draw something out of reach. Made-up records only.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { openArea, openFirst, openMore } from './insightsView.mjs'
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
  // The bars that stay put would sit across a tall picture.
  await p.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (/fixed|sticky/.test(getComputedStyle(e).position)) { e.dataset.off = '1'; e.style.opacity = '0' } })
  const o = { path: `${process.env.SHOT_DIR}/${name}.png` }
  if (sel) await p.locator(sel).first().screenshot(o); else await p.screenshot({ ...o, fullPage: true })
  await p.evaluate(() => { for (const e of document.querySelectorAll('[data-off]')) { delete e.dataset.off; e.style.opacity = '' } }) }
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
  await p.evaluate(d => { for (const [k, v] of Object.entries(d)) localStorage.setItem(k.startsWith('bloom_') ? k : 'vivian_' + k, JSON.stringify(v)) }, data)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1000)
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.getByTestId('lv-synth').waitFor(); await p.waitForTimeout(900)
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
  const w = size[0], p = await start(size, { ...days(range(100, 1), turned, gym), ...study() }), front = await p.getByTestId('study').innerText(), necks = await p.getByTestId('bl-neck').count(), links = await (await openArea(p, 'synth')).innerText(), lead = await openFirst(p), said = await lead.innerText()
  ok(`${w}px: a pattern that turned round is said as past, with both sets of days`, /tended to be better on days you logged exercise\.\s+That hasn’t been true lately\.\s+Nov 23 to Dec 19\s+On days you logged exercise, you rated your mood rough on 9 days, compared with great on 18 other comparable days\.\s+Oct 11 to Oct 31\s+On days you logged exercise, you rated your mood great on 7 days, compared with okay on 14 other/.test(said), said)
  const page = `${front}\n${links}\n${said}`
  ok(`${w}px: nothing on any of it says it’s so now`, !/keeps showing up|mood tends to be better on days you log exercise/i.test(page), page.slice(0, 900))
  ok(`${w}px: and nothing is drawn or listed as a link for it`, necks === 0 && !/better on days you log exercise/i.test(links), links)
  await shot(p, `reversed-${w}-headline`)
  await lead.getByText('See the days', { exact: true }).click()
  const parts = await lead.locator('[data-testid^="evidence-"]').evaluateAll(e => e.map(x => [x.dataset.testid, x.querySelectorAll('.lv-side i').length]))
  ok(`${w}px: its days are in three separate parts, each with its own dots`, JSON.stringify(parts) === JSON.stringify([['evidence-lately', 27], ['evidence-check', 21], ['evidence-found', 30]]), JSON.stringify(parts))
  await shot(p, `reversed-${w}-detail`, '[data-testid=portrait-lead]')
  ok(`${w}px: what was saved is unchanged, and it fits`, JSON.stringify((await theories(p))[ID]) === JSON.stringify(held[ID]) && await inside(p))
  await p.context().close()
}))
{
  const few = await start([390, 844], { ...days([...range(100, 28), 3, 6, 9, 10, 11, 13, 14, 16], was, gym), ...study() })
  const head = await few.getByTestId('ins-first').innerText(), necks = await few.getByTestId('bl-neck').count(); await openArea(few, 'synth'); await openMore(few)
  const before = few.getByTestId('portrait-before')
  ok('too few recent days: not the headline and no line, but still there to open', !/mood.*exercise/.test(head) && necks === 0 && await before.count() === 1)
  await before.locator('summary').first().click(); await before.locator('.lv-say').click()
  const t = await before.innerText()
  ok('and it says so, with the counts', /There aren’t enough recent days to say/.test(t) && /3 days when you logged exercise, and 5 other comparable days\./.test(t) && /Oct 11 to Oct 31/.test(t), t.slice(0, 500))
  await shot(few, 'few-390')
  await few.context().close()
  const away = await start([390, 844], { ...days(range(100, 1), turned, gym), ...study({ [ID]: 'no' }) }), joined = await away.getByTestId('bl-neck').count(), page = await away.getByTestId('study').innerText() + await (await openArea(away, 'synth')).innerText()
  ok('one you said is wrong stays put away: no headline, no line, no notice', !/mood tend|true lately|enough recent/i.test(page) && joined === 0, page.slice(0, 600))
  await away.context().close()
  const still = await start([390, 844], { ...days(range(100, 1), was, gym), ...study() })
  const solid = await still.locator('.bl-neck.body:not(.early)').count(), t2 = await (await openFirst(still)).innerText()
  ok('checked long ago and still so: headline, solid line, and the newer numbers', /This keeps showing up\s+Your mood tends to be better on days you log exercise\.\s+On days you logged exercise, you rated your mood great on 9 days/.test(t2) && solid === 1, t2)
  await still.context().close()
}
// ── Three patterns at once ──
const T = (driver, extra = {}) => ({ [`t:${driver}>mood:0`]: { id: `t:${driver}>mood:0`, driver, outcome: 'mood', lag: 0, cut: null, with: 5, without: 3, nWith: 10, nWithout: 20, gap: 2, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: key(1), days: { ...split(35, 1), also: [], sources: ['logged by you'] }, ...extra } })
const music = Object.fromEntries(range(35, 1).map(i => [key(i), { total: 6, known: 6, by: { [gym(i) ? 'jazz' : 'folk']: 6 } }]))
const use = range(35, 1).map(i => { const s = new Date(2026, 11, 20 - i, gym(i) ? 10 : 7).getTime(); return { id: 'u' + i, s, e: s + 1800000 } })
const three = { ...days(range(35, 1), was, gym), bloom_use_local: use, 'bloom_genre_days:': music, study: { since: key(40), theories: { ...T('moved'), ...T('wake', { cut: 500 }), ...T('genre:jazz') } } }
await Promise.all(WIDTHS.map(async (size) => {
  const w = size[0], p = await start(size, three), before = await p.evaluate(() => [history.length, location.href])
  const joined = await p.locator('.bl-neck').evaluateAll(e => e.map(x => x.classList[1]).sort().join())
  ok(`${w}px: what links Body and Mind joins those two and not Goals`, joined === 'body,mind', joined)
  const l = await openArea(p, 'synth'), rows = l.locator('.bl-list .lv-say'), says = await rows.allInnerTexts()
  ok(`${w}px: each is listed once, and the two between Body and Mind are drawn as one thread`, says.length === 3 && new Set(says).size === 3 && await l.getByTestId('bl-thread').count() === 1, says.join(' | '))
  for (let i = 0; i < says.length; i++) { await rows.nth(i).focus(); await p.keyboard.press('Enter'); ok(`${w}px: “${says[i].slice(0, 40)}” opens to its own days`, await l.locator('.lv-finding').nth(i).getByTestId('portrait-evidence').isVisible() && await l.getByTestId('portrait-evidence').count() === 1) }
  await shot(p, `three-${w}`)
  const m = await openArea(p, 'mind'); await openMore(p)
  ok(`${w}px: the one inside Mind is still being checked, so it is only under Synthesize`, !/jazz/i.test(await m.innerText()) && /jazz/i.test(says.join()), await m.innerText())
  ok(`${w}px: opening them adds nothing for the back button to go through`, JSON.stringify(await p.evaluate(() => [history.length, location.href])) === JSON.stringify(before) && await inside(p))
  await p.context().close()
}))

// ── 50 days that all have the same mood ──
await Promise.all(WIDTHS.map(async (size) => {
  const w = size[0], list = range(80, 1), at = range(80, 51), off = range(50, 1)
  const tied = { [ID]: { ...held[ID], with: 3, without: 5, gap: -2, verdict: undefined, check: undefined, checkedOn: undefined, foundOn: key(1), nWith: 30, nWithout: 50, days: { from: key(80), to: key(1), eligible: 80, total: 80, withDates: at.map(key), withoutDates: off.map(key), against: [], againstWithout: [], also: [], sources: ['logged by you'] } } }
  const p = await start(size, { ...days(list, i => (i > 50 ? 3 : 5), i => i > 50), study: { since: key(90), theories: tied } }), row = p.locator('.lv-side.off').first(); await openArea(p, 'synth'); await openMore(p)
  const before = p.getByTestId('portrait-before'); await before.locator('summary').first().click(); await before.locator('.lv-say').first().click()
  const seen = await row.evaluate(e => { const d = [...e.querySelectorAll('i')].map(x => x.getBoundingClientRect()), box = e.querySelector('.row').getBoundingClientRect()
    return { n: d.length, off: d.filter(r => r.left < 0 || r.right > innerWidth).length, out: d.filter(r => r.top < box.top - 1 || r.bottom > box.bottom + 1).length, places: new Set(d.map(r => `${Math.round(r.left)},${Math.round(r.top)}`)).size, says: e.querySelector('.name').innerText } })
  ok(`${w}px: 50 days with one mood are 50 dots, all on screen and none on another`, seen.n === 50 && seen.off === 0 && seen.out === 0 && seen.places === 50 && /50 days/.test(seen.says), JSON.stringify(seen))
  await shot(p, `tied-${w}`, '[data-testid=evidence-found]')
  const b = row.locator('button'); await b.focus(); await p.keyboard.press('Enter')
  const said = await row.locator('dl').innerText(), n = said.replace(/^.*days/s, '').match(/\d+/g).length
  ok(`${w}px: and each one’s date is a tap or a key away`, /^5 50 days/.test(said.replace(/\s+/g, ' ')) && n === 50 && (await b.boundingBox()).height >= 44 && await inside(p), said.slice(0, 200))
  await shot(p, `tied-${w}-dates`, '[data-testid=evidence-found]')
  await b.press('Enter'); ok(`${w}px: and they close again`, await row.locator('dl').count() === 0)
  await p.context().close()
}))
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
