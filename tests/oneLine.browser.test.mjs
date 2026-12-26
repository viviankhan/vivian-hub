// One quiet line above Today's timeline, the rest under "Things to check"
// (lib/oneLine.js, components/QuietOffers.jsx), on a phone at three widths.
//   npm run build && node tests/oneLine.browser.test.mjs
import { chromium } from 'playwright'
import { serve, openDay } from './_oneLine.mjs'
import { seeLine, openLine } from './_offers.mjs'

let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : '\n      ' + (typeof x === 'string' ? x : JSON.stringify(x))) }
const app = await serve()
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const covered = (page) => page.evaluate(() => [...document.querySelectorAll('.mind-scrim, .modal, .rail-sheet, [aria-modal="true"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' }).map(e => e.className).join())
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const kinds = (page) => page.locator('[data-offer]').evaluateAll(els => els.map(e => e.dataset.offer))
const small = (page) => page.locator('.today-lines button').evaluateAll(els => els.map(e => ({ t: e.innerText, r: e.getBoundingClientRect() })).filter(x => x.r.height < 43.5 || x.r.width < 43.5).map(x => `${x.t} ${x.r.width}x${x.r.height}`))
const clipped = (page) => page.locator('.today-lines :is(p, strong, .offer-sub, button)').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.innerText))
const again = async (page) => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500) }

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width}px: a lot at once —`)
  {
    const { ctx, page, errors } = await openDay(browser, app.url, 'stacked', { width })
    ok('the dose keeps its card', await page.getByTestId('med-due').isVisible())
    ok('one line, the one that needs a new time today', (await kinds(page)).join() === 'cut', await kinds(page))
    ok('nothing opened by itself', !(await covered(page)), await covered(page))
    const more = page.getByTestId('offer-more'), n = +(await more.innerText()).match(/\((\d+)\)/)[1]
    await more.tap()
    const all = await kinds(page)
    ok('the count is what opens, in order: now, next, earlier, then records', all.length === n + 1 && all.join() === 'cut,mood,med-note,do-now,inbox,night,taken-off', all)
    ok('in place, with no sheet', !(await covered(page)), await covered(page))
    for (const id of ['cut-behind', 'inbox-card', 'hidden-here']) {
      await openLine(page, id)
      ok(`${id}: every button is 44px, nothing clipped or off the side`, !(await small(page)).length && !(await clipped(page)).length && await wide(page) <= 0, [await small(page), await clipped(page), await wide(page)])
    }
    // Put away, or dealt with, each stays that way.
    await page.locator('[data-offer=mood]').getByTestId('offer-dismiss').tap()
    await page.locator('[data-offer=night]').getByTestId('offer-dismiss').tap()
    await page.getByTestId('med-alerts').getByRole('button', { name: 'Handled' }).tap()
    await (await openLine(page, 'inbox-card')).getByTestId('inbox-remove').tap(); await page.waitForTimeout(500)
    await again(page); await seeLine(page, 'hidden-here')
    // (Mind.jsx asks about one past thing at a time: the exam was behind the night.)
    ok('what was put away is still gone after a reload', (await kinds(page)).join() === 'cut,do-now,miss,taken-off', await kinds(page))
    await openLine(page, 'cut-behind'); await page.getByTestId('keep-cut').first().tap(); await page.waitForTimeout(600)
    ok('the line dealt with, the next takes its place', (await kinds(page))[0] === 'do-now', await kinds(page))
    await page.getByTestId('do-now-card').tap(); await page.waitForTimeout(400)
    ok('one tap opens Focus Now, as before', await page.getByRole('button', { name: 'Exit focus', exact: true }).isVisible())
    ok('no page errors', !errors.length, errors); await ctx.close()
  }
  console.log(`\n— ${width}px: its time has passed —`)
  {
    const { ctx, page } = await openDay(browser, app.url, 'stacked', { width })
    await page.clock.setSystemTime(new Date(2026, 11, 15, 14, 30)); await again(page); await seeLine(page, 'inbox-card')
    const k = await kinds(page)
    ok('by the afternoon the morning’s overlap isn’t the line', k[0] !== 'cut' && !k.includes('cut'), k)
    ok('and it can still be found', k.includes('cut-later'), k)
    ok('yesterday’s late night isn’t brought up twice', k.filter(x => x === 'night').length <= 1, k)
    await page.clock.setSystemTime(new Date(2026, 11, 16, 9, 43)); await again(page); await seeLine(page, 'inbox-card')
    ok('the next day none of it is left over', !(await kinds(page)).some(x => /^(cut|cut-later|taken-off)$/.test(x)) || !/Walk Prince/.test(await page.getByTestId('today-lines').innerText()), await page.getByTestId('today-lines').innerText())
    await ctx.close()
  }
  console.log(`\n— ${width}px: nothing planned —`)
  {
    const { ctx, page, errors } = await openDay(browser, app.url, 'empty', { width })
    ok('no line, no card, nothing to check', !(await kinds(page)).length && await page.getByTestId('offer-more').count() === 0 && await page.getByTestId('med-due').count() === 0, await kinds(page))
    ok('and nothing opened', !(await covered(page)) && await wide(page) <= 0, await covered(page))
    ok('no page errors', !errors.length, errors); await ctx.close()
  }
  console.log(`\n— ${width}px: a timer is running —`)
  {
    const { ctx, page } = await openDay(browser, app.url, 'focus', { width })
    const card = page.getByTestId('do-now-card')
    ok('the timer’s card is up, and the dose', await card.isVisible() && /Write report/.test(await card.innerText()) && await page.getByTestId('med-due').isVisible(), await card.innerText().catch(() => 'none'))
    ok('nothing else is, unless it can’t wait', (await kinds(page)).every(k => ['fit-back', 'fit-ask', 'cut', 'bus', 'fit-note'].includes(k)), await kinds(page))
    ok('nothing opened, nothing off the side', !(await covered(page)) && await wide(page) <= 0, await covered(page))
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('vivian_commitment_meta')); delete m.write; localStorage.setItem('vivian_commitment_meta', JSON.stringify(m)) })
    await again(page); await seeLine(page, 'inbox-card')
    ok('the rest was only waiting', await page.getByTestId('inbox-card').count() === 1 && (await kinds(page)).includes('mood'), await kinds(page))
    await ctx.close()
  }
  console.log(`\n— ${width}px: typing, with the keyboard up —`)
  {
    const { ctx, page } = await openDay(browser, app.url, 'stacked', { width })
    await page.locator('.day-recall-toggle').tap(); await page.setViewportSize({ width, height: 460 })
    const field = page.locator('.day-recall textarea').first(); await field.tap(); await field.fill('Walked by the river')
    const line = (await kinds(page)).join()
    await page.clock.runFor(61000); await page.waitForTimeout(300)
    ok('the words and the cursor stay', await field.inputValue() === 'Walked by the river' && await field.evaluate(e => e === document.activeElement))
    ok('the field is in view and nothing opened over it', await field.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }) && !(await covered(page)))
    ok('still one line, the same one', (await kinds(page)).join() === line && line === 'cut', await kinds(page))
    ok('nothing off the side', await wide(page) <= 0)
    await ctx.close()
  }
}
console.log('\n— the blob never sits on Look back or the line —')
// How far the blob covers what's above the timeline, in px.
const over = (page) => page.evaluate(() => {
  const b = document.querySelector('.rail-blob').getBoundingClientRect()
  return [...document.querySelectorAll('.day-recall :is(button, textarea, input), .today-lines button, .today-lines p')].map(e => e.getBoundingClientRect())
    .filter(r => r.width && r.height && Math.min(b.right, r.right) - Math.max(b.left, r.left) > 0)
    .reduce((n, r) => Math.max(n, Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top)), 0)
})
await Promise.all([320, 390, 430].map(async (width) => {
  for (const [what, h, m] of [['empty', 6, 5], ['empty', 9, 43], ['empty', 23, 30], ['stacked', 6, 10], ['stacked', 9, 43]]) {
    const { ctx, page } = await openDay(browser, app.url, what, { width, now: new Date(2026, 11, 15, h, m) })
    await page.waitForTimeout(2300)
    const at = `${width}px, ${what}, ${h}:${String(m).padStart(2, '0')}`
    ok(`${at}: clear of what’s above`, await over(page) <= 0, await over(page))
    const look = page.locator('.day-recall-toggle'), r = await look.boundingBox()
    ok(`${at}: Look back is big enough to tap`, r.height >= 43.5 && r.width >= 43.5, r)
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${what}-${h}-${width}.png` })
    if (what === 'empty' && h === 9) {
      await look.tap(); await page.waitForTimeout(2300)
      ok(`${at}: open, still clear`, await over(page) <= 0, await over(page))
      const field = page.locator('.day-recall textarea').first(); await field.tap(); await field.fill('Walked by the river')
      await page.setViewportSize({ width, height: 440 }); await page.waitForTimeout(2300)
      ok(`${at}: with a keyboard up, still clear and typed`, await over(page) <= 0 && await field.inputValue() === 'Walked by the river', await over(page))
      await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(300)
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/open-${width}.png` })
      ok(`${at}: the blob isn’t over the “No schedule yet” words`, await page.evaluate(() => { const b = document.querySelector('.rail-blob').getBoundingClientRect(), n = [...document.querySelectorAll('button')].find(e => e.innerText === 'Add a task'); const g = document.createRange(); g.selectNodeContents(n.parentElement); return [...g.getClientRects()].every(r => r.left >= b.right || r.top >= b.bottom || r.bottom <= b.top) }))
    }
    await ctx.close()
  }
}))
console.log('\n— good morning, from its notification —')
{
  const { ctx, page } = await openDay(browser, app.url, 'stacked', { query: '?morning=1' })
  ok('tapped, so it’s open', await page.getByTestId('morning').isVisible())
  await page.getByRole('button', { name: 'Close good morning' }).tap(); await page.waitForTimeout(300)
  ok('closed, the day’s first line is up', (await kinds(page)).join() === 'cut', await kinds(page))
  await again(page); await seeLine(page, 'inbox-card')
  ok('and it isn’t back after a reload', await page.getByTestId('morning').count() === 0 && !(await kinds(page)).includes('morning'), await kinds(page))
  await ctx.close()
}
await browser.close(); app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
