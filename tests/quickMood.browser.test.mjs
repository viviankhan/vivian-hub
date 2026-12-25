// One tap on a face saves the mood: once, at the right time, with Undo, and with
// the rest of the form a tap away on that same entry.
//   node tests/quickMood.browser.test.mjs        SHOTS=<dir> also takes pictures
import { DAY, PAST, ok, open, settle, shot, toPast, finish } from './_blobPage.mjs'

const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_wellness_' + k) || 'null'), k)
const moods = async (page) => (await get(page, 'checkins')) || []
const spells = async (page) => (await get(page, 'episodes')) || []
const local = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const toast = (page) => page.getByTestId('undo-toast')
const said = async (page) => (await toast(page).locator('span').first().innerText()).trim()
const openMood = async (page) => { await page.locator('.rail-blob-btn').click(); await page.getByTestId('log-mood').click(); await settle(page) }
const undo = async (page) => { await toast(page).getByRole('button', { name:'Undo' }).click(); await settle(page) }
// Hold beside the timeline, in the gap between two tasks. `drag` covers a stretch.
async function hold(page, a, b, drag = 0) {
  const spot = await page.evaluate(([a, b]) => {
    const rows = [...document.querySelectorAll('[data-task-span]')], find = m => rows.find(r => r.dataset.smin === String(m))
    find(a).scrollIntoView({ block:'center' })
    return { x:36, y:Math.min(620, (find(a).getBoundingClientRect().bottom + find(b).getBoundingClientRect().top) / 2) }
  }, [a, b])
  await page.mouse.move(spot.x, spot.y); await page.mouse.down(); await page.clock.runFor(600); await page.waitForTimeout(100)
  if (drag) await page.mouse.move(spot.x, spot.y + drag, { steps:4 })
  await page.mouse.up(); await settle(page)
}
const title = (page) => page.locator('.rail-sheet-title').innerText()

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width}px —`)
  const { ctx, page } = await open({ width })
  await openMood(page); await shot(page, `${width}-4-faces`)
  const sheet = page.getByRole('dialog', { name:'How are you, right now?' })
  ok('faces first: five of them, four conditions, and Add details', await sheet.locator('.rail-moodpick').count() === 5 && await sheet.locator('.rail-often button').count() === 4
    && await sheet.locator('input, textarea').count() === 0 && await page.getByTestId('rail-log').count() === 0)
  const bad = await sheet.evaluate(s => {
    const out = [], box = s.getBoundingClientRect()
    if (box.left < 0 || box.right > innerWidth || box.bottom > innerHeight || s.scrollWidth > s.clientWidth) out.push('the sheet runs off')
    for (const b of s.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 44) out.push(`${b.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`) }
    return out
  })
  ok('all 44 px or more, on the screen', !bad.length, bad.join(' | '))
  // A quick double tap.
  const face = await page.getByRole('button', { name:'Good', exact:true }).boundingBox(), x = face.x + face.width / 2, y = face.y + face.height / 2
  await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); await settle(page); await shot(page, `${width}-5-saved`)
  let all = await moods(page)
  ok('a double tap on a face saves one mood', all.length === 1 && all[0].mood === 4 && all[0].date === DAY, JSON.stringify(all))
  ok('at the time it is', local(all[0].ts) === `${DAY} 13:12`, local(all[0].ts))
  ok('and nothing it wasn’t told', !all[0].note && !all[0].emotions.length && all[0].health == null && all[0].energy == null && all[0].moodFine == null)
  ok('the sheet is closed, and it says what it saved', await page.locator('.rail-overlay').count() === 0 && await said(page) === 'Good, 1:12 PM', await said(page))
  const over = await toast(page).evaluate(t => {
    const r = t.getBoundingClientRect(), out = [], hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    if (r.left < 0 || r.right > innerWidth) out.push('off the screen')
    for (const e of document.querySelectorAll('.today-fab, .bottom-nav')) if (hit(r, e.getBoundingClientRect())) out.push('over ' + e.className)
    const s = t.querySelector('span'); if (s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1) out.push('its words are cut')
    return out
  })
  ok('its message is whole and covers no button', !over.length, over.join(' | '))
  const id = all[0].id
  await page.getByTestId('undo-more').click(); await settle(page); await shot(page, `${width}-6-details`)
  ok('Add details opens the whole form, on what was saved', await page.getByRole('button', { name:'Good', exact:true }).getAttribute('aria-pressed') === 'true'
    && await page.getByTestId('health-slider').count() === 1 && await page.getByTestId('fx-part').count() === 1 && await page.locator('.rail-when').count() === 1)
  await page.getByTestId('sub-moods').locator('.rail-emo').first().click()
  await page.getByTestId('mood-why').click(); await page.locator('.rail-note').first().fill('A made-up reason')
  // The keyboard comes up over the bottom of the page, as it does on an iPhone.
  await page.evaluate(() => { Object.defineProperty(visualViewport, 'height', { configurable:true, value:innerHeight - 340 }); visualViewport.dispatchEvent(new Event('resize')) })
  await settle(page); await shot(page, `${width}-7-details-keyboard`)
  const under = await page.locator('.rail-note').first().evaluate(n => { const r = n.getBoundingClientRect(), s = n.closest('.rail-sheet').getBoundingClientRect(), h = visualViewport.height; return [r.top < s.top, r.bottom > h, s.bottom > h, s.top < 0].map(Number).join() + ` ${Math.round(s.top)}-${Math.round(s.bottom)} of ${h}` })
  ok('with the keyboard up, the sheet and what you’re typing are above it', under.startsWith('0,0,0,0'), under)
  await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')) }); await settle(page)
  await page.getByTestId('rail-log').click(); await settle(page)
  all = await moods(page)
  ok('saving them changes that one, and makes no second', all.length === 1 && all[0].id === id && all[0].note === 'A made-up reason' && all[0].emotions.length === 1 && local(all[0].ts) === `${DAY} 13:12`, JSON.stringify(all))
  await undo(page); all = await moods(page)
  ok('Undo takes the details back', all.length === 1 && !all[0].note)
  await ctx.close()
}

console.log('\n— Undo —')
{
  const { ctx, page } = await open()
  const game = JSON.stringify(await get(page, 'game'))
  await openMood(page); await page.getByRole('button', { name:'Low', exact:true }).click(); await settle(page)
  ok('a tap saves', (await moods(page)).length === 1)
  await undo(page)
  ok('Undo removes it, and what it earned', (await moods(page)).length === 0 && ((await get(page, 'game'))?.lastCheckIn ?? null) === (JSON.parse(game)?.lastCheckIn ?? null))
  await page.reload({ waitUntil:'networkidle' }); await settle(page)
  ok('for good', (await moods(page)).length === 0)
  console.log('\n— nothing is saved by looking —')
  await openMood(page)
  const a = await page.getByRole('button', { name:'Rough', exact:true }).boundingBox(), b = await page.getByRole('button', { name:'Great', exact:true }).boundingBox()
  await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 20, b.y + 20, { steps:8 }); await page.mouse.up(); await settle(page)
  ok('a finger dragged across the faces saves nothing', (await moods(page)).length === 0 && await page.getByTestId('quick-mood').count() === 1)
  await page.getByTestId('moment-details').click(); await settle(page)
  await page.getByRole('button', { name:'Okay', exact:true }).click(); await settle(page)
  ok('in the whole form a face only picks', (await moods(page)).length === 0 && await page.getByTestId('rail-log').innerText() === 'Log this moment')
  await page.locator('.rail-film').click({ position:{ x:10, y:10 } }); await settle(page)
  ok('and closing it saves nothing', (await moods(page)).length === 0 && await page.locator('.rail-overlay').count() === 0)
  await ctx.close()
}

console.log('\n— another time —')
{
  const { ctx, page } = await open()
  await hold(page, 480, 570)          // between Breakfast and Reading group
  const asked = await title(page), hhmm = /at (\d+):(\d\d) AM\?$/.exec(asked)
  ok('holding beside this morning asks about then', !!hhmm && !/yesterday/.test(asked), asked)
  await page.getByRole('button', { name:'Rough', exact:true }).click(); await settle(page)
  let c = (await moods(page))[0]
  ok('one tap saves it then', c?.mood === 1 && local(c.ts) === `${DAY} ${hhmm[1].padStart(2, '0')}:${hhmm[2]}` && await said(page) === `Rough, ${hhmm[1]}:${hhmm[2]} AM`, `${c && local(c.ts)} ${await said(page)}`)
  await undo(page)
  await toPast(page); await hold(page, 480, 600)
  const past = await title(page), p = /^How were you yesterday at (\d+):(\d\d) AM\?$/.exec(past)
  ok('on a past day it names the day', !!p, past)
  await page.locator('.rail-often button').first().click(); await settle(page)
  const e = (await spells(page))[0]
  ok('a condition there is one moment on that day, not one still going', e && local(e.start) === `${PAST} ${p[1].padStart(2, '0')}:${p[2]}` && e.end === e.start, JSON.stringify(e))
  await page.getByTestId('undo-more').click(); await settle(page)
  await page.getByTestId('intensity-slider').fill('6'); await page.getByTestId('rail-log').click(); await settle(page)
  const e2 = await spells(page)
  ok('its details go on it', e2.length === 1 && e2[0].id === e.id && e2[0].intensity === 6 && e2[0].end === e.end, JSON.stringify(e2))
  await hold(page, 600, 1080, 60)
  ok('a drag asks about the stretch', /^How were you yesterday from .* to .*\?$/.test(await title(page)), await title(page))
  await page.getByRole('button', { name:'Okay', exact:true }).click(); await settle(page)
  c = (await moods(page))[0]
  ok('and one tap keeps both ends', c && c.date === PAST && Date.parse(c.endTs) > Date.parse(c.ts), JSON.stringify(c))
  await ctx.close()
}
{
  const { ctx, page } = await open()
  await toPast(page); await openMood(page); await shot(page, '390-7-faces-past')
  ok('the blob on a past day asks about that day', await title(page) === 'How were you yesterday at 1:10 PM?', await title(page))
  await page.getByRole('button', { name:'Great', exact:true }).click(); await settle(page)
  const c = (await moods(page))[0]
  ok('and saves there, not now', c?.date === PAST && local(c.ts) === `${PAST} 13:10` && await said(page) === 'Great, yesterday 1:10 PM', JSON.stringify(c))
  await page.locator('.rail-marker, .rail-mark').first().click().catch(() => {}); await settle(page)
  ok('its cloud opens the same details', await page.getByTestId('mood-details').count() === 1)
  await page.getByTestId('mood-details').click(); await settle(page)
  await page.getByRole('button', { name:'Good', exact:true }).click(); await page.getByTestId('rail-log').click(); await settle(page)
  const all = await moods(page)
  ok('on the same entry', all.length === 1 && all[0].id === c.id && all[0].mood === 4 && all[0].date === PAST, JSON.stringify(all))
  await ctx.close()
}

console.log('\n— a symptom, without rating a mood —')
{
  const { ctx, page } = await open()
  const game = JSON.stringify(await get(page, 'game'))
  await openMood(page)
  await page.getByRole('button', { name:'In pain', exact:true }).click(); await settle(page)
  let e = await spells(page)
  ok('from a fresh open, one tap on In pain saves it', e.length === 1 && e[0].effectId === 'fx-pain' && local(e[0].start) === `${DAY} 13:12` && await said(page) === 'In pain, 1:12 PM', JSON.stringify(e))
  ok('and writes no mood', !(await moods(page)).length && !Object.keys(e[0]).some(k => /mood/i.test(k)) && JSON.stringify(await get(page, 'game')) === game, JSON.stringify([await moods(page), e]))
  await page.getByTestId('undo-more').click(); await settle(page)
  await page.getByTestId('intensity-slider').fill('4'); await page.getByTestId('rail-log').click(); await settle(page)
  e = await spells(page)
  ok('nor do its details need one', e.length === 1 && e[0].intensity === 4 && !(await moods(page)).length, JSON.stringify(e))
  await openMood(page)
  const shown = await page.locator('.rail-often button').allInnerTexts()
  await page.getByTestId('moment-details').click(); await settle(page); await shot(page, '390-8-other-symptom')
  ok('Undo from the last save is off the sheet', await page.evaluate(() => { const t = document.querySelector('[data-testid="undo-toast"]'); return !t || t.getBoundingClientRect().bottom <= document.querySelector('.rail-overlay > .rail-sheet').getBoundingClientRect().top }))
  const other = page.locator('.rail-fxpick', { hasText:'Overstimulated' })
  ok('one that isn’t among the four is in Add details, with no face picked', !shown.some(t => /Overstimulated/.test(t)) && await other.isVisible() && await page.locator('.rail-moodpick.on').count() === 0)
  await other.click(); await page.getByTestId('rail-log').click(); await settle(page)
  e = await spells(page)
  ok('and saves by itself too', e.length === 2 && e.some(x => x.effectId === 'fx-wired') && !(await moods(page)).length, JSON.stringify(e))
  await ctx.close()
}

console.log('\n— conditions —')
{
  const old = (effectId, n) => Array.from({ length:n }, (_, i) => ({ id:`${effectId}-${i}`, effectId, start:new Date(2026, 11, 1 + i, 9).toISOString(), end:new Date(2026, 11, 1 + i, 10).toISOString(), note:'', photos:[] }))
  const { ctx, page } = await open()
  await openMood(page)
  const first = await page.locator('.rail-often button').evaluateAll(b => b.map(x => x.dataset.testid.replace('quick-fx-', '')))
  await page.locator('.rail-film').click({ position:{ x:10, y:10 } })
  await openMood(page); await page.getByTestId('moment-details').click(); await settle(page)
  ok('the full list is still in the details', await page.locator('.rail-fxpick:not(.rail-fxpick-add)').count() > 4)
  await ctx.close()
  const again = await open({ episodes:old(first[3], 3) })
  await openMood(again.page)
  ok('the ones you log most come first', (await again.page.locator('.rail-often button').first().getAttribute('data-testid')) === `quick-fx-${first[3]}`)
  await again.page.locator('.rail-often button').first().click(); await settle(again.page)
  const now = (await spells(again.page)).find(e => !e.end)
  ok('one tap starts it from now', now?.effectId === first[3] && local(now.start) === `${DAY} 13:12`, JSON.stringify(now))
  await openMood(again.page)
  ok('and it isn’t offered again while it’s going', await again.page.getByTestId(`quick-fx-${first[3]}`).count() === 0)
  await again.page.locator('.rail-film').click({ position:{ x:10, y:10 } }); await undo(again.page)
  ok('Undo takes only that one', (await spells(again.page)).length === 3)
  await again.ctx.close()
}

console.log('\n— on the Wellness page too —')
{
  const { ctx, page } = await open()
  await page.evaluate(() => localStorage.setItem('vivian_last_tab', JSON.stringify('wellness')))
  await page.reload({ waitUntil:'networkidle' }); await settle(page)
  if (!await page.getByTestId('quick-mood').count()) { await page.evaluate(() => localStorage.setItem('vivian_last_tab', 'wellness')); await page.reload({ waitUntil:'networkidle' }); await settle(page) }
  await page.getByTestId('quick-mood').getByTestId('mood-3').click(); await settle(page)
  const all = await moods(page)
  ok('one tap saves it there', all.length === 1 && all[0].mood === 3 && await said(page) === 'Okay, 1:12 PM', JSON.stringify(all))
  await page.getByTestId('undo-more').click(); await settle(page)
  ok('with the same details', await page.getByTestId('details-sheet').getByTestId('health-slider').count() === 1)
  await page.keyboard.press('Escape'); await settle(page); await undo(page)
  ok('and the same Undo', (await moods(page)).length === 0)
  await ctx.close()
}

console.log('\n— from the keyboard, and offline —')
{
  const { ctx, page } = await open()
  await ctx.setOffline(true)
  await page.locator('.rail-blob-btn').focus(); await page.keyboard.press('Enter'); await settle(page)
  await page.keyboard.press('Enter'); await settle(page)
  await page.keyboard.press('Tab')
  ok('the first Tab is the first face, by name', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Rough')
  await page.keyboard.press('Escape'); await settle(page)
  ok('Escape closes it with nothing saved', await page.locator('.rail-overlay').count() === 0 && !(await moods(page)).length)
  await page.keyboard.press('Enter'); await settle(page); await page.keyboard.press('Enter'); await settle(page)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter'); await settle(page)
  ok('Enter on a face saves it, offline too', (await moods(page)).length === 1 && (await moods(page))[0].mood === 3 && await said(page) === 'Okay, 1:12 PM')
  await ctx.setOffline(false)
  await page.reload({ waitUntil:'networkidle' }); await settle(page)
  ok('and it is still there after opening Bloom again', (await moods(page)).length === 1)
  await ctx.close()
}
await finish()
