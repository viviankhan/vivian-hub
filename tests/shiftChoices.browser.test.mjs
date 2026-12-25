// Phone-sized regression: time edits do not move followers before choosing.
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
const launch = process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {}
let browser
try {
  browser = await chromium.launch(launch)
  const day = '2026-12-15'
  for (const action of ['Shift none', 'Shift some', 'Shift all']) {
    const context = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(9000)
    await page.clock.install({ time:new Date(2026, 11, 15, 7, 30) })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(day => {
      const row = (id, text, time, done = false) => ({ id, text, date:day, time, durationMins:10, done })
      const set = (key, value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
      set('commitments', [row('c-pivot','Draft outline','08:00'), row('c-one','Review notes','08:10'),
        row('c-fixed','Booked meeting','10:00'), row('c-two','File notes','08:20'), row('c-complete','Already checked','12:00',true)])
      set('commitment_meta', { 'c-fixed':{fixed:true} }); set('completions', {}); set('recurring_tasks_v2', [])
    }, day)
    await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    const times = () => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments') || '[]').map(r => [r.id,r.time.slice(0,5)])))
    const before = await times()
    const pivot = page.locator('[data-task-row="c-pivot"]')
    await pivot.getByText('Draft outline', { exact:true }).tap()
    const sheet = page.getByRole('dialog', { name:'Edit task', exact:true })
    await sheet.getByText('8:00 AM – 8:10 AM', { exact:true }).last().tap()
    const start = sheet.getByRole('textbox', { name:'Start time', exact:true })
    await start.fill('8:20 AM'); await start.blur()
    await sheet.getByRole('button', { name:'Save changes', exact:true }).tap()
    const chooser = page.getByTestId('shift-choice')
    await chooser.waitFor()
    for (const name of ['Shift all', 'Shift some', 'Shift none']) assert.equal(await chooser.getByRole('button', { name, exact:true }).isVisible(), true)
    assert.deepEqual(await times(), {...before, 'c-pivot':'08:20'}, 'only the edited task moves before a choice')
    await chooser.getByRole('button', { name:action, exact:true }).tap()
    if (action === 'Shift some') {
      assert.equal(await chooser.getByRole('checkbox').count(), 2, 'offer only incomplete flexible tasks')
      const move = chooser.getByRole('checkbox', {name:/Review notes/})
      await move.check()
      assert.deepEqual(await times(), {...before, 'c-pivot':'08:20'}, 'toggling options does not save')
      await chooser.getByRole('button', {name:'Shift selected (1)',exact:true}).tap()
    }
    await chooser.waitFor({ state:'hidden' })
    const expected = {...before, 'c-pivot':'08:20',
      'c-one': action==='Shift none' ? '08:10' : '08:30',
      'c-two': action==='Shift all' ? '08:40' : '08:20'}
    assert.deepEqual(await times(), expected, 'only intended flexible tasks move')
    if (action !== 'Shift none') {
      await page.getByTestId('undo-toast').getByRole('button', {name:'Undo',exact:true}).tap()
      assert.deepEqual(await times(), {...before, 'c-pivot':'08:20'}, 'undo restores followers without undoing the separate edit')
    }
    console.log('ok: ' + action + ' keeps fixed and completed items at their original times')
    await context.close()
  }

  for (const kind of ['ordinary task', 'container', 'repeating task']) {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago'})
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    await page.clock.install({time:new Date('2026-12-15T07:30:00-06:00')})
    await page.goto(url,{waitUntil:'networkidle'})
    await page.evaluate(({ day,kind })=>{
      const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
      const row=(id,text,time)=>({id,text,time,date:day,durationMins:30,done:false})
      put('commitments',[
        ...(kind==='repeating task' ? [] : [row('c-review','Edit target','08:00')]),
        row('c-first','Flexible first','08:30'),row('c-second','Flexible second','09:20'),row('c-fixed','Fixed exam','11:00'),
        {...row('c-done','Completed earlier','10:30'),done:true},
      ])
      put('commitment_meta',{'c-fixed':{fixed:true},...(kind==='container'?{'c-review':{block:true}}:{})})
      put('recurring_tasks_v2',kind==='repeating task'?[{id:'r-target',label:'08:00 AM — Edit target',days:[],startDate:day}]:[])
      put('recurring_meta',{'r-target':{freq:'daily',durationMins:30}})
      put('wellness_mind',{since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}})
    },{day,kind})
    await page.reload({waitUntil:'networkidle'})
    for(let i=0;i<4 && await page.locator('.mind-scrim').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().tap()
    if(kind==='container'){
      await page.getByRole('button',{name:'Edit target — more actions'}).first().tap()
      await page.getByRole('menuitem',{name:'Edit block',exact:true}).tap()
    }else await page.getByText('Edit target',{exact:true}).first().tap()
    await page.getByText('8:00 AM – 8:30 AM',{exact:true}).last().tap()
    const end=page.getByRole('textbox',{name:'End time',exact:true})
    await end.fill('8:50 AM')
    await end.blur()
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    if(kind==='repeating task') await page.getByRole('button',{name:'Apply to all events',exact:true}).tap()
    const chooser=page.getByTestId('shift-choice')
    await chooser.waitFor()
    for(const choice of ['Shift all','Shift some','Shift none']) assert.equal(await chooser.getByRole('button',{name:choice,exact:true}).isVisible(),true)
    const times=()=>page.evaluate(()=>Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(t=>[t.id,t.time.slice(0,5)])))
    assert.equal((await times())['c-first'],'08:30','editing end alone does not silently move a neighbor')
    await chooser.getByRole('button',{name:'Shift some',exact:true}).tap()
    assert.equal(await chooser.getByRole('checkbox').count(),1,'the buffer protects the second task and fixed and completed tasks stay put')
    await chooser.getByRole('checkbox',{name:/Flexible first/}).check()
    await chooser.getByRole('button',{name:'Shift selected (1)',exact:true}).tap()
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_commitments')).find(t=>t.id==='c-first').time.startsWith('08:50'))
    const result=await times()
    assert.deepEqual([result['c-second'],result['c-fixed'],result['c-done']],['09:20','11:00','10:30'])
    console.log('ok: end-only edit gives three choices for '+kind)
    await context.close()
  }

  {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago'})
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    await page.clock.install({time:new Date('2026-12-15T07:30:00-06:00')})
    await page.goto(url, {waitUntil:'networkidle'})
    await page.evaluate(day=>{
      const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
      const row=(id,text,time,durationMins=30)=>({id,text,time,date:day,durationMins,done:false})
      put('commitments',[
        row('c-before','Before appointment','07:45',5),
        row('c-pinned','Fixed appointment','08:00'),
        row('c-after-a','First flexible task','08:30',15),
        row('c-standing','Other fixed appointment','09:30'),
        row('c-after-b','Second flexible task','10:30',10),
      ])
      put('commitment_meta',{'c-pinned':{fixed:true},'c-standing':{fixed:true}})
      put('recurring_tasks_v2',[])
      put('wellness_mind',{since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}})
    },day)
    await page.reload({waitUntil:'networkidle'})
    for(let i=0;i<4 && await page.locator('.mind-scrim').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().tap()
    await page.getByText('Fixed appointment',{exact:true}).first().tap()
    await page.getByText('8:00 AM – 8:30 AM',{exact:true}).last().tap()
    const input=page.getByRole('textbox',{name:'Start time',exact:true})
    await input.fill('8:15 AM'); await input.blur()
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    const chooser=page.getByTestId('shift-choice')
    await chooser.waitFor()
    const times=()=>page.evaluate(()=>Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(t=>[t.id,t.time.slice(0,5)])))
    assert.deepEqual(await times(),{'c-before':'07:45','c-pinned':'08:15','c-after-a':'08:30','c-standing':'09:30','c-after-b':'10:30'})
    await chooser.getByRole('button',{name:'Shift all',exact:true}).tap()
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_commitments')).find(t=>t.id==='c-after-a').time.startsWith('08:45'))
    assert.deepEqual(await times(),{'c-before':'07:45','c-pinned':'08:15','c-after-a':'08:45','c-standing':'09:30','c-after-b':'10:30'})
    console.log('ok: editing a fixed task offers to shift flexible followers without moving another fixed task')
    await context.close()
  }
} finally {
  await browser?.close()
  server.close()
}
