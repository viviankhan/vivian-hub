// Insights, one page: the lead, the map and the views under it. a theory is written down and kept, words stay folded, marks are kept.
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
await new Promise(r => server.listen(4399, r))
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
  await p.goto(`http://localhost:4399${BASE}`, { waitUntil:'networkidle' })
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

const page = await start(390, 844)
const lead = page.getByTestId('portrait-lead')
ok('one lead, with what was noticed as the headline', await lead.count() === 1 && /Your mood tends to be better on days you log exercise\./.test(await lead.locator('h2').innerText()) && /On days you logged exercise, you rated your mood 5\/5 on \d+ days, compared with 3\/5 on \d+ other comparable days\./.test(await lead.innerText()), await lead.innerText())
ok('no lab talk (Vivian, Dec 25)', !/pattern being checked|causes the other|study began/i.test(await lead.evaluate(e => { const c = e.cloneNode(true); c.querySelectorAll('details').forEach(d => d.remove()); return c.textContent })))
ok('no question box until you open it, then one', await page.locator('.in-wrap input:visible').count() === 0 && (await openAsk(page), await page.locator('.in-wrap input:visible').count() === 1) && await page.getByTestId('study-ask-input').evaluate(e => e === document.activeElement))
await page.getByTestId('lv-search').click()
await shot(page, 'you-390-top', false)
const first = await saved(page), leadId = Object.values(first.theories || {}).find(t => t.driver === 'moved' && t.outcome === 'mood')?.id
ok('the pattern is kept, with predictions beside it', first.theories?.[leadId]?.foundOn === '2026-12-19' && !!first.predictions, JSON.stringify(first).slice(0, 300))
await lead.getByText('See the days', { exact: true }).click()
const ev = await lead.innerText()
ok('its evidence opens to dates, counts, timing, exceptions, alternatives, source and check', /When I first noticed this\s+Dec 19, from the days up to then/.test(ev) && /Still to check/.test(ev) && /\d+ of \d+ days, Nov/.test(ev) && /I don’t know whether one caused the other/.test(ev) && /Nov \d+.*Dec \d+/.test(ev) && /didn’t fit/i.test(ev) && /What else was going on/i.test(ev) && /logged by you/i.test(ev) && /4 newer days with it and 4 without/.test(ev), ev)
ok('the lead’s pattern isn’t repeated in the list', !(await page.getByTestId('portrait-theories').locator('.lv-row').allTextContents()).some(t => /Your mood tends to be better on days you log exercise/.test(t)))
await openView(page, 'recent')
const drawn = await page.getByTestId('you-waves').evaluate(e => ({ pts: e.querySelectorAll('.mood circle').length, parts: e.querySelectorAll('.mood path').length }))
ok('the wave has one point for each logged mood and breaks at missing days', drawn.pts === 24 && drawn.parts === 3, JSON.stringify(drawn))
const clouds = page.getByTestId('you-clouds')
ok('symptom clouds sit only on logged days; the rest are marked unknown', await clouds.locator('.cloud').count() === 4 && await clouds.locator('.unknown').count() === 24 && /may or may not have had it/.test(await clouds.innerText()))
await page.getByTestId('you-waves').scrollIntoViewIfNeeded(); await page.getByTestId('you-waves').click({ position: { x: 150, y: 40 } })
ok('tapping a line reads out a logged point', /(Mood|Energy) \d of 5 · /.test(await page.locator('.you-legend').innerText()), await page.locator('.you-legend').innerText())
ok('your words are folded', !(await page.getByText('I want more freedom in how I spend my days.').first().isVisible()))
const said = await open(page, 'portrait-said')
await said.locator('details summary').first().click()
const quote = said.getByText('I want more freedom in how I spend my days.')
ok('and open with a tap', await quote.isVisible())
await said.getByRole('button', { name: 'Hide this' }).first().click(); await page.waitForTimeout(300)
ok('“Hide this” hides a line', await page.getByTestId('portrait-said').count() === 0)
await lead.getByRole('button', { name: 'This is wrong' }).click(); await page.waitForTimeout(400)
ok('“This is wrong” on the lead moves on to something else', !/you rated your mood 5\/5/.test(await lead.innerText()), await lead.innerText())
await openYou(page)
const after = await saved(page)
ok('patterns are unchanged by a mark and a reload; the marks are kept', JSON.stringify(after.theories) === JSON.stringify(first.theories) && Object.values(after.feedback || {}).filter(v => v === 'no' || v === 'hide').length === 2, JSON.stringify(after.feedback))
ok('still hidden after the reload, and still one lead', !/you rated your mood 5\/5/.test(await lead.innerText()) && await lead.count() === 1)
const hidden = await open(page, 'portrait-hidden')
ok('hidden things are listed', /mood tends to be better on days you log exercise/i.test(await hidden.innerText()) && /I want more freedom/.test(await hidden.innerText()))
await hidden.getByRole('button', { name: 'Put back' }).first().click(); await page.waitForTimeout(400)
ok('and can be put back', /you rated your mood 5\/5/.test(await lead.innerText()))
// One box answers both kinds of question.
const ask = async (q) => { await page.getByTestId('study-ask-input').fill(q); await page.getByTestId('study-ask-go').click(); await page.waitForTimeout(400) }
await openAsk(page)
await ask('How many hours did I spend on climbing?')
ok('the one box answers a question about time', /Climbing/i.test(await page.locator('.in-answer').innerText()) && await page.getByTestId('study-answer').count() === 0, await page.getByTestId('study-ask').innerText())
await ask('How was my mood the last 3 days?')
ok('and one about anything else, showing one answer at a time', await page.locator('.in-answer').count() === 0 && /mood the last 3 days averaged/.test(await page.getByTestId('study-answer').innerText()))
// Theme leads.
const gapLead = await start(390, 844, { time_logs: [], wellness_episodes: [], wellness_checkins: [1, 2, 3, 4].map(i => ({ id: 'g' + i, date: `2026-12-1${i}`, mood: 3, emotions: [], photos: [], note: 'My body and health are on my mind.', ts: new Date(2026, 11, 10 + i, 12).toISOString() })) })
const gl = gapLead.getByTestId('portrait-lead')
const was = await gl.locator('h2').innerText()
await gl.getByRole('button', { name: 'Hide this' }).click(); await gapLead.waitForTimeout(400); await openYou(gapLead)
ok('a theme you hid never comes back as the lead', /body/i.test(was) && await gl.locator('h2').innerText() !== was, was + ' → ' + await gl.locator('h2').innerText())
await gapLead.context().close()

