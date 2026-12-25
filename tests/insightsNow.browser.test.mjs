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
// ── Three lines from one part, five parts on the map ──
const T = (driver, extra = {}) => ({ [`t:${driver}>mood:0`]: { id: `t:${driver}>mood:0`, driver, outcome: 'mood', lag: 0, cut: null, with: 5, without: 3, nWith: 10, nWithout: 20, gap: 2, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: key(1), days: { ...split(35, 1), also: [], sources: ['logged by you'] }, ...extra } })
const music = Object.fromEntries(range(35, 1).map(i => [key(i), { total: 6, known: 6, by: { [gym(i) ? 'jazz' : 'folk']: 6 } }]))
const use = range(35, 1).map(i => { const s = new Date(2026, 11, 20 - i, gym(i) ? 10 : 7).getTime(); return { id: 'u' + i, s, e: s + 1800000 } })
const three = { ...days(range(35, 1), was, gym), bloom_use_local: use, 'bloom_genre_days:': music, study: { since: key(40), theories: { ...T('moved'), ...T('wake', { cut: 500 }), ...T('genre:jazz') } } }
// What a finger lands on at the middle and near each corner of a target.
const hits = (p, sel) => p.locator(sel).evaluateAll(bs => bs.map(b => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  return { w: r.width, h: r.height, own: [[0, 0], [-20, -20], [20, -20], [-20, 20], [20, 20]].every(([dx, dy]) => b.contains(document.elementFromPoint(x + dx, y + dy))) } }))
await Promise.all(WIDTHS.map(async (size) => {
  const w = size[0], p = await start(size, three), map = p.getByTestId('lv-map'), knots = p.getByTestId('lv-knot')
  ok(`${w}px: five parts and three lines`, await p.locator('.lv-lobe').count() === 5 && await p.locator('.lv-strand').count() === 3 && await knots.count() === 3, `${await p.locator('.lv-lobe').count()} ${await knots.count()}`)
  const list = await p.getByTestId('lv-lines').count(), marks = await p.getByTestId('lv-mark').count()
  ok(`${w}px: the numbers are there to tap`, !list && !marks)
  const h = await hits(p, '[data-testid=lv-knot]')
  ok(`${w}px: each line’s target is 44px or more and nothing else takes the tap`, h.every(x => x.w >= 44 && x.h >= 44 && x.own), JSON.stringify(h))
  const cover = await map.evaluate(m => {
    const words = [...m.querySelectorAll('.lv-inner .lv-hit :is(b, small) span, .lv-inner .lv-hit.you b')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return [e.textContent, g.getBoundingClientRect()] }), out = []
    for (const k of m.querySelectorAll('.lv-inner .lv-knot i')) { const a = k.getBoundingClientRect(); for (const [t, b] of words) if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) out.push(`${k.textContent} on ${t}`) }
    const box = m.querySelector('.lv-inner svg').getBoundingClientRect()
    for (const s of m.querySelectorAll('.lv-strand')) { const n = s.getTotalLength(), half = parseFloat(getComputedStyle(s).strokeWidth) / 2
      for (let i = 0; i <= n; i += 2) { const q = s.getPointAtLength(i), x = q.x + box.left, y = q.y + box.top; for (const [t, b] of words) if (x + half > b.left && x - half < b.right && y + half > b.top && y - half < b.bottom) { out.push(`line on ${t}`); i = n } } }
    return out })
  ok(`${w}px: no number or line is on a label`, cover.length === 0, cover.join(', '))
  await shot(p, `three-${w}`, '#lv-map')
  // By hand, then by keyboard: each opens its own finding.
  const before = await p.evaluate(() => [history.length, location.href])
  for (const how of ['tap', 'key']) for (const k of await knots.all()) {
    const head = (await k.getAttribute('aria-label')).replace(/^\d\. /, '')
    if (how === 'tap') await k.tap(); else { await k.focus(); await p.keyboard.press('Enter') }
    await p.waitForTimeout(250)
    ok(`${w}px: by ${how}, “${head.slice(0, 40)}” opens its own finding`, await p.evaluate(h => { const e = document.activeElement.closest('#lv-lead, .lv-finding'); return !!e && e.innerText.includes(h) && !!e.querySelector('[data-testid=portrait-evidence][open]') }, head))
    if (how === 'key') { await p.keyboard.press('Enter'); await p.waitForTimeout(80) }
  }
  ok(`${w}px: opening one adds nothing for the back button to go through`, JSON.stringify(await p.evaluate(() => [history.length, location.href])) === JSON.stringify(before) && await inside(p))
  await p.context().close()
}))
// Two parts so close that a number between them has no room: a mark, and a row under the map that opens it.
{
  const logs = three.time_logs.flatMap(l => (l.title === 'Climbing' ? [l, { ...l, id: l.id + 'b', title: 'Laundry' }] : [l])), id = 't:done>genre:jazz:0'
  const p = await start([320, 640], { ...three, time_logs: logs, study: { since: key(40), theories: { [id]: { ...T('moved')['t:moved>mood:0'], id, driver: 'done', outcome: 'genre:jazz', cut: 1, with: 1, without: 0, gap: 1 } }, feedback: Object.fromEntries(['moved>mood', 'moved>mood:1', 'wake>mood', 'done>mood', 'genre:jazz>mood', 'genre:folk>mood'].flatMap(k => [[`t:${k}:0`, 'hide'], [`t:${k}:1`, 'hide']])) } })
  const row = p.getByTestId('lv-lines').getByRole('button'), h = await hits(p, '.lv-lines button')
  ok('320px, no room: the numbers are marks nobody has to hit, with a row for each under the map', await row.count() > 0 && await row.count() === await p.getByTestId('lv-mark').count() && await p.locator('.lv-inner button.lv-knot').count() === 0 && h.every(x => x.h >= 44 && x.own), `${await row.count()} ${JSON.stringify(h)}`)
  await shot(p, 'list-320', '#lv-map')
  if (await row.count()) { const jazz = row.filter({ hasText: /jazz tends to show up more/i }); await jazz.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(250)
    ok('and a row opens its finding', await p.evaluate(() => /jazz tends to show up more/i.test(document.activeElement.closest('#lv-lead, .lv-finding')?.innerText || ''))) }
  await p.context().close()
}

// ── 50 days that all have the same mood ──
await Promise.all(WIDTHS.map(async (size) => {
  const w = size[0], list = range(80, 1), at = range(80, 51), off = range(50, 1)
  const tied = { [ID]: { ...held[ID], with: 3, without: 5, gap: -2, verdict: undefined, check: undefined, checkedOn: undefined, foundOn: key(1), nWith: 30, nWithout: 50, days: { from: key(80), to: key(1), eligible: 80, total: 80, withDates: at.map(key), withoutDates: off.map(key), against: [], againstWithout: [], also: [], sources: ['logged by you'] } } }
  const p = await start(size, { ...days(list, i => (i > 50 ? 3 : 5), i => i > 50), study: { since: key(90), theories: tied } }), row = p.locator('.lv-side.off').first()
  await p.getByText('See the days', { exact: true }).first().click()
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
