// "Did it happen?" about something still unchecked (components/Mind.jsx).
// The question comes first, with no mood form. "It didn't happen" records just
// that and closes. "It happened" ticks it, and how it felt is optional and
// kept at the event's own time.
import { openOffer, offered } from './_offers.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const DAY = '2026-12-09', KEY = DAY + '_c-chat'
const CHAT = { id: 'c-chat', text: 'Chat with Sam', date: DAY, time: '15:00', durationMins: 30, cat: '', done: false }
const at = (h, m = 0) => new Date(2026, 11, 9, h, m).toISOString()

async function open(width, { tasks = [CHAT], checkins = [], notes = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, 17, 0) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(({ tasks, checkins, notes }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', tasks); set('commitment_meta', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('day_notes', notes); set('wellness_checkins', checkins); set('wellness_episodes', [])
    set('wellness_mind', { since: new Date(2026, 11, 1).getTime(), rules: { askMissed: true, askCheckins: false, askLate: false, askBody: false, askApps: false, askLateNights: false, morning: false, care: false, goodnight: false } })
  }, { tasks, checkins, notes })
  await reload(page)
  return { ctx, page, ask: page.getByTestId('miss-sheet'), felt: page.getByTestId('felt-sheet') }
}
const reload = async (page) => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200) }
const read = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const inboxOf = (page) => page.evaluate(() => Object.keys(localStorage).filter(k => /missed_inbox/.test(k)).flatMap(k => Object.values(JSON.parse(localStorage.getItem(k))?.items || {})))
const shot = async (page, width, name) => { if (SHOTS && width === 390) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/${name}.png` }) } }
const fits = (page, sheet) => sheet.evaluate(el => el.scrollWidth <= el.clientWidth && [...el.querySelectorAll('button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1 }))
const ticked = async (page, id = 'c-chat') => (await read(page, 'completions'))?.[id] === true || !!(await read(page, 'commitments')).find(c => c.id === id)?.done
// With the Undo message up, is every button on the sheet the thing a tap would reach?
const reachable = async (page, sheet) => {
  const toast = page.getByTestId('undo-toast')
  if (!await toast.getByRole('button', { name: 'Undo' }).isVisible()) return 'no Undo message'
  return page.evaluate(id => {
    const top = el => { const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el === hit || el.contains(hit) }
    const buttons = [...document.querySelectorAll(`[data-testid="${id}"] button`), document.querySelector('[data-testid="undo-toast"] button')]
    const hidden = buttons.filter(b => !top(b)).map(b => b.getAttribute('aria-label') || b.textContent)
    const t = document.querySelector('[data-testid="undo-toast"]').getBoundingClientRect(), s = document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect()
    return hidden.length ? 'covered: ' + hidden.join(', ') : t.bottom > s.top || t.top < 0 || t.left < 0 || t.right > innerWidth ? 'Undo overlaps the sheet or the edge' : ''
  }, sheet)
}
const chip = (page) => page.locator('[data-task-row="c-chat"] [data-testid="not-done-chip"]')

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width}px: it didn’t happen —`)
  {
    const { ctx, page, ask, felt } = await open(width)
    await shot(page, width, '1-line')
    await openOffer(page, 'miss')
    ok('the sheet is the question and its answers, nothing else', (await ask.innerText()).replace(/\s*\n\s*/g, '|') === 'Did Chat with Sam happen?|Today 3:00 PM|It happened|It didn’t happen|Later' && await ask.getByRole('button').count() === 3, await ask.innerText())
    ok('and it fits', await fits(page, ask))
    await shot(page, width, '2-did-it-happen')
    await ask.getByTestId('didnt-happen').tap(); await page.waitForTimeout(500)
    ok('Undo says it plainly, not cut off', await page.getByTestId('undo-toast').locator('span').first().evaluate(el => el.innerText.trim() === 'Chat with Sam didn’t happen.' && el.scrollWidth <= el.clientWidth))
    ok('it closes, with no mood asked', !(await page.locator('.mind-scrim').isVisible()) && await felt.count() === 0)
    const note = (await read(page, 'day_notes'))[KEY]
    ok('what is kept is only that it didn’t happen', note?.notDone === true && note.didntHappen === true && !note.mood && !(await ticked(page)), JSON.stringify(note))
    ok('the day says so in those words', (await chip(page).textContent()) === 'Didn’t happen')
    await shot(page, width, '3-didnt-happen')
    await reload(page)
    ok('not asked again after a reload', !(await offered(page, 'miss')))
    ok('no mood was written', (await read(page, 'wellness_checkins')).length === 0)
    ok('nothing went to the inbox, and it kept its day', (await inboxOf(page)).length === 0 && (await read(page, 'commitments'))[0].date === DAY)
    await ctx.close()
  }
  console.log(`\n— ${width}px: it happened, then Skip —`)
  {
    const { ctx, page, ask, felt } = await open(width)
    await openOffer(page, 'miss'); await ask.getByTestId('did-happen').tap(); await felt.waitFor()
    ok('how it felt is optional: Skip, and Save waits until a cloud is picked', await felt.getByTestId('felt-skip').isVisible() && await felt.getByTestId('felt-save').isDisabled() && await felt.getByTestId('fx-part').count() === 0 && await fits(page, felt))
    { const why = await reachable(page, 'felt-sheet'); ok('every face, Skip and Undo can be tapped while the Undo message shows', !why && await felt.locator('.rail-moodpick').count() === 5, why) }
    await shot(page, width, '4-how-did-it-feel')
    await felt.getByTestId('felt-skip').tap(); await page.waitForTimeout(400)
    ok('ticked, with no mood written', await ticked(page) && (await read(page, 'wellness_checkins')).length === 0 && !(await page.locator('.mind-scrim').isVisible()))
    await reload(page)
    ok('and not asked again', !(await offered(page, 'miss')) && await ticked(page))
    await ctx.close()
  }
  console.log(`\n— ${width}px: it happened, with a mood —`)
  {
    const { ctx, page, ask, felt } = await open(width)
    await openOffer(page, 'miss'); await ask.getByTestId('did-happen').tap()
    await felt.getByTestId('mood-4').tap(); await felt.getByTestId('felt-save').tap(); await page.waitForTimeout(500)
    await shot(page, width, '5-mood-saved')
    ok('a face, then Save, closes it', !(await felt.isVisible()))
    const kept = await read(page, 'wellness_checkins')
    ok('one mood, at the event’s time, named for the event', kept.length === 1 && kept[0].mood === 4 && kept[0].ts === at(15) && kept[0].retrospective === true && kept[0].about === 'Chat with Sam' && kept[0].eventKey === KEY && !/miss/i.test(JSON.stringify(kept[0])), JSON.stringify(kept))
    ok('and it is ticked', await ticked(page))
    await page.getByTestId('undo-toast').getByRole('button', { name:'Undo' }).tap(); await page.waitForTimeout(400)
    ok('Undo takes the mood back and leaves the tick', (await read(page, 'wellness_checkins')).length === 0 && await ticked(page))
    await ctx.close()
  }
  console.log(`\n— ${width}px: Later —`)
  {
    const { ctx, page, ask } = await open(width)
    await openOffer(page, 'miss'); await ask.getByTestId('miss-later').tap(); await page.waitForTimeout(300)
    ok('it goes away', !(await offered(page, 'miss')) && !(await ask.isVisible()))
    await reload(page)
    ok('and stays away after a reload', !(await offered(page, 'miss')))
    await page.clock.runFor(121 * 60000); await page.waitForTimeout(600)
    ok('later there is one question, not two', await offered(page, 'miss') && await page.locator('[data-offer]:not([data-offer=do-now])').count() === 1, await page.locator('[data-offer]').allInnerTexts())
    ok('and nothing was recorded meanwhile', !(await ticked(page)) && !(await read(page, 'day_notes'))?.[KEY] && (await read(page, 'wellness_checkins')).length === 0)
    await openOffer(page, 'miss'); await ask.getByTestId('miss-later').tap(); await page.waitForTimeout(300)
    await page.clock.runFor(121 * 60000); await page.waitForTimeout(600)
    ok('a second Later is the last: it is not asked a third time', !(await offered(page, 'miss')))
    await reload(page)
    ok('nor after a reload, and still nothing is recorded', !(await offered(page, 'miss')) && !(await ticked(page)) && !(await read(page, 'day_notes'))?.[KEY] && (await read(page, 'wellness_checkins')).length === 0)
    await ctx.close()
  }
  console.log(`\n— ${width}px: a mood is already there —`)
  for (const [how, seed] of [['logged while it was on', { checkins: [{ id: 'k1', date: DAY, ts: at(15, 20), mood: 2 }] }], ['on its note', { notes: { [KEY]: { taskId: 'c-chat', date: DAY, mood: 5, at: at(15, 40) } } }]]) {
    const { ctx, page, ask, felt } = await open(width, seed)
    await openOffer(page, 'miss'); await ask.getByTestId('did-happen').tap(); await page.waitForTimeout(500)
    ok(`${how}: ticked and closed, not asked for a mood`, await ticked(page) && await felt.count() === 0 && !(await page.locator('.mind-scrim').isVisible()))
    ok('and the mood is untouched', JSON.stringify(await read(page, 'wellness_checkins')) === JSON.stringify(seed.checkins || []) && ((await read(page, 'day_notes'))?.[KEY]?.mood ?? null) === (seed.notes ? 5 : null))
    await ctx.close()
  }
  console.log(`\n— ${width}px: several —`)
  {
    const { ctx, page, ask, felt } = await open(width, { tasks: [CHAT, { ...CHAT, id: 'c-two', text: 'Coffee with the whole reading group downtown', time: '13:00' }, { ...CHAT, id: 'c-three', text: 'Laundry', time: '14:00' }] })
    await openOffer(page, 'miss')
    ok('one question, each with its own two answers', /^Did these happen\?/.test(await ask.innerText()) && await ask.getByRole('button').count() === 7 && await fits(page, ask), await ask.innerText())
    await shot(page, width, '6-several')
    await ask.locator('li', { hasText: 'Coffee' }).getByTestId('didnt-happen').tap(); await page.waitForTimeout(400)
    { const why = await reachable(page, 'miss-sheet'); ok('the rest can be tapped while Undo shows', !why, why) }
    ok('answering one leaves the rest', await ask.locator('li').count() === 2 && (await read(page, 'day_notes'))[DAY + '_c-two']?.didntHappen === true)
    await ask.locator('li', { hasText: 'Laundry' }).getByTestId('did-happen').tap(); await felt.getByTestId('felt-skip').tap(); await page.waitForTimeout(300)
    ok('and the last is asked by name', /Did Chat with Sam happen\?/.test(await ask.innerText()) && await ticked(page, 'c-three'))
    await ask.getByTestId('didnt-happen').tap(); await page.waitForTimeout(400)
    ok('then it is done', !(await page.locator('.mind-scrim').isVisible()) && !(await offered(page, 'miss')))
    await ctx.close()
  }
}

