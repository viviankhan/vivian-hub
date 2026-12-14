// Phone-sized regression for Vivian's bug (2026-12-14): "I shifted morning
// routine down and walking prince didn't move + walking prince is faded out
// for some reason even though it's not checked off and if it's overlapping
// the pill above isn't showing that".
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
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
const launch = process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {}
const day = '2026-12-14'
let browser
const open = async (clock, rows, meta) => {
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:new Date(`${day}T${clock}:00-06:00`) })
  await page.goto(url, { waitUntil:'networkidle' })
  await page.evaluate(({ day, rows, meta }) => {
    const put = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    put('commitments', rows.map(([id, text, time, durationMins]) => ({ id, text, time, date:day, durationMins, done:false, cat:'personal' })))
    put('commitment_meta', meta)
    put('recurring_tasks_v2', []); put('recurring_meta', {}); put('recurring_exceptions', {}); put('completions', {})
    put('wellness_mind', { since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } })
  }, { day, rows, meta })
  await page.reload({ waitUntil:'networkidle' })
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) await page.locator('.mind-scrim .mind-link').last().tap()
  await page.waitForTimeout(300)
  return { context, page, errors }
}
try {
  browser = await chromium.launch(launch)

  // 1. How it looks: Rise and Shine runs into Walk Prince, and Walk Prince
  //    runs into the Morning routine block. Neither is ticked.
  {
    const { context, page, errors } = await open('08:40', [
      ['c-rise', 'Rise and Shine', '08:32', 30],
      ['c-walk', 'Walk Prince', '08:55', 30],
      ['c-morning', 'Morning routine', '09:10', 90],
    ], { 'c-morning':{ block:true, color:'#FBE79E' }, 'c-walk':{ color:'#C4728E' }, 'c-rise':{ color:'#E0A33E' } })
    const own = id => page.locator(`[data-task-row="${id}"] [data-testid="layered-task-pill-own"]`)
    const under = id => page.locator(`[data-task-row="${id}"] [data-testid="layered-task-pill"]`)
    assert.equal(await under('c-rise').count(), 1, 'Rise and Shine runs on behind Walk Prince')
    assert.equal(await under('c-walk').count(), 1, 'Walk Prince runs on behind the Morning routine')
    for (const id of ['c-rise', 'c-walk']) {
      const o = await own(id).evaluate(e => ({ op:Number(getComputedStyle(e).opacity), h:e.getBoundingClientRect().height }))
      assert.equal(o.op, 1, `${id}: its own part keeps its full color while not ticked`)
      assert.ok(o.h >= 52, `${id}: its own part is a full pill tall`)
      const rowOp = await page.locator(`[data-task-row="${id}"] > div`).first().evaluate(e => Number(getComputedStyle(e).opacity))
      assert.equal(rowOp, 1, `${id}: the row is not faded`)
    }
    // Walk Prince's pill sits on top of Rise and Shine's see-through part.
    const [riseBox, walkBox] = [await under('c-rise').boundingBox(), await own('c-walk').boundingBox()]
    assert.ok(riseBox.y + riseBox.height > walkBox.y, 'Rise and Shine reaches down behind Walk Prince')
    const topAt = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-task-row]')?.getAttribute('data-task-row'), { x:walkBox.x + 26, y:walkBox.y + 6 })
    assert.equal(topAt, 'c-walk', 'Walk Prince is drawn over Rise and Shine')
    if (process.env.SHOT) await page.screenshot({ path:process.env.SHOT })
    assert.deepEqual(errors, [])
    console.log('ok: overlapping pills keep their color and show the layering')
    await context.close()
  }

  // 2. Moving the Morning routine later at 8:28 offers to move Walk Prince,
  //    planned for 8:20 and not started, and Rise and Shine after it.
  {
    const { context, page, errors } = await open('08:28', [
      ['c-morning', 'Morning routine', '07:00', 90],
      ['c-walk', 'Walk Prince', '08:20', 30],
      ['c-rise', 'Rise and Shine', '08:32', 30],
    ], { 'c-morning':{ block:true, color:'#FBE79E' } })
    await page.getByRole('button', { name:'Morning routine — more actions' }).first().tap()
    await page.getByRole('menuitem', { name:'Edit block', exact:true }).tap()
    await page.getByText('7:00 AM – 8:30 AM', { exact:true }).last().tap()
    const start = page.getByRole('textbox', { name:'Start time' })
    await start.fill('9:10 AM'); await start.press('Tab')
    const end = page.getByRole('textbox', { name:'End time', exact:true })
    if (!/10:40/.test(await end.inputValue())) { await end.fill('10:40 AM'); await end.blur() }
    await page.getByRole('button', { name:'Save changes', exact:true }).tap()
    const chooser = page.getByTestId('shift-choice')
    await chooser.waitFor()
    await chooser.getByRole('button', { name:'Shift some', exact:true }).tap()
    assert.equal(await chooser.getByRole('checkbox', { name:/Walk Prince/ }).count(), 1, 'Walk Prince is offered')
    assert.equal(await chooser.getByRole('checkbox', { name:/Rise and Shine/ }).count(), 1, 'Rise and Shine is offered')
    assert.deepEqual(errors, [])
    console.log('ok: moving the Morning routine later offers Walk Prince too')
    await context.close()
  }
  {
    const {context,page,errors}=await open('07:30',[
      ['c-morning','Morning routine','08:00',90],
      ['c-rise','Rise and Shine','08:00',20],
      ['c-walk','Walk Prince','08:30',20],
      ['c-buffer','Unrelated later task','10:00',20],
    ],{'c-morning':{block:true}})
    await page.getByText('Rise and Shine',{exact:true}).first().tap()
    await page.getByText('8:00 AM – 8:20 AM',{exact:true}).last().tap()
    const start=page.getByRole('textbox',{name:'Start time',exact:true})
    await start.fill('8:30 AM'); await start.press('Tab')
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    const chooser=page.getByTestId('shift-choice')
    await chooser.getByRole('button',{name:'Shift some',exact:true}).tap()
    assert.equal(await chooser.getByRole('checkbox',{name:/Morning routine/}).count(),1)
    assert.equal(await chooser.getByRole('checkbox',{name:/Walk Prince/}).count(),1)
    assert.equal(await chooser.getByRole('checkbox',{name:/Unrelated later task/}).count(),0)
    await chooser.getByRole('checkbox',{name:/Morning routine/}).check()
    await chooser.getByRole('checkbox',{name:/Walk Prince/}).check()
    await chooser.getByRole('button',{name:'Shift selected (2)',exact:true}).tap()
    await page.waitForFunction(()=>{
      const times=Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(x=>[x.id,x.time]))
      return times['c-morning']==='08:30' && times['c-walk']==='08:50' && times['c-buffer']==='10:00'
    })
    await page.reload({waitUntil:'networkidle'})
    await page.getByRole('button',{name:'Morning routine — more actions'}).first().tap()
    await page.getByRole('menuitem',{name:'Edit block',exact:true}).tap()
    assert.equal(await page.getByText('8:30 AM – 10:00 AM',{exact:true}).last().isVisible(),true)
    assert.deepEqual(errors,[])
    console.log('ok: moving Rise and Shine offers the Morning routine and consumes only the buffer it needs')
    await context.close()
  }
  {
    const {context,page,errors}=await open('18:00',[
      ['c-work','Work','09:00',480],
      ['c-evening','After Work','17:45',240],
    ],{
      'c-work':{block:true,startedAt:Date.parse(day+'T09:00:00-06:00'),endedAt:Date.parse(day+'T17:30:00-06:00')},
      'c-evening':{block:true},
    })
    const actions=page.getByRole('button',{name:'After Work — more actions'}).first()
    const band=page.getByTestId('band-head').filter({hasText:/After Work/i}).first()
    assert.match(await band.innerText(),/5:30/,'with no override, departure sets the start')
    await actions.tap()
    await page.getByRole('menuitem',{name:'Edit block',exact:true}).tap()
    await page.getByText('5:45 PM – 9:45 PM',{exact:true}).last().tap()
    const start=page.getByRole('textbox',{name:'Start time',exact:true})
    await start.fill('6:30 PM'); await start.press('Tab')
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-14'))?.['c-evening']===1110)
    assert.match(await band.innerText(),/6:30/,'saved time wins over departure')
    await page.reload({waitUntil:'networkidle'})
    assert.match(await band.innerText(),/6:30/,'saved time still wins after reload')
    assert.deepEqual(errors,[])
    console.log('ok: After Work keeps the edited start through reload even with recorded departure')
    await context.close()
  }
} finally {
  await browser?.close()
  server.close()
}
