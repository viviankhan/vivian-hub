import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4286, strictPort: true } })
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await page.goto('http://127.0.0.1:4286/bloom/', { waitUntil:'domcontentloaded' })
  await page.evaluate(async () => {
    const now = new Date()
    const tomorrow = now
    const date = [tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate()].map((x, i) => String(x).padStart(i ? 2 : 4, '0')).join('-')
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('bloom-assistant-queue', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath:'id' })
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction('items', 'readwrite')
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
      const task = { kind:'create', isMeeting:true, date, time:'12:15', durationMins:45, fixed:true }
      tx.objectStore('items').put({
        id:'venue-fixture', command:'Add today’s sample conference', createdAt:Date.now(), status:'ready', photos:[],
        plan: { actions:[
          { ...task, title:'An abstract with no venue', description:'Presenter: Ada, Example University' },
          { ...task, title:'Hybrid panel', time:'14:00', description:'Locations:\nHall B\nAnnex F\nJoin: https://meet.google.com/abc-defg-hij' },
          { ...task, title:'Registration workshop', time:'16:00', description:'Registration: https://example.zoom.us/webinar/register/WN_Fixture' },
        ] },
      })
    })
    db.close()
  })
  await page.goto('http://127.0.0.1:4286/bloom/?assistant=queue', { waitUntil:'domcontentloaded' })
  const warning = page.getByRole('button', { name: /No room or join link in this suggestion/ })
  await warning.first().waitFor({ timeout: 10000 })
  assert.equal(await warning.count(), 2)
  assert.ok((await warning.first().boundingBox()).height >= 44)
  await page.getByText('Hall B', { exact: false }).first().waitFor()
  await warning.first().click()
  const note = page.getByPlaceholder('Notes, room, or joining link')
  await note.fill('In person: Room 204\nPresenter: Ada, Example University')
  await page.getByRole('button', { name:'Done', exact:true }).click()
  assert.equal(await warning.count(), 1)
  await page.getByRole('button', { name:'Accept 3 changes', exact:true }).click()
  await page.waitForFunction(() => {
    const rows = JSON.parse(localStorage.getItem('vivian_commitments') || '[]')
    const meta = JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}')
    return rows.some(c => c.text === 'An abstract with no venue' && meta[c.id]?.description?.includes('In person: Room 204')) &&
      rows.some(c => c.text === 'Hybrid panel' && meta[c.id]?.description?.includes('https://meet.google.com/abc-defg-hij'))
  })
  async function readHeader(title, expected) {
    await page.goto('http://127.0.0.1:4286/bloom/', {waitUntil:'domcontentloaded'})
    const id = await page.evaluate(text => JSON.parse(localStorage.getItem('vivian_commitments')).find(r => r.text === text)?.id, title)
    const skip = page.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
    if (await skip.isVisible()) await skip.click()
    await page.locator('[data-task-row="' + id + '"]').getByText(title,{exact:true}).first().click({timeout:5000})
    const header = page.getByTestId('task-venue')
    await header.waitFor({timeout:5000})
    if (expected.place) assert.match(await header.innerText(), expected.place)
    if (expected.join) assert.equal(await header.getByTestId('task-join').getAttribute('href'), expected.join)
    else assert.equal(await header.getByTestId('task-join').count(), 0)
    if (expected.registration) assert.equal(await header.getByTestId('task-register').getAttribute('href'), expected.registration)
  }
  await readHeader('An abstract with no venue', {place:/Where: Room 204/})
  await readHeader('Hybrid panel', {place:/Where: Hall B, Annex F/, join:'https://meet.google.com/abc-defg-hij'})
  await readHeader('Registration workshop', {registration:'https://example.zoom.us/webinar/register/WN_Fixture'})
  console.log('PASS: preview warnings, edit, save and reload three event headers with room, join and registration distinguished')
} finally {
  await browser.close()
  await new Promise(r => server.httpServer.close(r))
}
