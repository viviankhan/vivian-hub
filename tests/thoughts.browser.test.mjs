// The Thoughts board: photos on a sticky note, and folders pinned to the board
// that open onto the notes placed inside.

import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/vivian-hub/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4215, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS

// A 1×1 PNG, as a picked file.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const pic = (name) => ({ name, mimeType: 'image/png', buffer: PNG })

const ctx = await browser.newContext({ viewport:{ width:430, height:900 }, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))
await page.goto(`http://localhost:4215${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [])
  set('thoughts', [
    { id:'th-1', text:'Buy pipette tips', createdAt:'2026-11-30T15:00:00.000Z', x:5, y:5, rot:0, color:'#FEF3B0', scheduled:false },
    { id:'th-2', text:'Gating idea for CD5', createdAt:'2026-11-30T16:00:00.000Z', x:50, y:40, rot:0, color:'#C9E7F7', scheduled:false },
  ])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
await page.locator('button:visible', { hasText: /^Thoughts$/ }).first().click(); await page.waitForTimeout(500)
const store = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const has = (t) => page.evaluate((t) => document.body.innerText.includes(t), t)

console.log('\n— photos —')
{
  ok('old notes still show', await has('Buy pipette tips') && await has('Gating idea for CD5'))
  // Compose a note with a photo.
  await page.locator('.photo-picker input[type=file]').first().setInputFiles([pic('a.png')]); await page.waitForTimeout(500)
  await page.getByPlaceholder("What's on your mind?").fill('Western blot result')
  await page.getByText('+ Pin it').click(); await page.waitForTimeout(500)
  let th = await store('thoughts')
  const n = th.find(t => t.text === 'Western blot result')
  ok('the new note keeps a photo id, not the image', n && n.photos?.length === 1 && /^wp-/.test(n.photos[0]) && !JSON.stringify(th).includes('data:image'), JSON.stringify(n))
  const row = await store('wellness_photo_' + n.photos[0])
  ok('the image is stored in a row of its own', !!row && /^data:image\/jpeg/.test(row.data))
  ok('its thumbnail shows on the note', await page.locator('.thought-photos img').count() === 1)
  // Add a photo to a note that was already there.
  const old = page.locator('div', { hasText: /^Buy pipette tips$/ }).locator('xpath=..')
  await old.locator('input[type=file]').setInputFiles([pic('b.png')]); await page.waitForTimeout(600)
  th = await store('thoughts')
  ok('a photo can be added to an existing note', th.find(t => t.id === 'th-1').photos?.length === 1)
  // Tap a thumbnail → full size.
  await page.locator('.thought-photos img').first().click(); await page.waitForTimeout(300)
  ok('tapping a photo opens it full size', await page.locator('.photo-lightbox img').count() === 1)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/lightbox.png` })
  await page.locator('.photo-lightbox-x').click(); await page.waitForTimeout(200)
}

console.log('\n— folders —')
{
  page.once('dialog', d => d.accept('Lab ideas'))
  await page.getByText('📁 New folder').click(); await page.waitForTimeout(400)
  let fs = await store('thought_folders')
  ok('a folder is pinned to the board', fs?.length === 1 && fs[0].name === 'Lab ideas' && await has('Lab ideas') && await has('0 notes'))
  // File a note with the 📁 button.
  const note = page.locator('div', { hasText: /^Gating idea for CD5$/ }).locator('xpath=..')
  await note.getByTitle('Move to a folder').click(); await page.waitForTimeout(300)
  await page.getByRole('dialog', { name: 'Move to a folder' }).getByText('Lab ideas').click(); await page.waitForTimeout(400)
  let th = await store('thoughts')
  ok('the note goes into the folder', th.find(t => t.id === 'th-2').folderId === fs[0].id)
  ok('and leaves the board', !(await has('Gating idea for CD5')) && await has('1 note'))
  // Drag another note onto the folder.
  const tile = page.locator('[data-folder-id]')
  const drag = page.locator('div', { hasText: /^Buy pipette tips$/ }).first()
  const a = await drag.boundingBox(), b = await tile.boundingBox()
  await page.mouse.move(a.x + 10, a.y + 5); await page.mouse.down()
  await page.mouse.move(a.x + 40, a.y + 40, { steps: 4 })
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400)
  th = await store('thoughts')
  ok('dragging a note onto a folder files it', th.find(t => t.id === 'th-1').folderId === fs[0].id, JSON.stringify(th.find(t => t.id === 'th-1')))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/board.png` })
  // Search from the board looks inside folders.
  await page.getByPlaceholder('Search thoughts…').fill('gating'); await page.waitForTimeout(300)
  ok('search finds a note inside a folder', await has('Gating idea for CD5'))
  await page.getByPlaceholder('Search thoughts…').fill(''); await page.waitForTimeout(200)
  // Open the folder with a tap.
  await tile.click(); await page.waitForTimeout(400)
  ok('tapping the folder opens its notes', await has('← Board') && await has('Gating idea for CD5') && await has('Buy pipette tips') && !(await has('Western blot result')))
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/folder.png` })
  // A note pinned while inside lands inside.
  await page.getByPlaceholder(/Add a note to Lab ideas/).fill('Titrate CD19'); await page.getByText('+ Pin it').click(); await page.waitForTimeout(300)
  th = await store('thoughts')
  ok('a note added inside a folder stays in it', th.find(t => t.text === 'Titrate CD19').folderId === fs[0].id)
  // Take one back out.
  await page.locator('div', { hasText: /^Titrate CD19$/ }).locator('xpath=..').getByTitle('Move to a folder').click(); await page.waitForTimeout(300)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/move.png` })
  await page.getByText('The board (out of its folder)').click(); await page.waitForTimeout(300)
  th = await store('thoughts')
  ok('a note can be moved back to the board', !th.find(t => t.text === 'Titrate CD19').folderId)
  // Delete the folder: the notes come back.
  page.once('dialog', d => d.accept())
  await page.getByText('Delete folder').click(); await page.waitForTimeout(400)
  th = await store('thoughts'); fs = await store('thought_folders')
  ok('deleting a folder puts its notes back on the board', fs.length === 0 && th.length === 4 && th.every(t => !t.folderId) && await has('Gating idea for CD5'))
}

console.log('\n— removing —')
{
  let th = await store('thoughts')
  const pid = th.find(t => t.id === 'th-1').photos[0]
  page.once('dialog', d => d.accept())
  await page.locator('div', { hasText: /^Buy pipette tips$/ }).locator('xpath=..').getByTitle('Remove', { exact: true }).click(); await page.waitForTimeout(400)
  th = await store('thoughts')
  ok('removing a note removes its photo too', !th.find(t => t.id === 'th-1') && (await store('wellness_photo_' + pid)) == null)
}
ok('no page errors', errors.length === 0, errors.join(' | '))

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
