// Real-browser test of the label chain: can a label be dragged up or down it,
// does the new order stick, and is it the same order everywhere labels appear?
//
// Sits alongside browser.test.mjs and serves the same built app; run both with
// `npm run test:browser`.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
const BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(4174, r))
const URL_ = `http://localhost:4174${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })

const NAMES = ['Lab', 'Class', 'Study', 'Meeting', 'Deadline']
const openSheet = async () => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.getByText('Add a task', { exact: false }).first().click()
  await page.waitForTimeout(400)
  await page.getByText('No label', { exact: false }).first().click()
  await page.waitForTimeout(300)
}
const chips = (names = NAMES) => page.$$eval('button', (bs, ns) => bs.map(b => b.textContent.trim().replace(/^✓ /, '')).filter(t => ns.includes(t)), names)
const stored = () => page.evaluate(() => { const k = Object.keys(localStorage).find(x => /(^|[_:])categories$/.test(x)); return JSON.parse(localStorage.getItem(k)) })

console.log('\n— Settings no longer has a copy of the labels —')
await page.goto(URL_, { waitUntil: 'networkidle' })
await page.waitForSelector('#root > *')
await page.getByTitle(/settings/i).first().click()
await page.getByTestId('settings-bar').waitFor()
eq('its bar holds these', (await page.getByTestId('settings-bar').locator('button').allInnerTexts()).map(t => t.trim()).filter(t => t !== 'Account'), ['Look', 'Reminders', 'Calendars', 'Connections', 'More'])
await page.getByRole('button', { name: 'Close settings' }).click()

console.log('\n— the task sheet: pick, and edit in the same row —')
await openSheet()
eq('the chain starts in the seeded order', (await chips()).slice(0, 4), ['Lab', 'Class', 'Study', 'Meeting'])
await page.getByRole('button', { name: 'Meeting', exact: true }).first().click()
await page.waitForTimeout(200)
eq('a plain tap still just picks the label',
  await page.$$eval('button', bs => bs.some(b => b.textContent.trim() === '✓ Meeting')), true)

await page.getByTestId('labels-edit').click()
await page.getByRole('button', { name: 'Edit Class', exact: true }).click()
const editor = page.getByTestId('label-editor')
await editor.getByLabel('Label name').fill('Seminar')
await editor.locator('input[type=color]').fill('#123456')
await editor.getByRole('button', { name: 'Save label' }).click()
await page.waitForTimeout(300)
const seminar = (await stored()).find(c => c.label === 'Seminar')
eq('a new name and color are saved on the same label', [seminar?.id, seminar?.color], ['class', '#123456'])
eq('the label it was editing was not picked', await page.$$eval('button', bs => bs.some(b => b.textContent.trim() === '✓ Seminar')), false)

await page.getByRole('button', { name: 'Edit Meeting', exact: true }).click()
await editor.getByRole('button', { name: 'Delete', exact: true }).click()
eq('one tap on Delete asks first', (await stored()).some(c => c.id === 'meeting'), true)
await editor.getByRole('button', { name: 'Yes, delete it' }).click()
await page.waitForTimeout(300)
eq('the second deletes it', (await stored()).some(c => c.id === 'meeting'), false)
await page.getByRole('button', { name: 'Undo', exact: false }).last().click()
await page.waitForTimeout(400)
const back = (await stored()).find(c => c.id === 'meeting')
eq('Undo puts it back in its place', [back?.label, back?.sortOrder], ['Meeting', 3])
await page.getByTestId('labels-edit').click()
await page.getByRole('button', { name: 'Lab', exact: true }).first().click()
await page.waitForTimeout(150)
eq('after Done editing a tap picks again', await page.$$eval('button', bs => bs.some(b => b.textContent.trim() === '✓ Lab')), true)

console.log('\n— a saved task: press and hold a chip to carry it —')
await page.goto(URL_, { waitUntil: 'networkidle' })
await page.waitForSelector('#root > *')
await page.locator('.today-fab').click()
await page.waitForTimeout(250)
await page.getByTestId('saved-open').first().click()
await page.waitForTimeout(400)
await page.getByTestId('saved-new').click()
await page.waitForTimeout(400)
await page.getByRole('dialog', { name: 'Edit task' }).getByText('No label', { exact: false }).click()
await page.waitForTimeout(300)
const chipBox = (name) => page.getByRole('button', { name, exact: true }).first().boundingBox()
const held = await chipBox('Study'), onto = await chipBox('Lab')
await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2)
await page.mouse.down()
await page.waitForTimeout(400)             // hold still, so the drag arms
await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 14 })
await page.mouse.up()
await page.waitForTimeout(300)
const menuChips = await page.$$eval('button', bs => bs.map(b => b.textContent.trim()))
eq('the held chip took the slot it was dropped on',
  menuChips.indexOf('Study') >= 0 && menuChips.indexOf('Study') < menuChips.indexOf('Lab'), true)
eq('carrying a chip did not also select it', menuChips.includes('✓ Study'), false)

await openSheet()
const chain = await chips()
eq('a new task shows the same order after a reload', chain.indexOf('Study') < chain.indexOf('Lab'), true)

// On a phone: Settings scrolls by itself, and the page behind it stays put.
const phone = await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true })
const p = await phone.newPage()
await p.goto(URL_, { waitUntil: 'networkidle' })
await p.getByRole('button', { name: 'Settings', exact: true }).first().dispatchEvent('click')
await p.getByTestId('settings-bar').waitFor(); await p.waitForTimeout(400)
eq('every section fits in the bar, none hidden behind Done', await p.getByTestId('settings-bar').evaluate(e => e.scrollWidth <= e.clientWidth), true)
const cdp = await phone.newCDPSession(p)
const behind = await p.evaluate(() => scrollY)
await cdp.send('Input.synthesizeScrollGesture', { x: 190, y: 400, yDistance: 300 })
await cdp.send('Input.synthesizeScrollGesture', { x: 190, y: 600, yDistance: -300 })
await p.waitForTimeout(300)
eq('a swipe scrolls Settings', await p.getByTestId('settings-scroll').evaluate(e => e.scrollTop > 100), true)
await p.getByTestId('settings-bar').getByText('Reminders').click(); await p.waitForTimeout(200)
eq('the next section opens at its top', await p.getByTestId('settings-scroll').evaluate(e => e.scrollTop), 0)
// Signed in, the bar also has Account.
eq('the bar still fits with Account in it', await p.getByTestId('settings-bar').evaluate(e => { const b = e.children[0].cloneNode(true); b.lastChild.textContent = 'Account'; e.append(b); const ok = e.scrollWidth <= e.clientWidth; b.remove(); return ok }), true)
eq('and not the page behind', await p.evaluate(() => scrollY), behind)
if (process.env.SHOTS_DIR) {
  const shot = n => p.screenshot({ path: `${process.env.SHOTS_DIR}/${n}.png` })
  await p.getByTestId('settings-scroll').evaluate(e => { e.scrollTop = 0 }); await p.waitForTimeout(500); await shot('look')
  await p.getByText('Desktop', { exact: true }).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await shot('look-bg')
  for (const n of ['Reminders', 'Calendars', 'More']) { await p.getByTestId('settings-bar').getByText(n).click(); await p.waitForTimeout(400); await shot(n) }
  await p.getByRole('button', { name: 'Close settings' }).click(); await p.locator('.today-fab').click(); await p.waitForTimeout(300); await shot('fab')
  await page.setViewportSize({ width: 393, height: 760 }); await openSheet().catch(() => {}); 
  await page.getByTestId('labels-edit').click(); await page.getByRole('button', { name: 'Edit Study', exact: true }).click(); await page.waitForTimeout(300)
  await page.screenshot({ path: `${process.env.SHOTS_DIR}/labels.png` })
}

eq('no uncaught errors', errors, [])

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
