// Real staged food flow with synthetic photos, no signed-in or remote data.
import { chromium } from 'playwright'
import { readFoodEntries } from '../src/lib/foodIntake.js'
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
await new Promise(r => server.listen(4337, r))
const CAMERA = ['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']
const browser = await chromium.launch({ args: CAMERA, ...(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {}) })
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, serviceWorkers: 'block' })
await ctx.grantPermissions(['camera'], {origin:'http://localhost:4337'})
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))

const url = `http://localhost:4337${BASE}`
const read = (key) => page.evaluate(key => JSON.parse(localStorage.getItem('vivian_' + key) || 'null'), key)
const entries = async () => Object.values(readFoodEntries(await read('wellness_food_intake')))
const devicePhotos = () => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('bloom-offline', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result
    const tx = db.transaction('cache', 'readonly')
    const get = tx.objectStore('cache').get('local:device-only:food-photo-drafts')
    tx.oncomplete = () => { db.close(); resolve(get.result?.value || {}) }
    tx.onerror = () => { db.close(); reject(tx.error) }
  }
}))
const requests = []
const nav = (name) => page.getByRole('button',{name,exact:true}).first().tap()
const fixture = async (words) => Buffer.from(await page.evaluate(words => {
  const canvas = document.createElement('canvas')
  canvas.width = 1100; canvas.height = 570
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = '38px sans-serif'; ctx.fillStyle = '#111'
  words.forEach((line, index) => ctx.fillText(line, 40, 62+76*index))
  return canvas.toDataURL('image/png').split(',')[1]
}, words), 'base64')
await ctx.route('**/*', async route => {
  const req = route.request()
  if (!req.url().startsWith('http://localhost:4337/')) { await route.abort(); return }
  requests.push({ url: req.url(), method: req.method(), body: req.postData() })
  await route.continue()
})

