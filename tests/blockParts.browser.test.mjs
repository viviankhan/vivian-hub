// Real-browser test of parts inside a time block (Vivian, Dec 17): from a
// block's ⋯ menu, "Add a part" takes a task from the day or from Saved tasks
// into the block. The parts sit back to back from the block's start in the
// order of the list, the block's band surrounds them, and a task taken from
// the day isn't shown twice.
//
// Run with the others: `npm run test:browser`.
import { chromium } from 'playwright'
import { BLOCK_PARTS_UI_ENABLED } from '../src/lib/blockPartsPure.js'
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
await new Promise(r => server.listen(4334, r))
const URL_ = `http://localhost:4334${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: BLOCK_PARTS_UI_ENABLED ? { width:1100,height:900 } : { width:390,height:844 }, isMobile:!BLOCK_PARTS_UI_ENABLED, hasTouch:!BLOCK_PARTS_UI_ENABLED, serviceWorkers: 'block' })
await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
const page = await ctx.newPage()
// The clock sits at 7 AM today, so the 7:50 block hasn't started or ended.
{ const d = new Date(); await page.clock.install({ time: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 7, 0) }) }
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })

// ── Seeding ────────────────────────────────────────────────────
// Without Supabase every store is localStorage under a `vivian_` prefix.
const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    const today = (() => { const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    if (!('block_parts' in data)) localStorage.removeItem('vivian_block_parts')
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  const skip = page.locator('.mind-scrim').getByRole('button', { name: 'Not today', exact: true })
  if (await skip.isVisible().catch(() => false)) await skip.click()
  await page.waitForTimeout(300)
}
const store = (key) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), key)
const todayKey = await page.evaluate(() => { const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })
const openMenu = async (name) => {
  await page.locator(`button[aria-label="${name} — more actions"]`).first().click()
  await page.waitForSelector('[role="menuitem"]', { timeout: 3000 })
}
const menuItems = () => page.$$eval('[role="menuitem"]', bs => bs.map(b => b.textContent.trim()))
const sheet = () => page.getByTestId('block-parts-sheet')
// The block's window as its band reads it ("7:50 – 8:25 AM").
const bandWindow = (name) => page.evaluate((n) => {
  const re = /\d{1,2}:\d{2}(?: [AP]M)? – \d{1,2}:\d{2} [AP]M/
  // An empty block shows its window on its own band; a block filled with its
  // parts shows it beside its name on the first part.
  for (const h of document.querySelectorAll('[data-testid="band-head"]')) {
    if (h.innerText.toUpperCase().includes(n.toUpperCase())) { const m = h.innerText.match(re); if (m) return m[0] }
  }
  for (const l of document.querySelectorAll('[data-testid="band-label"]')) {
    if (!l.innerText.toUpperCase().includes(n.toUpperCase())) continue
    const w = l.parentElement?.querySelector('[data-testid="band-window"]')
    const m = w && w.innerText.match(re); if (m) return m[0]
  }
  return null
}, name)
// Each part on the timeline: [name, start (minutes), the block it sits in].
const partRows = () => page.$$eval('[data-task-row^="part~"]', rows => rows.map(r => [
  ['Brush teeth', 'Pack lunch'].find(n => r.innerText.includes(n)) || r.innerText.slice(0, 20),
  Number(r.dataset.startMins), r.dataset.inBlock || '',
]))
const partsStored = async () => ((await store('block_parts'))?.blocks?.['r-morning'] || []).map(p => p.text)

const day = today => ({
  commitments: [{ id:'c-brush', text:'Brush teeth', date:today, time:'12:00', durationMins:5, cat:'', done:false }],
  commitment_meta: {},
  recurring_tasks_v2: [{ id:'r-morning', label:'07:50 — Morning routine', days:[], startDate:null }],
  recurring_meta: { 'r-morning': { block:true, durationMins:20, freq:'daily', color:'#93B3D6' } },
  recurring_exceptions: {}, completions: {},
  task_templates: [{ id:'tpl-lunch', text:'Pack lunch', durationMins:30, cat:null, cats:[], color:null, icon:null, description:'', subtasks:[], person:null }],
  collapsed_blocks: { 'r-morning': false },
})



if (!BLOCK_PARTS_UI_ENABLED) {
  await seed(today => {
    const data = {
      commitments:[],
      commitment_meta:{},
      recurring_tasks_v2:[{id:'r-morning', label:'07:50 — Morning routine', days:[], startDate:null}],
      recurring_meta:{'r-morning':{block:true,durationMins:20,freq:'daily'}},
      recurring_exceptions:{}, completions:{}, task_templates:[], collapsed_blocks:{'r-morning':false},
    }
    data.commitments.push(
      {id:'c-fixed',text:'Fixed appointment',date:today,time:'08:00',durationMins:30,cat:'meeting',done:false},
      {id:'c-done',text:'Recorded task',date:today,time:'06:30',durationMins:10,cat:'personal',done:true},
      {id:'c-flex',text:'Stretch',date:today,time:'09:00',durationMins:15,cat:'personal',done:false},
    )
    data.commitment_meta['c-fixed'] = { fixed:true }
    data.completions['c-done'] = true
    data.block_parts = { blocks:{ 'r-morning':[
      {id:'p-fixed',text:'Fixed appointment',from:'c-fixed',durationMins:30},
      {id:'p-done',text:'Recorded task',from:'c-done',durationMins:10},
      {id:'p-saved',text:'Saved only',from:null,durationMins:30},
      {id:'p-flex',text:'Stretch',from:'c-flex',durationMins:15},
    ] } }
    return data
  })
  const layoutsBefore = await store('block_parts')
  const fixed = page.locator('[data-task-row="c-fixed"]')
  eq('fixed appointment stays visible at 8:00', await fixed.getAttribute('data-start-mins'), '480')
  eq('already recorded task is not replaced',await page.locator('[data-task-row="c-done"]').count(),1)
  eq('original done status stays saved',(await store('completions'))['c-done'],true)
  eq('no synthetic parts can hide or move original appointments',await page.locator('[data-task-row^="part~"]').count(),0)
  await openMenu('Morning routine')
  eq('no add or edit writes for parts are offered',(await menuItems()).some(x=>/^(Add a part|Parts \()/i.test(x)),false)
  await page.reload({waitUntil:'networkidle'})
  eq('fixed start survives reload',await fixed.getAttribute('data-start-mins'),'480')
  eq('the saved layout itself was not removed', await store('block_parts'), layoutsBefore)
  await page.getByText('Calendar',{exact:true}).last().tap()
  await page.locator('.cal-cell.today-cell').tap()
  const appointment = page.locator('.cal-task-row').filter({hasText:'Fixed appointment'}).first()
  eq('Calendar also keeps the original appointment', /8:00/.test(await appointment.innerText()), true)
  eq('no uncaught errors',errors,[])
  await ctx.close(); await browser.close(); server.close()
  console.log(`\n${pass} safety checks passed, ${fail} failed`)
  process.exitCode = fail ? 1 : 0
} else {
if (!BLOCK_PARTS_UI_ENABLED) {
  await seed(today => {
    const data = {
      commitments:[],
      commitment_meta:{},
      recurring_tasks_v2:[{id:'r-morning', label:'07:50 — Morning routine', days:[], startDate:null}],
      recurring_meta:{'r-morning':{block:true,durationMins:20,freq:'daily'}},
      recurring_exceptions:{}, completions:{}, task_templates:[], collapsed_blocks:{'r-morning':false},
    }
    data.commitments.push(
      {id:'c-fixed',text:'Fixed appointment',date:today,time:'08:00',durationMins:30,cat:'meeting',done:false},
      {id:'c-done',text:'Recorded task',date:today,time:'06:30',durationMins:10,cat:'personal',done:true},
    )
    data.commitment_meta['c-fixed'] = { fixed:true }
    data.completions['c-done'] = true
    data.block_parts = { blocks:{ 'r-morning':[
      {id:'p-fixed',text:'Fixed appointment',from:'c-fixed',durationMins:30},
      {id:'p-done',text:'Recorded task',from:'c-done',durationMins:10},
      {id:'p-saved',text:'Saved only',from:null,durationMins:30},
    ] } }
    return data
  })
  const layoutsBefore = await store('block_parts')
  const fixed = page.locator('[data-task-row="c-fixed"]')
  eq('fixed appointment stays visible at 8:00', await fixed.getAttribute('data-start-mins'), '480')
  eq('already recorded task is not replaced',await page.locator('[data-task-row="c-done"]').count(),1)
  eq('original done status stays saved',(await store('completions'))['c-done'],true)
  eq('no synthetic parts can hide or move original appointments',await page.locator('[data-task-row^="part~"]').count(),0)
  await openMenu('Morning routine')
  eq('no add or edit writes for parts are offered',(await menuItems()).some(x=>/^(Add a part|Parts \()/i.test(x)),false)
  await page.reload({waitUntil:'networkidle'})
  eq('fixed start survives reload',await fixed.getAttribute('data-start-mins'),'480')
  eq('the saved layout itself was not removed', await store('block_parts'), layoutsBefore)
  await page.getByText('Calendar',{exact:true}).last().tap()
  await page.locator('.cal-cell.today-cell').tap()
  const appointment = page.locator('.cal-task-row').filter({hasText:'Fixed appointment'}).first()
  eq('Calendar also keeps the original appointment', /8:00/.test(await appointment.innerText()), true)
  eq('no uncaught errors',errors,[])
  await ctx.close(); await browser.close(); server.close()
  console.log(`\n${pass} safety checks passed, ${fail} failed`)
  process.exitCode = fail ? 1 : 0
} else {
console.log('\n— a block with no parts —')
await seed(day)
eq('the band reads its own length', await bandWindow('Morning routine'), '7:50 – 8:10 AM')
await openMenu('Morning routine')
eq('its menu offers to add a part', (await menuItems()).includes('Add a part'), true)
await page.getByRole('menuitem', { name: 'Add a part', exact: true }).click()
await page.waitForTimeout(200)
eq('the parts sheet opens', await sheet().isVisible(), true)
eq('with nothing in it yet', await sheet().getByTestId('block-part').count(), 0)

console.log('\n— adding a task from the day and one from Saved tasks —')
await sheet().getByRole('button', { name: 'Schedule Brush teeth', exact: true }).first().click()
await page.waitForTimeout(300)
await sheet().getByRole('button', { name: 'Schedule Pack lunch', exact: true }).first().click()
await page.waitForTimeout(300)
eq('both are in the list, in the order added', await sheet().getByTestId('block-part').evaluateAll(rs => rs.map(r => r.innerText.includes('Brush teeth') ? 'Brush teeth' : r.innerText.includes('Pack lunch') ? 'Pack lunch' : '?')), ['Brush teeth', 'Pack lunch'])
eq('the day task is no longer offered from today', await sheet().getByRole('button', { name: 'Schedule Brush teeth', exact: true }).count(), 0)
eq('they are saved with the block', await partsStored(), ['Brush teeth', 'Pack lunch'])
await sheet().getByRole('button', { name: 'Done', exact: true }).click()
await page.waitForTimeout(300)

eq('they sit back to back from the block’s start, inside it', await partRows(), [['Brush teeth', 470, 'r-morning'], ['Pack lunch', 475, 'r-morning']])
eq('the day task isn’t shown a second time at noon', await page.locator('[data-task-row="c-brush"]').count(), 0)
eq('nor was it deleted', ((await store('commitments')) || []).some(c => c.id === 'c-brush'), true)
eq('the band surrounds its parts: it ends where the last one ends', await bandWindow('Morning routine'), '7:50 – 8:25 AM')

console.log('\n— reordering —')
await openMenu('Morning routine')
eq('the menu counts the parts', (await menuItems()).includes('Parts (2)'), true)
await page.getByRole('menuitem', { name: 'Parts (2)', exact: true }).click()
await page.waitForTimeout(200)
await sheet().getByRole('button', { name: 'Move Brush teeth down', exact: true }).click()
await page.waitForTimeout(300)
eq('the list is in the new order', await partsStored(), ['Pack lunch', 'Brush teeth'])
await sheet().getByRole('button', { name: 'Done', exact: true }).click()
await page.waitForTimeout(300)
eq('their times swap on the timeline', await partRows(), [['Pack lunch', 470, 'r-morning'], ['Brush teeth', 500, 'r-morning']])
eq('and the band still ends with the last one', await bandWindow('Morning routine'), '7:50 – 8:25 AM')

console.log('\n— changing a part’s minutes —')
await openMenu('Morning routine')
await page.getByRole('menuitem', { name: 'Parts (2)', exact: true }).click()
await page.waitForTimeout(200)
await sheet().getByRole('spinbutton', { name: 'Minutes for Pack lunch', exact: true }).fill('20')
await sheet().getByRole('spinbutton', { name: 'Minutes for Pack lunch', exact: true }).press('Enter')
await page.waitForTimeout(300)
await sheet().getByRole('button', { name: 'Done', exact: true }).click()
await page.waitForTimeout(300)
eq('the next part moves up to follow it', await partRows(), [['Pack lunch', 470, 'r-morning'], ['Brush teeth', 490, 'r-morning']])
eq('and the band is as long as both', await bandWindow('Morning routine'), '7:50 – 8:15 AM')

console.log('\n— ticking one, taking one off for the day —')
const ids = Object.fromEntries(((await store('block_parts'))?.blocks?.['r-morning'] || []).map(p => [p.text, `part~r-morning~${p.id}`]))
await page.locator(`[data-task-row="${ids['Brush teeth']}"] [data-testid="task-check"]`).first().click()
await page.waitForTimeout(300)
eq('a tick on a part is kept for today', ((await store('completions')) || {})[`${todayKey}_${ids['Brush teeth']}`], true)
// Parts are off (BLOCK_PARTS_UI_ENABLED), so nothing in the app takes one off for
// a single day now. This checks the rest still follows when one is.
await page.evaluate(k => localStorage.setItem('vivian_recurring_exceptions', JSON.stringify({ [k]: true })), `${ids['Pack lunch']}@${todayKey}`)
await page.reload({ waitUntil:'networkidle' })
await page.waitForTimeout(400)
eq('the part is skipped for today only', Object.keys((await store('recurring_exceptions')) || {}).includes(`${ids['Pack lunch']}@${todayKey}`), true)
eq('it stays in the block’s list for other days', await partsStored(), ['Pack lunch', 'Brush teeth'])
eq('the next part moves up to the block’s start', await partRows(), [['Brush teeth', 470, 'r-morning']])
eq('still ticked', ((await store('completions')) || {})[`${todayKey}_${ids['Brush teeth']}`], true)
eq('and the band is as long as what is left', await bandWindow('Morning routine'), '7:50 – 7:55 AM')

console.log('\n— a fixed task and a ticked task stay where they are —')
{
  await seed(today => {
    const data = {
      commitments:[],
      commitment_meta:{},
      recurring_tasks_v2:[{id:'r-morning', label:'07:50 — Morning routine', days:[], startDate:null}],
      recurring_meta:{'r-morning':{block:true,durationMins:20,freq:'daily'}},
      recurring_exceptions:{}, completions:{}, task_templates:[], collapsed_blocks:{'r-morning':false},
    }
    data.commitments.push(
      {id:'c-fixed',text:'Fixed appointment',date:today,time:'08:00',durationMins:30,cat:'meeting',done:false},
      {id:'c-done',text:'Recorded task',date:today,time:'06:30',durationMins:10,cat:'personal',done:true},
      {id:'c-flex',text:'Stretch',date:today,time:'09:00',durationMins:15,cat:'personal',done:false},
    )
    data.commitment_meta['c-fixed'] = { fixed:true }
    data.completions['c-done'] = true
    data.block_parts = { blocks:{ 'r-morning':[
      {id:'p-fixed',text:'Fixed appointment',from:'c-fixed',durationMins:30},
      {id:'p-done',text:'Recorded task',from:'c-done',durationMins:10},
      {id:'p-saved',text:'Saved only',from:null,durationMins:30},
      {id:'p-flex',text:'Stretch',from:'c-flex',durationMins:15},
    ] } }
    return data
  })
  const layoutsBefore = await store('block_parts')
  const fixed = page.locator('[data-task-row="c-fixed"]')
  eq('fixed appointment stays visible at 8:00', await fixed.getAttribute('data-start-mins'), '480')
  eq('already recorded task is not replaced',await page.locator('[data-task-row="c-done"]').count(),1)
  eq('original done status stays saved',(await store('completions'))['c-done'],true)
  eq('only the parts that aren’t fixed or ticked sit in the block', await page.$$eval('[data-task-row^="part~"]', rs => rs.map(r => [r.innerText.includes('Stretch') ? 'Stretch' : r.innerText.includes('Saved only') ? 'Saved only' : '?', Number(r.dataset.startMins)])), [['Saved only', 470], ['Stretch', 500]])
  eq('a flexible task made into a part shows once, as the part', await page.locator('[data-task-row="c-flex"]').count(), 0)
  await page.reload({waitUntil:'networkidle'})
  eq('fixed start survives reload',await fixed.getAttribute('data-start-mins'),'480')
  eq('the saved layout itself was not removed', await store('block_parts'), layoutsBefore)
  // The bottom bar (with Calendar) shows at phone width.
  await page.setViewportSize({ width:390, height:844 }); await page.waitForTimeout(300)
  await page.getByText('Calendar',{exact:true}).last().click()
  await page.locator('.cal-cell.today-cell').click()
  const appointment = page.locator('.cal-task-row').filter({hasText:'Fixed appointment'}).first()
  eq('Calendar also keeps the original appointment', /8:00/.test(await appointment.innerText()), true)
  // Calendar shows the day as Today does: the flexible task as its part, at the part's time.
  const stretch = await page.locator('.cal-task-row').filter({hasText:'Stretch'}).allInnerTexts()
  eq('Calendar shows Stretch once, at its time in the block (8:20)', stretch.length === 1 && /8:20/.test(stretch[0]) && !/9:00/.test(stretch[0]), true)
  eq('Calendar shows the Saved part at 7:50', /7:50/.test(await page.locator('.cal-task-row').filter({hasText:'Saved only'}).first().innerText()), true)
  eq('no uncaught errors',errors,[])
}

eq('no uncaught errors', errors, [])

await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
}
}
