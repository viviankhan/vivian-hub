// Real-browser test of the containers on the Today timeline — time blocks and
// routines — and the ⋯ each one now wears: can the container itself be edited
// and deleted from the band it draws, without going hunting for it in another
// tab?
//
// Sits alongside browser.test.mjs and labels.browser.test.mjs; run all three
// with `npm run test:browser`.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
const BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(4175, r))
const URL_ = `http://localhost:4175${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
const page = await ctx.newPage()
// Every case is laid out on today's date; the clock sits at 7 AM so nothing in
// them has already ended (an ended block folds away) whenever this runs.
{ const d = new Date(); await page.clock.install({ time: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 7, 0) }) }
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })

// ── Seeding ────────────────────────────────────────────────────
// Without Supabase configured every store is just localStorage under a
// `vivian_` prefix, so a day can be laid out from the outside and the app
// simply reads it on the next load.
const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    const today = (() => { const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    // Per-day UI state that would otherwise carry over between cases — unless
    // the case pins it itself.
    if (!('collapsed_blocks' in data)) localStorage.removeItem('vivian_collapsed_blocks')
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(250)
}
const store = (key) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), key)
// The band's actions open from its icon — labelled with the container's own name.
const bandMenu = (name) => page.locator(`button[aria-label="${name} — more actions"]`)
// Open them and wait for the sheet.
const openMenu = async (name) => {
  await bandMenu(name).click()
  await page.waitForSelector('[role="menuitem"]', { timeout: 3000 })
}
const menuItems = () => page.$$eval('[role="menuitem"]', bs => bs.map(b => b.textContent.trim()))
// A REAL click, not a dispatched one. Playwright checks the point actually
// hits this element, which is the whole point: an earlier version of the menu
// was painted under the next band and every tap fell through to it — a
// synthetic element.click() sails through that and reports success.
const clickMenuItem = (text) =>
  page.getByRole('menuitem', { name: text, exact: true }).click({ timeout: 3000 })
// An armed row states the consequence and ends in "— tap again"; that sentence
// IS the confirmation, so the test reads it rather than a fixed string.
const clickConfirm = () =>
  page.getByRole('menuitem', { name: /— tap again$/ }).click({ timeout: 3000 })
// Nothing on the timeline should have opened a task sheet behind the menu.
const sheetOpen = () => page.evaluate(() =>
  !!document.body.innerText.match(/ADD TO TODAY|Add to Today/))
// Every uppercase band label currently on the timeline. A block's own band
// draws it as a span, a band label riding on a task (or a routine head) as a
// button — so look at both.
const bandLabels = () => page.evaluate(() =>
  [...document.querySelectorAll('button, span')]
    .map(b => b.textContent.trim())
    .filter(t => /^[A-Z0-9 ’'&-]{2,}$/.test(t)))

// ── A one-off time block ───────────────────────────────────────
console.log('\n— a one-off time block —')
await seed(today => ({
  commitments: [{ id:'c-block1', text:'Work', date:today, time:'09:00', durationMins:180, cat:'', done:false }],
  commitment_meta: { 'c-block1': { block:true, color:'#4A9EB5' } },
  recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
eq('its band is on the timeline', (await bandLabels()).includes('WORK'), true)
eq('and the band offers its actions', await bandMenu('Work').count(), 1)

await openMenu('Work')
eq('which offers the Work block’s own edit and removal, but no composition controls', await menuItems(), ['Edit block', 'Remove from today'])
await clickMenuItem('Remove from today')
await page.waitForTimeout(300)
eq('and the tap did not fall through to the band', await sheetOpen(), false)
await page.waitForTimeout(300)
eq('deleting takes the band off the day', (await bandLabels()).includes('WORK'), false)
eq('and the block itself is gone', await store('commitments'), [])

// ── A repeating time block ─────────────────────────────────────
console.log('\n— a repeating time block —')
const repeating = today => ({
  commitments: [], commitment_meta: {},
  recurring_tasks_v2: [{ id:'r-block1', label:'14:00 — Studio', days:[], startDate:null }],
  recurring_meta: { 'r-block1': { block:true, durationMins:120, freq:'daily' } },
  recurring_exceptions: {}, completions: {},
})
await seed(repeating)
eq('its band is on the timeline', (await bandLabels()).includes('STUDIO'), true)
await openMenu('Studio')
eq('the block actions retain the same series delete scopes', await menuItems(),
   ['Edit block', 'Remove from today', 'Delete this & all future…', 'Delete every day…'])

await clickMenuItem('Remove from today')
await page.waitForTimeout(300)
const todayKey = await page.evaluate(() => { const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })
eq('one day drops off', (await bandLabels()).includes('STUDIO'), false)
eq('as a skip for that date only', Object.keys((await store('recurring_exceptions')) || {}), [`r-block1@${todayKey}`])
eq('the series itself is untouched', ((await store('recurring_tasks_v2')) || []).length, 1)

// Deleting every day is not undoable, so it asks a second time first.
await seed(repeating)
await openMenu('Studio')
await clickMenuItem('Delete every day…')
const armedPrompt = 'Delete this block on every day, past and future? This cannot be undone. — tap again'
await page.getByText(armedPrompt, { exact:true }).waitFor({ state:'visible' })
eq('“every day” arms, saying what it will do', (await menuItems()).includes(armedPrompt), true)
eq('and nothing is deleted yet', ((await store('recurring_tasks_v2')) || []).length, 1)
await clickConfirm()
await page.waitForTimeout(300)
eq('the second tap deletes the series', await store('recurring_tasks_v2'), [])
eq('and the band is off the day', (await bandLabels()).includes('STUDIO'), false)

// ── A routine ──────────────────────────────────────────────────
console.log('\n— a routine becomes a time block —')
// Routines are gone. One that is still stored (with timed repeating tasks
// filed under it) turns into a repeating block spanning those tasks the first
// time the app loads; the tasks keep their times and lose only the filing.
await seed(today => ({
  commitments: [], commitment_meta: {},
  routine_groups: [{ id:'rt-deep', name:'Deep work', tint:'#BBD5F0' }],
  recurring_tasks_v2: [
    { id:'r-t1', label:'10:00 — Write',  days:[], startDate:null },
    { id:'r-t2', label:'11:00 — Review', days:[], startDate:null },
  ],
  recurring_meta: {
    'r-t1': { routine:'rt-deep', durationMins:60, freq:'daily' },
    'r-t2': { routine:'rt-deep', durationMins:60, freq:'daily' },
  },
  recurring_exceptions: {},
  completions: { [`${today}_r-t1`]: false, [`${today}_r-t2`]: false },
}))
await page.waitForTimeout(600)
eq('its name is on a block band', (await bandLabels()).includes('DEEP WORK'), true)
eq('the routine list is empty', await store('routine_groups'), [])
const rmeta = await store('recurring_meta')
eq('a repeating block now spans its tasks', [rmeta['r-blk-rt-deep']?.block, rmeta['r-blk-rt-deep']?.durationMins, rmeta['r-blk-rt-deep']?.color], [true, 120, '#BBD5F0'])
eq('the tasks are no longer filed under a routine', [rmeta['r-t1']?.routine, rmeta['r-t2']?.routine, rmeta['r-t1']?.durationMins], [undefined, undefined, 60])
eq('and are still on the day', await page.evaluate(() => ['Write', 'Review'].every(t => document.body.innerText.includes(t))), true)
eq('the block starts at the first task', ((await store('recurring_tasks_v2')) || []).find(r => r.id === 'r-blk-rt-deep')?.label, '10:00 AM — Deep work')
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800)
eq('loading again makes no second block', ((await store('recurring_tasks_v2')) || []).filter(r => /Deep work/.test(r.label)).length, 1)

console.log('\n— a block nested inside another —')
const nested = today => ({
  commitments: [
    { id:'c-study', text:'Study', date:today, time:'12:00', durationMins:120, cat:'', done:false },
    { id:'c-lunch', text:'Lunch', date:today, time:'12:30', durationMins:45,  cat:'', done:false },
    { id:'c-read',  text:'Read chapter 4', date:today, time:'12:35', durationMins:30, cat:'', done:false },
  ],
  commitment_meta: { 'c-study': { block:true, color:'#4A9EB5' }, 'c-lunch': { block:true, color:'#E2A04A' } },
  recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
})
await seed(nested)
// A block folds itself up once its window has passed, so hold both open
// explicitly — the test shouldn't depend on the hour it runs at.
await page.evaluate(() => localStorage.setItem('vivian_collapsed_blocks', JSON.stringify({ 'c-study': false, 'c-lunch': false })))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(250)
const labels = await bandLabels()
eq('both blocks are on the timeline', ['STUDY', 'LUNCH'].every(l => labels.includes(l)), true)
eq('the outer block is labelled before the inner one', labels.indexOf('STUDY') < labels.indexOf('LUNCH'), true)
eq('each keeps its own actions', await page.$$eval('button[aria-label$="more actions"]',
  bs => [...new Set(bs.map(b => b.getAttribute('aria-label')))].sort()), ['Lunch — more actions', 'Study — more actions'])
eq('the task inside lunch is on the day', await page.evaluate(() => document.body.innerText.includes('Read chapter 4')), true)
// The task inside lunch sits on BOTH films: study's full-bleed, lunch's inset.
eq('the lunch task carries the study film behind its own', await page.evaluate(() => {
  const row = document.querySelector('[data-task-row="c-read"]')
  const films = [...row.querySelectorAll('div')].filter(d => d.style.position === 'absolute' && d.style.zIndex === '-1' && d.style.opacity === '0.26')
  return films.map(d => d.style.left)
}), ['44px', '52px'])
// The study band shows up again after lunch (its tail), so it doesn't end at
// 12:30: its tail is the last band row, on study's own film, not inset.
eq('study continues after lunch', await page.evaluate(() => {
  const bands = [...document.querySelectorAll('[title="Add a task in this block"]')]
  const last = bands[bands.length - 1]
  const film = [...last.children].find(d => d.style.position === 'absolute' && d.style.opacity === '0.26')
  return [bands.length, film && film.style.left, film && film.style.background]
}), [4, '44px', 'rgb(74, 158, 181)'])

// Collapsing the outer block folds the inner one away with it.
await page.locator('button[aria-label="Collapse time block"]').first().click()
await page.waitForTimeout(250)
const folded = await bandLabels()
eq('collapsing study hides lunch inside it', [folded.includes('STUDY'), folded.includes('LUNCH')], [true, false])
// The do-now card above the day may still name it as what's next; the day itself doesn't show it.
eq('and the task inside lunch', await page.evaluate(() => [...document.querySelectorAll('[data-task-row]')].some(r => r.innerText.includes('Read chapter 4'))), false)

// ── Events that hold events become blocks on their own ─────────
// Nobody marked anything a block here: study is just an event, lunch is an
// event inside it, and a reading task sits inside lunch. The longer ones turn
// into blocks so each nests in the next — Russian dolls.
console.log('\n— plain events that hold other events —')
await seed(today => ({
  commitments: [
    { id:'e-study', text:'Study', date:today, time:'12:00', durationMins:120, cat:'', done:false },
    { id:'e-lunch', text:'Lunch', date:today, time:'12:30', durationMins:45,  cat:'', done:false },
    { id:'e-read',  text:'Read chapter 4', date:today, time:'12:35', durationMins:30, cat:'', done:false },
    { id:'e-gym',   text:'Gym', date:today, time:'17:00', durationMins:60, cat:'', done:false },
  ],
  commitment_meta: {},
  recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
await page.evaluate(() => localStorage.setItem('vivian_collapsed_blocks', JSON.stringify({ 'e-study': false, 'e-lunch': false })))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(250)
const dolls = await bandLabels()
eq('study and lunch both become blocks, outer first', [dolls.indexOf('STUDY') >= 0, dolls.indexOf('LUNCH') > dolls.indexOf('STUDY')], [true, true])
eq('the innermost stays a task, sitting on both films', await page.evaluate(() => {
  const row = document.querySelector('[data-task-row="e-read"]')
  return row ? [...row.querySelectorAll('div')].filter(d => d.style.position === 'absolute' && d.style.zIndex === '-1' && d.style.opacity === '0.26').map(d => d.style.left) : null
}), ['44px', '52px'])
eq('an event holding nothing stays an ordinary task', [dolls.includes('GYM'), await page.evaluate(() => !!document.querySelector('[data-task-row="e-gym"]'))], [false, true])
await openMenu('Study')
eq('its menu edits the event', (await menuItems())[0], 'Edit event')
await page.keyboard.press('Escape')
eq('nothing was rewritten as a block', await store('commitment_meta'), {})

// They're still events you do, so each keeps its own checkbox.
const tally = () => page.evaluate(() => (document.body.innerText.match(/(\d+) of (\d+) done/) || []).slice(1).map(Number))
const studyCheck = () => page.locator('button[aria-label="Mark done"], button[aria-label="Mark not done"]').first()
eq('study and lunch each have a checkbox on their band',
  await page.locator('button[aria-label="Mark done"], button[aria-label="Mark not done"]').count(), 2)
eq('and count toward the day', (await tally())[1], 4)
const before = (await tally())[0]
await studyCheck().click()
await page.waitForTimeout(300)
eq('ticking study marks it done', await studyCheck().getAttribute('aria-pressed'), 'true')
eq('the tally goes up by one', (await tally())[0], before + 1)
eq('no add sheet opened behind the tap', await sheetOpen(), false)
await studyCheck().click()
await page.waitForTimeout(300)
eq('and it unticks again', await studyCheck().getAttribute('aria-pressed'), 'false')

// ── Two blocks that overlap without nesting ────────────────────
// Work 8:30–5 and Work 9:10–5:40 (one left behind by an edit): each band says
// what it overlaps, and the shared stretch draws its film darker.
console.log('\n— overlapping blocks —')
await seed(today => ({
  commitments: [
    { id:'c-w1', text:'Work', date:today, time:'08:30', durationMins:510, cat:'', done:false },
    { id:'c-w2', text:'Work', date:today, time:'09:10', durationMins:510, cat:'', done:false },
  ],
  commitment_meta: { 'c-w1': { block:true, color:'#D9C7EE' }, 'c-w2': { block:true, color:'#D9C7EE' } },
  recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
  collapsed_blocks: { 'c-w1': false, 'c-w2': false },
}))
// The same name twice is one block seen twice: one band, earliest start to latest end.
eq('two overlapping blocks of the same name show as one', await page.$$eval('[data-testid="block-overlap"]', ns => ns.length), 0)
eq('running from the earlier start to the later end', (await page.locator('body').innerText()).includes('8:30 AM – 5:40 PM'), true)
// (Different names that overlap this way nest instead: the first swallows the second.)
eq('no ⋯ buttons on the bands', await page.$$eval('button', bs => bs.filter(b => b.textContent.trim() === '···').length), 0)

console.log('\n— two things at the same time —')
await seed(today => ({
  commitments: [
    { id:'c-cls', text:'IMM 5100 class', date:today, time:'14:00', durationMins:120, cat:'', done:false },
    { id:'c-stn', text:'Jacob: continues the stain', date:today, time:'14:00', durationMins:120, cat:'', done:false },
  ],
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
eq('the second one sits inside the first, not under it', await page.$$eval('[data-testid="companion"]', ns => ns.map(n => n.textContent.includes('Jacob: continues the stain'))), [true])
eq('so there is one row with one full-length pill', await page.$$eval('[data-task-span]', ps => ps.length), 1)
eq('and it names who it is', await page.$$eval('[data-testid="companion"]', ns => /meanwhile.*Jacob/.test(ns[0].textContent)), true)
await page.locator('[data-testid="companion-check"]').click(); await page.waitForTimeout(300)
eq('it can be ticked on its own', (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments') || '[]'))).find(c => c.id === 'c-stn')?.done, true)

// Something that starts near the end of another and runs on after it is not
// "meanwhile" it: breakfast 8:35–8:50 does not happen during a walk that ends
// at 8:40. It keeps its own row. (A walk of 30 minutes or more would hold the
// coffee as a box of its own instead.)
await seed(today => ({
  commitments: [
    { id:'c-walk', text:'Walk the dog', date:today, time:'08:15', durationMins:25, cat:'', done:false },
    { id:'c-bfast', text:'Breakfast', date:today, time:'08:35', durationMins:15, cat:'', done:false },
    { id:'c-coffee', text:'Coffee on the way', date:today, time:'08:20', durationMins:10, cat:'', done:false },
  ],
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
eq('only what is over before the walk is sits inside it', await page.$$eval('[data-testid="companion"]', ns => ns.map(n => n.textContent.includes('Coffee on the way'))), [true])
eq('breakfast has a row of its own', await page.locator('[data-task-row="c-bfast"]').count(), 1)

// ── Two events that only partly overlap ────────────────────────
// Vivian's Wednesday: a reception 11–3 and a lab run 12–5. Two plain tasks
// can't both happen, so the lab run is flagged with a fix (lib/clashes.js).
// Once she says "Keep both" they are drawn side by side for the hours they
// share: the reception's pill stops at 12, where the lab run starts, and the
// rest of it runs on as a slim bar beside the lab run.
console.log('\n— two events that partly overlap —')
const wednesday = (withEmail) => new Function('today', `return {
  commitments: [
    { id:'c-rec', text:'Department Holiday Reception: Downtown — Hotel Ballroom', date:today, time:'11:00', durationMins:240, cat:'social', done:false },
    { id:'c-flow', text:'Run flow, round 1', date:today, time:'12:00', durationMins:300, cat:'career', done:false },
    ${withEmail ? "{ id:'c-mail', text:'Check email', date:today, time:'12:00', durationMins:15, cat:'career', done:false }," : ''}
  ],
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}`)
await seed(wednesday(false))
eq('the lab run is flagged as starting before the reception ends', await page.$$eval('[data-testid="clash"]', ns => ns.map(n => n.textContent.includes('Starts before Department Holiday Reception') && n.textContent.includes('ends at 3:00 PM'))), [true])
// Vivian (2026-12-14): "if it's overlapping the pill above isn't showing that".
eq('the reception’s pill runs on behind the flagged lab run', await page.locator('[data-task-row="c-rec"] [data-testid="layered-task-pill"]').count(), 1)
await page.locator('[data-testid="clash-keep"]').click(); await page.waitForTimeout(300)
const spanOf = (id) => page.$eval(`[data-task-row="${id}"] [data-task-span]`, p => [p.dataset.smin, p.dataset.emin])
eq('the reception’s pill stops where the lab run starts', await spanOf('c-rec'), ['660', '720'])
eq('and the lab run’s pill is its whole five hours', await spanOf('c-flow'), ['720', '1020'])
eq('only the earlier task paints a layered pill',
  [await page.locator('[data-task-row="c-rec"] [data-testid="layered-task-pill"]').count(), await page.locator('[data-task-row="c-flow"] [data-testid="layered-task-pill"]').count()], [1, 0])
eq('the earlier pill keeps the full 240-minute height', await page.$eval('[data-task-row="c-rec"] [data-testid="layered-task-pill"]', b => b.getBoundingClientRect().height),354)
eq('its time still reads 11 to 3', await page.$eval('[data-task-row="c-rec"]', r => r.innerText.includes('11:00 AM – 3:00 PM')), true)

// Check email at 12 sits inside both. It goes in the lab run, which started
// most recently; the reception stays an event, not a box around the lab run.
await seed(wednesday(true))
if (await page.locator('[data-testid="clash-keep"]').count()) { await page.locator('[data-testid="clash-keep"]').first().click(); await page.waitForTimeout(300) }
eq('the lab run holds check email, the reception holds nothing',
  [await bandMenu('Run flow, round 1').count(), await page.locator('[data-task-row="c-rec"]').count()], [1, 1])
eq('and the reception still runs on as a pill under the lab run’s box',
  await page.locator('[data-testid="layered-task-pill"]').count() >= 1, true)

// A box with a long name keeps its header on one line: the name is cut short,
// the window and the controls stay beside it, and the add hint stays clear.
await seed(today => ({
  commitments: [
    { id:'c-rec', text:'Department Holiday Reception: Downtown — Hotel Ballroom', date:today, time:'11:00', durationMins:240, cat:'social', done:false },
    { id:'c-mail', text:'Check email', date:today, time:'12:00', durationMins:15, cat:'career', done:false },
  ],
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
const head = await page.$eval('[data-testid="band-head"]', h => ({ h: h.getBoundingClientRect().height, text: h.innerText }))
eq('the box’s header is one line', head.h <= 34, true)
eq('with its window on it', /11:00 AM – 3:00 PM/.test(head.text), true)
eq('no add hint lies over the header', await page.evaluate(() => {
  const h = document.querySelector('[data-testid="band-head"]').getBoundingClientRect()
  return [...document.querySelectorAll('[data-testid="band-add-hint"]')].every(a => { const r = a.getBoundingClientRect(); return r.top >= h.bottom || r.bottom <= h.top })
}), true)
eq('and it does not repeat the long name', await page.$$eval('[data-testid="band-add-hint"]', as => as.map(a => a.textContent.trim())).then(t => t.every(x => x === '+ Add a task')), true)

// On a narrow screen the continuation sits below the next block's film, not
// above its label or controls. This is a visual arrangement, not a new time.
console.log('\n— an earlier task continues beneath the next container —')
await page.setViewportSize({ width:390, height:844 })
await seed(today => ({
  commitments: [
    { id:'c-travel', text:'Cross town', date:today, time:'08:00', durationMins:29, cat:'', done:false },
    { id:'c-container', text:'Afternoon plan', date:today, time:'08:05', durationMins:180, cat:'', done:false },
    { id:'c-plan', text:'Sort papers', date:today, time:'08:13', durationMins:7, cat:'', done:false },
  ],
  commitment_meta: { 'c-travel':{ color:'#E18465' }, 'c-container': { block:true, color:'#4A9EB5' } },
  recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
}))
const beforeOverlap = await store('commitments')
const pills = await page.$$eval('[data-testid="layered-task-pill"]', els => els.map(el => ({
  pointer: getComputedStyle(el).pointerEvents, opacity: Number(getComputedStyle(el).opacity),
  coat: Number(getComputedStyle(el).zIndex), width: el.getBoundingClientRect().width,
  left: el.getBoundingClientRect().left, cap: parseFloat(getComputedStyle(el).borderBottomLeftRadius),
  height: el.getBoundingClientRect().height,
})))
eq('the earlier task keeps one continuous pill', pills.length === 1, true)
eq('the pill is in full colour, since it isn’t ticked, noninteractive and under the container film',
  pills.every(p => p.pointer === 'none' && p.opacity === 1 && p.coat < -1 && p.width === 52), true)
// A short task's row is taller than its pill, so the pill reaches a little
// into the block to show the overlap (Vivian, 2026-12-14: "if it's
// overlapping the pill above isn't showing that"), and rounds off there: it
// is as long as the task's own 29 minutes on the timeline (about 163px).
eq('the continuation reaches into the block and rounds off there ' + JSON.stringify(pills.map(p => [p.cap, Math.round(p.height)])),
  pills.some(p => p.cap === 26 && p.height > 70 && p.height <= 180), true)
eq('its own displayed clock window is unchanged',
  await page.$eval('[data-task-row="c-travel"]', r => /8:00(?: AM)? – 8:29 AM/.test(r.innerText)), true)
eq('the block still displays its full window',
  await page.$eval('[data-testid="band-head"]', r => /8:05(?: AM)? – 11:05 AM/.test(r.innerText)), true)
await openMenu('Afternoon plan')
eq('the block menu can still be tapped above the pill', (await menuItems()).includes('Edit block'), true)
await page.keyboard.press('Escape')
await page.getByRole('button', { name:'Collapse time block', exact:true }).first().click()
eq('the folded block still carries the overlapping pill', await page.locator('[data-testid="layered-task-pill"]').count(), 1)
eq('the folded block can still be expanded', await page.getByRole('button', { name:'Expand time block', exact:true }).count(), 1)
eq('drawing the continuation did not change scheduled records', await store('commitments'), beforeOverlap)

eq('no uncaught errors', errors, [])

// ── Where "now" sits when blocks are what's left of the day ────
// "Now" (and the blob that rides it) has to sit at the current time, not get
// pushed below whatever blocks come after it.
const atClock = async (time, data) => {
  const p = await ctx.newPage()
  await p.clock.install({ time: new Date(time) })
  await p.goto(URL_, { waitUntil: 'networkidle' })
  await p.evaluate((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem('vivian_' + k, JSON.stringify(v)) }, data)
  await p.reload({ waitUntil: 'networkidle' })
  await p.waitForSelector('[data-now-nodule]')
  return p
}
const topOf = (p, sel) => p.evaluate(s => document.querySelector(s)?.getBoundingClientRect().top ?? null, sel)

console.log('\n— now before the blocks still to come —')
{
  const p = await atClock('2026-12-09T17:29:00', {
    commitments: [
      { id:'c-a',  text:'Errand',     date:'2026-12-09', time:'17:00', durationMins:40,  cat:'', done:true },
      { id:'c-sh', text:'Shower',     date:'2026-12-09', time:'18:10', durationMins:30,  cat:'', done:false },
      { id:'c-wd', text:'Wind down',  date:'2026-12-09', time:'23:00', durationMins:35,  cat:'', done:false },
    ],
    commitment_meta: { 'c-sh': { block:true, color:'#BBD5F0' }, 'c-wd': { block:true, color:'#7FC8C8' } },
    recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
  })
  const nowTop = await topOf(p, '[data-now-nodule]')
  const shower = await topOf(p, 'button[aria-label="Shower — more actions"]')
  eq('the now-line sits above the next block, not at the end of the day', nowTop < shower, true)
  await p.close()
}

console.log('\n— now at the very start of a block’s empty rest —')
{
  const p = await atClock('2026-10-08T16:00:00', {
    commitments: [{ id:'c-cls', text:'Class', date:'2026-10-08', time:'14:00', durationMins:120, cat:'class', done:false }],
    commitment_meta: {},
    recurring_tasks_v2: [{ id:'r-work', label:'9:30 AM — Work', days:[], startDate:null }],
    recurring_meta: { 'r-work': { block:true, color:'#D9C7EE', durationMins:510, freq:'daily' } },
    recurring_exceptions: {}, completions: {},
  })
  const nowTop = await topOf(p, '[data-now-nodule]')
  const rowBottom = await p.evaluate(() => document.querySelector('[data-task-row="c-cls"]').getBoundingClientRect().bottom)
  eq('the now-line sits right under the class', nowTop - rowBottom < 40, true)
  await p.close()
}

await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
