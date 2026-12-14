// The song playing now, on Today (components/NowPlaying.jsx), and rating how
// it felt, there and from the songs lane's listening sheet.
//
// Thursday Dec 10, 9 AM. ListenBrainz says Nobody by Mitski is playing; the
// record holds two songs from 8:40.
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
await new Promise(r => server.listen(4197, r))
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 10, 9, 0) })
let playing = true
let unreachable = false
await page.route('https://api.listenbrainz.org/**', route => {
  const u = route.request().url()
  const ms = (h, m) => Math.floor(new Date(2026, 11, 10, h, m).getTime() / 1000)
  if (unreachable && u.includes('/playing-now')) return route.fulfill({ status: 503, body: 'offline' })
  const body = u.includes('/playing-now')
    ? { payload: { count: 1, playing_now: playing, listens: [{ playing_now: true, track_metadata: { artist_name: 'Mitski', track_name: 'Nobody' } }] } }
    : { payload: { count: 2, listens: [
      { listened_at: ms(8, 44), track_metadata: { artist_name: 'Lorde', track_name: 'Ribs' } },
      { listened_at: ms(8, 40), track_metadata: { artist_name: 'Lorde', track_name: 'Royals' } },
    ] } }
  route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
})
await page.route('https://itunes.apple.com/**', route => route.fulfill({ contentType: 'text/javascript', body: `${new URL(route.request().url()).searchParams.get('callback')}({"results":[]})` }))
await page.goto(`http://localhost:4197${BASE}`, { waitUntil: 'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', []); set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('wellness_mind', { since: Date.now(), listenbrainz: { user: 'viv' }, rules: { morning: false, askLateNights: false, goodnight: false, askCheckins: false, askApps: false, askBody: false, askLate: false, askMissed: false } })
  localStorage.setItem('vivian_last_tab', 'today')
})
await page.goto(`http://localhost:4197${BASE}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(2000)
const read = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('— the card —')
const card = page.getByTestId('now-playing')
ok('the song playing now shows on Today', await card.isVisible() && /Playing now/i.test(await card.innerText()) && /Nobody/.test(await card.innerText()) && /Mitski/.test(await card.innerText()), await card.innerText().catch(() => 'no card'))
ok('with a Rate button', (await page.getByTestId('now-playing-rate').innerText()) === 'Rate')
ok('clear of the + and more buttons', await page.evaluate(() => {
  const c = document.querySelector('[data-testid="now-playing"]').getBoundingClientRect()
  return [...document.querySelectorAll('.today-fab, .today-fab-more')].every(b => { const r = b.getBoundingClientRect(); return c.right <= r.left || c.bottom <= r.top || c.top >= r.bottom })
}))

console.log('— rating it —')
await card.locator('.np-main').click(); await page.waitForTimeout(250)
ok('tapping it opens the sheet', await page.getByTestId('feel-sheet').isVisible())
await page.getByTestId('feel-star-4').click()
await page.getByTestId('feel-soothed').click()
await page.getByTestId('feel-lifted').click()
await page.getByTestId('feel-note').fill('On the bus')
await page.getByTestId('feel-save').click(); await page.waitForTimeout(400)
ok('saving closes the sheet', await page.getByTestId('feel-sheet').count() === 0)
ok('and the card shows what was saved', /★★★★ · Soothed me · Lifted my mood/.test(await page.getByTestId('now-playing-rate').innerText()), await page.getByTestId('now-playing-rate').innerText())
const saved = (await read('wellness_mind'))?.songFeels || []
ok('kept in the synced settings', saved.length === 1 && saved[0].track === 'Nobody' && saved[0].stars === 4 && saved[0].feels.join() === 'soothed,lifted' && saved[0].note === 'On the bus', JSON.stringify(saved))
await card.locator('.np-main').click(); await page.waitForTimeout(250)
await page.getByTestId('feel-none').click()
ok('"No effect" stands alone', await page.getByTestId('feel-soothed').getAttribute('aria-pressed') === 'false' && await page.getByTestId('feel-none').getAttribute('aria-pressed') === 'true')
await page.locator('[data-testid="feel-sheet"] .mind-link').click(); await page.waitForTimeout(250)
ok('closing without saving keeps the old answer', /Soothed me/.test(await page.getByTestId('now-playing-rate').innerText()))

console.log('— your own feelings and picture —')
await card.locator('.np-main').click(); await page.waitForTimeout(250)
await page.getByTestId('feel-add').click()
await page.getByTestId('feel-own-name').fill('Made me dance')
await page.getByTestId('feel-tone-good').click()
await page.getByTestId('feel-own-keep').click(); await page.waitForTimeout(200)
ok('a kept one becomes a chip, picked', await page.getByTestId('feel-kept').getAttribute('aria-pressed') === 'true' && /Made me dance/.test(await page.getByTestId('feel-kept').innerText()))
await page.getByTestId('feel-add').click()
await page.getByTestId('feel-own-name').fill('Sang along')
await page.getByTestId('feel-own-once').click(); await page.waitForTimeout(200)
ok('one used just this once shows on this answer only', await page.getByTestId('feel-once').count() === 1)
ok('the sheet fits the phone across', await page.evaluate(() => { const s = document.querySelector('.np-sheet'); return s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().right <= window.innerWidth + 1 }))
await page.getByTestId('feel-cover-file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') })
await page.waitForTimeout(600)
ok('picking a picture puts it on the song', await page.locator('[data-testid="feel-cover"] img').count() === 1 && /^data:image\/jpeg/.test(await page.locator('[data-testid="feel-cover"] img').getAttribute('src')))
await page.getByTestId('feel-save').click(); await page.waitForTimeout(400)
const mind2 = await read('wellness_mind')
ok('the kept one is in your list', (mind2?.feelChoices || []).some(c => c.label === 'Made me dance' && c.tone === 'good'), JSON.stringify(mind2?.feelChoices))
ok('the once-only one is not in your list but is on the answer', !(mind2?.feelChoices || []).some(c => c.label === 'Sang along') && (mind2?.songFeels || [])[0]?.own?.[0]?.label === 'Sang along', JSON.stringify(mind2?.songFeels))
ok('the picture is kept for the song', /^wp-/.test(Object.values(mind2?.songArt || {})[0] || ''), JSON.stringify(mind2?.songArt))
ok('the card shows the picture too', await card.locator('.np-cover img').count() === 1)
await card.locator('.np-main').click(); await page.waitForTimeout(250)
await page.getByTestId('feel-kept').dispatchEvent('pointerdown'); await page.waitForTimeout(600); await page.getByTestId('feel-kept').dispatchEvent('pointerup')
ok('holding a kept one offers to take it off', await page.getByTestId('feel-kept-x').count() === 1)
await page.getByTestId('feel-kept-done').click()
await page.locator('[data-testid="feel-sheet"] .mind-link').last().click(); await page.waitForTimeout(250)

console.log('— after it ends —')
await card.locator('.np-main').click()
playing = false
await page.clock.fastForward(31000); await page.waitForTimeout(800)
ok('no floating song when the provider says playback stopped', await card.count() === 0)
ok('the rating already open stays on the original song', await page.getByTestId('feel-sheet').isVisible() && /Nobody/.test(await page.getByTestId('feel-sheet').innerText()))
await page.locator('[data-testid="feel-sheet"] .mind-link').last().click()
playing = true
await page.clock.fastForward(31000); await page.waitForTimeout(800)
ok('the card returns on a confirmed new live response', await card.isVisible())
unreachable = true
await page.clock.fastForward(31000); await page.waitForTimeout(800)
ok('a failed live lookup clears the previously reported track', await card.count() === 0)
unreachable = false
await page.clock.fastForward(31000); await page.waitForTimeout(800)
await card.locator('.np-x').click(); await page.waitForTimeout(200)
ok('× hides it', await card.count() === 0)

console.log('— from the songs lane —')
await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250)
if (!(await page.locator('[data-testid="layer-songs"]').getAttribute('aria-pressed') === 'true')) await page.locator('[data-testid="layer-songs"]').click()
await page.waitForTimeout(300)
await page.locator('[data-testid="lane-songs"] .layer-mark').first().click(); await page.waitForTimeout(250)
const rate = page.locator('[data-testid="song-sheet"] [data-testid="song-rate"]')
ok('each song in the listening sheet can be rated', await rate.count() === 2 && /Tap to rate/.test(await rate.first().innerText()))
await rate.first().click(); await page.waitForTimeout(250)
await page.getByTestId('feel-agitated').click(); await page.getByTestId('feel-save').click(); await page.waitForTimeout(400)
ok('the listening sheet stays open after rating', await page.getByTestId('song-sheet').count() === 1)
ok('and shows what was saved under the song', /Agitated me/.test(await rate.first().innerText()), await rate.first().innerText())

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
