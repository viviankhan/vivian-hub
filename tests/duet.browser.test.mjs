// DUET in a phone-sized browser, against a stand-in database: it signs in from a saved
// session, opens on the chat, sends a message from Vivian, opens a project and pauses.
// The stand-in answers the same requests Supabase would, so no real data is touched.
import { chromium } from 'playwright'
import http from 'node:http'
import { execSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const FAKE = 'https://duettest.supabase.co'
execSync('npx vite build --config duet/vite.config.js', {
  cwd: ROOT, stdio: 'ignore',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: FAKE, VITE_SUPABASE_ANON_KEY: 'anon-test-key' },
})

const DIST = join(ROOT, 'dist')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/bloom/, '')
  if (p.endsWith('/')) p += 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(4180, r))

const now = new Date().toISOString()
const db = {
  duet_control: [{ owner_id: 'u1', paused: false, last_seen_at: new Date(Date.now() - 3600e3).toISOString() }],
  duet_projects: [{ id: 'duet', name: 'DUET', status: 'active', objective: 'Test objective', chatgpt_manager: 'chatgpt-mgr:duet',
    claude_engineer: 'claude-eng:duet', sources: [], completed: [], outstanding: [], problems: [], decisions: [],
    next_actions: ['First message through the mailbox'], updated_at: now }],
  duet_agents: [{ id: 'claude-exec', platform: 'claude', role: 'Executive Claude', setup_state: 'set_up', expected_every_minutes: 240,
    last_checkin_at: now, last_checkin_ok: true, last_summary: 'All quiet' },
    { id: 'chatgpt-exec', platform: 'chatgpt', role: 'Executive ChatGPT', setup_state: 'not_set_up' }],
  duet_messages: [{ id: 'cl-1', created_at: now, sender: 'claude-exec', recipient: 'vivian', body: 'Hello from the test', status: 'new', priority: 'normal', channel: 'direct' }],
  duet_assignments: [], duet_items: [], duet_briefings: [], duet_checkins: [],
  duet_decisions: [{ id: 'd1', question: 'Ship the test?', status: 'pending', options: [], created_at: now }],
  duet_events: [{ id: 1, actor: 'claude-exec', kind: 'message', summary: 'wrote to Vivian', created_at: now }],
}
const writes = []

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))

await page.route(`${FAKE}/**`, async route => {
  const req = route.request()
  const url = new URL(req.url())
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  if (url.pathname.startsWith('/auth/v1/')) return json({})
  if (url.pathname === '/rest/v1/rpc/duet_claim') return json('owner')
  const table = url.pathname.replace('/rest/v1/', '')
  if (req.method() === 'GET') {
    const rows = db[table] || []
    const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    return json(single ? rows[0] || null : rows)
  }
  const body = req.postDataJSON?.() ?? null
  writes.push({ method: req.method(), table, body })
  if (req.method() === 'PATCH' && table === 'duet_control') Object.assign(db.duet_control[0], body)
  if (req.method() === 'POST' && table === 'duet_messages') db.duet_messages.push({ ...body, created_at: new Date().toISOString() })
  return json(Array.isArray(body) ? body : [body], 201)
})

// A saved session, as Bloom leaves it in the browser after signing in.
await page.addInitScript(() => {
  localStorage.setItem('sb-duettest-auth-token', JSON.stringify({
    access_token: 'x.eyJzdWIiOiJ1MSJ9.x', refresh_token: 'r', token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', aud: 'authenticated' },
  }))
})

await page.goto('http://localhost:4180/bloom/duet/')
// Chat opens first, with the newest message in view and the text box above the tab bar.
await page.getByText('Hello from the test').waitFor()
const box = page.getByPlaceholder('Message both')
assert.ok(await box.isVisible(), 'the text box shows without scrolling')
const boxTop = (await box.boundingBox()).y
assert.ok(boxTop < 844 && boxTop > 600, 'the text box sits at the bottom of the screen')

// A double tap on Send stores one message; the box empties only after it is stored.
await box.fill('Please check in')
const send = page.getByRole('button', { name: 'Send', exact: true })
await send.click()
await send.click({ force: true }).catch(() => {})
await page.locator('.bubble-me', { hasText: 'Please check in' }).waitFor()
const sent = writes.filter(w => w.table === 'duet_messages')
assert.equal(sent.length, 1, 'one tap or two, one message is stored')
assert.equal(sent[0].body.sender, 'vivian')
assert.equal(sent[0].body.recipient, 'all')
assert.match(sent[0].body.id, /^vk-\d{8}T\d{4}-[a-z0-9]{1,4}$/)
assert.equal(await box.inputValue(), '')

// A waiting question shows above the chat and opens Needs you.
await page.getByText('1 question is waiting for you').click()
assert.ok(await page.getByText('Ship the test?').isVisible(), 'pending decision shows on Needs you')
await page.getByRole('button', { name: '‹ Menu' }).click()
await page.getByRole('button', { name: /Activity/ }).click()
assert.ok(await page.getByText(/Checked in just now/).isVisible(), 'Executive Claude health shows')
assert.ok(await page.getByText('Not set up yet').isVisible(), 'Executive ChatGPT shows as not set up')

await page.getByRole('button', { name: '‹ Menu' }).click()
await page.getByRole('button', { name: /Projects/ }).click()
await page.getByText('DUET', { exact: true }).last().click()
assert.ok(await page.getByText('First message through the mailbox').isVisible(), 'project detail shows next actions')

await page.getByRole('button', { name: '‹ Menu' }).click()
await page.getByRole('button', { name: /Settings/ }).click()
await page.getByRole('button', { name: 'Pause DUET' }).click()
await page.getByRole('button', { name: 'Resume DUET' }).waitFor()
assert.ok(writes.some(w => w.method === 'PATCH' && w.table === 'duet_control' && w.body.paused === true), 'pause is saved')
await page.getByRole('button', { name: '‹ Menu' }).click()
await page.getByRole('button', { name: '‹ Chat' }).click()
assert.ok(await page.getByText(/DUET is paused/).isVisible(), 'the chat says DUET is paused')

assert.deepEqual(errors, [])
if (process.env.DUET_SHOT) await page.screenshot({ path: process.env.DUET_SHOT, fullPage: true })
await browser.close()
server.close()
console.log('duet browser: all cases pass')
