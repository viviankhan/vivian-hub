// Bedtime doesn't ask "How are you, right now?" again when you just answered.
// On Dec 16 the up-late question was answered at 12:29 AM and bedtime asked the
// same thing at 12:31. Here: Wednesday 10:56 PM, a check-in two minutes ago,
// tap "Zzz": the day comes up with no second check-in. An hour-old answer
// still gets bedtime's check-in.

import { openOffer, offered } from './_offers.mjs'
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
await new Promise(r => server.listen(4331, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }

async function open({ hour = 22, minute = 56, mind = {}, plan = '', reducedMotion = 'no-preference', phone = false, lastAt = null } = {}) {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: phone ? 667 : 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', reducedMotion, isMobile:phone, hasTouch:phone })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, hour, minute) })
  await page.goto(`http://localhost:4331${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ mind, plan, lastAt }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', [
      { id:'c-1', text:'MCAT practice', date:'2026-12-09', time:'19:00', durationMins:60, cat:'', done:true },
      { id:'c-2', text:'Laundry', date:'2026-12-09', time:'20:30', durationMins:30, cat:'', done:false },
    ])
    if (plan) set('commitments', [...JSON.parse(localStorage.getItem('vivian_commitments')), { id:'c-3', text:'Lab', date:'2026-12-10', time:plan, durationMins:60, cat:'', done:false }])
    set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_checkins', [{ id:'k1', date:'2026-12-09', ts:new Date(lastAt ?? t(9, 15)).toISOString(), mood:4 }]); set('wellness_episodes', [])
    // Everything else Bloom might ask about is switched off, so this is only about goodnight.
    set('wellness_mind', { since: t(1, 0), rules: { wakeTime:'07:26', askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }, ...mind })
    const visits = [[t(9, 8, 0), t(9, 8, 30)], [t(9, 21, 0), t(9, 21, 30)]]
    const seen = visits[1][1]
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
  }, { mind, plan, lastAt })
  await page.goto(`http://localhost:4331${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}

const read = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— answered two minutes ago —')
{
  const { ctx, page } = await open({ lastAt: new Date(2026, 11, 9, 22, 54).getTime() })
  await page.getByTestId('rail-bang').click(); await page.waitForTimeout(400)
  ok('no second “How are you, right now?”', !(await offered(page, 'mood')))
  ok('the day comes up straight away', await page.getByTestId('goodnight').isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 200)))
  await ctx.close()
}
console.log('\n— answered an hour ago —')
{
  const { ctx, page } = await open({ lastAt: new Date(2026, 11, 9, 21, 50).getTime() })
  await page.getByTestId('rail-bang').click(); await page.waitForTimeout(400)
  ok('bedtime still asks', await page.getByTestId('nudge-sheet').isVisible())
  await ctx.close()
}
console.log('\n— an event answer stays at the event time but quiets bedtime —')
{
  const { ctx, page } = await open({ phone:true, mind:{ rules:{
    wakeTime:'07:26', askMissed:true, askCheckins:false, askLate:false,
    askBody:false, askApps:false, askLateNights:false, morning:false, care:false,
  } } })
  const miss = page.getByTestId('miss-sheet')
  await openOffer(page, 'miss')
  await miss.getByTestId('did-happen').tap()
  const felt = page.getByTestId('felt-sheet')
  await felt.getByTestId('mood-2').tap()
  await felt.getByTestId('felt-save').tap()
  await felt.waitFor({state:'hidden'})
  const timeOf = (h, m) => new Date(2026, 11, 9, h, m).getTime()
  const check = async () => (await read(page, 'wellness_checkins')).find(c => c.via === 'event')
  const saved = await check()
  ok('event-only answer records both times, without a current mood entry',
    Date.parse(saved?.ts) === timeOf(20,30) && Math.abs(Date.parse(saved?.answeredAt) - timeOf(22,56)) < 60000 &&
    (await read(page, 'wellness_checkins')).length === 2)
  await page.clock.runFor(120000)
  await page.reload({waitUntil:'networkidle'})
  await page.getByTestId('rail-bang').tap()
  ok('bedtime skips the generic question two minutes after the answer, including after reload',
    await page.getByTestId('goodnight').isVisible() && !(await page.getByTestId('nudge-sheet').isVisible()))
  ok('the same event record still has its original timeline time after reload',
    (await check())?.id === saved?.id && Date.parse((await check())?.ts) === timeOf(20,30))
  await page.getByRole('button', {name:'Close bedtime'}).tap()
  await page.clock.runFor(30 * 60000)
  await page.getByTestId('rail-bang').tap()
  ok('bedtime can ask again after the 30-minute cooldown', await page.getByTestId('nudge-sheet').isVisible())
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
