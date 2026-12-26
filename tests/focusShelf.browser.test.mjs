// The inventory on a routine's Focus page (FocusShelf.jsx), and what counts from
// the last time it was done (lib/fromLast.js), in the built app.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { focusStart, startFocus } from './_focus.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target = resolve(dist, path.slice(base.length))
  const file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}${base}`
let browser, passed = 0, failed = 0
const ok = (name, good, seen = '') => { console.log(`${good ? 'ok' : 'FAIL'} ${name}${good ? '' : ' ' + seen}`); if (good) passed++; else failed++ }
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} not ${JSON.stringify(b)}`)
const DAY = '2026-12-15'
const SHOTS = process.env.SHOT_DIR || ''
const SIZES = [[320, 568], [390, 844], [430, 932]]

const one = (id, text, time, durationMins, meta = null, more = {}) => ({ c:{ id, text, date:DAY, time, durationMins, done:false, ...more }, meta })
const rep = (id, text, time, durationMins, meta = {}) => ({ r:{ id, label:`${time} — ${text}`, days:[], startDate:'2026-12-01' }, meta:{ freq:'daily', durationMins, ...meta } })
const steps = (...names) => ({ description:'', subtasks:names.map((text, i) => ({ id:'t' + (i + 1), text, done:false })) })
// Tidy desk (with steps) at 10:00, then Read right after it, a fixed Dentist, and Water plants after that.
const DAYPLAN = [one('c-tidy', 'Tidy desk', '10:00', 30, steps('Papers', 'Pens')), rep('r-read', 'Read', '10:30 AM', 30), one('c-pin', 'Dentist', '11:15', 30, { fixed:true }), rep('r-water', 'Water plants', '11:45 AM', 15)]

