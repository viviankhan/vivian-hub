// Saved tasks is one list with one editor. Every old way to the Task Menu page
// opens that list on Today, and looking at or editing a saved task never drops
// or rewrites anything else stored with it.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const SHOTS = process.env.SHOTS_DIR
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, r))
const URL_ = `http://localhost:${server.address().port}${BASE}`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

// One with everything, one as an older Bloom stored it, and one long name.
const FULL = { id:'tpl-full', oddExtra:{ kept:[1, 'two'] }, text:'Practice piano', durationMins:45, cat:'personal', cats:['personal', 'gone-label'], color:'#5B7DB1', icon:null,
  description:'Scales first \n', subtasks:[{ id:'s1', text:'Scales', minutes:10, done:false }, { id:'s2', text:'Bach', note:'slowly' }], person:'Sam', folder:'Music',
  sourceRecurringId:'r-piano', automaticSavedRepeat:true, createdAt:'2026-01-02T03:04:05.000Z' }
const OLD = { id:'tpl-old', text:'Gym', cat:'personal', subtasks:['Warm up', ' Lift '], legacyNote:'from an older Bloom' }
const LONG = { id:'tpl-long', text:'Write an unusually long saved task name for a narrow phone screen', durationMins:30, folder:'A folder with quite a long name' }
const SEED = [FULL, OLD, LONG]

async function open(width, { last = 'today', bar = null } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: width < 700, serviceWorkers:'block' })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())   // nothing leaves the machine
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', e => page.errors.push(e.message))
  await page.clock.install({ time: new Date(2026, 11, 9, 11, 0) })
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate(({ seed, last, bar }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [{ id:'c-inbox', text:'Renew library card', date:null, time:null, cats:[], done:false }])
    set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {}); set('task_templates', seed)
    localStorage.setItem('vivian_last_tab', last)
    if (bar) localStorage.setItem('bloom_bottom_bar', JSON.stringify(bar))
  }, { seed: SEED, last, bar })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
  return { ctx, page }
}
const list = page => page.getByRole('dialog', { name:'Saved tasks', exact:true })
const raw = page => page.evaluate(() => localStorage.getItem('vivian_task_templates'))
const editor = page => page.getByRole('dialog', { name:'Edit task', exact:true })
const names = page => page.$$eval('[data-testid="saved-row"][data-kind="tpl"] .saved-name', e => e.map(x => x.textContent))
const noSideScroll = page => page.evaluate(() => {
  const wide = document.documentElement.scrollWidth <= innerWidth
  const inside = [...document.querySelectorAll('[role="dialog"]')].filter(d => d.getClientRects().length).every(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().right <= innerWidth + .5)
  return wide && inside
})
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }) }
async function landed(page, how) {
  await list(page).waitFor({ timeout: 8000 }).catch(() => {})
  ok(`${how} opens the one Saved tasks list, on Today`, await list(page).count() === 1 && JSON.stringify(await names(page)) === JSON.stringify(['Gym', LONG.text, 'Practice piano']) && await page.locator('.today-fab').count() === 1, JSON.stringify(await names(page)))
  ok('…with no new task showing behind it', !await page.locator('.add-title-input').isVisible())
  ok('…and nothing stored changed', await raw(page) === JSON.stringify(SEED), await raw(page))
}
const close = async page => { await list(page).getByRole('button', { name:'Close', exact:true }).click(); await page.waitForTimeout(250) }

