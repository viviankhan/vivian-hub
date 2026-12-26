// The follow-up question as the line on Today, answered into the exam's own note.
//   npm run build && node tests/followUp.browser.test.mjs
import { chromium } from 'playwright'
import { serve, openDay } from './_oneLine.mjs'
let fail = 0, pass = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(x)) }
const app = await serve(), browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const get = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const reload = async (p) => { await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200) }
for (const width of [320, 390, 430]) {
  const { ctx, page, errors } = await openDay(browser, app.url, 'empty', { width })
  await page.evaluate(() => localStorage.setItem('vivian_commitments', JSON.stringify([{ id: 'q1', text: 'Qualifying exam', date: '2026-12-14', time: '09:00', durationMins: 120, done: true, createdAt: '2026-12-01T12:00:00Z' }])))
  await reload(page)
  const went = page.getByTestId('went'); ok(`${width}: it asks`, /How did Qualifying exam go\?[\s\S]*Yesterday/.test(await went.innerText().catch(() => '')), await page.locator('[data-offer]').allInnerTexts())
  ok(`${width}: nothing opened over the day`, await page.locator('[aria-modal="true"]:visible').count() === 0)
  ok(`${width}: the day it asked is remembered`, Object.values(await get(page, 'follow_ups') || {})[0]?.seen?.join() === '2026-12-15', await get(page, 'follow_ups'))
  if (width === 390) { await went.getByTestId('offer-no').tap(); await page.waitForTimeout(300); ok('Not now puts it away for today', await went.count() === 0); await page.evaluate(() => localStorage.removeItem('vivian_follow_ups')); await reload(page) }
  await went.getByTestId('offer-open').tap(); await went.getByTestId('went-4').tap(); await went.locator('textarea').fill('Passed, one question was hard')
  const small = await went.locator('button').evaluateAll(b => b.map(e => e.getBoundingClientRect()).filter(r => r.height < 43.5 || r.width < 43.5).length)
  ok(`${width}: easy to tap, nothing off the side`, small === 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), small)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/went${width}.png` })
  await went.getByTestId('went-save').tap(); await page.waitForTimeout(500)
  const n = (await get(page, 'day_notes'))['2026-12-14_q1']; ok(`${width}: saved as the exam’s own note`, n?.mood === 4 && /Passed/.test(n.text) && n.title === 'Qualifying exam', n)
  await reload(page); ok(`${width}: and not asked again`, await went.count() === 0 && !errors.length, errors)
  await ctx.close()
}
await browser.close(); app.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
