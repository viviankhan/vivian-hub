import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, resolve } from 'node:path'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml' }
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  if (!pathname.startsWith(BASE)) { res.writeHead(404); return res.end() }
  const file = resolve(DIST, decodeURIComponent(pathname.slice(BASE.length)) || 'index.html')
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
    res.writeHead(200, { 'Content-Type':'text/html' }); return res.end(readFileSync(resolve(DIST,'index.html')))
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, r))
const origin = `http://localhost:${server.address().port}`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const date = '2026-12-17'
try {
  const ctx = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, timezoneId:'America/Chicago', serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  await page.clock.install({ time:new Date(date+'T13:00:00-06:00') })
  await page.goto(origin + BASE, { waitUntil:'networkidle' })
  const baseline = await page.evaluate(date => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const at = t => new Date(date+'T'+t+'-06:00').toISOString()
    const checkins = [{ id:'ci-already', date, mood:4, health:3, note:'Original wellness check-in', ts:at('08:35:00') }]
    const tasks = [{ id:'c-retro', text:'Finished paperwork', date, time:'10:00', durationMins:30, done:true },
      { id:'c-later', text:'Schedule only', date, time:'16:00', durationMins:30, done:false }]
    const log = [{ storageKey:'c-retro', date, ts:at('10:30:00'), label:'Finished paperwork' }]
    set('commitments', tasks); set('log', log); set('wellness_checkins', checkins)
    set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_rules', { askMorning:false, askBody:false, askMissed:false, askLateNights:false, askCheckins:false })
    set('wellness_mind', { since:Date.parse(at('06:00:00')), rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } })
    localStorage.setItem('bloom_music_cache', JSON.stringify([{ at:Date.parse(at('12:00:00')), track:'Tea Song', artist:'Rue' }]))
    return { checkins, tasks, log }
  }, date)
  const reload = () => page.reload({ waitUntil:'networkidle' })
  await reload()
  // The days run on one after another, so each one has its own Look back.
  let day = date
  const section = { locator: (...a) => box().locator(...a), getByRole: (...a) => box().getByRole(...a), getByText: (...a) => box().getByText(...a), waitFor: (...a) => box().waitFor(...a), innerText: (...a) => box().innerText(...a) }
  function box() { return page.locator('.day-recall').filter({ has: page.locator(`[aria-controls="day-recall-${day}"]`) }) }
  const open = () => section.getByRole('button', { name:'Look back' }).tap()
  const key = 'vivian_wellness_day_recall_' + date
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)||'[]'), key)
  await section.waitFor()
  assert.equal(await section.locator('textarea').count(),0)
  assert.equal((await read()).length,0)
  await open()
  await section.getByText(/^Memory cues/).tap()
  assert.match(await section.locator('.recall-cues').innerText(), /Tea Song · Rue/)
  assert.match(await section.locator('.recall-cues').innerText(), /Finished paperwork/)
  assert.doesNotMatch(await section.locator('.recall-cues').innerText(), /Schedule only/)
  assert.equal((await read()).length,0, 'looking at cues does not log anything')
  await section.locator('textarea').fill('It went by fast. My head hurt.')
  await section.getByRole('button',{name:'Low',exact:true}).tap()
  await section.getByRole('group',{name:/Physical health/}).getByRole('button',{name:'Poor',exact:true}).tap()
  await section.getByRole('button',{name:'Save note'}).tap()
  await section.getByText('Time unknown',{exact:true}).waitFor()
  const first = (await read())[0]
  assert.equal(first.note,'It went by fast. My head hurt.')
  assert.equal(first.mood,2); assert.equal(first.health,2)
  assert.equal(first.timePrecision,'unknown'); assert.ok(!first.ts && !first.approximateTime)
  await section.getByRole('button',{name:'Add an approximate time'}).tap()
  await section.locator('input[type=time]').fill('11:45')
  await section.locator('textarea').fill('I remember lunch around then.')
  await section.getByRole('button',{name:'Save note'}).tap()
  await section.getByText('About 11:45 AM',{exact:true}).waitFor()
  await reload()
  await open()
  await section.getByText('It went by fast. My head hurt.',{exact:true}).waitFor()
  await section.getByText('I remember lunch around then.',{exact:true}).waitFor()
  const notes = await read()
  assert.equal(notes.length,2)
  assert.deepEqual(notes[0],first)
  assert.equal(notes[1].timePrecision,'approximate')
  assert.equal(notes[1].approximateTime,'11:45')
  assert.equal(notes[1].mood,null)
  assert.equal(notes[1].health,null)
  const untouched = await page.evaluate(() => ({
    checkins:JSON.parse(localStorage.getItem('vivian_wellness_checkins')),
    tasks:JSON.parse(localStorage.getItem('vivian_commitments')),
    log:JSON.parse(localStorage.getItem('vivian_log')),
  }))
  assert.deepEqual(untouched,baseline)
  await section.getByRole('button',{name:'Remove note'}).first().tap()
  await section.getByRole('button',{name:'Confirm removal'}).tap()
  await section.getByText('Note removed.',{exact:true}).waitFor()
  assert.deepEqual(await read(),[first])
  await page.locator('[data-daykey="2026-12-16"]').tap(); day = '2026-12-16'
  await open()
  await section.getByText(/^Memory cues/).tap()
  await section.getByText('No timestamped cues for this day.').waitFor()
  assert.equal(await section.getByText(first.note,{exact:true}).count(),0)
  console.log('Look back on 390px Timeline: existing cues only; no-time mood and health; estimated note; append, reload and remove; date isolation; original records unchanged')
  await ctx.close()
} finally { await browser.close(); server.close() }
