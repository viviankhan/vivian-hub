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
  await page.evaluate(() => localStorage.setItem('vivian_journal', JSON.stringify([{ id: 'j1', at: new Date(2026, 11, 13, 20).toISOString(), text: 'Worried about the qualifying exam.' }])))
  await reload(page)
  const went = page.getByTestId('went'); ok(`${width}: it asks`, /What score did you get on your qualifying exam\?[\s\S]*you wrote “Worried about the qualifying exam/.test(await went.innerText().catch(() => '')), await page.locator('[data-offer]').allInnerTexts())
  ok(`${width}: nothing opened over the day`, await page.locator('[aria-modal="true"]:visible').count() === 0)
  ok(`${width}: that it asked is remembered`, Object.values(await get(page, 'follow_ups') || {})[0]?.asks === 1, await get(page, 'follow_ups'))
  ok(`${width}: two questions, Save and ×`, await went.locator('input').count() === 2 && await went.locator('button').count() === 2 && /When did you find out\? If you know\./.test(await went.innerText()))
  await went.getByTestId('went-got').fill('82'); await went.getByLabel('When you found out').fill('12152026'); await went.getByLabel('When you found out').blur()
  const small = await went.locator('button').evaluateAll(b => b.map(e => e.getBoundingClientRect()).filter(r => r.height < 43.5 || r.width < 43.5).length)
  ok(`${width}: easy to tap, nothing off the side`, small === 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), small)
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/went${width}.png` })
  await went.getByTestId('went-save').tap(); await page.waitForTimeout(500)
  const n = (await get(page, 'day_notes'))['2026-12-14_q1']; ok(`${width}: saved as the exam’s own note`, n?.score === '82' && n.foundOut === '2026-12-15' && n.text === 'Score: 82. Found out Dec 15.' && n.title === 'Qualifying exam', n)
  await reload(page); ok(`${width}: and not asked again`, await went.count() === 0 && !errors.length, errors)
  await page.evaluate(() => { localStorage.removeItem('vivian_day_notes'); localStorage.removeItem('vivian_follow_ups') }); await reload(page)
  await went.getByTestId('went-close').tap(); await page.waitForTimeout(400); const shut = await went.count() === 0
  await reload(page); ok(`${width}: × puts it away for good`, shut && await went.count() === 0 && !(await get(page, 'day_notes'))?.['2026-12-14_q1'])
  await ctx.close()
}
await browser.close(); app.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
