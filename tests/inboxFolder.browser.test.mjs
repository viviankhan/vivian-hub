// The Saved tasks sheet has an Inbox folder (tasks with no day yet): one given
// a time leaves the Inbox; one that waited a while gets a celebration when done.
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
await new Promise(r => server.listen(4193, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage()
page.on('dialog', d => d.accept())
await page.clock.install({ time: new Date(2026, 11, 9, 11, 0) })
await page.goto(`http://localhost:4193${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-ln2', text:'Refill LN2', date:null, time:null, durationMins:20, cat:'', done:false, createdAt: new Date(2026, 11, 9, 10, 0).toISOString() },
    { id:'c-eye', text:'Flush eyewashes', date:null, time:null, durationMins:20, cat:'', done:false, createdAt: new Date(2026, 11, 1, 9, 0).toISOString() },
    { id:'c-old', text:'File notes', date:null, time:null, durationMins:15, cat:'', done:false, createdAt: new Date(2026, 11, 2, 9, 0).toISOString() },
    { id:'c-ask', text:'Order tips', date:null, time:null, durationMins:10, cat:'', done:false, createdAt: new Date(2026, 11, 9, 9, 0).toISOString() },
    { id:'c-day', text:'Run flow', date:'2026-12-09', time:'15:00', durationMins:60, cat:'', done:false },
  ])
  set('commitment_meta', { 'c-ask': { description: 'For Thu, Dec 10.', forDate: '2026-12-10' } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('task_templates', [{ id:'tpl-bus', text:'Bus Ride', durationMins:30 }])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const store = () => page.evaluate(() => ({ c: JSON.parse(localStorage.getItem('vivian_commitments')), m: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}') }))
const openSaved = async () => { await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400) }
const names = () => page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))

console.log('\n— the Inbox folder —')
await openSaved()
ok('folder row: All, Inbox (4), Saved', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))) === '["All","📥 Inbox 4","📋 Saved"]', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))))
ok('All lists the saved task, then the Inbox', (await names())[0] === 'Bus Ride' && (await names()).length === 5, JSON.stringify(await names()))
await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
ok('Inbox shows only the tasks with no day', (await names()).map(n => n.replace(/For .*/, '')).sort().join() === 'File notes,Flush eyewashes,Order tips,Refill LN2', JSON.stringify(await names()))
ok('Inbox says what scheduling does', (await page.textContent('[data-testid="saved-inbox"]')).includes('When you schedule a task, it leaves the Inbox.'))
ok('a day asked for shows under the name', (await page.locator('[data-testid="saved-for"]').allTextContents()).join() === 'For Thu, Dec 10', JSON.stringify(await page.locator('[data-testid="saved-for"]').allTextContents()))
await page.click('[data-testid="saved-only-chip"]'); await page.waitForTimeout(200)
ok('Saved shows only the saved tasks', JSON.stringify(await names()) === '["Bus Ride"]', JSON.stringify(await names()))

console.log('\n— give one a time —')
await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
await page.locator('[data-testid="saved-row"]', { hasText: 'Refill LN2' }).click(); await page.waitForTimeout(200)
await page.click('[data-testid="saved-other"]'); await page.fill('[data-testid="saved-time"]', '16:30')
await page.click('[data-testid="saved-at"]'); await page.waitForTimeout(600)
let s = await store()
const ln2 = s.c.find(c => c.id === 'c-ln2')
ok('it goes onto today at that time', ln2.date === '2026-12-09' && /^16:30/.test(ln2.time || ''), JSON.stringify(ln2))
ok('and the wait is kept, stopped when it left', !!s.m['c-ln2']?.inboxSince && !!s.m['c-ln2']?.inboxLeft, JSON.stringify(s.m['c-ln2']))
await openSaved()
ok('it has left the Inbox', !(await names()).includes('Refill LN2') && (await names()).includes('Flush eyewashes'), JSON.stringify(await names()))

console.log('\n— Schedule… on the day it was asked for —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Order tips' }).click(); await page.waitForTimeout(200)
ok('the sheet says the day it was asked for', (await page.textContent('.mind-sheet')).includes('For Thu, Dec 10.'))
ok('the second choice is Schedule…', (await page.textContent('[data-testid="saved-other"]')) === 'Schedule…')
ok('it asks “When should it start?”', (await page.textContent('.mind-sheet')).includes('When should it start?'))
await page.click('[data-testid="saved-other"]')
ok('Schedule… starts on that day', await page.inputValue('[data-testid="saved-date"]') === '2026-12-10', await page.inputValue('[data-testid="saved-date"]'))
await page.fill('[data-testid="saved-time"]', '09:00')
ok('the button says the day and time', /Schedule for Thu, Dec 10 at 9:00 AM/.test(await page.textContent('[data-testid="saved-at"]')), await page.textContent('[data-testid="saved-at"]'))
await page.click('[data-testid="saved-at"]'); await page.waitForTimeout(600)
s = await store()
const tips = s.c.find(c => c.id === 'c-ask')
ok('it goes on Thu, Dec 10 at 9:00', tips.date === '2026-12-10' && /^09:00/.test(tips.time || ''), JSON.stringify(tips))
await page.evaluate(() => document.querySelector('[data-testid="today-prev"], [aria-label="Previous day"]')?.click())
await page.waitForTimeout(300)
await openSaved()

console.log('\n— done after eight days in the Inbox —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Flush eyewashes' }).click(); await page.waitForTimeout(200)
ok('the choice reads Mark done today', (await page.textContent('[data-testid="saved-inbox-done"]')) === 'Mark done today')
await page.click('[data-testid="saved-inbox-done"]'); await page.waitForTimeout(400)
const cheer = page.locator('[data-testid="inbox-cheer"]')
ok('the celebration shows with the name and the days', await cheer.count() === 1 && /Flush eyewashes/.test(await cheer.textContent()) && /Done after 8 days in your Inbox\./.test(await cheer.textContent()), await cheer.count() ? await cheer.textContent() : 'none')
ok('the sheet has closed', await page.locator('[data-testid="saved-tasks"]').count() === 0)
ok('no second Undo toast: Undo is on the card', !(await page.locator('body').innerText()).includes('↩ checked off') && await page.locator('[data-testid="inbox-cheer-undo"]').count() === 1)
const box = await cheer.boundingBox()
ok('it sits low, clear of the top bar', box && box.y > 500, JSON.stringify(box))
s = await store()
const eye = s.c.find(c => c.id === 'c-eye')
ok('it is done, on today', eye.done === true && eye.date === '2026-12-09', JSON.stringify(eye))
await page.focus('[data-testid="inbox-cheer-dismiss"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
ok('"Dismiss celebration" by keyboard and it goes', await cheer.count() === 0)

console.log('\n— Undo on the card —')
await openSaved()
await page.locator('[data-testid="saved-row"]', { hasText: 'File notes' }).click(); await page.waitForTimeout(200)
await page.click('[data-testid="saved-inbox-done"]'); await page.waitForTimeout(400)
ok('a week in the Inbox: the card shows', /Done after 7 days in your Inbox\./.test(await cheer.textContent().catch(() => '')))
s = await store()
ok('File notes is done', s.c.find(c => c.id === 'c-old').done === true)
await page.click('[data-testid="inbox-cheer-dismiss"]'); await page.waitForTimeout(300)

console.log('\n— a newer tick replaces the card (Codex) —')
await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push(
  { id:'c-new', text:'Label boxes', date:null, time:null, durationMins:10, cat:'', done:false, createdAt: new Date(2026, 11, 3, 9, 0).toISOString() },
  { id:'c-fresh', text:'Water plant', date:null, time:null, durationMins:5, cat:'', done:false, createdAt: new Date(2026, 11, 9, 8, 0).toISOString() },
  { id:'c-new2', text:'Sort mail', date:null, time:null, durationMins:10, cat:'', done:false, createdAt: new Date(2026, 11, 4, 9, 0).toISOString() }); localStorage.setItem('vivian_commitments', JSON.stringify(c)) })
await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-note', text:'Old note task', date:null, time:null, durationMins:5, cat:'', done:false, createdAt: new Date(2026, 11, 9, 7, 0).toISOString() }); localStorage.setItem('vivian_commitments', JSON.stringify(c))
  const m = JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}'); m['c-note'] = { description: 'For Mon, Dec 7.' }; localStorage.setItem('vivian_commitment_meta', JSON.stringify(m)) })
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
// A day kept only in the notes (no year): shown as written; Schedule… starts today.
await openSaved()
await page.locator('[data-testid="saved-row"]', { hasText: 'Old note task' }).click(); await page.waitForTimeout(200)
ok('a note-only day shows as written', (await page.textContent('.mind-sheet')).includes('For Mon, Dec 7.'))
await page.click('[data-testid="saved-other"]')
ok('and Schedule… starts on today', await page.inputValue('[data-testid="saved-date"]') === '2026-12-09', await page.inputValue('[data-testid="saved-date"]'))
await page.click('[data-testid="saved-cancel"]'); await page.click('[data-testid="saved-cancel"]'); await page.locator('[data-testid="saved-tasks"]').click({ position: { x: 3, y: 3 } }); await page.waitForTimeout(300)
const doneFromSheet = async (name) => { await openSaved(); await page.locator('[data-testid="saved-row"]', { hasText: name }).click(); await page.waitForTimeout(200); await page.click('[data-testid="saved-inbox-done"]'); await page.waitForTimeout(400) }
await doneFromSheet('Label boxes')
ok('Label boxes gets the card', /Label boxes/.test(await cheer.textContent().catch(() => '')))
// The card mustn't sit on the More button or its menu: reaching for them would hit the card.
await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200)
const overlaps = async (sel) => { const a = await cheer.boundingBox(), f = await page.locator(sel).boundingBox(); return !!(a && f && a.x < f.x + f.width && f.x < a.x + a.width && a.y < f.y + f.height && f.y < a.y + a.height) }
ok('the card leaves the More button and Saved tasks free', !(await overlaps('[data-testid="fab-more"]')) && !(await overlaps('[data-testid="saved-open"]')))
await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200)
ok('opening the menu leaves the card up', await cheer.count() === 1)
await doneFromSheet('Water plant')
ok('a newer tick (Water plant, no card of its own) replaces it', await cheer.count() === 0)
await page.keyboard.press('Control+z'); await page.waitForTimeout(500)
s = await store()
ok('Ctrl+Z puts Water plant back in the Inbox', !s.c.find(c => c.id === 'c-fresh').date, JSON.stringify(s.c.find(c => c.id === 'c-fresh')))
ok('Undo now is for the newer tick: Label boxes stays done', s.c.find(c => c.id === 'c-new').done === true && s.c.find(c => c.id === 'c-fresh').done === false, JSON.stringify(s.c.filter(c => ['c-new','c-fresh'].includes(c.id)).map(c => [c.id, c.done])))
await doneFromSheet('Sort mail')
await page.click('[data-testid="inbox-cheer-undo"]'); await page.waitForTimeout(500)
s = await store()
ok('Undo on the card unticks its own task, and the card goes', s.c.find(c => c.id === 'c-new2').done === false && s.c.find(c => c.id === 'c-new').done === true && await cheer.count() === 0, JSON.stringify(s.c.filter(c => ['c-new','c-new2'].includes(c.id)).map(c => [c.id, c.done])))
const mail = s.c.find(c => c.id === 'c-new2')
ok('and puts it back in the Inbox: no day, no time', !mail.date && !mail.time, JSON.stringify(mail))
ok('with its wait as it was (counted from when it was made)', !s.m['c-new2']?.inboxSince && !s.m['c-new2']?.inboxLeft, JSON.stringify(s.m['c-new2']))
await openSaved(); await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
ok('it is on the Inbox list again', (await names()).some(n => n.startsWith('Sort mail')), JSON.stringify(await names()))
await page.locator('[data-testid="saved-tasks"]').click({ position: { x: 3, y: 3 } }); await page.waitForTimeout(300)

console.log('\n— the Inbox folder, empty —')
await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('vivian_commitments')); localStorage.setItem('vivian_commitments', JSON.stringify(c.filter(x => x.date))) })
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await openSaved()
ok('Inbox stays in the folder row, with no count', (await page.$$eval('.saved-chip', e => e.map(x => x.textContent))).includes('📥 Inbox'), JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))))
await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
ok('and says it is empty', (await page.textContent('[data-testid="saved-inbox-empty"]')) === 'Your Inbox is empty. Tasks without a date will appear here.')
await page.fill('[data-testid="saved-search"]', 'zzz'); await page.waitForTimeout(200)
ok('a search with nothing found', (await page.textContent('.mind-sheet')).includes('No tasks match ‘zzz’.'))

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