try {
  await page.goto(url, { waitUntil:'networkidle' })
  async function openFood() {
    await page.getByTestId('fab-more').click()
    await page.getByRole('button',{name:'Log food',exact:true}).click()
    await page.getByRole('dialog',{name:'Food log'}).waitFor()
  }
  await openFood()
  const log = page.getByRole('dialog',{name:'Food log'})
  await log.getByText('Add a food photo',{exact:true}).click()
  await log.getByLabel('Food image file').setInputFiles({ name:'synthetic-food.png', mimeType:'image/png', buffer:await fixture(['Yogurt','Nutrition Facts', 'Calories 180', 'Total fat 4g']) })
  await log.getByRole('img',{name:'Food photo preview'}).waitFor()
  ok('import is called photo added; no eaten time invented', await log.getByText(/Photo added/).isVisible() && !(await log.getByLabel('When eaten').inputValue()))
  await log.getByText('Photo time saved. Eating is not recorded.',{exact:true}).waitFor()
  const capture = (await entries())[0]
  ok('receiving a photo quietly keeps timestamp without guessing food', capture?.photoAt != null && capture?.foodNameMissing === true && capture?.eatenAt == null)
  await log.getByLabel('Food',{exact:true}).fill('Greek yogurt')
  await log.getByLabel('Meal type').selectOption('lunch')
  await log.getByRole('button',{name:'Save photo note without confirming'}).click()
  await log.getByText('Photo time saved. Eating is not recorded.',{exact:true}).waitFor()
  const before = await entries()
  ok('pending record stores only metadata and no consumption assertion', before.length === 1 && before[0].id === capture.id && before[0].eatenAt == null && before[0].photoSource === 'import' && !JSON.stringify(before).includes('data:image'))
  await log.getByRole('button',{name:'Close',exact:true}).click()
  await page.reload({waitUntil:'networkidle'})
  await openFood()
  await log.getByText('Recent food entries',{exact:true}).click()
  await log.getByRole('button',{name:/Greek yogurt.*not confirmed/}).click()
  ok('reopening the photo keeps the same selected meal type and leaves time unconfirmed', await log.getByLabel('Meal type').inputValue() === 'lunch' && !(await log.getByLabel('When eaten').inputValue()))
  await log.getByRole('button',{name:'Save eaten food'}).click()
  await log.getByText(/Choose when you ate/).waitFor()
  ok('confirming fails until the user supplies an eaten time', (await entries())[0].eatenAt == null)
  await log.getByText('Add a food photo',{exact:true}).click()
  await log.getByRole('img',{name:'Food photo preview'}).waitFor()
  ok('exact pending ID and photo timestamp restore only the same-device bytes on reload', (await devicePhotos())[capture.id]?.photoAt === capture.photoAt)
  await log.getByRole('button',{name:'Now',exact:true}).click()
  await log.getByText('Amount and package label (optional)',{exact:true}).click()
  await log.getByLabel('Label servings eaten').fill('1/2')
  await log.getByRole('button',{name:'Read label from this photo'}).click()
  await log.getByText(/Suggested from the image/).waitFor({timeout:48000})
  ok('real label OCR produces a suggestion, not a calorie assertion', await log.getByLabel('Calories per serving',{exact:true}).inputValue() === '180' && !(await log.getByRole('checkbox',{name:/I checked the package/}).isChecked()) && await log.getByText(/Unknown if/).isVisible())
  await log.getByRole('checkbox',{ name:/I checked the package/ }).check()
  await log.getByText('About 90 kcal (package label × servings).',{exact:true}).waitFor()
  await log.getByRole('button',{name:'Save eaten food'}).click()
  await log.getByText('Food saved as eaten.',{exact:true}).waitFor()
  const after = await entries()
  ok('confirmed intake updates that record, keeps photo metadata, and stores sourced portion facts', after.length === 1 && after[0].id === before[0].id && after[0].photoAt === before[0].photoAt && Number.isFinite(after[0].eatenAt) && after[0].slot === 'lunch' && after[0].servings === .5 && after[0].labelKcal === 180 && after[0].labelSource === 'package-confirmed')
  ok('confirming food clears local bytes while keeping meal evidence', !(await devicePhotos())[capture.id])
  if (!await log.getByRole('button',{name:'Open food camera'}).isVisible()) await log.getByText('Add a food photo',{exact:true}).click()
  await log.getByRole('button',{name:'Open food camera'}).click()
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
  await log.getByRole('button',{name:'Take photo',exact:true}).click()
  await log.getByText('Photo time saved. Eating is not recorded.',{exact:true}).waitFor()
  const cameraRecord = (await entries()).find(r=>r.photoSource==='camera')
  ok('live shutter records actual capture time separately and never auto-confirms', cameraRecord?.photoAt != null && cameraRecord?.eatenAt == null && !(await log.getByLabel('When eaten').inputValue()))
  ok('camera bytes are stored for pending review only on this device', !!(await devicePhotos())[cameraRecord.id]?.data)
  await log.getByRole('button',{name:'Remove photo from this device'}).click()
  await log.getByText('Photo removed. The timestamp stays in this food entry.',{exact:true}).waitFor()
  ok('explicit image removal keeps exactly its timestamp and clears the cache', !(await devicePhotos())[cameraRecord.id] && (await entries()).find(r=>r.id===cameraRecord.id)?.photoAt === cameraRecord.photoAt)
  await log.getByRole('button',{name:'Remove pending photo note'}).click()
  await log.getByRole('button',{name:'Confirm removal'}).click()
  await log.getByText('Pending photo note removed.',{exact:true}).waitFor()
  ok('removing the pending capture leaves confirmed food untouched', (await entries()).length === 1 && (await entries())[0].eatenAt != null)
  // Simulate private-mode/quota failure for bytes only. The pending metadata
  // still saves, and UI does not pretend the image can reopen.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(row,key) {
      if (typeof key === 'string' && key.endsWith(':device-only:food-photo-drafts'))
        throw new DOMException('Fixture quota exhausted', 'QuotaExceededError')
      return put.call(this,row,key)
    }
  })
  if (!await log.getByRole('button',{name:'Open food camera'}).isVisible()) await log.getByText('Add a food photo',{exact:true}).click()
  await log.getByLabel('Food image file').setInputFiles({ name:'quota.png', mimeType:'image/png', buffer:await fixture(['Yogurt']) })
  await log.getByText('Photo time saved. This device couldn’t keep the image for later.',{exact:true}).waitFor()
  const quotaPending = (await entries()).find(r=>r.eatenAt==null)
  ok('quota failure is disclosed without losing a pending timestamp or inventing food', Number.isFinite(quotaPending?.photoAt) && !(await devicePhotos())[quotaPending.id])
  ok('no network upload or page errors', requests.every(r => r.method === 'GET' && !r.body) && errors.length === 0, errors.join(' | '))
} finally { await ctx.close(); await browser.close(); server.close() }
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
