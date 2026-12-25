// In a phone viewport, a real schedule shift shows its summary and its Undo
// action together. The cards must not intersect, and both buttons must work.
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
  for (const [width, height] of [[390, 844], [320, 568], [430, 932]]) {
    const context = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(7000)
    await page.clock.install({ time:new Date(2026, 11, 15, 8, 30) })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(() => {
      const set = (key, value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
      for (const key of ['commitment_meta', 'recurring_exceptions', 'completions']) set(key, {})
      set('commitments', [])
      set('recurring_tasks_v2', [
        { id:'r-first', label:'08:00 — Prepare notes', days:[], startDate:null },
        { id:'r-second', label:'09:00 — File notes', days:[], startDate:null },
      ])
      set('recurring_meta', { 'r-first':{ freq:'daily', durationMins:15 }, 'r-second':{ freq:'daily', durationMins:15 } })
    })
    await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    const shifts = () => page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), day)
    const before = await shifts()
    const trigger = page.locator('[data-task-row="r-first"]').getByRole('button', { name:/Start now/i })
    await trigger.tap()
    const summary = page.getByTestId('shift-toast')
    const undo = page.getByTestId('undo-toast')
    const choice = page.getByTestId('shift-choice')
    await choice.or(summary).first().waitFor()
    if (await choice.isVisible()) await choice.getByRole('button', { name:'Shift all', exact:true }).tap()
    await summary.waitFor()
    await undo.getByRole('button', { name:'Undo', exact:true }).waitFor()
    const geometry = await page.evaluate(() => {
      const bounds = selector => {
        const r = document.querySelector(selector).getBoundingClientRect()
        return { top:r.top, bottom:r.bottom, left:r.left, right:r.right }
      }
      return {
        width:document.documentElement.clientWidth, summary:bounds('[data-testid="shift-toast"]'),
        undo:bounds('[data-testid="undo-toast"]'), nav:bounds('.bottom-nav'),
      }
    })
    assert.ok(geometry.summary.bottom + 4 <= geometry.undo.top, 'feedback cards must not overlap')
    assert.ok(geometry.summary.top >= 0 && geometry.undo.bottom <= geometry.nav.top, 'both cards must fit above navigation')
    // Every button in the corner can be tapped with both messages up.
    const covered = await page.locator('.today-fab, [data-testid="fab-more"]').evaluateAll(bs => bs.filter(b => {
      const r = b.getBoundingClientRect()
      return [[.5, .5], [.12, .5], [.5, .1], [.5, .9]].some(([x, y]) => !b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)))
        || [...document.querySelectorAll('[data-testid="shift-toast"], [data-testid="undo-toast"]')].some(m => { const n = m.getBoundingClientRect(); return n.right > r.left && n.bottom > r.top && n.top < r.bottom })
    }).length)
    assert.equal(covered, 0, 'neither message may cover + or ⋯')
    if (process.env.SHOT_DIR) await page.screenshot({ path:`${process.env.SHOT_DIR}/undo-clear-${width}.png` })
    assert.ok(geometry.summary.left >= 0 && geometry.summary.right <= geometry.width, 'summary must fit mobile width')
    assert.match(await summary.innerText(), /Schedule shifted/)
    assert.notDeepEqual(await shifts(), before, 'the synthetic action actually shifted the schedule')
    // Use real touches. On one phone Undo is tappable while the summary
    // remains on screen; on the other, dismissing the summary preserves Undo.
    if (width === 320) {
      await summary.getByRole('button', { name:'Dismiss', exact:true }).tap()
      assert.equal(await summary.count(), 0)
    }
    await undo.getByRole('button', { name:'Undo', exact:true }).tap()
    assert.deepEqual(await shifts(), before, 'Undo must restore the actual scheduled offsets')
    assert.match(await undo.innerText(), /Undid:/)
    if (width === 390) {
      await summary.getByRole('button', { name:'Dismiss', exact:true }).tap()
      assert.equal(await summary.count(), 0)
    }
    console.log(`ok: ${width}×${height} feedback fits; Dismiss and Undo remain tappable`)
    await context.close()
  }
} finally {
  await browser?.close()
  server.close()
}