console.log('\n— every old way in —')
{
  const { ctx, page } = await open(1100)
  await page.locator('.nav .nav-btn[aria-haspopup="menu"]').click()
  const labels = await page.$$eval('.nav-more-item', e => e.map(x => x.textContent.trim()))
  ok('More says Saved tasks and never Task Menu', labels.includes('Saved tasks') && !labels.some(l => /task menu/i.test(l)), JSON.stringify(labels))
  await page.getByRole('menuitem', { name:'Saved tasks' }).click()
  await landed(page, 'More, on a computer')
  await close(page)
  ok('closing the list leaves Today with no sheet open', await page.locator('.mind-scrim').count() === 0 && await page.locator('.add-title-input').count() === 0)
  await page.getByRole('button', { name:'Calendar', exact:true }).first().click(); await page.waitForTimeout(300)
  await page.locator('.nav .nav-btn[aria-haspopup="menu"]').click(); await page.getByRole('menuitem', { name:'Saved tasks' }).click()
  await landed(page, 'More, from another page')
  await close(page)
  for (const q of ['task menu', 'saved tasks']) {
    await page.getByRole('button', { name:'Search', exact:true }).click()
    await page.getByLabel('Search everything in Bloom').fill(q)
    const first = page.getByTestId('search-row').first()
    await first.waitFor()
    ok(`“${q}” finds Saved tasks first`, /Saved tasks/.test(await first.locator('.search-title').innerText()), await first.innerText())
    await first.click()
    await landed(page, `Searching “${q}”`)
    await close(page)
  }
  await page.getByRole('button', { name:'Settings', exact:true }).click()
  await page.getByRole('button', { name:'More', exact:true }).last().click(); await page.waitForTimeout(250)
  const more = await page.getByTestId('settings-more').innerText()
  ok('Settings names the other one Task editor rows', /Task editor rows/.test(more) && !/task menu/i.test(more), more)
  await page.getByTestId('settings-more').getByText('Task editor rows').click(); await page.waitForTimeout(250)
  ok('…on its own screen too', await page.locator('.page-title', { hasText:'Task editor rows' }).count() === 1 && !/task menu/i.test(await page.locator('body').innerText()))
  ok('no errors', !page.errors.length, page.errors.join('\n'))
  await ctx.close()
}
{
  const { ctx, page } = await open(390, { last:'taskmenu' })
  await landed(page, 'Bloom left on the old page last time')
  await close(page)
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  ok('…once: the next start is just Today', await list(page).count() === 0 && await page.locator('.today-fab').count() === 1)
  await ctx.close()
}

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width} wide —`)
  const { ctx, page } = await open(width, { bar:['today', 'taskmenu', 'calendar'] })
  const nav = page.locator('.bottom-nav-btn', { hasText:'Saved tasks' })
  await nav.tap()
  await landed(page, 'The bottom bar button kept from before')
  ok('no sideways scroll in the list', await noSideScroll(page))
  await shot(page, `${width}-1-list`)
  await close(page)
  await page.getByRole('button', { name:'Open menu' }).click(); await page.waitForTimeout(350)
  await shot(page, `${width}-2-side-menu`)
  ok('the side menu says Saved tasks', !/task menu/i.test(await page.locator('.mobile-nav').innerText()))
  await page.locator('.mobile-nav-item-main', { hasText:'Saved tasks' }).click()
  await landed(page, 'The side menu')

  // Look, and close: not a byte changes. Saving with nothing changed is the same.
  const edit = async name => { await list(page).getByRole('button', { name:`Actions for ${name}`, exact:true }).click(); await list(page).getByRole('button', { name:`Edit ${name}`, exact:true }).click(); await editor(page).waitFor() }
  for (const t of [FULL, OLD]) {
    await edit(t.text)
    ok('no sideways scroll in the editor', await noSideScroll(page))
    if (t === FULL) {
      ok('the person it’s for shows without looking for it', await editor(page).getByText('Sam').count() === 1 || await editor(page).locator('input[value="Sam"]').count() === 1)
      await shot(page, `${width}-3-editor`)
    }
    await editor(page).getByRole('button', { name:'Close', exact:true }).click(); await list(page).waitFor()
    ok(`${t.text}: opening and closing leaves it byte for byte`, await raw(page) === JSON.stringify(SEED), await raw(page))
    await edit(t.text)
    await editor(page).getByRole('button', { name:'Save changes', exact:true }).click(); await list(page).waitFor()
    ok(`${t.text}: so does Save with nothing changed`, await raw(page) === JSON.stringify(SEED), await raw(page))
  }
  await edit('Practice piano')
  await editor(page).locator('.add-title-input').fill('Practice cello')
  await editor(page).getByRole('button', { name:'Save changes', exact:true }).click(); await list(page).waitFor()
  await edit('Gym')
  await editor(page).getByLabel('Saved task folder').fill('music')
  await editor(page).getByRole('button', { name:'Save changes', exact:true }).click(); await list(page).waitFor()
  const want = JSON.stringify([{ ...FULL, text:'Practice cello' }, { ...OLD, folder:'Music' }, LONG])
  ok('an edit changes that one thing and keeps every other field, in place', await raw(page) === want, await raw(page))

  // A saved task tapped here starts a new one for today.
  await list(page).getByTestId('saved-row').filter({ hasText:'Practice cello' }).click(); await page.waitForTimeout(250)
  ok('tapping one fills in a new task', await page.locator('.add-title-input').inputValue() === 'Practice cello' && await list(page).count() === 0)
  await shot(page, `${width}-4-new-task`)
  await page.getByRole('button', { name:'Add to today', exact:true }).click(); await page.waitForTimeout(500)
  const made = await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('vivian_commitments')); const c = all.find(x => x.text === 'Practice cello'); return { n: all.length, c, meta: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}')[c?.id] } })
  ok('…for today, once, with its length and steps', made.n === 2 && made.c?.date === '2026-12-09' && made.c.durationMins === 45 && JSON.stringify((made.c.subtasks?.length ? made.c.subtasks : made.meta?.subtasks || []).map(s => s.text)) === '["Scales","Bach"]', JSON.stringify(made))
  ok('…and the saved one is untouched', await raw(page) === want)
  ok('no errors', !page.errors.length, page.errors.join('\n'))
  await ctx.close()
}

{
  console.log('\n— looking at another day —')
  const { ctx, page } = await open(390)
  await page.locator('[data-daykey="2026-12-10"]').click(); await page.waitForTimeout(400)
  await page.locator('.hamburger-btn').click(); await page.waitForTimeout(300)
  await page.locator('.mobile-nav-item-main', { hasText:'Saved tasks' }).click(); await list(page).waitFor()
  await page.getByRole('button', { name:'Inbox tasks', exact:true }).click()
  const inbox = page.getByRole('dialog', { name:'Inbox tasks', exact:true })
  ok('Inbox tasks are one tap away in the same list', await inbox.getByText('Renew library card').count() === 1)
  await page.getByRole('button', { name:'Saved tasks', exact:true }).click()
  await page.getByTestId('saved-new').click()
  await page.getByPlaceholder('Name this task').fill('Water plants')
  await page.getByRole('button', { name:'Add to Saved tasks', exact:true }).click(); await list(page).waitFor()
  const all = JSON.parse(await raw(page))
  ok('a new saved task made here joins the same store, the rest unchanged', all.length === 4 && all[3].text === 'Water plants' && JSON.stringify(all.slice(0, 3)) === JSON.stringify(SEED))
  await list(page).getByTestId('saved-row').filter({ hasText:'Gym' }).click()
  await page.getByRole('button', { name:'Add to today', exact:true }).click(); await page.waitForTimeout(500)
  const gym = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).filter(c => c.text === 'Gym'))
  ok('tapping one while another day shows still makes it for today', gym.length === 1 && gym[0].date === '2026-12-09', JSON.stringify(gym))
  ok('steps an older Bloom kept as plain words come along', JSON.stringify(gym[0]?.subtasks || (await page.evaluate(id => JSON.parse(localStorage.getItem('vivian_commitment_meta'))[id]?.subtasks, gym[0]?.id))).includes('Warm up'))
  ok('no errors', !page.errors.length, page.errors.join('\n'))
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
