// The blob's menu on Today and on a past day: two or three round buttons in the
// theme's colour, and nothing else.
//   node tests/blob.browser.test.mjs        SHOTS=<dir> also takes pictures
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBlobMenu } from './_blobMenu.mjs'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type':'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return }
  res.writeHead(200, { 'Content-Type':TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${server.address().port}${BASE}`, SHOTS = process.env.SHOTS || ''

let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = []
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path:`${SHOTS}/${name}.png` }) } }

const DAY = '2026-12-10', PAST = '2026-12-09'
const task = (id, text, date, time, durationMins, done = false) => ({ id, text, date, time, durationMins, done, cat:'' })
const TASKS = [
  task('c-1', 'Breakfast', DAY, '08:00', 30, true), task('c-2', 'Reading group', DAY, '09:30', 60, true),
  task('c-3', 'Laundry', DAY, '12:30', 90), task('c-4', 'Walk', DAY, '15:00', 45), task('c-5', 'Dinner', DAY, '18:30', 60),
  task('p-1', 'Breakfast', PAST, '08:00', 30, true), task('p-2', 'Library', PAST, '10:00', 120, true), task('p-3', 'Dinner', PAST, '18:00', 60, true),
]
const MIND = { morning:false, goodnight:true, care:false, askCheckins:false, askMissed:false, askLate:false, askLateNights:false, askBody:false, askApps:false }
async function open({ width = 390, height = 844, checkins = [], episodes = [], mind = {} } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, deviceScaleFactor:SHOTS ? 2 : 1, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:new Date(2026, 11, 10, 13, 12) })
  await page.addInitScript(({ TASKS, MIND, checkins, episodes, mind }) => {
    if (localStorage.getItem('__seeded')) return
    localStorage.setItem('__seeded', '1')
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', TASKS); set('wellness_checkins', checkins); set('wellness_episodes', episodes)
    set('wellness_mind', { since:Date.now(), rules:MIND, ...mind })
  }, { TASKS, MIND, checkins, episodes, mind })
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.waitForSelector('.rail-blob', { timeout:30000 }); await page.waitForTimeout(1200)
  return { ctx, page }
}
const settle = async (page) => { await page.clock.runFor(600); await page.waitForTimeout(400) }
const toPast = async (page) => { await page.locator(`[data-daykey="${PAST}"]`).click(); await settle(page) }
const middle = (page) => page.locator('.rail-blob-btn').evaluate(b => { const r = b.getBoundingClientRect(); return Math.round(r.top + r.height / 2) })
// Everything wrong with the open menu, in words.
const menuFaults = (page) => page.evaluate(() => {
  const out = [], bubs = [...document.querySelectorAll('.rail-bub')], at = b => b.getBoundingClientRect()
  for (const b of bubs) {
    const r = at(b), name = b.textContent
    if (r.width < 44 || r.height < 44) out.push(`${name} is ${r.width}x${r.height}`)
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${name} is off the screen`)
    if (![[.5, .5], [.5, .1], [.5, .9], [.1, .5], [.9, .5]].every(([x, y]) => b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)))) out.push(`${name} is covered`)
    for (const o of [...bubs, document.querySelector('.rail-anchor-blob')]) if (o !== b) {
      const q = at(o); if (Math.hypot(q.x + q.width / 2 - r.x - r.width / 2, q.y + q.height / 2 - r.y - r.height / 2) < (q.width + r.width) / 2) out.push(`${name} touches ${o.textContent || 'the blob'}`)
    }
    if (!b.getAttribute('aria-label')) out.push(`${name} has no label`)
  }
  const look = b => { const c = getComputedStyle(b), i = getComputedStyle(b.querySelector('svg')); return [c.backgroundColor, c.color, i.color, c.width, c.height].join() }
  if (new Set(bubs.map(look)).size !== 1) out.push('not alike: ' + bubs.map(look).join(' | '))
  // Nothing in the menu but the blob, its film and the buttons.
  const rest = [...document.querySelectorAll('.rail-anchor > *')].filter(e => !e.matches('.rail-bub, .rail-anchor-blob'))
  if (rest.length) out.push('also there: ' + rest.map(e => e.className).join())
  const said = document.querySelector('.rail-overlay').textContent.trim()
  if (said !== bubs.map(b => b.textContent).join('')) out.push('says: ' + said)
  if (document.documentElement.scrollWidth > innerWidth) out.push('runs off sideways')
  return out
})
const words = (page) => page.locator('.rail-bub').allInnerTexts().then(t => t.map(x => x.trim()).join())
const noClock = (page) => page.evaluate(() => !document.querySelector('.rail-clock, .rail-clockface, .guide-dial, .rail-say, .rail-blob-flash, .rail-nudge') && !/streak|hold me|timed mode|logged right now|done today/i.test(document.body.innerText))

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width}px —`)
  const { ctx, page } = await open({ width })
  await openBlobMenu(page); await settle(page)
  ok('mood, sleep and food, and nothing else', await words(page) === 'mood,sleep,food', await words(page))
  let bad = await menuFaults(page); ok('all alike, 44 px or more, whole and clear', !bad.length, bad.join(' | '))
  ok('no clock, streak or speech', await noClock(page))
  const wide = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.rail-bub')].map(b => b.getBoundingClientRect().right)))
  ok('it keeps to the left edge, off the day', wide <= 140, wide)
  await shot(page, `${width}-1-menu-mid`)
  // A different theme colour reaches every button.
  const icon = () => page.locator('.rail-bub svg').evaluateAll(s => [...new Set(s.map(x => getComputedStyle(x).color))].join())
  const before = await icon(); await page.evaluate(() => document.documentElement.style.setProperty('--teal', 'rgb(180, 20, 90)'))
  ok('the icons follow the theme', before !== 'rgb(180, 20, 90)' && await icon() === 'rgb(180, 20, 90)', `${before} → ${await icon()}`)
  await page.evaluate(() => document.documentElement.style.removeProperty('--teal'))
  await page.locator('.rail-film').click({ position:{ x:width - 10, y:10 } })
  // Low down, just over the bottom bar (the screen is cut short under the blob).
  await page.setViewportSize({ width, height:await middle(page) + 80 }); await page.waitForTimeout(300)
  await openBlobMenu(page); await settle(page)
  bad = await menuFaults(page); ok(`near the foot (${await page.evaluate(() => innerHeight) - await middle(page)} px up) too`, !bad.length, bad.join(' | '))
  await shot(page, `${width}-2-menu-low`)
  await page.locator('.rail-film').click({ position:{ x:width - 10, y:10 } })
  await page.setViewportSize({ width, height:844 })
  await toPast(page)
  ok('a past day has the ordinary blob', await page.locator('.rail-blob.past svg').count() === 1 && await noClock(page))
  await page.getByRole('button', { name:'Log something for yesterday' }).click(); await settle(page)
  ok('with mood and food', await words(page) === 'mood,food', await words(page))
  bad = await menuFaults(page); ok('whole and clear there too', !bad.length, bad.join(' | '))
  await shot(page, `${width}-3-menu-past`)
  await ctx.close()
}

console.log('\n— holding the blob is only a slow tap —')
{
  const { ctx, page } = await open()
  await page.locator('.rail-blob-btn').scrollIntoViewIfNeeded(); const b = await page.locator('.rail-blob-btn').boundingBox()
  await page.mouse.move(b.x + 27, b.y + 27); await page.mouse.down(); await page.clock.runFor(900); await page.mouse.up(); await settle(page)
  ok('it opens the same menu, with no mode', await words(page) === 'mood,sleep,food' && await noClock(page), JSON.stringify([b, await words(page), await page.locator('.rail-bub').count()]))
  await ctx.close()
}

console.log('\n— from the keyboard —')
{
  const { ctx, page } = await open()
  await page.locator('.rail-blob-btn').focus(); await page.keyboard.press('Enter'); await settle(page)
  ok('the first button has the focus', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Log mood and health')
  await page.keyboard.press('Tab')
  ok('Tab goes to the next', await page.evaluate(() => document.activeElement?.dataset.testid) === 'rail-sleep-now')
  await page.keyboard.press('Escape'); await settle(page)
  ok('Escape closes it, and the blob has the focus again', await page.locator('.rail-bub').count() === 0 && await page.evaluate(() => document.activeElement?.className) === 'rail-blob-btn')
  await ctx.close()
}

ok('no errors on the page', !errors.length, errors.join(' | '))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
