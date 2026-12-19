// Cover the normal Thoughts → complete → Timeline Edit flow on a phone viewport.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4329, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const url = `http://localhost:4329${BASE}`
const store = (k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const nav = (name) => page.getByRole('button',{name,exact:true}).first().tap()
try {
  await page.goto(url, { waitUntil:'networkidle' })
  await nav('Thoughts')
  const camera = page.locator('input[capture="environment"]')
  ok('camera has a single capture file source', await camera.count() === 1 && await camera.getAttribute('multiple') === null)
  await camera.setInputFiles({ name:'synthetic-email.png', mimeType:'image/png', buffer:PNG })
  await page.locator('.photo-picker img').waitFor()
  await page.getByText('+ Pin it').tap()
  const saved = (await store('thoughts'))[0]
  ok('photo-only thought pins a real photo', saved.photos.length === 1 && await page.locator('.thought-photos img').count() === 1)
  const complete = page.getByTitle('Mark completed', { exact:true })
  await complete.tap()
  await page.getByText('✓ Completed', { exact:true }).waitFor()
  ok('source photo remains available on Thoughts', await page.locator('.thought-photos img').count() === 1 && !!(await store('thoughts'))[0].completedAt)
  const tasks = (await store('commitments')).filter(t => t.text === 'Completed photo thought')
  const task = tasks[0]
  ok('exactly one completed dated task', tasks.length === 1 && task.done === true && !!task.date)
  const meta = (await store('commitment_meta'))[task.id]
  ok('retained photo is an independent copy with factual details', meta.thoughtPhotoIds[0] !== saved.photos[0] && meta.description.includes('1 original photo') && (await store('wellness_photo_' + meta.thoughtPhotoIds[0])).data === (await store('wellness_photo_' + saved.photos[0])).data)
  await page.reload({ waitUntil:'networkidle' })
  if (await page.getByRole('button',{name:'Timeline',exact:true}).count()) await nav('Timeline')
  else await nav('Today')
  await page.getByText('Completed photo thought', { exact:true }).first().tap()
  const section = page.getByRole('region', { name:'Thought attachments' })
  await section.locator('img').waitFor()
  ok('normal task editor shows the photo after reload', await section.locator('img').count() === 1)
  ok('normal task editor notes keep attachment context', (await page.getByPlaceholder('Add notes, details, anything to remember…').inputValue()).includes('1 original photo'))
  await section.locator('img').tap()
  await page.getByRole('dialog',{name:'Photo',exact:true}).waitFor()
  ok('photo opens instead of being a decorative icon', await page.getByRole('dialog',{name:'Photo',exact:true}).locator('img').count() === 1)
  // Another device still has the old board marker; retry must reuse the
  // existing task and its attachment, not create a second completion.
  await page.evaluate(id => {
    const k = 'vivian_thoughts'
    const thoughts = JSON.parse(localStorage.getItem(k))
    delete thoughts.find(note => note.id === id).completedAt
    localStorage.setItem(k, JSON.stringify(thoughts))
  }, saved.id)
  await page.reload({ waitUntil:'networkidle' })
  await nav('Thoughts')
  await complete.tap()
  await page.getByText('✓ Completed', { exact:true }).waitFor()
  ok('retry of a stale board marker preserves the record and attachment',
    (await store('commitments')).filter(t => t.id === task.id).length === 1 &&
    (await store('commitment_meta'))[task.id].thoughtPhotoIds[0] === meta.thoughtPhotoIds[0] &&
    (await store('log')).filter(e => e.storageKey === task.id).length === 1)
  // A photo row can be missing temporarily when syncing across devices.
  // The partial task must remain unchecked until retry can read the photo.
  await page.evaluate(() => {
    const k = 'vivian_thoughts'
    const thoughts = JSON.parse(localStorage.getItem(k))
    localStorage.setItem(k, JSON.stringify([{id:'th-missing',text:'Reply to email',photos:['wp-missing'],createdAt:new Date().toISOString(),x:5,y:5,rot:0,color:'#FEF3B0'}, ...thoughts]))
  })
  await page.reload({ waitUntil:'networkidle' })
  if (!await complete.count()) await nav('Thoughts')
  await complete.tap()
  await page.getByRole('alert').filter({hasText:'Could not complete this thought'}).waitFor()
  const lookup = async () => (await store('commitments')).filter(t => t.text === 'Reply to email')
  ok('missing photo does not log completion or remove the original',
    (await lookup()).length === 1 && (await lookup())[0].done === false &&
    !(await store('thoughts')).find(t => t.id === 'th-missing').completedAt)
  const row = await store('wellness_photo_' + saved.photos[0])
  await page.evaluate(row => localStorage.setItem('vivian_wellness_photo_wp-missing', JSON.stringify(row)), row)
  await page.reload({ waitUntil:'networkidle' })
  if (!await complete.count()) await nav('Thoughts')
  await complete.tap()
  await page.getByText('✓ Completed', { exact:true }).nth(1).waitFor()
  ok('retry attaches later-arriving photo to the same task',
    (await lookup()).length === 1 && (await lookup())[0].done === true &&
    (await store('commitment_meta'))[(await lookup())[0].id].thoughtPhotoIds.length === 1)
  ok('no page errors', errors.length === 0, errors.join(' | '))
} finally { await ctx.close(); await browser.close(); server.close() }
console.log(`
${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
