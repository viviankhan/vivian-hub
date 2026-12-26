// Photos as round icons: a meal on the timeline and a task's own photo, how one
// is moved, and what shows with no photo. Drawn pictures; nothing leaves the
// machine. SHOT_DIR=... keeps screenshots.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tapLogFood, tapPhoto } from './_blobMenu.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url)), base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target = resolve(dist, path.slice(base.length)), file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type':mime[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`, SHOTS = process.env.SHOT_DIR
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (name, yes, got = '') => { if (yes) { pass++; console.log('  ok', name) } else { fail++; console.log('  FAIL', name, got) } }
const errors = [], sent = []
const T = (h, m = 0) => new Date(2026, 11, 18, h, m).getTime()
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block', deviceScaleFactor:SHOTS ? 2 : 1 })
await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(origin) || /^(blob|data):/.test(u)) return r.continue(); if (r.request().method() !== 'GET') sent.push(u); return r.abort() })
const page = await ctx.newPage()
page.on('console', m => { if (process.env.LOUD && m.type() === 'error') console.log(m.text().slice(0, 500)) }); page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(8000)
await page.clock.install({ time:T(15, 40) })
await page.goto(origin + base, { waitUntil:'load' })
// A plate on the right of a plain table; side: a square, off to the left.
const draw = side => page.evaluate(side => {
  const c = document.createElement('canvas'); c.width = 800; c.height = 500
  const x = c.getContext('2d'), dot = (a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }
  x.fillStyle = side ? '#BFD4DA' : '#D9C7B0'; x.fillRect(0, 0, 800, 500)
  const at = side ? 200 : 590
  dot(at, 260, 170, '#fff'); dot(at, 260, 130, side ? '#E08A4C' : '#C94B3A'); for (let i = 0; i < 14; i++) dot(at - 70 + (i * 31) % 140, 195 + (i * 47) % 130, 16, i % 2 ? '#5C8F4B' : '#F2D25C')
  return c.toDataURL('image/jpeg', .85)
}, side)
const jpg = async side => ({ name:side ? 'b.jpg' : 'a.jpg', mimeType:'image/jpeg', buffer:Buffer.from((await draw(side)).split(',')[1], 'base64') })
const taskPic = await draw(true)
await page.evaluate(({ taskPic }) => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('wellness_mind', { since:1, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } })
  const meal = (id, food, h) => ({ id, food, foodNameMissing:false, slot:'breakfast', recordedAt:h, updatedAt:h, photoAt:null, photoSource:null, eatenAt:h, servings:null, labelKcal:null, servingSize:'', labelSource:null })
  set('wellness_food_intake', { soup:JSON.stringify(meal('soup', 'Lentil soup', new Date(2026, 11, 18, 10, 30).getTime())) })
  set('commitments', [['c0', 8, 'Bake bread'], ['c1', 13, 'Paint'], ['c2', 17, 'Walk']].map(([id, h, text]) => ({ id, text, date:'2026-12-18', time:`${String(h).padStart(2, '0')}:00`, durationMins:60 })))
  set('wellness_photo_pic1', { v:1, data:taskPic, ts:'2026-12-18T12:00:00Z' })
  set('day_notes', { '2026-12-18_c0':{ taskId:'c0', date:'2026-12-18', at:'2026-12-18T14:00:00Z', text:'', photos:['pic1'] } })
  set('recurring_tasks_v2', []); localStorage.setItem('vivian_last_tab', 'today')
}, { taskPic })
const settle = async (ms = 500) => { await page.clock.runFor(ms); await page.waitForTimeout(250) }
const shot = async name => { if (SHOTS) { await settle(); await page.screenshot({ path:`${SHOTS}/${name}.png` }) } }
const load = async () => { await page.reload({ waitUntil:'load' }); await page.locator('.rail-blob-btn').waitFor(); await settle(1500) }
const foods = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('vivian_wellness_food_intake'))).map(v => typeof v === 'string' ? JSON.parse(v) : v))
const note = id => page.evaluate(id => JSON.parse(localStorage.getItem('vivian_day_notes') || '{}')['2026-12-18_' + id], id)
const drag = async (dx, dy) => {
  const b = await page.getByTestId('face-view').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps:4 }); await page.mouse.up()
}
await load().catch(async e => { console.log(errors); if (SHOTS) await page.screenshot({ path:`${SHOTS}/stopped.png` }); process.exit(1) })
const meals = page.getByTestId('rail-food')
try {
  console.log('Meals')
  ok('a typed meal is on the timeline with an icon for the food', await meals.count() === 1 && await meals.locator('svg').count() === 1 && await meals.getAttribute('aria-label') === 'Lentil soup · 10:30 AM', await meals.getAttribute('aria-label'))
  await meals.click(); const sheet = page.locator('.food-sheet'); await sheet.waitFor()
  ok('tapping it opens that meal', await page.getByLabel('Food', { exact:true }).inputValue() === 'Lentil soup')
  await sheet.getByRole('button', { name:/close/i }).first().click(); await sheet.waitFor({ state:'detached' })

  await tapLogFood(page); await (await tapPhoto(page)).setFiles(await jpg(false)); await page.getByRole('button', { name:'Change photo' }).waitFor()
  await page.getByLabel('Food', { exact:true }).fill('Tomato salad')
  await page.getByRole('button', { name:/^Save/ }).click(); await sheet.waitFor({ state:'detached' }); await settle()
  const mine = async () => (await foods()).find(f => f.food === 'Tomato salad')
  const first = await mine()
  ok('a photo gives the meal its own small picture', !!first?.face && first.crop?.x > .6, JSON.stringify(first))
  const bubble = page.getByRole('button', { name:/^Tomato salad · / }), src = () => bubble.locator('img').getAttribute('src')
  await bubble.locator('img').waitFor(); const was = await src()
  ok('and it is small', was.length < 20000, was.length)
  await shot('1-today')
  await bubble.click({ force:true });   // it bobs above the blob, so it is never still
  await page.getByRole('button', { name:'Move photo' }).click()
  const move = page.getByRole('dialog', { name:'Move photo' }); await move.waitFor(); await settle(); await shot('2-move')
  const box = await move.boundingBox(); ok('the sheet fits the screen', box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844, JSON.stringify(box))
  await page.keyboard.press('Escape'); await move.waitFor({ state:'detached' }); ok('Escape closes only that', await sheet.isVisible())
  await page.getByRole('button', { name:'Move photo' }).click(); await move.waitFor(); await settle()
  await drag(90, 0); await move.getByLabel('Zoom').fill('0.6'); await move.getByRole('button', { name:'Done' }).click(); await move.waitFor({ state:'detached' })
  ok('nothing changes until Save', (await mine()).face === first.face)
  await page.getByRole('button', { name:'Save', exact:true }).click(); await sheet.waitFor({ state:'detached' }); await settle()
  const moved = await mine()
  ok('moved and zoomed, it is kept', moved.crop.x < first.crop.x && Math.abs(moved.crop.z - .52) < .02 && moved.face !== first.face && moved.eatenAt === first.eatenAt, JSON.stringify(moved))
  await settle(); ok('and the bubble shows it', await src() !== was)
  await page.getByRole('button', { name:'Undo' }).first().click(); await settle(); ok('Undo puts the first one back', (await mine()).face === first.face && await src() === was)
  await settle(130000); ok('its picture is still there later', !!(await page.evaluate(id => JSON.parse(localStorage.getItem('vivian_wellness_photo_' + id) || 'null'), first.face)))
  ok('and the unused one is gone', !(await page.evaluate(id => JSON.parse(localStorage.getItem('vivian_wellness_photo_' + id) || 'null'), moved.face)))
  await load(); await bubble.locator('img').waitFor(); ok('it is there after reopening Bloom', await src() === was)

  console.log('Tasks')
  const pillFace = page.getByTestId('task-pill').locator('img[data-photo-face]')
  await pillFace.first().waitFor(); ok('a task with a photo from its day shows it, and only that one', await pillFace.count() === 1)
  const before = await pillFace.getAttribute('src')
  await pillFace.scrollIntoViewIfNeeded(); await shot('5-task')
  await page.getByText('Bake bread', { exact:true }).first().click(); await page.getByTestId('day-note').scrollIntoViewIfNeeded()
  await page.getByTestId('day-note').getByRole('button', { name:'Move photo' }).click(); await move.waitFor(); await settle()
  await drag(-60, 0); await move.getByRole('button', { name:'Done' }).click(); await settle()
  ok('moved beside the photo', (await note('c0')).face?.id === 'pic1', JSON.stringify(await note('c0')))
  await shot('3-note'); await load(); await pillFace.first().waitFor(); ok('and the timeline follows', await pillFace.getAttribute('src') !== before)

  await page.getByText('Paint', { exact:true }).first().click(); await page.getByRole('button', { name:'Choose color and icon' }).click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Upload image').click()])
  await chooser.setFiles(await jpg(false)); await page.getByRole('button', { name:'Move photo' }).waitFor(); await settle(); await shot('4-icon')
  await page.getByRole('button', { name:'Move photo' }).click(); await move.waitFor(); await settle(); await drag(40, 0); await move.getByRole('button', { name:'Done' }).click(); await move.waitFor({ state:'detached' })
  ok('a photo picked as an icon can be moved too', await page.getByRole('button', { name:'Move photo' }).locator('img').count() === 1)
} catch (e) { ok('ran to the end', false, e.message.split('\n').slice(0, 4).join(' | ')); if (SHOTS) await page.screenshot({ path:`${SHOTS}/stopped.png` }) }
ok('no errors', !errors.length, errors.join(' | ')); ok('nothing was sent anywhere', !sent.length, sent.join(' '))
console.log(`${pass} passed, ${fail} failed`)
await browser.close(); server.close(); process.exit(fail ? 1 : 0)
