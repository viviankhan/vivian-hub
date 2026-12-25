// Typed food logging, label reading, and a photo note left from the earlier
// food log. Synthetic, no signed-in or remote data. New photos: foodPhoto.browser.test.mjs.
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
  // As the earlier version left it: a named photo, its picture on this device, not confirmed.
  const photoAt = Date.now() - 3600000
  await page.evaluate(async (photoAt) => {
    localStorage.setItem('vivian_wellness_food_intake', JSON.stringify({ old: JSON.stringify({ id:'old', food:'Greek yogurt', foodNameMissing:false, slot:'lunch', recordedAt:photoAt, updatedAt:photoAt, photoAt, photoSource:'import', eatenAt:null, servings:null, labelKcal:null, servingSize:'', labelSource:null }) }))
    const c = document.createElement('canvas'); c.width = c.height = 40
    await new Promise((done, bad) => { const o = indexedDB.open('bloom-offline', 1); o.onerror = bad; o.onsuccess = () => { const tx = o.result.transaction('cache', 'readwrite')
      tx.objectStore('cache').put({ __bloom:1, value:{ old:{ photoAt, data:c.toDataURL('image/jpeg'), expiresAt:photoAt + 6 * 86400000 } } }, 'local:device-only:food-photo-drafts'); tx.oncomplete = () => { o.result.close(); done() }; tx.onerror = bad } })
  }, photoAt)
  await page.reload({ waitUntil:'networkidle' })
  async function openFood() {
    await page.getByTestId('fab-more').click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button',{name:'Log food',exact:true}).click()])
    await page.getByRole('dialog',{name:'Food log'}).waitFor()
    return chooser
  }
  ok('Log food asks for a photo, with typing underneath', !!await openFood())
  const log = page.getByRole('dialog',{name:'Food log'})
  await log.getByText('Recent food entries',{exact:true}).click()
  await log.getByRole('button',{name:/Greek yogurt.*not confirmed/}).click()
  ok('an earlier photo note opens as it was, its time still not given', await log.getByLabel('Meal type').inputValue() === 'lunch' && !(await log.getByLabel('When eaten').inputValue()))
  await log.getByRole('img',{name:'Food photo preview'}).waitFor()
  await log.getByRole('button',{name:'Save eaten food'}).click()
  await log.getByText(/Choose when you ate/).waitFor()
  ok('it isn’t eaten until there is a time', (await entries())[0].eatenAt == null)
  await log.getByRole('button',{name:'Now',exact:true}).click()
  await log.getByText('Amount and package label (optional)',{exact:true}).click()
  await log.getByLabel('Label servings eaten').fill('1/2')
  await log.getByLabel('Package label photo').setInputFiles({ name:'label.png', mimeType:'image/png', buffer:await fixture(['Yogurt','Nutrition Facts','Calories 180','Total fat 4g']) })
  await log.getByText(/Suggested from the image/).waitFor({timeout:48000})
  ok('real label OCR produces a suggestion, not a calorie assertion', await log.getByLabel('Calories per serving',{exact:true}).inputValue() === '180' && !(await log.getByRole('checkbox',{name:/I checked the package/}).isChecked()) && await log.getByText(/Unknown if/).isVisible())
  await log.getByRole('checkbox',{ name:/I checked the package/ }).check()
  await log.getByText('About 90 kcal (package label × servings).',{exact:true}).waitFor()
  await log.getByRole('button',{name:'Save eaten food'}).click()
  await log.getByText('Food saved as eaten.',{exact:true}).waitFor()
  const after = await entries()
  ok('it is the same record, with its photo time and sourced portion', after.length === 1 && after[0].id === 'old' && after[0].photoAt === photoAt && Number.isFinite(after[0].eatenAt) && after[0].slot === 'lunch' && after[0].servings === .5 && after[0].labelKcal === 180 && after[0].labelSource === 'package-confirmed')
  ok('its picture is cleared from this device', !(await devicePhotos()).old)
  await log.getByRole('button',{name:'Close',exact:true}).click()
  await openFood()
  await log.getByLabel('Food',{exact:true}).fill('Toast'); await log.getByLabel('Meal type').selectOption('snack')
  await log.getByRole('button',{name:'Now',exact:true}).click(); await log.getByRole('button',{name:'Save eaten food'}).click()
  await log.getByText('Food saved as eaten.',{exact:true}).waitFor()
  const typed = (await entries()).find(r => r.food === 'Toast')
  ok('typed logging works as before', typed?.slot === 'snack' && typed.eatenAt > 0 && !typed.guess)
  await log.getByText('Recent food entries',{exact:true}).click(); await log.getByRole('button',{name:/^Toast/}).click()
  await log.getByRole('button',{name:'Remove food entry'}).click(); await log.getByRole('button',{name:'Confirm removal'}).click()
  await log.getByText('Food entry removed.',{exact:true}).waitFor()
  ok('removing it leaves the other', (await entries()).map(r => r.id).join() === 'old')
  ok('no network upload or page errors', requests.every(r => r.method === 'GET' && !r.body) && errors.length === 0, errors.join(' | '))
} finally { await ctx.close(); await browser.close(); server.close() }
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