console.log('\n— Undo while it asks how it felt —')
{
  const { ctx, page, ask, felt } = await open(390)
  await openOffer(page, 'miss'); await ask.getByTestId('did-happen').tap(); await felt.waitFor()
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).tap(); await felt.waitFor({ state: 'hidden' })
  ok('takes the tick off and the feeling question with it', !(await ticked(page)) && (await read(page, 'wellness_checkins')).length === 0 && await offered(page, 'miss'))
  await ctx.close()
}
console.log('\n— Undo, and what older marks say —')
{
  const { ctx, page, ask } = await open(390)
  await openOffer(page, 'miss'); await ask.getByTestId('didnt-happen').tap(); await chip(page).waitFor()
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).tap(); await chip(page).waitFor({ state: 'hidden' })
  ok('Undo takes the mark off whole', !(await read(page, 'day_notes'))?.[KEY], JSON.stringify(await read(page, 'day_notes')))
  ok('so the question is open again, as a line and not a sheet', await offered(page, 'miss') && !(await page.locator('.mind-scrim').isVisible()))
  await ctx.close()
}
{
  const { ctx, page } = await open(390, { notes: { [KEY]: { taskId: 'c-chat', date: DAY, notDone: true, at: at(16) } } })
  ok('an older mark still says “Didn’t get to it” and isn’t asked about', (await chip(page).textContent()) === 'Didn’t get to it' && !(await offered(page, 'miss')))
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
