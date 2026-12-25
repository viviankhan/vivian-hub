// The profile at the top of Insights → You (YouCard.jsx). Made-up records only.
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
await new Promise(r => server.listen(4403, r))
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
  await p.goto(`http://localhost:4403${BASE}`, { waitUntil:'networkidle' })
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


const seenBlob = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vivian_you_seen') || '{}'))
const page = await start(390, 844), who = page.getByTestId('you-who')
ok('the profile is there, once', await who.count() === 1)
const view = async (p, v) => { await p.getByTestId('who-form').selectOption(v); await p.waitForTimeout(300) }
const more = who.getByTestId('who-more')
ok('starts closed: two parts, no letters, nothing asked', !await more.evaluate(e => e.open) && await who.locator('.you-type').count() === 1 && !await who.locator('.you-type').isVisible() && !await who.getByTestId('you-question').isVisible() && await page.locator('.mind-scrim').count() === 0)
ok('quick facts to start', await who.getAttribute('data-form') === 'short' && await who.locator('.you-tile').count() > 1)
await shot(page, 'who-390', false)
await more.locator('summary').first().click(); await page.waitForTimeout(2000)
ok('type is optional, with no letters shown for it', /Personality type \(optional\)[\s\S]*Explore if you’re interested/.test(await more.innerText()) && !/[EI?][SN?][TF?][JP?] so far/.test(await who.innerText()))
ok('it says why this view', await (async () => { await who.getByTestId('who-why').locator('summary').click(); return /There isn’t much to go on yet, so Bloom starts with quick facts/.test(await who.getByTestId('who-why').innerText()) })())
await view(page, 'pictures')
ok('charts', await who.getAttribute('data-form') === 'pictures' && await who.locator('.you-bar').count() > 1 && /because you chose them/.test(await who.getByTestId('who-why').innerText()))
ok('time before the switch stays with quick facts', (await seenBlob(page))['2026-12-20']?.forms?.short !== undefined && !Object.keys((await seenBlob(page))['2026-12-20']?.forms?.pictures?.o || {}).length, JSON.stringify(await seenBlob(page)))
await shot(page, 'who-pictures', false)
await view(page, 'auto')
ok('Let Bloom adapt lets go of the choice', await who.getAttribute('data-form') === 'short' && !(await saved(page)).told?.form)
await view(page, 'words')
ok('or short summaries, and it is kept', await who.getAttribute('data-form') === 'words' && (await saved(page)).told?.form === 'words')
await who.getByTestId('who-type').locator('summary').click(); await page.waitForTimeout(300)
ok('opening a part is noted under the view it was in', !!(await seenBlob(page))['2026-12-20']?.forms?.words?.o?.type, JSON.stringify(await seenBlob(page)))
ok('four letters, all open until answered', (await who.locator('.you-type b').allTextContents()).join('') === '????')
ok('it says it is no test', /not a personality test/.test(await who.innerText()))
const q1 = await who.getByTestId('you-question').locator('p').innerText()
await who.getByTestId('you-question').getByRole('button').nth(1).click(); await page.waitForTimeout(400)
ok('answering moves on and is kept', Object.values((await saved(page)).told?.answers || {}).join() === 'b' && (await who.getByTestId('you-question').count() === 0 || await who.getByTestId('you-question').locator('p').innerText() !== q1))
await who.getByTestId('axis-EI').click()
await who.getByRole('button', { name: 'I’m an E' }).click(); await page.waitForTimeout(400)
ok('a letter you pick wins, and says so', await who.getByTestId('axis-EI').locator('b').innerText() === 'E' && /your pick/.test(await who.getByTestId('you-axis').innerText()))
await shot(page, 'who-axis', false)
await who.getByTestId('axis-EI').click()
const part = who.getByTestId('who-likes'); await part.locator('summary').click()
ok('a line opens to what it is based on', /The number is days/.test(await part.innerText()), await part.innerText())
const before = await part.locator('.you-part-first').innerText()   // sentences, so the first line is a sentence
await part.getByRole('button', { name: /Not me/ }).first().click(); await page.waitForTimeout(400)
ok('Not me hides it', !(await part.innerText()).includes(before) && /Put back 1 hidden/.test(await part.innerText()))
await part.getByRole('button', { name: /Put back/ }).click(); await page.waitForTimeout(400)
ok('and it can be put back', (await part.innerText()).includes(before))
await openYou(page); await more.locator('summary').first().click()
ok('answered it, so next time it leads', await who.getByTestId('who-type').evaluate(e => e.tagName) === 'DIV')
ok('all of it is remembered', await who.getByTestId('axis-EI').locator('b').innerText() === 'E')
await who.getByTestId('type-away').click(); await page.waitForTimeout(300)
ok('Not for me puts it away', await who.getByTestId('who-type').count() === 0 && (await saved(page)).told?.type === 'off')
await who.getByTestId('type-back').click(); await page.waitForTimeout(300)
ok('and it can come back', await who.getByTestId('who-type').count() === 1)
{ const d = (o) => ({ forms: { short: { s: 5, o } }, v: { type: 1 } }), p2 = await start(390, 844, { you_seen: Object.fromEntries([10, 11, 12, 13, 14].map(n => ['2026-12-' + n, d({})])) }), w2 = p2.getByTestId('you-who')
  ok('quick facts viewed five days and never used: charts next', await w2.getAttribute('data-form') === 'pictures')
  await w2.getByTestId('who-more').locator('summary').first().click(); await w2.getByTestId('who-why').locator('summary').click()
  ok('and it says so', /Trying charts for now/.test(await w2.getByTestId('who-why').innerText()), await w2.innerText())
  ok('a type row in view that often and never opened is tucked away', await w2.getByTestId('who-type').count() === 0 && await w2.getByTestId('type-back').isVisible())
  await shot(p2, 'who-learned', false); await p2.context().close() }
for (const v of ['short', 'pictures', 'words']) { await view(page, v); await openAll(page); await page.waitForTimeout(200); const g = await faint(page), n = await who.getAttribute('data-form'); ok('readable colours as ' + n, g.length === 0, g.join(' | '))
  for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(150); ok(`${n}: nothing runs off the side at ${w}`, await who.evaluate(e => e.scrollWidth <= e.clientWidth + 1)) } }
await openAll(page)
const f = await faint(page)
ok('readable colours', f.length === 0, f.join(' | '))
for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(200); ok(`nothing runs off the side at ${w}`, await who.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll('*')].every(x => x.getBoundingClientRect().right <= innerWidth + 1))) }
await shot(page, 'who-open')
ok('no page errors', errors.length === 0, errors.join(' | '))
console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); server.close(); process.exit(fail ? 1 : 0)
