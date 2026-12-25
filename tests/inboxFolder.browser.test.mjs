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
    { id:'c-day', text:'Run flow', date:'2026-12-09', time:'15:00', durationMins:60, cat:'', done:false },
  ])
  set('missed_inbox', {items:[
    {id:'linked-reminder',key:'2026-12-08_c-ln2',kind:'commitment',taskId:'c-ln2',date:'2026-12-08',title:'Refill LN2',time:'14:00'},
    {id:'unrelated-reminder',key:'2026-12-08_c-eye',kind:'commitment',taskId:'c-eye',date:'2026-12-08',title:'Flush eyewashes',time:'15:00'},
  ],decided:{}})
  set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('task_templates', [{ id:'tpl-bus', text:'Bus Ride', durationMins:30 }])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const store = () => page.evaluate(() => ({ c: JSON.parse(localStorage.getItem('vivian_commitments')), m: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}') }))
const openSaved = async () => { await page.click('.today-fab'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400) }
const names = () => page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))

console.log('\n— the Inbox folder —')
await openSaved()
const lists = () => page.$$eval('.saved-sheet .saved-list', e => e.map(x => [x.textContent.trim(), x.getAttribute('aria-pressed')].join(' ')))
ok('two lists, Saved tasks open', (await lists()).join() === 'Saved tasks true,Inbox tasks false', (await lists()).join())
ok('Saved tasks opens on the saved ones, the Inbox apart', JSON.stringify(await names()) === '["Bus Ride"]', JSON.stringify(await names()))
await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
ok('Inbox shows only the tasks with no day', (await names()).sort().join() === 'Flush eyewashes,Refill LN2', JSON.stringify(await names()))
await page.click('[data-testid="saved-only-chip"]'); await page.waitForTimeout(200)
ok('Saved shows only the saved tasks', JSON.stringify(await names()) === '["Bus Ride"]', JSON.stringify(await names()))

const reminders = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_missed_inbox') || '{}').items?.map(i => i.id) || [])
console.log('\n— an Inbox note is not a scheduling action —')
await page.click('[data-testid="saved-inbox-chip"]')
await page.getByTestId('saved-row').filter({hasText:'Refill LN2'}).click()
await page.getByRole('dialog', {name:'Edit task', exact:true}).getByPlaceholder('Add notes, details, anything to remember…').fill('Bring the cart')
const editor = page.getByRole('dialog', {name:'Edit task', exact:true})
ok('from the + it is about to go on today, and the button says so', await editor.getByRole('button',{name:'Add to day',exact:true}).isVisible())
await editor.getByText('Wednesday, December 9', {exact:true}).click()
await editor.getByRole('button', {name:'Clear date',exact:true}).click()
await page.getByRole('button',{name:'Save changes',exact:true}).click()
await page.waitForTimeout(300)
ok('saving notes leaves both linked and unrelated missed reminders', JSON.stringify(await reminders()) === '["linked-reminder","unrelated-reminder"]' && !(await store()).c.find(c => c.id === 'c-ln2').date && (await store()).m['c-ln2']?.description === 'Bring the cart')
await openSaved()

console.log('\n— give one a time —')
await page.click('[data-testid="saved-inbox-chip"]'); await page.waitForTimeout(200)
await page.locator('[data-testid="saved-row"]', { hasText: 'Refill LN2' }).click(); await page.waitForTimeout(200)
await editor.getByText(/no start time|Add a time/).click()
await page.getByRole('textbox', { name: 'Start time' }).fill('16:30')
await page.getByRole('button',{name:'Add to day',exact:true}).click(); await page.waitForTimeout(600)
let s = await store()
const ln2 = s.c.find(c => c.id === 'c-ln2')
ok('it goes onto today at that time', ln2.date === '2026-12-09' && /^16:30/.test(ln2.time || ''), JSON.stringify(ln2))
ok('scheduling clears only the linked missed reminder', JSON.stringify(await reminders()) === '["unrelated-reminder"]')
ok('and the wait it started is kept', !!s.m['c-ln2']?.inboxSince, JSON.stringify(s.m['c-ln2']))
await openSaved(); await page.click('[data-testid="saved-inbox-chip"]')
ok('it has left the Inbox', !(await names()).includes('Refill LN2') && (await names()).includes('Flush eyewashes'), JSON.stringify(await names()))

console.log('\n— done after eight days in the Inbox —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Flush eyewashes' }).click(); await page.waitForTimeout(200)
await page.getByRole('button',{name:'More actions'}).click()
await page.getByText('Already done',{exact:true}).click(); await page.waitForTimeout(400)
const cheer = page.locator('[data-testid="inbox-cheer"]')
ok('the celebration shows with the name and the days', await cheer.count() === 1 && /Flush eyewashes/.test(await cheer.textContent()) && /In the Inbox 8 days/.test(await cheer.textContent()), await cheer.count() ? await cheer.textContent() : 'none')
s = await store()
const eye = s.c.find(c => c.id === 'c-eye')
ok('it is done, on today', eye.done === true && eye.date === '2026-12-09', JSON.stringify(eye))
await page.click('[data-testid="inbox-cheer"]'); await page.waitForTimeout(300)
ok('tap and it goes', await cheer.count() === 0)

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
