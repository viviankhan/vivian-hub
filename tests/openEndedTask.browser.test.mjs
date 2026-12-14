// Phone-sized regression: open-ended timers start on schedule and stop only on End now.
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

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
const launch = process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {}
let browser
try {
  browser = await chromium.launch(launch)
  const ctx = await browser.newContext({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago'})
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  const initial = new Date('2026-12-15T07:59:40-06:00')
  await page.clock.install({ time:initial })
  await page.goto(url,{waitUntil:'networkidle'})
  await page.evaluate(() => {
    const set = (k,v) => localStorage.setItem('vivian_'+k, JSON.stringify(v))
    set('commitments', [
      {id:'c-fixed', text:'Fixed control', date:'2026-12-15', time:'08:15', durationMins:15, done:false},
      {id:'c-legacy-point', text:'Existing point entry', date:'2026-12-15', time:'09:30', durationMins:null, done:false},
      {id:'c-test-band', text:'Test block', date:'2026-12-15', time:'08:00', durationMins:60, done:false},
    ])
    set('commitment_meta', {'c-fixed':{fixed:true}, 'c-test-band':{block:true,during:['Timed study']}})
    set('completions', {})
    set('recurring_tasks_v2', [])
  })
  await page.reload({waitUntil:'networkidle'})
  const skip = page.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
  if (await skip.isVisible()) await skip.tap()
  await page.locator('.today-fab').tap()
  await page.getByPlaceholder("What's happening?").fill('Timed study')
  await page.getByText('Add a time',{exact:true}).tap()
  assert.equal(await page.getByRole('checkbox',{name:'Run until I tap End now'}).count(),0)
  assert.equal(await page.getByRole('textbox',{name:'End time'}).count(),1)
  await page.getByRole('textbox',{name:'Start time'}).fill('8:00 AM')
  await page.getByRole('textbox',{name:'Start time'}).blur()
  await page.getByRole('button',{name:'Add to today',exact:true}).tap()
  const row = page.locator('[data-task-row]').filter({hasText:'Timed study'})
  await row.getByTestId('open-timer-marker').waitFor()
  assert.equal(await row.getByTestId('task-pill').count(), 0, 'normal duration pill appears only after an end')
  const record = () => page.evaluate(() => {
    const tasks = JSON.parse(localStorage.getItem('vivian_commitments'))
    const task = tasks.find(x=>x.text==='Timed study')
    return {task, timer:JSON.parse(localStorage.getItem('vivian_commitment_meta'))[task.id]?.openEndedTimer, control:tasks.find(x=>x.id==='c-fixed')}
  })
  const timerCard = row.getByTestId('open-ended-timer')
  assert.equal(await timerCard.count(),0,'future timer must not run')
  assert.equal(await row.getByTestId('task-check').count(),0,'no completion before End now')
  const pending = await record()
  assert.equal(pending.task.durationMins,null)
  assert.equal(pending.task.done,false)
  assert.equal(pending.timer.startAt,new Date('2026-12-15T08:00:00-06:00').valueOf())
  await page.clock.fastForward(20000)
  await timerCard.waitFor()
  await page.getByRole('button',{name:'Collapse time block',exact:true}).first().tap()
  assert.equal(await timerCard.count(),1,'collapsing a container keeps exactly one in-row timer')
  await page.getByRole('button',{name:'Expand time block',exact:true}).first().tap()
  await page.clock.fastForward(31*60000)
  assert.match(await timerCard.innerText(),/Running · 31:/,'continues past the legacy grace period')
  assert.equal((await record()).task.done,false)
  await page.reload({waitUntil:'networkidle'})
  if (await skip.isVisible()) await skip.tap()
  await timerCard.waitFor()
  await timerCard.getByRole('button',{name:'End now',exact:true}).tap()
  await timerCard.waitFor({state:'detached'})
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(t=>t.text==='Timed study')?.done)
  const finished = await record()
  assert.equal(finished.task.durationMins,31)
  assert.equal(finished.task.done,true)
  assert.ok(finished.timer.endAt - finished.timer.startAt >= 31*60000)
  assert.deepEqual(finished.control,pending.control,'end now does not shift the next task')
  await page.reload({waitUntil:'networkidle'})
  assert.equal(await timerCard.count(),0,'ended timer stays ended after reload')
  await row.getByText(/31:\d\d elapsed/).waitFor()
  const add = async (title,start) => {
    await page.locator('.today-fab').tap()
    await page.getByPlaceholder("What's happening?").fill(title)
    await page.getByText('Add a time',{exact:true}).tap()
    await page.getByRole('textbox',{name:'Start time'}).fill(start)
    await page.getByRole('textbox',{name:'Start time'}).blur()
    await page.getByRole('button',{name:'Add to today',exact:true}).tap()
    const r = page.locator('[data-task-row]').filter({hasText:title})
    await r.getByTestId('open-timer-marker').waitFor()
    return r
  }
  const setEnd = async (row,title,end) => {
    await row.getByText(title,{exact:true}).tap()
    await page.getByText(/AM · No end time/).tap()
    await page.getByRole('textbox',{name:'End time'}).fill(end)
    await page.getByRole('textbox',{name:'End time'}).blur()
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    await row.getByTestId('task-pill').waitFor()
  }
  const manual = await add('Manual timer','8:32 AM')
  const future = await add('Future timer','8:33 AM')
  await page.clock.fastForward(5*60000)
  await manual.getByTestId('open-ended-timer').waitFor()
  await setEnd(manual,'Manual timer','8:35 AM')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(x=>x.text==='Manual timer')?.done)
  await setEnd(future,'Future timer','9:00 AM')
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))
  assert.equal(stored.find(x=>x.text==='Manual timer').durationMins,3)
  assert.equal(stored.find(x=>x.text==='Future timer').durationMins,27)
  assert.equal(stored.find(x=>x.text==='Future timer').done,false,'future end does not complete a scheduled task')
  assert.equal(await page.getByText(/Shift (?:all|none)/).count(),0,'setting either end does not ask to move neighbors')
  await page.getByText('Existing point entry',{exact:true}).tap()
  await page.getByRole('button',{name:'Save changes',exact:true}).tap()
  assert.equal(await page.locator('[data-task-row="c-legacy-point"]').getByTestId('open-timer-marker').count(),0,'unrelated edit preserves old point event')
  await page.locator('.today-fab').tap()
  await page.getByPlaceholder("What's happening?").fill('Fixed point entry')
  await page.getByTestId('fixed-toggle').tap()
  await page.getByText('Add a time',{exact:true}).tap()
  await page.getByRole('textbox',{name:'Start time'}).fill('10:30 AM')
  await page.getByRole('textbox',{name:'Start time'}).blur()
  await page.getByRole('button',{name:'Add to today',exact:true}).tap()
  const fixed = page.locator('[data-task-row]').filter({hasText:'Fixed point entry'})
  await fixed.getByTestId('task-pill').waitFor()
  assert.equal(await fixed.getByTestId('open-ended-timer').count(),0,'fixed time-only event stays a point')
  console.log('open-ended timer passes mobile create, start, no premature completion, 31-minute run, reload, End now, persisted duration, and neighboring schedule checks')
  await ctx.close()
} finally {
  await browser?.close()
  server.close()
}
