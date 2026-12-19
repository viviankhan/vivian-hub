// Exercise actual on-device OCR in Bloom with no third-party network.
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
await new Promise(r => server.listen(4330, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))

const url = `http://localhost:4330${BASE}`
const read = (key) => page.evaluate(key => JSON.parse(localStorage.getItem('vivian_' + key) || 'null'), key)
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
  if (!req.url().startsWith('http://localhost:4330/')) { await route.abort(); return }
  requests.push({ url: req.url(), method: req.method(), body: req.postData() })
  await route.continue()
})
try {
  await page.goto(url, { waitUntil:'networkidle' })
  await nav('Thoughts')
  const photo = page.locator('input[capture="environment"]')
  await photo.setInputFiles({ name:'sample-mail.png', mimeType:'image/png', buffer:await fixture([
    'From: Service Team',
    'Subject: Library orientation',
    'Bring your library card to the front desk.',
    'Orientation begins at 10:30 AM on Friday.',
  ]) })
  await page.locator('.photo-picker img').waitFor()
  const isOCR = r => /imageText|eng[.-]|tesseract-core|worker[.-]min/.test(r.url)
  ok('no text reader or model fetched until asked', !requests.some(isOCR))
  await page.getByRole('button',{name:'Read photo text'}).tap()
  const review = page.getByRole('textbox',{name:'Review text from the photo'})
  await review.or(page.getByRole('alert')).first().waitFor({timeout:47000})
  if (!(await review.isVisible())) throw new Error('OCR did not produce text: ' + await page.getByRole('alert').first().textContent() + ' ' + JSON.stringify(requests.map(r => r.url)) + ' ' + errors.join(' | '))
  const draft = await review.inputValue()
  ok('real OCR yields the subject as title and text from the image', draft.startsWith('Library orientation\n') && draft.includes('Bring your library card to the front desk.'), draft)
  ok('read did not create a thought or task', !(await read('thoughts'))?.length && !(await read('commitments'))?.length)
  ok('worker and model fetched from Bloom, with no request bodies', requests.some(r => /eng\.traineddata/.test(r.url)) && requests.some(r => /worker\.min/.test(r.url)) && requests.every(r => r.method === 'GET' && !r.body))
  await review.fill('Library orientation\n\nBring a library card Friday.')
  await page.getByRole('button',{name:'Use draft'}).tap()
  ok('review changes enter the draft without pinning it', !(await read('thoughts'))?.length && (await page.getByPlaceholder("What's on your mind?").inputValue()).includes('Bring a library card Friday.'))
  await page.getByText('+ Pin it').tap()
  await page.getByTitle('Mark completed',{exact:true}).tap()
  await page.getByText('✓ Completed',{exact:true}).waitFor()
  const saved = (await read('thoughts'))[0]
  const row = (await read('commitments')).find(t => t.text === 'Library orientation')
  const meta = (await read('commitment_meta'))[row?.id]
  ok('completed record keeps approved title, notes, and independent photo', row?.done === true && meta?.description.includes('Bring a library card Friday.') && saved.photos[0] !== meta?.thoughtPhotoIds[0])

  await photo.setInputFiles({ name:'blank.png', mimeType:'image/png', buffer:await fixture([]) })
  await page.locator('.photo-picker img').waitFor()
  await page.getByRole('button',{name:'Read photo text'}).tap()
  await page.getByRole('alert').filter({hasText:'No clear text found'}).waitFor({timeout:35000})
  ok('unreadable photo shows an actionable error and preserves the image', await page.locator('.photo-picker img').count() === 1 && await review.count() === 0)
  ok('no uncaught page errors', errors.length === 0, errors.join(' | '))
} finally { await ctx.close(); await browser.close(); server.close() }
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
