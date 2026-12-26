// The mood sheet: tapping a face or a condition only picks, the button saves both,
// × closes without saving, and one Undo takes back what was saved together.
//   node tests/moodSheet.browser.test.mjs        SHOTS=<dir> also takes pictures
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

const face = (page, name) => page.getByRole('button', { name, exact:true })
const save = async (page) => { await page.getByTestId('rail-log').click(); await settle(page) }

for (const width of [320, 390]) {
  console.log(`\n— ${width}px —`)
  const { ctx, page } = await open({ width })
  await openMood(page); await shot(page, `${width}-1-open`)
  const sheet = page.getByRole('dialog', { name:'How are you, right now?' })
  ok('the whole sheet is there at once', await sheet.locator('.rail-moodpick').count() === 5 && await page.getByTestId('fx-part').isVisible() && await page.getByTestId('mood-slider').count() === 1)
  await face(page, 'Good').click(); await page.locator('.rail-fxpick', { hasText:'In pain' }).click(); await settle(page); await shot(page, `${width}-2-both`)
  ok('a face and a condition stay picked together, with nothing saved', await face(page, 'Good').getAttribute('aria-pressed') === 'true' && await page.locator('.rail-fxpick.sel').count() === 1
    && await page.getByTestId('rail-log').innerText() === 'Log both' && !(await moods(page)).length && !(await spells(page)).length)
  await sheet.evaluate(s => { s.scrollTop = s.scrollHeight }); await settle(page); await shot(page, `${width}-3-scrolled`)
  const x = page.getByTestId('moment-close')
  const why = await x.evaluate(b => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44 || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ? JSON.stringify(r) : '' })
  ok('× is in reach when the sheet is scrolled', !why, why)
  await x.click(); await settle(page)
  ok('and closes it with nothing saved', await page.locator('.rail-overlay').count() === 0 && !(await moods(page)).length && !(await spells(page)).length)
  await openMood(page); await face(page, 'Good').click(); await page.locator('.rail-fxpick', { hasText:'In pain' }).click(); await save(page); await shot(page, `${width}-4-saved`)
  const m = await moods(page), e = await spells(page)
  ok('the button saves both, now', m.length === 1 && m[0].mood === 4 && local(m[0].ts) === `${DAY} 13:12` && e.length === 1 && e[0].effectId === 'fx-pain' && !e[0].end, JSON.stringify([m, e]))
  ok('closes, and says both', await page.locator('.rail-overlay').count() === 0 && await said(page) === 'Good and In pain, 1:12 PM', await said(page))
  await undo(page)
  ok('one Undo takes both back', !(await moods(page)).length && !(await spells(page)).length)
  await ctx.close()
}

console.log('\n— several conditions —')
{
  const { ctx, page } = await open()
  await openMood(page)
  for (const name of ['In pain', 'Overstimulated', 'Tired']) if (await page.locator('.rail-fxpick', { hasText:name }).count()) await page.locator('.rail-fxpick', { hasText:name }).first().click()
  const tiles = page.locator('.rail-fxgrid .rail-fxpick:not(.rail-fxpick-add):not(.sel)')
  while (await page.locator('.rail-fxpick.sel').count() < 3) await tiles.first().click()
  ok('three stay picked, each with its own strength and note', await page.locator('.rail-fxpick.sel').count() === 3 && await page.getByTestId('intensity-slider').count() === 3 && await page.getByTestId('rail-log').innerText() === 'Log all 3', await page.getByTestId('rail-log').innerText())
  const pain = page.getByTestId('fx-own-fx-pain'), wired = page.getByTestId('fx-own-fx-wired')
  await pain.getByTestId('intensity-slider').fill('7'); await pain.locator('textarea').fill('left hand'); await wired.getByTestId('intensity-slider').fill('2')
  await shot(page, '390-5-three')
  await page.locator('.rail-fxpick.sel').last().click()
  ok('a second tap lets just that one go', await page.locator('.rail-fxpick.sel').count() === 2 && await page.getByTestId('rail-log').innerText() === 'Log both')
  await page.locator('.rail-fxpick:not(.sel):not(.rail-fxpick-add)').first().click(); await save(page); await shot(page, '390-6-three-saved')
  const e = await spells(page), of = id => e.find(x => x.effectId === id)
  ok('all are saved, each with its own', e.length === 3 && new Set(e.map(x => x.id)).size === 3, JSON.stringify(e))
  for (const [id, n, note] of [['fx-pain', 7, 'left hand'], ['fx-wired', 2, '']]) if (of(id)) ok(`${id} keeps its strength and note`, of(id).intensity === n && of(id).note === note, JSON.stringify(of(id)))
  ok('and the message counts them', await said(page) === '3 conditions, 1:12 PM', await said(page))
  await undo(page)
  ok('one Undo takes all of them back', !(await spells(page)).length)
  await ctx.close()
}

console.log('\n— a condition by itself, and another time —')
{
  const { ctx, page } = await open()
  await openMood(page); await page.locator('.rail-fxpick', { hasText:'In pain' }).click(); await save(page)
  ok('a condition needs no mood', (await spells(page)).length === 1 && !(await moods(page)).length)
  await toPast(page); await hold(page, 480, 600)
  await face(page, 'Rough').click(); await save(page)
  const c = (await moods(page))[0]
  ok('on a past day it saves there', c?.mood === 1 && c.date === PAST, JSON.stringify(c))
  await page.locator('.rail-marker, .rail-mark').first().click(); await settle(page)
  await page.getByTestId('note-edit').click(); await page.getByTestId('note-editor').locator('textarea').fill('Rained all morning'); await page.getByTestId('note-save').click(); await settle(page)
  const noted = (await moods(page))[0]
  ok('its card takes a note, and changes nothing else', noted.note === 'Rained all morning' && JSON.stringify({ ...noted, note:c.note }) === JSON.stringify({ ...c, note:c.note }), JSON.stringify(noted))
  await page.getByTestId('mood-details').click(); await settle(page)
  await face(page, 'Good').click(); await save(page)
  const all = await moods(page)
  ok('and opening it later changes that same one', all.length === 1 && all[0].id === c.id && all[0].mood === 4 && all[0].date === PAST && all[0].note === 'Rained all morning', JSON.stringify(all))
  await ctx.close()
}

console.log('\n— on the Wellness page —')
{
  const { ctx, page } = await open()
  await page.evaluate(() => localStorage.setItem('vivian_last_tab', 'wellness'))
  await page.reload({ waitUntil:'networkidle' }); await settle(page)
  await page.getByTestId('mood-3').click(); await save(page)
  ok('the Wellness page saves the same way', (await moods(page))[0]?.mood === 3 && await said(page) === 'Okay, 1:12 PM', await said(page))
  await undo(page)
  ok('with the same Undo', !(await moods(page)).length)
  await ctx.close()
}
await finish()
