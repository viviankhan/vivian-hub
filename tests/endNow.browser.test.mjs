// End now in a task's time editor: a length you picked is kept, and the start
// is worked out from it.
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
let bad = 0
const ok = (name, pass, seen = '') => { console.log(`${pass ? 'ok' : 'FAIL'} ${name}${pass ? '' : ' ' + seen}`); if (!pass) bad++ }
try {
  browser = await chromium.launch(launch)
  // One phone, on a made-up day, with one made-up task.
  const open = async (width, clock) => {
    const ctx = await browser.newContext({viewport:{width,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago'})
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    await page.clock.install({ time:new Date(clock) })
    await page.goto(url,{waitUntil:'networkidle'})
    await page.evaluate(() => {
      const set = (k,v) => localStorage.setItem('vivian_'+k, JSON.stringify(v))
      set('commitments', [{id:'c-old', text:'Older thing', date:'2026-12-15', time:'08:00', durationMins:60, done:false}])
      set('commitment_meta', {}); set('completions', {}); set('recurring_tasks_v2', [])
    })
    await page.reload({waitUntil:'networkidle'})
    const skip = page.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
    if (await skip.isVisible()) await skip.tap()
    return { ctx, page }
  }
  const start = page => page.getByRole('textbox',{name:'Start time'})
  const end = page => page.getByRole('textbox',{name:'End time'})
  const endNow = page => page.getByRole('button',{name:'End now',exact:true})
  const chip = (page, name) => page.getByRole('button',{name,exact:true})
  const times = async page => `${await start(page).inputValue()} to ${await end(page).inputValue()}`
  const reads = async (page, want) => { for (let i = 0; i < 20 && await times(page) !== want; i++) await new Promise(r => setTimeout(r, 50)); return await times(page) === want }
  const saved = (page, text) => page.evaluate(t => JSON.parse(localStorage.getItem('vivian_commitments')).find(x => x.text === t), text)
  const fresh = async (page, title) => {
    await page.locator('.today-fab').tap()
    await page.getByPlaceholder("What's happening?").fill(title)
    await page.getByText('Add a time',{exact:true}).tap()
  }

  for (const width of [320, 390, 430]) {
    const { ctx, page } = await open(width, '2026-12-15T09:10:00-06:00')
    await fresh(page, 'Laundry')
    await chip(page, '30m').tap()
    ok(`${width}px: End now is there once a length is picked, with no start`, await endNow(page).isVisible())
    await endNow(page).tap()
    ok(`${width}px: the start is filled in from the length`, await reads(page, '8:40 AM to 9:10 AM'), await times(page))
    if (process.env.SHOT_DIR && width === 390) await page.screenshot({ path: process.env.SHOT_DIR + '/end-now.png' })
    await page.getByRole('button',{name:'Add to today',exact:true}).tap()
    await page.locator('[data-task-row]').filter({hasText:'Laundry'}).waitFor()
    const t = await saved(page, 'Laundry')
    ok(`${width}px: it is saved that way, once`, t.time === '08:40' && t.durationMins === 30 && await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).length) === 2, JSON.stringify(t))
    const other = await saved(page, 'Older thing')
    ok(`${width}px: and no other task moved`, other.time === '08:00' && other.durationMins === 60, JSON.stringify(other))
    await ctx.close()
  }

  {
    const { ctx, page } = await open(390, '2026-12-15T09:10:00-06:00')
    await fresh(page, 'Dishes')
    await start(page).fill('8:00 AM'); await start(page).blur()
    await chip(page, '30m').tap()
    await endNow(page).tap()
    ok('a length picked after the start is kept, and the start moves', await reads(page, '8:40 AM to 9:10 AM'), await times(page))
    await endNow(page).tap()
    ok('a second tap changes nothing', await reads(page, '8:40 AM to 9:10 AM'), await times(page))
    await start(page).fill('8:00 AM'); await start(page).blur()
    await endNow(page).tap()
    ok('a start set after that is kept, and the length grows to now', await reads(page, '8:00 AM to 9:10 AM'), await times(page))
    await ctx.close()
  }
  {
    // Nothing picked: a task that ended early still ends early.
    const { ctx, page } = await open(390, '2026-12-15T08:25:00-06:00')
    const row = page.locator('[data-task-row="c-old"]')
    await row.getByText('Older thing',{exact:true}).tap()
    await page.getByText(/8:00 AM – 9:00 AM/).last().tap()
    await endNow(page).tap()
    ok('with no length picked, the start stays and it ends early', await reads(page, '8:00 AM to 8:25 AM'), await times(page))
    await ctx.close()
  }
  {
    const { ctx, page } = await open(390, '2026-12-15T00:10:00-06:00')
    await fresh(page, 'Late film')
    await chip(page, '30m').tap()
    if (await endNow(page).isVisible()) {
      await endNow(page).tap()
      ok('just after midnight, it began yesterday', await reads(page, '11:40 PM to 12:10 AM'), await times(page))
      await page.getByRole('button',{name:/^Add to/}).last().tap()
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('vivian_commitments')).some(x => x.text === 'Late film'))
      const t = await saved(page, 'Late film')
      ok('and is saved on yesterday', t.date === '2026-12-14' && t.time === '23:40' && t.durationMins === 30, JSON.stringify(t))
    } else ok('just after midnight, a sheet that can’t change the day offers no End now', true)
    await ctx.close()
  }
  {
    // The night the clocks go forward. Bloom keeps a start and a length on the clock's face, so those two and the end must agree.
    const { ctx, page } = await open(390, '2026-03-08T03:10:00-05:00')
    await fresh(page, 'Up late')
    await chip(page, '30m').tap()
    await endNow(page).tap()
    ok('when the clocks change, the length and the end still agree', await reads(page, '2:40 AM to 3:10 AM'), await times(page))
    await ctx.close()
  }
} finally {
  await browser?.close()
  server.close()
}
console.log(bad ? `${bad} failed` : 'all passed')
if (bad) process.exit(1)