for (const [w, h] of [[320, 640], [390, 844], [430, 932]]) {
  const p = w === 390 ? page : await start(w, h)
  if (w === 390) await openYou(p)
  const bar = (await p.locator('.bottom-nav').boundingBox()).y
  const lobes = await p.locator('.lv-hit:not(.you)').evaluateAll(b => b.map(x => x.getBoundingClientRect().bottom)), seen = lobes.filter(y => y <= bar).length
  const h2 = await p.locator('#you-lead-title').evaluate(e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))
  ok(`${w}px: the headline is short enough and the map is on the first screen (${seen} of ${lobes.length} parts, ${h2} lines)`, h2 <= (w === 320 ? 4 : 3) && seen >= (w === 320 ? 1 : 4), JSON.stringify({ lobes, bar }))
  await shot(p, `you-${w}-top`, false); await shot(p, `you-${w}-page`)
  await openAll(p); await p.waitForTimeout(200)
  ok(`${w}px: nothing runs off the side with everything open`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid="study"] :is(.study-card, .you-card, .you-fold, .you-lead, .lv-map, .lv-sec, .lv-part)')].every(e => e.scrollWidth <= e.clientWidth + 1)))
  const small = await p.getByTestId('study').evaluate(r => [...r.querySelectorAll('.you-fold > summary, .you-evidence > summary, .you-portrait .study-marks button, .you-lead .study-marks button, .lv-map button, .lv-top button, .lv-row, .lv-more, .lv-part h3 button, .lv-sec-head button, .you-who button, .you-who summary')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 40).map(e => e.innerText))
  ok(`${w}px: things to tap are at least 40px tall`, small.length === 0, small.join(' | '))
  if (w === 390) { const f = await faint(p); ok('all text is at least 4.5:1 against its background', f.length === 0, f.slice(0, 12).join('\n')) }
  await shot(p, `you-${w}-open`)
  if (w !== 390) await p.context().close()
}
// Every kind of lead has to leave the map on the first screen.
const k = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const saw = { with: 4.9, without: 3.1, nWith: 7, nWithout: 13, gap: 1.8, p: 0.001, strength: 'early pattern', cut: null, lag: 0, outcome: 'mood', outcomeName: null }
const pattern = (driver, extra) => ({ [`t:${driver}>mood:${extra?.lag || 0}`]: { ...saw, id: `t:${driver}>mood:${extra?.lag || 0}`, driver, foundOn: k(21), ...extra } })
// Phone use that got longer this week, for a lead with a change and a pattern about it.
const use = []
for (let i = 1; i < 31; i++) for (const h of i <= 7 ? [9, 14] : [9]) { const s = new Date(2026, 11, 20 - i, h).getTime(); use.push({ id: `x-${i}-${h}`, s, e: s + (i <= 7 ? 2.75 : 2 + (i % 3) / 4) * 3600000 }) }
const leads = {
  held: { study: { since: k(24), theories: pattern('moved') } },
  legacy: { study: { since: k(24), theories: pattern('moved', { verdict: 'held', checkedOn: k(3), check: { with: 4.8, without: 3.2, nWith: 6, nWithout: 11, gap: 1.6 } }) } },
  joined: { bloom_use: use, study: { since: k(24), theories: pattern('phone', { cut: 200, lag: 1, foundOn: k(2) }) } },
  long: { study: { since: k(24), theories: pattern('did:freedom', { lag: 1, foundOn: k(2) }) }, time_logs: [] },
}
await Promise.all([[320, 640], [390, 844], [430, 932]].map(async ([w, h]) => {
  for (const [name, extra] of Object.entries(leads)) {
    const p = await start(w, h, extra), l = p.getByTestId('portrait-lead'), t = await l.innerText()
    const gap = await p.evaluate(need => { const y = [...document.querySelectorAll('.lv-hit:not(.you)')].map(e => e.getBoundingClientRect().bottom).sort((a, b) => a - b); return Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().top - (need ? y[need - 1] : document.querySelector('.lv-map').getBoundingClientRect().top)) }, w === 320 ? 0 : 4)
    const title = { held: /This keeps showing up\s+Your mood tends to be better on days you log exercise/, legacy: /This keeps showing up\s+Your mood tends to be better/, joined: /You’ve recorded more phone time this week/, long: /Your mood tends to be better the day after your logs mention independence or personal choices/ }[name]
    ok(`${w}px, ${name} lead: right title, and ${w === 320 ? 'the map starts' : 'four parts of the map are'} on the first screen (${gap}px to spare)`, title.test(t) && gap >= 0, t)
    await shot(p, `lead-${w}-${name}`, false)
    await l.getByText('See the days', { exact: true }).click()
    const cut = await l.locator('.you-say').evaluate(e => e.scrollHeight > e.clientHeight + 1), e = await l.innerText()
    ok(`${w}px, ${name} lead: opening Evidence shows the whole sentence`, !cut)
    if (w === 320) {
      if (name === 'held') {
        const kept = Object.values((await saved(p)).theories).find(x => x.driver === 'moved' && x.outcome === 'mood')
        ok('a check made just now is saved with its exact days, and shown apart from the first ones', kept.check.days.withDates.length === kept.check.nWith && /On later days\s+Checked on Dec 20, only on days after Nov 29[\s\S]*Dec 2, 5, 8, 14, 17/.test(await p.getByTestId('evidence-check').first().innerText()) && /I didn’t save the exact days back then\. There were 7 and 13/.test(await p.getByTestId('evidence-found').first().innerText()), e)
      }
      if (name === 'legacy') ok('an older check says its days weren’t saved', /That’s 6 and 11 days, all after .*I didn’t save which ones/.test(await p.getByTestId('evidence-check').first().innerText()), e)
      if (name === 'joined') ok('a joined lead opens to the pattern it is about', /you had more than 3h 20m of recorded phone time/.test(e), e)
      await shot(p, `lead-320-${name}-open`)
    }
    await p.context().close()
  }
}))
// Every view opens in two taps from the map, and the dated ones share one timeframe.
{
  const p = await start(390, 844)
  for (const v of ['recent', 'body', 'sleep', 'state', 'screen', 'places', 'time', 'skills', 'goals', 'records']) { const row = await openView(p, v)
    ok(`${v} opens in two taps, in place`, !/stopped working/.test(await p.locator('body').innerText()) && (await row.locator('.lv-part-in').innerText()).trim().length > 0 && await row.locator('h3 button').getAttribute('aria-expanded') === 'true') }
  const time = p.getByTestId('lv-part-time'), skills = p.getByTestId('lv-part-skills')
  const total = () => time.locator('.in-card-meta').first().innerText()
  await time.getByRole('tab', { name: '7 days', exact: true }).click(); const seven = await total()
  await time.getByRole('tab', { name: '30 days', exact: true }).click(); const thirty = await total()
  ok('changing the dates changes the totals', parseInt(thirty) > parseInt(seven), `${seven} → ${thirty}`)
  ok('and the choice carries to the other views', await skills.getByRole('tab', { name: '30 days', exact: true }).getAttribute('aria-selected') === 'true')
  await time.locator('h3 button').click()
  ok('a view closes again where it is', await time.locator('.lv-part-in').count() === 0 && await skills.locator('.lv-part-in').isVisible())
  await p.context().close()
}
// The phone set to dark, with motion turned down. Bloom has no dark theme, so it should look the same.
const dark = await start(390, 844, {}, { colorScheme: 'dark', reducedMotion: 'reduce' })
const look = (p) => p.evaluate(() => { const c = (q) => { const s = getComputedStyle(document.querySelector(q)); return [s.color, s.backgroundColor] }; return JSON.stringify([c('.you-lead'), c('#you-lead-title'), c('.lv-hit.you'), c('.you-card')]) })
ok('with the phone set to dark, the colours are the same', await look(dark) === await look(page))
await shot(dark, 'you-390-dark-reduced', false)
await openAll(dark)
const f2 = await faint(dark); ok('and all text still reads', f2.length === 0, f2.slice(0, 8).join('\n'))
ok('nothing in it moves', await dark.getByTestId('study').evaluate(e => e.getAnimations({ subtree: true }).length === 0 && [...e.querySelectorAll('.you-lead, .you-lead *, .you-card, .you-card *')].every(x => getComputedStyle(x).animationName === 'none')))
// A new account.
const empty = await start(390, 844, { wellness_checkins: [], wellness_episodes: [], time_logs: [] })
ok('with nothing recorded it says so plainly', /Nothing stands out yet\.\s+I’m getting to know your days\./.test(await empty.getByTestId('portrait-lead').innerText()) && await empty.getByTestId('you-days').count() === 0)
await shot(empty, 'you-390-empty', false)
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
