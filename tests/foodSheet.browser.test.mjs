// The Log food sheet at three phone widths: what it holds, how it closes, and
// that a meal is three taps. Made-up entries and a drawn picture; nothing
// leaves the machine. ENGINE=webkit runs it in WebKit where that's installed.
import * as playwright from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBlobMenu, tapLogFood, tapPhoto } from './_blobMenu.mjs'
import { openOffer } from './_offers.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url)), base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target = resolve(dist, path.slice(base.length)), file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type':mime[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`, SHOTS = process.env.SHOT_DIR, webkit = process.env.ENGINE === 'webkit'
const browser = await playwright[webkit ? 'webkit' : 'chromium'].launch(!webkit && process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const errors = [], sent = []
const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), NOW = T(18, 12, 40)
const past = (n, slot, h, food) => ({ id:`old${n}${slot}`, food, foodNameMissing:false, slot, recordedAt:T(n, h), updatedAt:T(n, h), photoAt:null, photoSource:null, eatenAt:T(n, h), servings:null, labelKcal:null, servingSize:'', labelSource:null })
const PAST = [14, 15, 16, 17].flatMap(n => [past(n, 'breakfast', 8, 'Oats'), past(n, 'lunch', 12, 'A rather long name for a lunch, with rice, beans and roasted vegetables'), past(n, 'dinner', 18, 'Pasta')])

async function open(width, height = 844, { food = PAST, rules = {}, at = NOW } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, hasTouch:true, isMobile:true, serviceWorkers:'block', deviceScaleFactor:SHOTS ? 2 : 1 })
  await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(origin) || /^(blob|data):/.test(u)) return r.continue(); if (r.request().method() !== 'GET') sent.push(u); return r.abort() })
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.clock.install({ time:at })
  await page.goto(origin + base + 'manifest.webmanifest').catch(() => {})
  await page.goto(origin + base, { waitUntil:'load' })
  await page.evaluate(({ food, rules }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('wellness_food_intake', Object.fromEntries(food.map(r => [r.id, JSON.stringify(r)])))
    set('wellness_mind', { since:1, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false, ...rules } })
    set('commitments', [[8, 'Stretch'], [9, 'Read a chapter'], [11, 'Laundry'], [14, 'Write'], [16, 'Walk'], [18, 'Tidy up'], [20, 'Call a friend']].map(([h, text], i) => ({ id:'c' + i, text, date:'2026-12-18', time:`${String(h).padStart(2, '0')}:00`, durationMins:60 })))
    set('wellness_checkins', [{ id:'m1', date:'2026-12-18', ts:new Date(2026, 11, 18, 9).toISOString(), mood:4, emotions:[], photos:[] }])
    set('recurring_tasks_v2', []); localStorage.setItem('vivian_last_tab', 'today')
  }, { food, rules })
  await page.reload({ waitUntil:'load' }); await page.locator('.rail-blob-btn').waitFor(); await page.clock.runFor(1500); await page.waitForTimeout(300)
  return { ctx, page }
}
const log = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('vivian_wellness_food_intake') || '{}')).map(v => typeof v === 'string' ? JSON.parse(v) : v))
const fresh = async page => { await page.clock.runFor(400); await page.waitForTimeout(150); return (await log(page)).filter(r => !/^old/.test(r.id)) }
const settle = async page => { await page.clock.runFor(400); await page.waitForTimeout(120) }
const shot = async (page, name) => { if (SHOTS) { await settle(page); await page.screenshot({ path:`${SHOTS}/${name}.png` }) } }
const plate = page => page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 600; c.height = 500
  const x = c.getContext('2d'), dot = (a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }
  x.fillStyle = '#D9C7B0'; x.fillRect(0, 0, 600, 500); dot(300, 250, 210, '#fff'); dot(300, 250, 160, '#C98B4A'); for (let i = 0; i < 12; i++) dot(230 + (i * 31) % 130, 180 + (i * 47) % 130, 18, '#5C8F4B')
  return c.toDataURL('image/jpeg', .85).split(',')[1]
}).then(s => Buffer.from(s, 'base64'))
// Every box on the sheet, against the sheet's own edges and the screen's.
const bad = page => page.evaluate(() => {
  const box = document.querySelector('.food-sheet'), s = box.getBoundingClientRect(), out = []
  const name = e => `${e.tagName} ${e.getAttribute('aria-label') || e.className || e.textContent.slice(0, 20)}`
  if (s.left < 0 || s.right > innerWidth || s.top < 0 || s.bottom > innerHeight + 1) out.push(`sheet ${s.left},${s.top},${s.right},${s.bottom}`)
  for (const e of box.querySelectorAll('*')) {
    const r = e.getBoundingClientRect()
    if (r.width && (r.left < s.left - .5 || r.right > s.right + .5)) out.push(`off: ${name(e)} ${Math.round(r.left)}–${Math.round(r.right)}`)
  }
  for (const e of box.querySelectorAll('.food-body, .food-rows, .food-what')) if (e.scrollWidth > e.clientWidth + 1) out.push(`cut: ${name(e)}`)
  for (const e of box.querySelectorAll('button, summary, input, select')) {
    if (!e.checkVisibility() || e.hidden) continue
    const r = (e.type === 'checkbox' ? e.closest('label') : e).getBoundingClientRect()
    if (r.width < 43.5 || r.height < 43.5) out.push(`small: ${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`)
    if (/INPUT|SELECT/.test(e.tagName)) {
      if (parseFloat(getComputedStyle(e).fontSize) < 16) out.push('zooms: ' + name(e))
      if (!e.getAttribute('aria-label') && !e.closest('label')?.textContent.trim()) out.push('no label: ' + name(e))
      if (/date|time/.test(e.type)) out.push('native picker: ' + name(e))
    }
  }
  if (box.querySelector('.food-body').getBoundingClientRect().bottom > box.querySelector('.food-foot').getBoundingClientRect().top + 1) out.push('Save is over what’s above it')
  if (document.documentElement.scrollWidth > innerWidth) out.push('page runs sideways')
  return out
})

for (const width of [320, 390, 430]) {
  const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', `${width}: ${n}`, c ? '' : x) }
  try {
    const { ctx, page } = await open(width)
    // Use distinct themes at each screen width rather than accidentally checking only the default.
    await page.evaluate(width => {
      localStorage.setItem('bloom_theme', ({320:'peach',390:'night',430:'custom'})[width])
      localStorage.setItem('bloom_custom_color', '#A0CF7C')
    }, width)
    await page.reload({ waitUntil:'load' })
    await page.locator('.rail-blob-btn').waitFor(); await page.clock.runFor(1500); await page.waitForTimeout(300)
    const at = sel => page.locator(sel).evaluate(e => { const r = e.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })
    const above = async () => { const s = await at('.food-sheet'); return [width / 2, Math.max(8, s.y / 2)] }
    const field = page.getByLabel('Food', { exact:true }), scrim = page.getByTestId('food-scrim'), when = page.getByTestId('food-when')

    // ── the page is scrolled, and stays there ──
    await openBlobMenu(page); await page.evaluate(() => window.scrollBy(0, 37)); await settle(page)
    if (!await page.getByTestId('log-food').isVisible()) await openBlobMenu(page)
    const y = await page.evaluate(() => scrollY)
    ok('the page is scrolled before it opens', y > 0, y)
    let picker = false; page.on('filechooser', () => { picker = true })
    await page.getByTestId('log-food').click()
    const sheet = page.getByRole('dialog', { name:'Log food', exact:true }); await sheet.waitFor()
    const themed = await sheet.evaluate(el => {
      const probe = document.createElement('span'); probe.style.cssText = 'background-color:var(--teal);color:var(--on-accent);outline-color:var(--forest)'
      document.body.append(probe)
      const ref = getComputedStyle(probe), primary = getComputedStyle(el.querySelector('.food-btn[data-main]'))
      const camera = getComputedStyle(el.querySelector('.food-shoot')), input = getComputedStyle(el.querySelector('.food-what input'))
      const matches = primary.backgroundColor === ref.backgroundColor && primary.color === ref.color && camera.color === ref.outlineColor && input.outlineColor === ref.outlineColor
      probe.remove(); return matches
    })
    ok('food actions and focus match the chosen theme with its readable ink', themed)
    ok('the food button opens one sheet, ready to type, and no camera', !picker && await page.getByRole('dialog').count() === 1 && await field.evaluate(e => e === document.activeElement))
    ok('on it: food, a photo, the meal and time, More and Save, and nothing else', JSON.stringify(await sheet.locator('button:visible, input:visible, select:visible, summary:visible').evaluateAll(a => a.map(e => e.getAttribute('aria-label') || e.textContent))) === JSON.stringify(['Close', 'Food', 'Add a photo', 'Meal and time: Lunch · 12:40 PM. Change', 'More', 'Save']), await sheet.innerText())
    ok('the meal and time are worked out, in one short row', await when.innerText() === 'Lunch · 12:40 PM', await when.innerText())
    let b = await bad(page); ok('empty: every box is inside the sheet, 44 px, 16 px text, labelled', !b.length, b.join(' | '))
    await shot(page, `${width}-1empty`)

    // ── closing ──
    let [ax, ay] = await above()
    await page.touchscreen.tap(ax, ay); await sheet.waitFor({ state:'detached' }); await settle(page)
    ok('a tap above it closes it, with nothing saved', (await fresh(page)).length === 0 && await page.getByTestId('undo-toast').count() === 0)
    ok('the page is exactly where it was', await page.evaluate(() => scrollY) === y, `${await page.evaluate(() => scrollY)} ${y}`)
    ok('and focus is back on the blob', await page.evaluate(() => document.activeElement?.className || '').then(c => /rail-blob-btn/.test(c)), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)))
    await tapLogFood(page)
    ok('nothing was started, so it opens empty', await field.inputValue() === '' && !await page.getByText('This isn’t saved yet.').count())
    await field.fill('Lentil soup')
    await shot(page, `${width}-2typed`)
    const s = await at('.food-sheet')
    ;[ax, ay] = await above()
    // Inside, or a press that crosses the edge either way.
    await page.locator('.food-head .mind-title').click(); await page.touchscreen.tap(s.x + 6, s.y + s.h - 6)
    ok('a tap inside doesn’t close it', await sheet.isVisible())
    for (const [n, a, z] of [['starts inside and ends above', [ax, s.y + 20], [ax, ay]], ['starts above and ends inside', [ax, ay], [ax, s.y + 20]], ['drags across the space above', [40, ay], [width - 40, ay]]]) {
      await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...z, { steps:6 }); await page.mouse.up()
      ok(`a press that ${n} doesn’t close it`, await sheet.isVisible())
      if (!await sheet.isVisible()) await tapLogFood(page)
    }
    await page.touchscreen.tap(ax, ay); await sheet.waitFor({ state:'detached' })
    ok('closing with something typed saves nothing', (await fresh(page)).length === 0)
    await tapLogFood(page)
    ok('and it’s there when it’s opened again', await field.inputValue() === 'Lentil soup' && await page.getByText('This isn’t saved yet.').isVisible())
    b = await bad(page); ok('with a draft: fits', !b.length, b.join(' | ')); await shot(page, `${width}-3draft`)
    await page.getByRole('button', { name:'Start over' }).click()
    ok('Start over clears it', await field.inputValue() === '' && !await page.getByText('This isn’t saved yet.').count())
    await field.fill('Rice'); await page.keyboard.press('Escape'); await sheet.waitFor({ state:'detached' })
    ok('Escape closes it, and keeps it', (await fresh(page)).length === 0)

    // ── the meal and time ──
    await tapLogFood(page); await when.focus(); await page.keyboard.press('Enter')
    ok('the row opens from the keyboard', await when.getAttribute('aria-expanded') === 'true' && await page.getByLabel('Time', { exact:true }).inputValue() === '12:40 PM' && await page.getByLabel('Day', { exact:true }).inputValue() === '12/18/2026')
    b = await bad(page); ok('the time open: fits, with the time and day in view', !b.length, b.join(' | ')); await shot(page, `${width}-4time`)
    await page.getByRole('button', { name:'Pick time' }).click(); await settle(page)
    b = (await bad(page)).filter(x => !/^small: DIV/.test(x)); ok('its wheel fits too', !b.length, b.join(' | ')); await shot(page, `${width}-5wheel`)
    await page.getByRole('button', { name:'Done', exact:true }).click()
    await page.getByLabel('Time', { exact:true }).fill('8:15 AM')
    ok('a new time takes the meal with it', await when.innerText() === 'Breakfast · 8:15 AM', await when.innerText())
    await page.getByRole('combobox', { name:'Meal' }).selectOption('snack'); await page.getByLabel('Time', { exact:true }).fill('11:30 PM')
    ok('a time still to come is last night, and says so; a meal you picked stays', await when.innerText() === 'Snack · Dec 17, 11:30 PM', await when.innerText())
    await page.getByLabel('Time', { exact:true }).fill('')
    ok('with no time it asks, and never blanks', await when.innerText() === 'Snack · add the time')
    await page.getByRole('button', { name:'Save', exact:true }).click()
    ok('and won’t save without one', await page.getByRole('alert').innerText() === 'Add the time you had it.' && (await fresh(page)).length === 0)
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab')
    ok('Tab stays on the sheet', await page.evaluate(() => !!document.activeElement.closest('.food-sheet')))
    await page.getByRole('button', { name:'Close', exact:true }).click(); await tapLogFood(page); await page.getByRole('button', { name:'Start over' }).click()

    // ── More ──
    await page.getByTestId('food-more').getByText('More', { exact:true }).click(); await shot(page, `${width}-6more`)
    for (const t of ['Package label', 'Earlier food']) await page.getByText(t, { exact:true }).click()
    b = await bad(page); ok('everything under More open: fits', !b.length, b.join(' | ')); await shot(page, `${width}-7label`)
  
    ok('Save is in view all the while', (await at('.food-foot .food-btn')).y + 50 <= 844)
    await page.getByRole('button', { name:'Close', exact:true }).click(); await settle(page)

    // ── three taps and a word ──
    await page.context().setOffline(true)
    let taps = 0; const tap = async l => { taps++; await l.click() }
    await tap(page.locator('.rail-blob-btn')); await tap(page.getByTestId('log-food')); await page.keyboard.type('Toast'); await tap(page.getByRole('button', { name:'Save', exact:true }))
    await sheet.waitFor({ state:'detached' })
    let e = await fresh(page)
    ok('offline: three taps and a word is one entry, at the meal and time shown', taps === 3 && e.length === 1 && e[0].food === 'Toast' && e[0].slot === 'lunch' && Math.abs(e[0].eatenAt - NOW) < 120000 && e[0].photoAt === null && !e[0].guess, JSON.stringify(e))
    const toast = page.getByTestId('undo-toast')
    ok('it says what it logged, with Undo', /Logged Toast · Lunch, 12:4\d PM/.test(await toast.innerText()), await toast.innerText()); await shot(page, `${width}-8saved`)
    await toast.getByRole('button', { name:'Undo' }).click()
    ok('Undo takes it out, and only it', (await fresh(page)).length === 0 && (await log(page)).length === PAST.length)
    await page.context().setOffline(false)

    // ── a photo ──
    await tapLogFood(page)
    const jpg = { name:'plate.jpg', mimeType:'image/jpeg', buffer:await plate(page) }
    ok('the photo button asks the phone for a picture, camera or library', await (await tapPhoto(page)).setFiles(jpg).then(() => true))
    await sheet.getByRole('button', { name:'Change photo' }).waitFor()
    const words = await sheet.innerText()
    ok('one quiet line says it can’t be named yet, and the time stays', /Bloom can’t name food from a photo yet\./.test(words) && await when.innerText() === 'Lunch · 12:40 PM', words)
    ok('adding a photo saves nothing', (await fresh(page)).length === 0)
    b = await bad(page); ok('with a photo: fits', !b.length, b.join(' | ')); await shot(page, `${width}-9photo`)
    await page.touchscreen.tap(ax, ay); await sheet.waitFor({ state:'detached' }); await tapLogFood(page)
    ok('closing keeps the photo too', await sheet.getByRole('button', { name:'Change photo' }).isVisible() && (await fresh(page)).length === 0)
    await field.fill('Curry'); await page.getByRole('button', { name:'Save as eaten', exact:true }).click(); await sheet.waitFor({ state:'detached' })
    e = await fresh(page)
    ok('Save as eaten: one entry with its photo', e.length === 1 && e[0].food === 'Curry' && e[0].eatenAt > 0 && e[0].answer === 'yes' && !!e[0].guess.photo, JSON.stringify(e))
    await tapLogFood(page); await (await tapPhoto(page)).setFiles(jpg); await page.getByText('Already in your food log.').waitFor()
    ok('the same photo again opens that entry', await field.inputValue() === 'Curry')
    await page.getByTestId('food-more').getByText('More', { exact:true }).click(); b = await bad(page); ok('a saved photo’s More: fits', !b.length, b.join(' | ')); await shot(page, `${width}-10photo-more`)
    await page.getByLabel('How much').selectOption('half'); await page.getByRole('button', { name:'Save', exact:true }).click(); await sheet.waitFor({ state:'detached' })
    const f = (await fresh(page))[0]; ok('a change is only that change', f.amount === 'half' && f.eatenAt === e[0].eatenAt && f.food === 'Curry' && f.id === e[0].id)
    await toast.getByRole('button', { name:'Undo' }).click(); ok('and Undo puts it back as it was', JSON.stringify({ ...(await fresh(page))[0], updatedAt:0 }) === JSON.stringify({ ...e[0], updatedAt:0 }))
    await tapLogFood(page); await page.getByText('More', { exact:true }).click(); await page.getByText('Earlier food', { exact:true }).click(); await page.getByRole('button', { name:/^Curry/ }).click()
    await page.getByText('More', { exact:true }).click(); await page.getByRole('button', { name:'Delete this entry' }).click(); await sheet.waitFor({ state:'detached' })
    ok('Delete takes it out', (await fresh(page)).length === 0)
    await toast.getByRole('button', { name:'Undo' }).click(); ok('with Undo', (await fresh(page))[0]?.food === 'Curry')
    await ctx.close()

    // ── room for the keyboard ──
    const small = await open(width, width === 320 ? 568 : 700)
    await tapLogFood(small.page); await small.page.getByTestId('food-when').click()
    await small.page.setViewportSize({ width, height:width === 320 ? 308 : 380 }); await settle(small.page)
    const save = small.page.getByRole('button', { name:'Save', exact:true })
    const seen = await save.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && e === document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) })
    const f2 = small.page.getByLabel('Food', { exact:true }); await f2.fill('Stew')
    ok('with a keyboard’s worth of screen gone, Food and Save are both there', seen && await f2.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }))
    ok('and there is still room above to tap', await small.page.locator('.food-sheet').evaluate(e => e.getBoundingClientRect().top) >= 44)
    b = await bad(small.page); ok('and it fits', !b.length, b.join(' | ')); await shot(small.page, `${width}-11keyboard`)
    await save.click(); ok('and saves', (await fresh(small.page)).map(r => r.food).join() === 'Stew')
    await small.ctx.close()

    // ── “Have you had lunch?” opens the same sheet ──
    const asked = await open(width, 844, { food:[], rules:{ care:true }, at:T(18, 14) })
    ok('it’s asked', await openOffer(asked.page, 'eat'))
    ok('Log it opens this sheet, on lunch', await asked.page.getByRole('dialog').getAttribute('aria-label') === 'Log food' && /^Lunch · 2:0\d PM$/.test(await asked.page.getByTestId('food-when').innerText()))
    b = await bad(asked.page); ok('and it fits', !b.length, b.join(' | ')); await shot(asked.page, `${width}-12asked`)
    await asked.page.getByRole('button', { name:'Save', exact:true }).click(); e = await fresh(asked.page)
    ok('Save with no words is “I ate”', e.length === 1 && e[0].foodNameMissing && e[0].slot === 'lunch' && e[0].eatenAt > 0, JSON.stringify(e))
    ok('and it isn’t asked again', !await asked.page.locator('[data-offer="eat"]').count())
    await asked.page.getByTestId('undo-toast').getByRole('button', { name:'Undo' }).click(); await settle(asked.page)
    ok('Undo takes back the entry and the answer', (await fresh(asked.page)).length === 0 && await asked.page.locator('[data-offer="eat"]').count() === 1)
    await openOffer(asked.page, 'eat'); await asked.page.getByLabel('Food', { exact:true }).fill('not yet'); await asked.page.getByRole('button', { name:'Save', exact:true }).click(); await settle(asked.page)
    ok('“not yet” typed there is a no', (await fresh(asked.page)).length === 0 && !await asked.page.locator('[data-offer="eat"]').count())
    await asked.ctx.close()
  } catch (e) { ok('ran to the end', false, String(e?.stack || e).slice(0, 900)) }
}
console.log(errors.length || sent.length ? '  FAIL' : '  ok  ', 'no page errors, and nothing sent', errors.join(' | '), sent.join(' ')); errors.length || sent.length ? fail++ : pass++
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
