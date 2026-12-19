// Mobile regression: edit a pinned thought and optionally choose a folder when pinning.

import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4287, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))
await page.goto(`http://localhost:4287${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [])
  set('thought_folders', [
    {id:'fd-social',name:'Social',x:50,y:15},
    {id:'fd-clear',name:'Clear pocket',x:5,y:65},
  ])
  set('thoughts', [
    { id:'th-1', text:'Buy pipette tips', createdAt:'2026-11-30T15:00:00.000Z', x:5, y:5, rot:0, color:'#FEF3B0', scheduled:false },
    // Sticky notes can cover a folder on the freeform board.
    { id:'th-cover', text:'This board note overlaps the Social folder.', createdAt:'2026-11-30T15:30:00.000Z', x:50, y:15, rot:0, color:'#FEF3B0', scheduled:false },
    { folderId:'fd-social', id:'th-2', text:'Gating idea for CD5', createdAt:'2026-11-30T16:00:00.000Z', x:50, y:40, rot:0, color:'#C9E7F7', scheduled:false },
  ])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
await page.locator('button:visible', { hasText: /^Thoughts$/ }).first().click(); await page.waitForTimeout(500)
const store = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const query = page.getByPlaceholder('Search thoughts…')
const readId = async id => (await store('thoughts')).find(t => t.id === id)
await page.getByRole('button', {name:'Open folder Clear pocket'}).tap()
ok('an unobstructed folder opens with a real board tap', await page.getByPlaceholder(/Add a note to Clear pocket/).isVisible())
await page.getByRole('button', {name:'← Board',exact:true}).tap()
const coveredFolder = page.locator('[data-folder-id="fd-social"]')
await coveredFolder.scrollIntoViewIfNeeded()
ok('fixture really covers the board folder center', await coveredFolder.evaluate(folder => {
  const box = folder.getBoundingClientRect()
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
  return !!top && !folder.contains(top)
}))
await query.fill('gating')
const target = page.getByText('Gating idea for CD5',{exact:true}).locator('xpath=..')
await target.getByRole('button',{name:'Edit thought'}).tap()
await page.getByRole('textbox',{name:'Thought text'}).fill('Cancelled edit')
await page.getByRole('button',{name:'Cancel',exact:true}).tap()
ok('cancel does not persist', (await readId('th-2')).text === 'Gating idea for CD5')
await target.getByRole('button',{name:'Edit thought'}).tap()
await page.getByRole('textbox',{name:'Thought text'}).fill('Revised gating note')
await page.getByRole('button',{name:'Save thought'}).tap()
await page.getByText('Revised gating note',{exact:true}).waitFor()
const t = await readId('th-2')
ok('edited exact folder search card only', t.text==='Revised gating note' && t.folderId==='fd-social' && t.createdAt==='2026-11-30T16:00:00.000Z' && (await readId('th-1')).text==='Buy pipette tips')
await query.fill('')
const dest = page.getByLabel('Folder (optional)')
const composer = page.getByPlaceholder("What's on your mind?")
ok('default is no folder', await dest.inputValue()==='')
await composer.fill('Unfiled thought')
await page.getByText('+ Pin it').tap()
ok('default pins to board', !(await store('thoughts')).find(t=>t.text==='Unfiled thought').folderId && await page.getByRole('status').filter({hasText:'Pinned to the board.'}).count()>0)
await composer.fill('Filed thought')
await dest.selectOption('fd-social')
await page.getByText('+ Pin it').tap()
ok('chosen folder pins and destination confirmed', (await store('thoughts')).find(t=>t.text==='Filed thought').folderId==='fd-social' && await page.getByRole('status').filter({hasText:'Pinned to Social.'}).count()>0)
ok('selector resets to no folder after pin', await dest.inputValue()==='')
// The List view keeps all folders accessible regardless of board stacking.
await page.getByRole('button', {name:/List$/}).tap()
await page.getByRole('button', {name:'Open folder Social'}).tap()
await page.getByPlaceholder(/Add a note to Social/).fill('Unfiled from folder')
await dest.selectOption('')
await page.getByText('+ Pin it').tap()
ok('No folder works inside existing folder', !(await store('thoughts')).find(t=>t.text==='Unfiled from folder').folderId)
await page.reload({waitUntil:'networkidle'})
await page.locator('button:visible',{hasText:/^Thoughts$/}).first().tap()
await query.fill('gating')
await page.getByText('Revised gating note',{exact:true}).waitFor()
ok('edit, folder, and untouched record survive reload', (await readId('th-2')).folderId==='fd-social' && (await readId('th-1')).text==='Buy pipette tips' && (await store('thoughts')).find(t=>t.text==='Filed thought').folderId==='fd-social')
ok('no uncaught page errors',errors.length===0,errors.join(' | '))
await browser.close();server.close()
console.log(pass+' passed, '+fail+' failed')
process.exit(fail?1:0)
