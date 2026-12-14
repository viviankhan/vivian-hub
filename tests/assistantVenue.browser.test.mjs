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
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12)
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
          { ...task, title:'Hybrid panel', time:'14:00', description:'Location: Hall B\nJoin: https://meet.google.com/abc-defg-hij' },
        ] },
      })
    })
    db.close()
  })
  await page.goto('http://127.0.0.1:4286/bloom/?assistant=queue', { waitUntil:'domcontentloaded' })
  const warning = page.getByRole('button', { name: /No room or join link in this suggestion/ })
  await warning.waitFor({ timeout: 10000 })
  assert.equal(await warning.count(), 1)
  assert.ok((await warning.boundingBox()).height >= 44)
  await page.getByText('Location: Hall B', { exact: false }).waitFor()
  await warning.click()
  const note = page.getByPlaceholder('Notes, room, or joining link')
  await note.fill('Location: Room 204\nPresenter: Ada, Example University')
  await page.getByRole('button', { name:'Done', exact:true }).click()
  await warning.waitFor({ state:'hidden' })
  await page.getByRole('button', { name:'Accept 2 changes', exact:true }).click()
  await page.waitForFunction(() => {
    const rows = JSON.parse(localStorage.getItem('vivian_commitments') || '[]')
    const meta = JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}')
    return rows.some(c => c.text === 'An abstract with no venue' && meta[c.id]?.description?.includes('Location: Room 204')) &&
      rows.some(c => c.text === 'Hybrid panel' && meta[c.id]?.description?.includes('https://meet.google.com/abc-defg-hij'))
  })
  console.log('PASS: warning, mobile tap size, room and link display, edit, and saved notes')
} finally {
  await browser.close()
  await new Promise(r => server.httpServer.close(r))
}
