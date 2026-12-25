// The map on Insights in the real app: what it draws, where it leads, and that
// it can be read and used at every phone width, by hand or by keyboard.
// Made-up records only.
import { openView, openAsk } from './insightsView.mjs'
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
const open = async (p, id) => { const d = p.getByTestId(id); if (!await d.evaluate(e => e.open)) await d.locator('summary').first().click(); return d }
const openAll = (p) => p.getByTestId('study').evaluate(e => e.querySelectorAll('details').forEach(d => { d.open = true }))
// Text in the section whose colour is under 4.5:1 against what is behind it.
const faint = (p) => p.getByTestId('study').evaluate(root => {
  const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length > 3 ? m : [...m, 1] }
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0)
  const out = []
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('svg, .in-answer, button:disabled') || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !el.getClientRects().length) continue
    let bg = null; for (let n = el; n && !bg; n = n.parentElement) { const cs = getComputedStyle(n), c = rgb(cs.backgroundColor); if (c[3] === 1) bg = c; else if (cs.backgroundImage !== 'none') break }
    bg ||= [255, 255, 255]
    const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
    if (r < 4.5) out.push(`${el.className || el.tagName}: ${el.textContent.trim().slice(0, 30)} ${r.toFixed(2)}`)
  }
  return out
})
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vivian_study') || '{}'))


const day = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const theory = (driver, outcome, extra = {}) => ({ [`t:${driver}>${outcome}:0`]: { id: `t:${driver}>${outcome}:0`, driver, outcome, lag: 0, cut: null, with: 4.9, without: 3.1, nWith: 7, nWithout: 13, gap: 1.8, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: day(21), ...extra } })
const two = { study: { since: day(24), theories: { ...theory('moved', 'mood'), ...theory('moved', 'energy', { foundOn: day(1), with: 4, without: 2, gap: 2 }) } } }
const boxes = (p) => p.locator('.lv-map .lv-inner button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.testid, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2, w: r.width, h: r.height, l: r.left, right: r.right, bottom: r.bottom } }))
const inView = (p, sel) => p.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top > -5 && r.top < innerHeight * 0.6 })

await Promise.all([[320, 640], [390, 844], [430, 932]].map(async ([w, h]) => {
  const p = await start(w, h, two), b = await boxes(p)
  ok(`${w}px: everything on the map is at least 44px, fits, and nothing covers anything`, b.length >= 6 && b.every(x => x.w >= 44 && x.h >= 44 && x.l >= -1 && x.right <= w + 1) && b.every((x, i) => b.every((y, j) => i >= j || Math.hypot(x.x - y.x, x.y - y.y) >= (x.r > 30 && y.r > 30 ? x.r + y.r - 1 : Math.max(x.r, y.r)))), JSON.stringify(b))
  const text = await p.locator('.lv-map .lv-inner b, .lv-map .lv-inner small').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(), o = e.closest('button').getBoundingClientRect(); return [e.innerText, parseFloat(getComputedStyle(e).fontSize), r.left >= o.left - 1 && r.right <= o.right + 1 && r.top >= o.top && r.bottom <= o.bottom] }))
  ok(`${w}px: labels are 14px or more and stay inside their part`, text.every(t => t[1] >= 14 && t[2]), JSON.stringify(text))
  // Each edge breaks where a day has no record: count the dots against what was logged.
  const dots = await p.locator('.lv-lobe').evaluateAll(g => g.map(x => [x.classList[1], x.querySelectorAll('.cell').length, x.querySelectorAll('.today').length]))
  const says = await p.locator('.lv-hit:not(.you)').evaluateAll(b => b.map(x => x.getAttribute('aria-label')))
  ok(`${w}px: a dot for each recorded day and no others, and the label gives the same number`, dots.every(([, n], i) => n ? says[i].includes(`${n} of 28 days recorded`) : /Nothing recorded/.test(says[i])) && dots[0][1] === 24, JSON.stringify([dots, says]))
  ok(`${w}px: today isn’t marked when nothing was recorded today`, dots.every(d => d[2] === 0))
  ok(`${w}px: the key is right under the map, with the exact dates`, /^Nov 23 to Dec 20\. Each dot = a recorded day\. Gaps = no record\. Lines = patterns, not causes\. Thicker = more days compared\./.test(await p.getByTestId('lv-key').innerText()), await p.getByTestId('lv-key').innerText())
  ok(`${w}px: the page never slides sideways`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  // A numbered line opens the finding it stands for.
  for (const knot of await p.getByTestId('lv-knot').all()) {
    const label = await knot.getAttribute('aria-label'), [, n, head] = /^(\d)\. (.*)$/.exec(label)
    await knot.click(); await p.waitForTimeout(250)
    const said = await p.evaluate(head => { const e = document.activeElement.closest('#lv-lead, .lv-finding'); return e && [e.innerText.includes(head), !!e.querySelector('[data-testid=portrait-evidence][open]'), e.querySelector('i')?.innerText, e.getBoundingClientRect().top] }, head)
    ok(`${w}px: line ${n} opens its own finding, with its days, in view`, said && said[0] && said[1] && said[2] === n && said[3] > -10 && said[3] < h / 2, JSON.stringify([label, said]))
  }
  ok(`${w}px: each finding is on the page once`, await p.locator('#you-lead-title, .lv-row > span').evaluateAll(e => { const t = e.map(x => x.firstChild.textContent); return new Set(t).size === t.length }))
  await p.getByTestId('lv-go-you').click(); await p.waitForTimeout(900)
  ok(`${w}px: You opens what Bloom knows about you`, await p.getByTestId('lv-go-you').getAttribute('aria-label') === 'What Bloom knows about you' && await inView(p, '#lv-you'))
  await p.locator('#lv-you .lv-sec-head button').click(); await p.waitForTimeout(900)
  ok(`${w}px: and Map goes back`, await inView(p, '#lv-map'))
  ok(`${w}px: its place doesn’t change between visits`, JSON.stringify((await boxes(p)).map(x => [x.id, Math.round(x.x), Math.round(x.w)])) === JSON.stringify(b.map(x => [x.id, Math.round(x.x), Math.round(x.w)])))
  await shot(p, `living-${w}`)
  await p.context().close()
}))

