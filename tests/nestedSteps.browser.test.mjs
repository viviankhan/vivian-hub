// Phone-sized regression: creation, count-up, reuse, and inline nested rows.
import { seeLine } from './_offers.mjs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { startFocus } from './_focus.mjs'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4259, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'] } : {})

try {
  const context = await browser.newContext({ viewport:{ width:390,height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await context.newPage()
  await page.clock.install({ time: new Date(2026, 11, 14, 8, 0) })
  await page.goto(`http://localhost:4259${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (key, value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-fixture', label:'08:00 — Morning checklist', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-fixture':{ freq:'daily', durationMins:15, subtasks:[{ id:'s-root', text:'Collect papers' }] } })
    set('step_times',{ runs:[],subs:{} })
    set('wellness_checkins', [{ id:'ci-fixture', date:'2026-12-11', ts:new Date(2026,11,11,9).toISOString(), mood:3, emotions:[], note:'' }])
  })
  await page.reload({ waitUntil:'networkidle' })
  const row = page.locator('[data-task-row="r-fixture"]')
  const dismissed = page.locator('.mind-scrim').getByRole('button',{ name:'Not today',exact:true })
  if (await dismissed.isVisible()) await dismissed.tap()
  await row.getByRole('button',{name:'Focus Now',exact:true}).tap()
  await startFocus(page)
  const addInFocus = async (text, days) => {
    await page.getByTestId('focus-add-step').tap()
    await page.getByRole('button',{name:'Inside Collect papers',exact:true}).tap()
    await page.getByTestId('focus-add-name').fill(text)
    await page.getByTestId('focus-add-name').press('Enter')
    await page.getByRole('button',{name:days,exact:true}).tap()
    await page.getByTestId('focus-substep').filter({hasText:text}).waitFor()
  }
  await addInFocus('Sort folders','Today and later days')
  // Typing a step doesn't start it; tapping its name does.
  if (await page.getByTestId('focus-current-name').innerText() !== 'Collect papers') throw Error('a typed step started by itself')
  await page.getByRole('button',{name:'Sort folders',exact:true}).tap()
  const countdown = page.getByTestId('step-countdown')
  let start = await countdown.innerText()
  if (!/^(?:\+)?0:0[01]$/.test(start)) throw Error('new nested timer did not start near zero: ' + start)
  await page.clock.runFor(6500)
  const elapsed = await countdown.innerText()
  if (!/^0:0[5-9]$/.test(elapsed)) throw Error('new nested timer did not count up: ' + elapsed)
  await addInFocus('Check labels','Just today')
  await page.getByRole('button',{name:'Exit focus',exact:true}).tap()
  if (await page.getByRole('dialog').count()) throw Error('leaving Focus opened a question')
  await row.getByTestId('checklist-substep').filter({hasText:'Sort folders'}).waitFor()
  await row.getByTestId('checklist-substep').filter({hasText:'Check labels'}).waitFor()
  await row.getByRole('button',{name:'Change Collect papers'}).tap()
  await row.getByRole('button',{name:'Add a step inside',exact:true}).tap()
  await row.getByRole('textbox',{name:'New nested step for Collect papers'}).fill('Scan a page')
  await row.getByRole('button',{name:'Add',exact:true}).tap()
  await row.getByTestId('step-scope').getByRole('button',{name:'Just today',exact:true}).tap()
  await row.getByTestId('checklist-substep').filter({hasText:'Scan a page'}).waitFor()
  await page.clock.setSystemTime(new Date(2026,11,15,8,0))
  await page.reload({waitUntil:'networkidle'})
  await row.getByTestId('checklist-substep').filter({hasText:'Sort folders'}).waitFor()
  if (await row.getByTestId('checklist-substep').filter({hasText:/Check labels|Scan a page/}).count()) throw Error('one-off items leaked into the next occurrence')
  // Dec 25: two things to ask, days without a check-in being one. One is
  // the line, the other waits, and neither counts as answered.
  {
    const handled = () => page.evaluate(() => JSON.parse(localStorage.getItem('bloom_presence') || '{}').handled ?? null)
    const lines = page.locator('[data-offer]')
    if (await lines.count() !== 1 || !await page.getByTestId('offer-more').count()) throw Error('expected one line with more waiting: ' + await lines.allInnerTexts())
    if (await page.getByTestId('away-ask').count()) throw Error('looking back came before the rest')
    const away = await seeLine(page, 'away-ask')
    if (!await away.count() || await handled()) throw Error('the check-in question was lost, or counted as answered')
    for (let i = 0; i < 6 && await page.getByTestId('offer-dismiss').count(); i++) { await page.getByTestId('offer-dismiss').first().tap(); await page.waitForTimeout(300) }
    if (!await (await seeLine(page, 'away-ask')).count() || await handled()) throw Error('dismissing another answered this one')
    console.log('one line at a time; the check-in question waits and wasn’t answered for you')
  }
  const reopenEditor = async () => {
    for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) {
      await page.locator('.mind-scrim .mind-link').last().tap()
    }
    await row.getByText('Morning checklist', {exact:true}).first().tap()
  }
  const addFromEditor = async (name) => {
    await page.getByTestId('editor-nested-add').first().tap()
    await page.getByRole('textbox', {name:'New nested step for Collect papers'}).fill(name)
    await page.locator('form.nested-step-form').getByRole('button',{name:'Add',exact:true}).tap()
    await page.getByTestId('editor-nested-item').filter({hasText:name}).waitFor()
  }
  await reopenEditor()
  await page.getByTestId('editor-nested-item').filter({hasText:'Sort folders'}).waitFor()
  await addFromEditor('Draft only')
  await page.getByRole('button',{name:'Close',exact:true}).tap()
  await reopenEditor()
  if (await page.getByTestId('editor-nested-item').filter({hasText:'Draft only'}).count()) throw Error('close saved a nested draft')
  await addFromEditor('File receipts')
  await page.getByRole('button',{name:'Save changes'}).tap()
  await page.getByRole('button',{name:'Apply to all events'}).tap()
  await reopenEditor()
  await page.getByTestId('editor-nested-item').filter({hasText:'File receipts'}).waitFor()
  await page.getByRole('button',{name:'Close',exact:true}).tap()
  await page.clock.setSystemTime(new Date(2026,11,16,8,0))
  await page.reload({waitUntil:'networkidle'})
  if (await dismissed.isVisible()) await dismissed.tap()
  await reopenEditor()
  await page.getByTestId('editor-nested-item').filter({hasText:'File receipts'}).waitFor()
  console.log('existing nested steps appear in Edit task; drafts cancel; saved step persists to next day')
  console.log('nested Focus count-up, selection, Timeline authoring, and next occurrence passed')
  await context.close()
  const alt = await browser.newContext({ viewport:{ width:390,height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const inside = await alt.newPage()
  await inside.clock.install({ time: new Date(2026, 11, 14, 8, 0) })
  await inside.goto(`http://localhost:4259${BASE}`, { waitUntil:'networkidle' })
  await inside.evaluate(() => {
    const set = (key,value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
    set('recurring_tasks_v2', []); set('commitment_meta', { 'c-host':{ during:['Sort papers'] } }); set('recurring_exceptions', {}); set('completions', {})
    set('step_times', { runs:[],subs:{} })
    set('commitments', [
      { id:'c-host', text:'Run errands', date:'2026-12-14', time:'08:00', durationMins:45, done:false },
      { id:'c-guest', text:'Sort papers', date:'2026-12-14', time:'08:05', durationMins:10, done:false },
    ])
  })
  await inside.reload({waitUntil:'networkidle'})
  const skip = inside.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
  if (await skip.isVisible()) await skip.tap()
  const host = inside.locator('[data-task-row="c-host"]')
  await host.getByTestId('companion').filter({hasText:'Sort papers'}).waitFor()
  await host.getByRole('button',{name:'Focus Now',exact:true}).tap()
  await startFocus(inside)
  // Only one place it can go, and a one-off: straight to its name.
  await inside.getByTestId('focus-add-step').tap()
  await inside.getByTestId('focus-add-name').fill('Put one page aside')
  await inside.getByTestId('focus-add-name').press('Enter')
  await inside.getByRole('button',{name:'Exit focus',exact:true}).tap()
  await host.getByTestId('checklist-substep').filter({hasText:'Put one page aside'}).waitFor()
  if (await inside.getByText('Add this step to your routine?').count()) throw Error('one-off task should not ask about future occurrences')
  console.log('Focus-created nested row also stays visible under its companion pill')
  await alt.close()
} finally {
  await browser.close(); server.close()
}