try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
  const open = async (clock, items, { size = SIZES[1], store = {}, query = '' } = {}) => {
    const ctx = await browser.newContext({ viewport:{ width:size[0], height:size[1] }, deviceScaleFactor:2, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
    await ctx.route(u => !['127.0.0.1', 'localhost'].includes(u.hostname), r => r.abort())
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    await page.clock.install({ time:new Date(`${clock}:00-06:00`) })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(([items, store]) => {
      const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
      set('commitments', items.filter(x => x.c).map(x => x.c))
      set('commitment_meta', Object.fromEntries(items.filter(x => x.c && x.meta).map(x => [x.c.id, x.meta])))
      set('recurring_tasks_v2', items.filter(x => x.r).map(x => x.r))
      set('recurring_meta', Object.fromEntries(items.filter(x => x.r).map(x => [x.r.id, x.meta])))
      set('completions', {}); set('recurring_exceptions', {})
      set('wellness_mind', { since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } })
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, JSON.stringify(v))
    }, [items, store])
    await page.goto(url + query, { waitUntil:'networkidle' })
    if (query) await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    return { ctx, page }
  }
  const settle = page => page.waitForTimeout(500)
  const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first()
  const focusNow = (page, id) => row(page, id).getByRole('button', { name:'Focus Now', exact:true })
  const day = page => page.locator('[data-task-row]').evaluateAll(els => Object.fromEntries(els.map(e => [e.dataset.taskRow, +e.dataset.startMins]).sort()))
  const screen = page => page.getByTestId('focus-steps').or(page.getByTestId('focus-plain'))
  const running = page => screen(page).getByRole('button', { name:/Pause/ })
  const exit = async page => { await page.getByRole('button', { name:'Exit focus', exact:true }).tap(); await screen(page).waitFor({ state:'detached' }) }
  const chooser = page => page.getByTestId('shift-choice')
  const undo = async page => { await page.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).tap(); await settle(page) }
  const R=(id,label,startDate,meta)=>({ r:{ id, label, days:[], startDate }, meta:{ freq:'daily', ...meta } })
  const T=(...a)=>a.map((text,i)=>({id:'t'+i,text}))
  const items=[R('shower','9:35 PM — Shower','2026-09-04',{interval:2,fromLast:'2026-12-26',durationMins:25}),
    R('meds','9:30 PM — Take meds','2026-12-08',{durationMins:5,subtasks:[{id:'a',text:'Daily one'},{id:'z',text:'Zentrol',days:['friday'],fromLast:'2026-12-25'}]}),
    R('wind','10:00 PM — Wind down','2026-12-26',{color:'#BBD5F0',durationMins:30,subtasks:T('Brush teeth','Wash face','Get into pajamas'),inventory:[{id:'sh',text:'Shower',of:'shower'}]})]
  const store=(page,k)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k)
  const S=process.env.SHOT_DIR
  { // Monday: no shower planned (Sun 27 and Tue 29 are)
    const { page } = await open('2026-12-28T22:02', items, { size:[390,760], store:{ vivian_med_tasks:{ meds:true } } })
    await focusNow(page,'wind').tap(); await settle(page)
    if (S) await page.screenshot({path:S+'/sh1.png'})
    await page.getByTestId('shelf-tab').tap(); await page.waitForTimeout(300)
    ok('Shower is in the inventory on a day it isn’t on', (await page.getByTestId('shelf-add').allInnerTexts()).join().includes('Shower'))
    await page.getByTestId('shelf-new').fill('Face mask'); await page.getByTestId('shelf-save').tap(); await page.waitForTimeout(300)
    ok('something new is kept there', (await page.getByTestId('shelf-add').count()) === 2 && (await store(page,'vivian_recurring_meta')).wind.inventory.length === 2)
    if (S) await page.screenshot({path:S+'/sh2.png'})
    await page.getByTestId('shelf-add').first().tap(); await page.waitForTimeout(400)
    const names = () => page.getByTestId('focus-step-name').evaluateAll(b=>b.map(x=>x.dataset.text).join())
    ok('one tap puts it at the end of the steps', await names() === 'Brush teeth,Wash face,Get into pajamas,Shower', await names())
    const st = (await store(page,'vivian_recurring_meta')).wind.subtasks.at(-1)
    ok('for that day only', st.only === '2026-12-28' && st.of === 'shower', JSON.stringify(st))
    ok('what is worked out is never saved', !JSON.stringify(await store(page,'vivian_recurring_meta')).includes('"last"'))
    if (S) await page.screenshot({path:S+'/sh3.png'})
    await page.getByTestId('undo-toast').getByRole('button',{name:'Undo',exact:true}).tap(); await page.waitForTimeout(400)
    ok('Undo takes it out again', !(await names()).includes('Shower'))
    await page.getByTestId('shelf-tab').tap(); await page.waitForTimeout(250); await page.getByTestId('shelf-add').first().tap(); await page.waitForTimeout(400)
    await page.getByTestId('focus-step-check').last().tap(); await page.waitForTimeout(500)
    ok('ticked', Object.entries(await store(page,'vivian_completions')||{}).some(([k,v])=>v===true&&k.startsWith('2026-12-28_wind~inv-sh')), JSON.stringify(await store(page,'vivian_completions')))
    const at = async (d) => { await page.clock.setSystemTime(new Date(d+'T18:00:00-06:00')); await page.reload(); await settle(page); return /shower/i.test(await page.locator('body').innerText()) }
    ok('so Tuesday’s moves to Wednesday', !(await at('2026-12-29')) && await at('2026-12-30'))
    await page.context().close()
  }
  { const { page } = await open('2026-12-27T22:02', items, { size:[390,760], store:{ vivian_med_tasks:{ meds:true } } })
    await focusNow(page,'wind').tap(); await settle(page); await page.getByTestId('shelf-tab').tap(); await page.waitForTimeout(300)
    ok('not in the inventory on a shower day', !(await page.getByTestId('shelf-add').count()))
    await page.context().close() }
  { const { page } = await open('2026-12-30T18:00', items, { size:[390,900], store:{ vivian_med_tasks:{ meds:true } } })
    await page.locator('[data-task-row="meds"]').first().getByText('Take meds',{exact:true}).click(); await page.waitForTimeout(900)
    const t = await page.getByTestId('dose-ahead').innerText().catch(()=>'none')
    ok('details say when the weekly one is next', /Zentrol: next on Friday, Jan 1/.test(t), t)
    await page.getByTestId('dose-took-today').click(); await page.waitForTimeout(700)
    ok('taken early: recorded today', (await store(page,'vivian_completions'))['2026-12-30_meds~z'] === true)
    ok('and shown as today’s dose', /Zentrol: Taken/.test((await page.getByTestId('dose-taken').allInnerTexts()).join()), (await page.getByTestId('dose-taken').allInnerTexts()).join())
    const on = async (d) => { await page.clock.setSystemTime(new Date(d+'T18:00:00-06:00')); await page.reload(); await settle(page); return /Zentrol/.test(await page.locator('[data-task-row="meds"]').first().innerText()) }
    ok('not asked for on Friday, but a week after it was taken', !(await on('2027-01-01')) && await on('2027-01-06'))
    await page.context().close() }
} finally {
  await browser?.close()
  server.close()
}
console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