// Both sets of days, kept apart, with the ones that didn’t fit.
{
  const p = await start(390, 844, two), lead = p.getByTestId('portrait-lead')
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

// By keyboard, with motion turned down.
{
  const p = await start(390, 844, two, { reducedMotion: 'reduce' })
  await p.getByTestId('lv-go-people').focus()
  const ring = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' || s.boxShadow !== 'none' })
  await p.keyboard.press('Tab'); const next = await p.evaluate(() => document.activeElement.dataset.testid)
  await p.keyboard.press('Enter'); await p.waitForTimeout(100)
  ok('Tab moves from part to part, Enter opens it at once and lands on its heading', next === 'lv-go-do' && await p.evaluate(() => document.activeElement.innerText) === 'What you do' && await inView(p, '#lv-area-do'), next)
  await p.getByTestId('lv-go-body').focus(); await p.keyboard.press('Tab')
  ok('what has focus is outlined', await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle) !== 'none', String(ring))
  ok('nothing on the map moves', await p.getByTestId('lv-map').evaluate(e => e.getAnimations({ subtree: true }).length === 0))
  await p.context().close()
}

// Recorded today; hardly anything recorded; nothing recorded.
{
  const now = await start(390, 844, { wellness_checkins: [{ id: 'a', date: day(0), mood: 4, emotions: [], photos: [], ts: new Date(2026, 11, 20, 9).toISOString() }], wellness_episodes: [], time_logs: [] })
  ok('today’s dot is marked once something is recorded today', await now.locator('.lv-lobe.body .today').count() === 1 && await now.locator('.lv-lobe.body .cell').count() === 1)
  ok('with one day there are no lines, and the key doesn’t mention any', await now.getByTestId('lv-knot').count() === 0 && !/Lines/.test(await now.getByTestId('lv-key').innerText()))
  await now.context().close()
  const none = await start(390, 844, { wellness_checkins: [], wellness_episodes: [], time_logs: [] })
  ok('with nothing recorded there are no dots, edges or lines', await none.locator('.lv-map :is(.cell, .edge, .lv-strand)').count() === 0 && await none.getByTestId('lv-key').count() === 0 && (await none.getByTestId('lv-map').innerText()).match(/No records/g).length === 4)
  ok('and no empty headings, but every view is still there', await none.locator('.lv-sec-head h2').allInnerTexts().then(t => t.join() === 'What Bloom knows about you,Nothing recorded lately') && await none.locator('.lv-part').count() >= 10, (await none.locator('.lv-sec-head h2').allInnerTexts()).join())
  await none.getByTestId('lv-go-rhythms').click(); await none.waitForTimeout(900)
  ok('a part with no records still leads to its views', await inView(none, '#lv-area-quiet'))
  await none.context().close()
}
// Looking doesn’t change what is saved.
{
  const p = await start(390, 844, two), keep = () => p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => /wellness_checkins|wellness_episodes|time_logs|commitments|completions/.test(k)).sort().map(k => [k, localStorage.getItem(k)])))
  const before = await keep()
  for (const v of ['recent', 'sleep', 'places', 'records']) await openView(p, v)
  await p.getByTestId('lv-knot').first().click()
  ok('looking around changes no records', await keep() === before)
  await p.context().close()
}
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
