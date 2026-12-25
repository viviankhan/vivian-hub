// Exercise both task editors on a narrow touch viewport.
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const mime = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = resolve(dist, path.replace(/^\/bloom\//, '') || 'index.html')
  if (!file.startsWith(dist)) { res.writeHead(404).end(); return }
  const asset = existsSync(file) && statSync(file).isFile() ? file : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': mime[extname(asset)] || 'application/octet-stream' })
  res.end(readFileSync(asset))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}/bloom/`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'] } : {})
const options = { viewport:{ width:320, height:700 }, isMobile:true, hasTouch:true, serviceWorkers:'block' }

async function confirmOrderControls(page, editor) {
  const rows = page.locator('.subtask-editor-row')
  const values = async () => rows.locator('textarea').evaluateAll(nodes => nodes.map(n => n.value))
  assert.deepEqual(await values(), ['Pack notebook','Check pencil','Bring water'], editor)
  assert.equal(await rows.first().getByRole('button', { name:'Move subtask up' }).isDisabled(), true)
  assert.equal(await rows.last().getByRole('button', { name:'Move subtask down' }).isDisabled(), true)
  for (const button of await rows.locator('.subtask-reorder button').all()) {
    const { width, height } = await button.boundingBox()
    assert.ok(width >= 44 && height >= 44, `${editor}: ${width} x ${height}`)
  }
  const noOverflow = await rows.evaluateAll(ns => ns.every(n => n.scrollWidth <= n.clientWidth + 1))
  assert.equal(noOverflow, true, `${editor}: narrow layout must not scroll horizontally`)
  assert.ok((await rows.nth(1).locator('textarea').boundingBox()).width >= 120, `${editor}: preserve room for the title`)
  await rows.nth(1).getByRole('button', { name:'Move subtask up' }).tap()
  assert.deepEqual(await values(), ['Check pencil','Pack notebook','Bring water'])
  const down = rows.first().getByRole('button', { name:'Move subtask down' })
  await down.focus()
  await page.keyboard.press('Enter')
  assert.deepEqual(await values(), ['Pack notebook','Check pencil','Bring water'])
  console.log(`${editor}: 44px targets, no overflow, touch and keyboard reorder passed`)
}

try {
  const ctx = await browser.newContext(options)
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date(2026, 10, 5, 19, 0) })
  await page.goto(url, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-planning', label:'20:00 — Prepare for tomorrow', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-planning': { freq:'daily', subtasks: [
      { id:'s1', text:'Pack notebook' }, { id:'s2', text:'Check pencil' }, { id:'s3', text:'Bring water', days:['friday'] },
    ] } })
  })
  await page.reload({ waitUntil:'networkidle' })
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) {
    await page.locator('.mind-scrim .mind-link').last().tap()
  }
  await page.getByText('Prepare for tomorrow', { exact: true }).first().tap()
  await confirmOrderControls(page, 'Scheduled task editor')
  await ctx.close()

  const saved = await browser.newContext(options)
  const p = await saved.newPage()
  await p.clock.install({ time: new Date(2026, 10, 5, 19, 0) })
  await p.goto(url, { waitUntil:'networkidle' })
  for (let i = 0; i < 4 && await p.locator('.mind-scrim').isVisible(); i++) {
    await p.locator('.mind-scrim .mind-link').last().tap()
  }
  await p.locator('.today-fab').tap()
  await p.getByTestId('saved-open').tap()
  await p.getByTestId('saved-new').tap()
  for (const name of ['Pack notebook','Check pencil','Bring water']) {
    const input = p.getByRole('dialog', { name:'Edit task' }).getByPlaceholder('Add subtask')
    await input.fill(name)
    await input.press('Enter')
  }
  await confirmOrderControls(p, 'Saved-task editor')
  await saved.close()
} finally {
  await browser.close()
  await new Promise(r => server.close(r))
}
