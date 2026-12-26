// The one small button on the right edge (components/JumpControl.jsx) on every page,
// subview and long sheet, at three phone widths, and each page keeping its own
// place. Made-up data. SHOTS=<folder> also saves pictures.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openInsights, openView } from './insightsView.mjs'

const REPO = fileURLToPath(new URL('..', import.meta.url)), BASE = '/bloom/', SHOTS = process.env.SHOTS
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
// A paper only exists with an account, so those two pages get a stand-in server.
const PAPERS = [...Array(24)].map((_, i) => ({ id:'pp-' + i, title:`Made-up paper number ${i}`, authors:'A. Fixture', journal:'Journal of Tests', year:2020, section_count:14, narration_attempts:0, dur:null, audio_path:null, cues:null, processing:null,
  created_at:`2026-10-${String(i + 1).padStart(2, '0')}T00:00:00Z`, updated_at:'2026-11-01T00:00:00Z', glossary:[],
  sections:[...Array(14)].map((_, s) => ({ heading:`Part ${s} of paper ${i}`, body:`Sentence ${s} about nothing in particular. `.repeat(12) })) }))
const API = 'http://papers.test'
const answer = (r) => {
  const q = r.request(), url = new URL(q.url()), one = (q.headers().accept || '').includes('vnd.pgrst.object'), id = (url.searchParams.get('id') || '').replace('eq.', '')
  const headers = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'*' }
  if (q.method() === 'OPTIONS') return r.fulfill({ status:204, headers })
  if (url.pathname.startsWith('/auth')) return r.fulfill({ json:USER, headers })
  const rows = url.pathname.endsWith('/papers') ? PAPERS.filter(p => !id || p.id === id) : []
  return one && !rows.length ? r.fulfill({ status:406, json:{ code:'PGRST116', message:'none' }, headers }) : r.fulfill({ json:one ? rows[0] : rows, headers })
}
const serve = (dist) => http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  const file = normalize(join(dist, p.slice(BASE.length) || 'index.html'))
  if (!file.startsWith(dist) || !existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type':'text/html' }); res.end(readFileSync(join(dist, 'index.html'))); return }
  res.writeHead(200, { 'Content-Type':TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
const EXP = 1893456000, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const USER = { id:'00000000-0000-4000-8000-0000000000ad', aud:'authenticated', role:'authenticated', email:'fixture@example.com', app_metadata:{}, user_metadata:{}, created_at:'2026-01-01T00:00:00Z' }
const SESSION = { access_token:`${b64({ alg:'HS256' })}.${b64({ sub:USER.id, role:'authenticated', exp:EXP })}.sig`, token_type:'bearer', expires_in:3600, expires_at:EXP, refresh_token:'r', user:USER }
const start = async (dist) => { const s = serve(dist); await new Promise(r => s.listen(0, r)); return { s, origin:`http://localhost:${s.address().port}` } }
const plain = await start(join(REPO, 'dist'))

let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)) } }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const errors = []

const DAY = '2026-12-14', WORDS = 'some ordinary made-up words for this one'
const seed = (short) => {
  const n = (k, f) => short ? [] : Array.from({ length:k }, (_, i) => f(i)), p2 = i => String(i).padStart(2, '0')
  return {
    commitments:[...n(17, i => ({ id:'c' + i, text:`Activity ${i}`, date:DAY, time:`${p2(6 + i)}:00`, durationMins:45, cats:[], done:false })),
      ...n(30, i => ({ id:'x' + i, text:`Inbox errand ${i}`, date:null, time:null, cats:[], done:false }))],
    commitment_meta:{}, recurring_meta:{}, recurring_exceptions:{}, completions:{},
    recurring_tasks_v2:n(34, i => ({ id:'r' + i, type:'weekly', label:`5:00 AM — Weekly thing ${i}`, cat:'personal', days:['Sat'] })),
    task_templates:n(34, i => ({ id:'t' + i, text:`Saved thing ${i}`, durationMins:20 })),
    thought_folders:n(26, i => ({ id:'f' + i, name:`Folder ${i}`, x:5, y:5, color:'#FBF3DD', createdAt:'2026-11-01T00:00:00Z' })),
    thoughts:[...n(44, i => ({ id:'th' + i, text:`Thought ${i}: ${WORDS}`, createdAt:new Date(Date.UTC(2026, 10, 1, i)).toISOString(), x:5, y:5, rot:0, color:'#FEF3B0', scheduled:false })),
      ...n(40, i => ({ id:'in' + i, folderId:'f25', text:`Filed ${i}: ${WORDS}`, createdAt:new Date(Date.UTC(2026, 10, 2, i)).toISOString(), x:5, y:5, rot:0, color:'#C9E7F7', scheduled:false }))],
    events:n(24, i => ({ id:'e' + i, name:`Made-up event ${i}`, title:`Made-up event ${i}`, start:`2027-01-${p2(i + 1)}`, end:`2027-01-${p2(i + 1)}`, startDate:`2027-01-${p2(i + 1)}`, endDate:`2027-01-${p2(i + 1)}`, color:'#7C3AED' })), vacations:[],
    tracker_folders:n(16, i => ({ id:'k' + i, name:`Record book ${i}`, icon:'bed', color:'#4A9EB5', categories:[{ id:'q', name:'Supplies', kind:'expense', color:'#E06A45' }], currency:'$', fixedCosts:[], taxRate:0, mileageRate:0, createdAt:'2026-01-01T00:00:00Z' })),
    tracker_entries:n(30, i => ({ id:'n' + i, folderId:'k0', categoryId:'q', amount:10 + i, date:`2026-12-${p2(1 + i % 13)}`, note:`Receipt ${i}`, yourMins:0, miles:0, createdAt:'2026-12-01T00:00:00Z' })),
    mcat_progress:{ mode:'on', updated:'2026-12-14T12:00:00Z', done:12, due:11, total:150, mode_text:'Made up', next:{ lesson:'Practice' },
      milestones:n(12, i => ({ name:`${i}. Milestone ${i}`, status:'upcoming', due:'2027-01-01', progress:'0/9', goal:`Goal ${i}` })), gates:n(8, i => ({ name:`Gate ${i}`, date:'2027-02-01', goal:`Pass ${i}` })) },
    wellness_checkins:n(30, i => ({ id:'w' + i, date:`2026-11-${p2(i + 1)}`, ts:`2026-11-${p2(i + 1)}T18:00:00Z`, mood:1 + i % 5, energy:2, emotions:[] })),
  }
}
async function open(width, { page:tab = 'today', short = false, height = 780, motion = 'reduce', site = plain.origin, more = {} } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago', reducedMotion:motion, deviceScaleFactor:SHOTS ? 2 : 1 })
  await ctx.route('**/*', r => r.request().url().startsWith(site) ? r.continue() : r.request().url().startsWith(API) ? answer(r) : r.abort())
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e))); p.setDefaultTimeout(15000)
  await p.clock.install({ time:new Date(DAY + 'T12:20:00-06:00') })
  await p.goto(site + BASE + '__seed')
  await p.evaluate(({ data, tab, SESSION, USER, more }) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    localStorage.setItem('vivian_last_tab', tab)
    localStorage.setItem('bloom_wellness_view', 'today')
    localStorage.setItem('vivian_wellness_mind', JSON.stringify({ since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } }))
    localStorage.setItem('sb-papers-auth-token', JSON.stringify(SESSION)); localStorage.setItem('bloom_last_account', JSON.stringify({ id:USER.id, email:USER.email, at:Date.now() }))
    for (const [k, v] of Object.entries(more)) localStorage.setItem(k, v)
  }, { data:seed(short), tab, SESSION, USER, more })
  await p.goto(site + BASE, { waitUntil:'networkidle' }); await p.locator('main.content').waitFor(); await p.waitForTimeout(500)
  return { ctx, p }
}
const go = async (p, label) => {   // from the side menu, or Settings → More for the pages kept there
  const row = p.locator('.mobile-nav-item-main', { hasText:label })
  if (await row.count()) await row.first().dispatchEvent('click')
  else {
    await p.locator('.icon-btn[aria-label="Settings"]').dispatchEvent('click'); await p.getByRole('button', { name:'More', exact:true }).last().dispatchEvent('click')
    await p.getByTestId('settings-more').locator('button', { hasText:label }).first().dispatchEvent('click')
  }
  await p.waitForTimeout(350)
}
const jump = p => p.getByTestId('jump-button')
const name = async p => (await jump(p).count()) ? jump(p).getAttribute('aria-label') : null
const settle = p => p.waitForTimeout(260)
// Which box scrolls: a selector's scrolling part, or the page.
const measure = (p, sel) => p.evaluate(sel => {
  const box = sel ? [...document.querySelectorAll(sel)].flatMap(e => [e, ...e.querySelectorAll('*')]).find(e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 180) : null
  if (sel && !box) return { none:true }
  const r = box ? box.getBoundingClientRect() : { left:0, top:document.querySelector('header.header').getBoundingClientRect().bottom, right:innerWidth, bottom:innerHeight }
  return { y:box ? box.scrollTop : scrollY, most:box ? box.scrollHeight - box.clientHeight : document.scrollingElement.scrollHeight - innerHeight, left:r.left, top:r.top, right:r.right, bottom:r.bottom }
}, sel)
// Marks what is at the top of the view, and says later where it has got to.
const probe = (p, sel, m) => p.evaluate(({ m, sel }) => {
  document.querySelectorAll('[data-probe]').forEach(e => e.removeAttribute('data-probe'))
  const root = sel ? document.querySelector(sel) : document.querySelector('main.content')
  for (const down of [20, 50, 80, 120, 170]) for (const x of [.5, .3, .7]) {
    const e = document.elementsFromPoint(m.left + (m.right - m.left) * x, m.top + down).find(e => root.contains(e) && e !== root)
    if (e && ((e.textContent || '').trim().length > 1 || e.matches('button, button *, svg, svg *')) && e.getBoundingClientRect().height < 700) { e.setAttribute('data-probe', ''); return e.getBoundingClientRect().top }
  }
  return null
}, { m, sel })
const probeTop = p => p.evaluate(() => document.querySelector('[data-probe]')?.getBoundingClientRect().top ?? null)
// Everything on the page a person can tap, as it is drawn: tagged controls, and
// anything that shows a hand. Its own list, not the one the button uses.
const TAPS = `(() => {
  const jump = document.querySelector('[data-testid="jump-button"]'), out = []
  const tagged = 'a[href],button,input,select,textarea,summary,label,[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="switch"],[role="menuitem"],[role="option"],[contenteditable="true"],[tabindex]:not([tabindex="-1"])'
  for (const e of document.querySelectorAll('body *')) {
    if (jump && (jump.contains(e) || e.contains(jump))) continue
    const css = getComputedStyle(e)
    if (!e.matches(tagged) && !(/pointer|grab/.test(css.cursor) && !e.parentElement.closest(tagged) && !/pointer|grab/.test(getComputedStyle(e.parentElement).cursor))) continue
    if (e.disabled || css.visibility === 'hidden' || css.pointerEvents === 'none') continue
    const q = e.getBoundingClientRect(); let l = q.left, t = q.top, r = q.right, b = q.bottom
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflow)) { const k = a.getBoundingClientRect(); l = Math.max(l, k.left); t = Math.max(t, k.top); r = Math.min(r, k.right); b = Math.min(b, k.bottom) }
    l = Math.max(l, 0); t = Math.max(t, 0); r = Math.min(r, innerWidth); b = Math.min(b, innerHeight)
    if (r - l < 2 || b - t < 2) continue
    out.push({ e, l, t, r, b, label:(e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).toString().trim().slice(0, 40) })
  }
  return out
})()`
// What is wrong with where the button is. Empty means nothing.
// Sticking out over the end of a wide row is fine, since the row still opens
// from its middle, and so is the corner of a big tile; a small button may not be
// touched at all.
const over = (p, sel) => p.evaluate(({ TAPS, sel }) => {
  const b = document.querySelector('[data-testid="jump-button"]'), r = b.getBoundingClientRect(), out = []
  if (r.width !== 44 || r.height !== 44) out.push(`${r.width}×${r.height}`)
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('off the screen')
  for (const x of [3, 22, 41]) for (const y of [22]) if (!b.contains(document.elementFromPoint(r.x + x, r.y + y))) out.push('covered')
  const all = eval(TAPS), hits = q => q.l < r.right - 1 && q.r > r.left + 1 && q.t < r.bottom - 1 && q.b > r.top + 1
  b.style.pointerEvents = 'none'
  for (const q of all) if (hits(q)) {
    // Something under a sheet can't be tapped, so it isn't covered.
    const x = Math.min(r.right, q.r) / 2 + Math.max(r.left, q.l) / 2, y = Math.min(r.bottom, q.b) / 2 + Math.max(r.top, q.t) / 2
    const part = (Math.min(q.r, r.right) - Math.max(q.l, r.left)) * (Math.min(q.b, r.bottom) - Math.max(q.t, r.top)) / ((q.r - q.l) * (q.b - q.t))
    if ((q.r - q.l <= 64 || part > .32) && q.e.contains(document.elementFromPoint(x, y))) out.push('over ' + q.label)
  }
  if (sel) {                                 // over a sheet it stays inside it
    for (const [x, y] of [[2, 22], [42, 22], [22, 2], [22, 42]]) if (!document.elementFromPoint(r.x + x, r.y + y)?.closest(sel)) out.push('outside the sheet')
  } else {                                   // on a page it has one place, and only ever goes higher
    const up = innerHeight - 256 - r.y
    // (or left, past a column of row buttons)
    if (innerWidth - 2 - r.right < -.6 || innerWidth - 2 - r.right > 53 || up < -.6 || up > 121) out.push(`not in its place: ${r.x},${r.y}`)
  }
  // A row already scrolled away under the title bar couldn't be tapped anyway.
  const mine = all.filter(q => q.e.contains(document.elementFromPoint((q.l + q.r) / 2, (q.t + q.b) / 2)))
  b.style.pointerEvents = ''
  for (const q of mine) if (b.contains(document.elementFromPoint((q.l + q.r) / 2, (q.t + q.b) / 2))) out.push('in the middle of ' + q.label)
  return [...new Set(out)]
}, { TAPS, sel })
const higher = p => p.evaluate(() => { const r = document.querySelector('[data-testid="jump-button"]').getBoundingClientRect(), up = Math.round(innerHeight - 256 - r.y), left = Math.round(innerWidth - 46 - r.x); return left ? `${up}+left ${left}` : up })
// Words it lies on: a row's name, time or amount. Paragraphs don't count.
const labels = p => p.evaluate(() => {
  const b = document.querySelector('[data-testid="jump-button"]'), r = b.getBoundingClientRect(), out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  b.style.pointerEvents = 'none'
  while (w.nextNode()) {
    const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || n.data.length > 80 || b.contains(n)) continue
    const g = document.createRange(); g.selectNodeContents(n)
    for (const q of g.getClientRects()) {
      const l = Math.max(q.left, r.left + 6), t = Math.max(q.top, r.top + 6), rt = Math.min(q.right, r.right - 6), bt = Math.min(q.bottom, r.bottom - 6)
      if (rt > l && bt > t && e.contains(document.elementFromPoint((l + rt) / 2, (t + bt) / 2))) out.push(n.data.trim().slice(0, 30))
    }
  }
  b.style.pointerEvents = ''
  return out
})
// The controls nearest the button that can be reached at all, nearest first.
const nearest = p => p.evaluate((TAPS) => {
  const r = document.querySelector('[data-testid="jump-button"]').getBoundingClientRect()
  return eval(TAPS).map(q => ({ x:(q.l + q.r) / 2, y:(q.t + q.b) / 2, label:q.label, e:q.e }))
    .filter(q => q.e.contains(document.elementFromPoint(q.x, q.y))).sort((a, b) => Math.hypot(a.x - r.x - 22, a.y - r.y - 22) - Math.hypot(b.x - r.x - 22, b.y - r.y - 22))
    .slice(0, 3).map(({ e, ...q }) => q)
}, TAPS)
// A real tap there: which control gets it. The tap is stopped before it does anything.
const tapped = async (p, q) => {
  await p.evaluate(({ x, y }) => {
    window.__hit = 'nothing'
    const want = document.elementFromPoint(x, y)
    const stop = new AbortController()
    for (const kind of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click']) window.addEventListener(kind, e => {
      if (kind === 'pointerdown') window.__hit = e.target === want || want.contains(e.target) || e.target.contains(want) ? 'it' : e.target.outerHTML.slice(0, 80)
      e.stopImmediatePropagation(); if (kind === 'click') { e.preventDefault(); stop.abort() }
    }, { capture:true, passive:false, signal:stop.signal })
    window.__stop = () => stop.abort()
  }, q)
  await p.touchscreen.tap(q.x, q.y); await p.waitForTimeout(60)
  return p.evaluate(() => { window.__stop(); return window.__hit })
}
// Where everything that doesn't scroll is: the title bar, the tabs, ⋯ and +, the
// layer buttons, a sheet's own buttons. Not the jump button, nor messages.
const fixed = (p, sel) => p.evaluate(sel => {
  const root = sel ? document.querySelector(sel) : document.body, out = {}
  const list = e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)
  for (const e of root.querySelectorAll('button, a, input, [role="button"], header.header, nav')) {
    if (e.closest('.jump-button, .bloom-feedback-stack')) continue
    let f = null, moves = false
    for (let a = e; a && a !== document.body; a = a.parentElement) { if (list(a)) moves = true; if (getComputedStyle(a).position === 'fixed' || a.matches('header.header')) { f = a; break } }
    const r = e.getBoundingClientRect(); if (!f || moves || !r.width) continue
    let k = e.getAttribute('aria-label') || e.textContent.trim().slice(0, 30) || e.className || e.tagName; while (out[k]) k += '′'
    out[k] = [r.left, r.top, r.width, r.height].map(Math.round).join(',')
  }
  return out
}, sel)
const tally = {}      // per page: times it should have shown, times it did
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path:join(SHOTS, n + '.png') }) }

const openBook = async p => { await p.locator('main button', { hasText:/^\s*Record book 0(?!\d)/ }).last().click(); await p.locator('main').getByRole('button', { name:'Back', exact:true }).waitFor() }
// A day with a routine long enough to scroll in Focus.
const LONG = { vivian_recurring_tasks_v2:JSON.stringify([{ id:'long', label:'12:15 — A routine with a rather long name to it', days:[], startDate:'2026-11-01' }]), vivian_commitments:'[]',
  vivian_recurring_meta:JSON.stringify({ long:{ freq:'daily', durationMins:60, subtasks:Array.from({ length:26 }, (_, i) => ({ id:'s' + i, text:`Made-up step ${i}${i % 3 ? '' : ' with a longer name than most of them'}` })) } }) }
// A day in Wellness with a dozen check-ins, so there is something to scroll.
const MOMENTS = { vivian_wellness_checkins:JSON.stringify(Array.from({ length:12 }, (_, i) => ({ id:'m' + i, date:DAY, ts:new Date(Date.UTC(2026, 11, 14, 12, 5 + 28 * i)).toISOString(), mood:1 + i % 5, energy:2, emotions:[], note:`Made-up moment ${i}` }))) }
// A month of check-ins, so a page of Insights is long enough to scroll.
const MONTH = { vivian_wellness_checkins:JSON.stringify(Array.from({ length:40 }, (_, i) => { const d = new Date(Date.UTC(2026, 11, 14 - i)).toISOString().slice(0, 10); return { id:'mo' + i, date:d, ts:d + 'T18:00:00.000Z', mood:3 + i % 3, energy:2 + i % 3, physical:3 + i % 2 } })),
  vivian_wellness_episodes:JSON.stringify([2, 5, 9, 12].map(i => { const d = new Date(Date.UTC(2026, 11, 14 - i, 15)); return { id:'ep' + i, effectId:'fx-migraine', start:d.toISOString(), end:new Date(+d + 3 * 3600000).toISOString() } })),
  vivian_time_logs:JSON.stringify([1, 3, 6, 8, 11].map(i => { const d = new Date(Date.UTC(2026, 11, 14 - i, 15)).toISOString(); return { id:'cl' + i, title:'Climbing', mins:60, date:d.slice(0, 10), createdAt:d } })),
  bloom_use_local:JSON.stringify(Array.from({ length:20 }, (_, i) => { const s = Date.UTC(2026, 11, 14 - i, 15); return { id:'u' + i, s, e:s + (20 + i) * 60000 } })) }
// Two weeks of logged time: a long list where every row ends in a small ✕.
const LOGGED = { vivian_time_logs:JSON.stringify(Array.from({ length:60 }, (_, i) => { const d = `2026-12-${String(1 + i % 14).padStart(2, '0')}`; return { id:'l' + i, title:`Made-up thing ${i % 14}`, cat:['work', 'personal', 'health'][i % 3], mins:30 + i, date:d, ts:d + 'T15:00:00Z' } })) }
// One task with a long list of steps, for its editor.
const TASK = { vivian_commitments:JSON.stringify([{ id:'big', text:'A long made-up task', date:DAY, time:'12:30', durationMins:60, cats:[], done:false }]),
  vivian_commitment_meta:JSON.stringify({ big:{ subtasks:Array.from({ length:22 }, (_, i) => ({ id:'s' + i, text:`Made-up step ${i}` })) } }) }
const EDITOR = '[role="dialog"][aria-label="Edit task"]', PICKER = '[data-jump-picker]'
const openEditor = async p => { await p.locator('[data-task-row="big"]').first().getByText('A long made-up task').first().click(); await p.locator(EDITOR).waitFor(); await p.waitForTimeout(300) }
const markPicker = p => p.evaluate(() => { let e = document.querySelector('[placeholder="Search icons"]'); while (getComputedStyle(e.parentElement).position !== 'fixed') e = e.parentElement; e.setAttribute('data-jump-picker', '') })
const openPicker = async p => { await p.getByRole('button', { name:'Choose color and icon' }).click(); await p.getByPlaceholder('Search icons').waitFor(); await p.waitForTimeout(300)
  await markPicker(p) }
const SAVED = '[data-testid="saved-tasks"]', SETTINGS = 'button[aria-label="Close settings"]'
const settingsBox = '[data-jump-settings]'
const openSettings = async (p, tab) => {
  await p.getByRole('button', { name:'Settings', exact:true }).first().click(); await p.waitForTimeout(250)
  if (tab === 'edits') { await p.locator('nav button', { hasText:'More' }).last().click(); await p.getByText('What changed in Bloom').click(); await p.waitForTimeout(250) }
  await p.evaluate(s => document.querySelector(s).closest('nav').parentElement.setAttribute('data-jump-settings', ''), SETTINGS)
}
const openSaved = async (p) => { await p.locator('.today-fab').click(); await p.getByTestId('saved-open').click(); await p.locator(SAVED).waitFor(); await p.waitForTimeout(250) }
const PLACES = [
  { n:'Today', now:true, go:async () => {} },
  { n:'Calendar', tab:'calendar', go:async p => { await p.getByText('14', { exact:true }).first().click(); await p.waitForTimeout(250) } },
  { n:'Wellness', tab:'wellness', more:MOMENTS, go:async () => {} },
  { n:'Wellness, conditions', tab:'wellness', go:async p => { await p.getByRole('group', { name:'Wellness view' }).or(p.getByRole('tablist', { name:'Wellness view' })).getByText('Conditions').first().click(); await p.waitForTimeout(250) } },
  { n:'Thoughts, list', tab:'thoughts', go:async p => { await p.getByText('☰ List').click(); await p.waitForTimeout(250) } },
  { n:'Thoughts, inside a folder', tab:'thoughts', go:async p => { await p.getByText('☰ List').click(); await p.getByRole('button', { name:'Open folder Folder 25', exact:true }).click(); await p.waitForTimeout(300) } },
  { n:'MCAT', tab:'mcat', go:async () => {} },
  { n:'Events', tab:'events', go:async () => {} },
  { n:'Recurring', tab:'recurring', go:async p => { await p.getByRole('button', { name:'Sat', exact:true }).or(p.getByRole('button', { name:'All', exact:true })).first().click(); await p.waitForTimeout(250) } },
  { n:'Insights', tab:'informatics', fits:true, go:async p => { await p.getByTestId('lv-map').waitFor(); await p.waitForTimeout(400) } },
  { n:'Insights, Body opened', tab:'informatics', more:MONTH, height:560,   // a short phone, since its pages are short
     go:async p => { await p.getByTestId('lv-go-body').click(); await p.getByTestId('ins-more').click(); await p.waitForTimeout(400) } },
  { n:'Insights, a view opened in it', tab:'informatics', more:LOGGED, go:async p => { await openView(p, 'time'); await p.waitForTimeout(400) } },
  { n:'Records', tab:'records', go:async () => {} },
  { n:'Records, inside a folder', tab:'records', go:async p => { await openBook(p); await p.locator('main').getByRole('button', { name:/^Entries/ }).click(); await p.waitForTimeout(300) } },
  { n:'Settings, Look', sel:settingsBox, go:p => openSettings(p) },
  { n:'Settings, What changed', sel:settingsBox, go:p => openSettings(p, 'edits') },
  { n:'Saved tasks', sel:SAVED, clear:true, go:openSaved },
  { n:'Inbox tasks', sel:SAVED, clear:true, go:async p => { await openSaved(p); await p.getByTestId('saved-inbox-chip').click(); await p.waitForTimeout(250) } },
  { n:'The task editor', sel:'[role="dialog"][aria-modal="true"]', small:true, go:async p => { await p.locator('.today-fab').click(); await p.waitForTimeout(300); await p.evaluate(() => { document.activeElement.blur(); document.querySelector('[role="dialog"][aria-modal="true"]').style.maxHeight = '46vh' }) } },
  { n:'A task’s own editor', sel:EDITOR, more:TASK, go:openEditor },
  { n:'The icon picker over a task’s editor', sel:PICKER, more:TASK, go:async p => { await openEditor(p); await openPicker(p) } },
  { n:'Focus, a long list of steps', sel:'.fs-screen', clear:true, more:LONG, go:async p => { await p.locator('[data-task-row="long"]').getByRole('button', { name:'Focus Now', exact:true }).click(); await p.getByTestId('focus-steps').waitFor(); await p.waitForTimeout(300) } },
  { n:'Search results', sel:'.search-panel', go:async p => { await p.getByRole('button', { name:'Search', exact:true }).first().click(); await p.locator('.search-bar input').fill('thing'); await p.waitForTimeout(500); await p.evaluate(() => document.activeElement.blur()) } },
]
const PAPER_PAGES = [
  { n:'Papers, the shelf', tab:'papers', clear:true, go:async p => { await p.getByText('Made-up paper number 3', { exact:true }).waitFor() } },
  { n:'Papers, reading one', tab:'papers', clear:true, go:async p => { await p.getByText('Made-up paper number 3', { exact:true }).click(); await p.getByText('Part 0 of paper 3').first().waitFor(); await p.waitForTimeout(400) } },
]

async function everything(width, place, site) {
  const at = `${width} · ${place.n}:`
  const { ctx, p } = await open(width, { page:place.tab || 'today', site, more:place.more || {}, ...(place.height ? { height:place.height } : {}) })
  try {
    await place.go(p)
    ok(`${at} nothing before scrolling`, await jump(p).count() === 0, await name(p))
    const still = await fixed(p, place.sel), moved = async when => { const now = await fixed(p, place.sel); for (const k in still) if (now[k] !== still[k]) strayed.push([when, k, still[k], now[k]]) }, strayed = []
    let m = await measure(p, place.sel)
    // Its front fits on one screen: nothing to scroll, so no button.
    if (place.fits && !m.none && m.most < 200) { let seen = 0; for (const d of [600, -30, 60, -40]) { await scrollBy(p, d); seen += await jump(p).count() }
      ok(`${at} fits on the screen (${Math.round(m.most)}px to scroll), so no button`, !seen, [m, seen]); return }
    if (m.none || m.most < 230) { ok(`${at} is long enough to test`, false, m); return }
    const wheel = async (d) => { await p.mouse.move((m.left + m.right) / 2, (m.top + m.bottom) / 2 + 20); await p.mouse.wheel(0, d); await settle(p) }
    const deep = Math.min(m.most, Math.max(900, 0)); for (let y = 0; y < deep; y += 300) await wheel(300)
    ok(`${at} scrolling down offers ${place.now ? 'Jump to now' : 'nothing'}`, await name(p) === (place.now ? 'Jump to now' : null), await name(p))
    if (!place.sel) {
      const bar = await p.evaluate(() => { const r = document.querySelector('header.header').getBoundingClientRect(); return { top:r.top, bottom:r.bottom, seen:!!document.elementFromPoint(r.left + r.width / 2, r.top + 20)?.closest('header.header') } })
      ok(`${at} the title bar stays put while the page scrolls`, bar.top === 0 && bar.seen, bar)
    }
    // Up a little; and a little more if there was no clear spot just there.
    const up = async (d = 20) => { let n = 0; do { await wheel(-d); n++ } while (!await jump(p).count() && n < 4); return n }
    await p.mouse.wheel(0, -20); await p.waitForTimeout(60); const moving = await name(p); await up()
    ok(`${at} it’s there while things are still moving`, moving === 'Scroll to top', moving)
    ok(`${at} scrolling up offers Scroll to top`, await name(p) === 'Scroll to top', [await name(p), await measure(p, place.sel)])
    if (!await jump(p).count()) return
    ok(`${at} 44px, on the screen, over no other control`, !(await over(p, place.sel)).length, await over(p, place.sel))
    // The same all the way down: over nothing, and never more than a nudge away.
    const wrong = [], t = tally[place.n] ||= { asked:0, shown:0, up:[], words:[] }
    let row = await measure(p, place.sel)
    for (let i = 0; i < 10; i++) {
      await wheel(i < 7 ? 137 : 611); await wheel(-31); row = await measure(p, place.sel)
      if (row.y <= 200 || row.y <= (row.bottom - row.top) / 2 && row.y <= 200) continue
      t.asked++
      if (await jump(p).count()) t.shown++; else if (await up(24), !await jump(p).count()) { wrong.push(`${Math.round(row.y)}: not there`); continue }
      if (!place.sel) t.up.push(await higher(p))
      const words = await labels(p); if (words.length) { t.words.push(...words); if (place.clear) wrong.push(`${Math.round(row.y)}: on the words ${words}`) }
      const o = await over(p, place.sel); if (o.length) wrong.push(`${Math.round(row.y)}: ${o}`)
    }
    ok(`${at} at ten more places it’s there, taking no tap from anything`, !wrong.length, wrong)
    const missed = []
    for (let i = 0; i < 3; i++) {
      await up(13); if (!await jump(p).count()) break
      const q = (await nearest(p))[i]; if (!q) break
      const hit = await tapped(p, q); if (hit !== 'it') missed.push([q.label, hit])
      await p.evaluate(() => document.activeElement.blur())      // in a text field it stays away
    }
    ok(`${at} a tap on each of the three nearest controls reaches it`, !missed.length, missed)
    await up()
    await shot(p, `${place.n.replace(/[^a-z]+/gi, '-').toLowerCase()}-${width}`)
    m = await measure(p, place.sel)
    const was = await probe(p, place.sel, m)
    await moved('with the button there'); await jump(p).tap(); await settle(p); await moved('at the top')
    ok(`${at} it goes to the top, then the same button offers the way back`, (await measure(p, place.sel)).y === 0 && await name(p) === 'Back to where you were' && await jump(p).count() === 1, [(await measure(p, place.sel)).y, await name(p)])
    await jump(p).tap(); await p.waitForTimeout(500)
    const now = await probeTop(p)
    ok(`${at} back lands on the same item`, was !== null && now !== null && Math.abs(now - was) <= 3, { was, now, before:m.y, after:(await measure(p, place.sel)).y })
    ok(`${at} at exactly the place you left`, Math.abs((await measure(p, place.sel)).y - m.y) <= 1, [m.y, (await measure(p, place.sel)).y])
    await moved('back again'); ok(`${at} the ${Object.keys(still).length} fixed controls never move`, (place.sel || Object.keys(still).length >= 5) && !strayed.length, [still, strayed])
    ok(`${at} and the button is gone again`, await jump(p).count() === 0, await name(p))
    if (width === 390) { await up(30); const seen = await name(p); await p.waitForTimeout(1700); ok(`${at} idle, it goes away`, seen === 'Scroll to top' && await jump(p).count() === 0, seen) }
  } catch (e) { ok(`${at} ran to the end`, false, String(e.message || e).slice(0, 500)) } finally { await ctx.close() }
}
const only = process.env.ONLY, wide = process.env.WIDTH
const part = async (n, fn) => { if (only && !n.includes(only)) return; console.log(`\n— ${n} —`); try { await fn() } catch (e) { ok(`${n}: ran to the end`, false, String(e.message || e).slice(0, 600)) } }
const scrollBy = async (p, d, step = 300) => { await p.mouse.move(180, 420); for (let k = 0; k < Math.abs(d); k += step) await p.mouse.wheel(0, Math.sign(d) * Math.min(step, Math.abs(d) - k)), await p.waitForTimeout(60); await settle(p) }
const y = p => p.evaluate(() => scrollY)

for (const width of [320, 390, 430]) if (!wide || +wide === width) await part(`every page at ${width}`, async () => { for (const place of PLACES) if (!process.env.PLACE || place.n === process.env.PLACE) await everything(width, place) })

await part('papers, from a stand-in account', async () => {
  if (!process.env.PAPERS_BUILT) execFileSync('npx', ['vite', 'build', '--outDir', 'dist-jump', '--logLevel', 'error'], { cwd:REPO, stdio:'inherit', env:{ ...process.env, GITHUB_REPOSITORY:'', VITE_SUPABASE_URL:API, VITE_SUPABASE_ANON_KEY:'anon' } })
  const { s:site, origin } = await start(join(REPO, 'dist-jump'))
  for (const width of [320, 390, 430]) for (const place of PAPER_PAGES) await everything(width, place, origin)
  const { ctx, p } = await open(390, { page:'papers', site:origin })
  await p.getByText('Made-up paper number 3', { exact:true }).waitFor(); await scrollBy(p, 600); const shelf = await y(p)
  await p.locator('.papers-card').nth(8).click(); await p.locator('.papers-reader-foot').waitFor(); await p.waitForTimeout(300)
  ok('a paper opens at its top', await y(p) === 0, await y(p))
  await scrollBy(p, 900); const read = await y(p)
  await go(p, 'Events'); await go(p, 'Papers'); ok('leaving and coming back keeps your place in it', read > 600 && Math.abs(await y(p) - read) <= 3, [read, await y(p)])
  await p.getByRole('button', { name:/Papers|Library|Shelf|Back/i }).locator('visible=true').last().evaluate(e => e.click()); await p.waitForTimeout(400)
  ok('and the shelf is where it was', Math.abs(await y(p) - shelf) <= 3 && await p.locator('.papers-library').count() === 1, [shelf, await y(p)])
  await ctx.close(); site.close()
})

await part('each page keeps its own place', async () => {
  const { ctx, p } = await open(390, { page:'thoughts' })
  await p.getByText('☰ List').click(); await go(p, 'Events'); await go(p, 'MCAT')
  await scrollBy(p, 900); const rec = await probe(p, null, await measure(p)), recText = await p.evaluate(() => document.querySelector('[data-probe]').textContent)
  await go(p, 'Events')
  ok('a page not scrolled before opens at its top, not at the last page’s place', await y(p) === 0, await y(p))
  await scrollBy(p, 500); const ev = await y(p)
  await go(p, 'MCAT'); await p.waitForTimeout(300)
  const again = await p.evaluate(t => [...document.querySelectorAll('main *')].filter(e => e.textContent === t).map(e => e.getBoundingClientRect().top), recText)
  ok('coming back shows the same item in the same spot', again.some(t => Math.abs(t - rec) <= 3), { rec, again })
  await go(p, 'Events'); ok('and the other page is where it was', Math.abs(await y(p) - ev) <= 3, [ev, await y(p)])
  await scrollBy(p, -30); await jump(p).tap(); await settle(p); const offered = await name(p)
  await go(p, 'MCAT'); await scrollBy(p, 40)
  ok('the way back is never offered on another page', offered === 'Back to where you were' && await name(p) !== 'Back to where you were', [offered, await name(p)])
  await go(p, 'Records'); await scrollBy(p, 500)
  const book = p.locator('main button, main [role=button]', { hasText:/^.*Record book \d+/ }).nth(8); await book.scrollIntoViewIfNeeded(); await settle(p); const listY = await y(p)
  await book.click(); await p.waitForTimeout(300)
  ok('opening a folder starts at its top', await y(p) === 0, await y(p))
  await p.locator('main').getByRole('button', { name:'Back', exact:true }).click(); await p.waitForTimeout(400)
  ok('and closing it returns to the list where it was', listY > 200 && Math.abs(await y(p) - listY) <= 3, [listY, await y(p)])
  await ctx.close()
})

await part('after a reload', async () => {
  const { ctx, p } = await open(390, { page:'mcat' })
  await scrollBy(p, 800); const was = await y(p)
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(700)
  ok('the same page is where it was', was > 500 && Math.abs(await y(p) - was) <= 3, [was, await y(p)])
  await p.evaluate(() => localStorage.setItem('vivian_last_tab', 'events')); await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(700)
  ok('another page doesn’t get that place', await p.locator('.page-title', { hasText:'Events' }).count() === 1 && await y(p) === 0, await y(p))
  await go(p, 'MCAT'); await p.waitForTimeout(300); await scrollBy(p, 60)
  await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => window.dispatchEvent(new Event('pointerdown'))))
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(700)
  ok('once you’ve touched the screen it doesn’t move under you', await y(p) === 0, await y(p))
  await ctx.close()
})

await part('back, when things have changed', async () => {
  const { ctx, p } = await open(390, { page:'mcat' })
  await scrollBy(p, 900); await scrollBy(p, -30)
  const was = await probe(p, null, await measure(p))
  await jump(p).tap(); await settle(p)
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'grown'; d.style.height = '333px'; document.querySelector('main.content').prepend(d) })
  await jump(p).tap(); await p.waitForTimeout(500)
  ok('it’s the same item even though 333px came in above it', Math.abs(await probeTop(p) - was) <= 3, [was, await probeTop(p)])
  await p.evaluate(() => document.getElementById('grown').remove()); await settle(p)
  await scrollBy(p, -40); await jump(p).tap(); await settle(p); await p.waitForTimeout(5200)
  ok('left alone, the way back goes too', await jump(p).count() === 0)
  await scrollBy(p, 1000); await scrollBy(p, -40); await jump(p).tap(); await settle(p); const offered = await name(p)
  await scrollBy(p, 60)
  ok('any scroll of your own ends it: no down arrow while scrolling', offered === 'Back to where you were' && await name(p) !== offered, [offered, await name(p)])
  await scrollBy(p, 1000); await scrollBy(p, -40)
  ok('and further down it is the way up again', await name(p) === 'Scroll to top', await name(p))
  await ctx.close()
})

await part('only with something to scroll, never with the keyboard up, each page its own place', async () => {
  for (const w of [320, 390, 430]) {
    { const { ctx, p } = await open(w, { short:true, height:900 })
      const m = await measure(p); let seen = 0
      for (const d of [500, -40, 200, -80, 60, -200]) { await scrollBy(p, d); seen += await jump(p).count() }
      ok(`${w} · a short day: no button, with ${Math.round(m.most)}px to scroll`, m.most < 200 && !seen, [m, seen])
      await shot(p, `short-day-${w}`); await ctx.close() }
    { const { ctx, p } = await open(w, { page:'thoughts' })
      await p.getByText('☰ List').click(); await scrollBy(p, 900); await scrollBy(p, -40)
      const before = await name(p), box = p.getByPlaceholder("What's on your mind?")
      await box.evaluate(e => e.focus({ preventScroll:true })); await p.setViewportSize({ width:w, height:430 }); await p.waitForTimeout(200)      // the keyboard comes up
      await p.mouse.move(150, 250); await p.mouse.wheel(0, -120); await settle(p); const up = await jump(p).count(); await shot(p, `keyboard-up-${w}`)
      await box.evaluate(e => e.blur()); await p.setViewportSize({ width:w, height:780 }); await p.waitForTimeout(200); await scrollBy(p, -40)
      ok(`${w} · it goes when the keyboard comes up, and is there again after`, before === 'Scroll to top' && !up && await name(p) === 'Scroll to top', [before, up, await name(p)])
      await ctx.close() }
    { const { ctx, p } = await open(w, { page:'mcat' }), at = {}
      const names = ['MCAT', 'Events', 'Records', 'Today', 'Thoughts']   // five with something to scroll
      for (const [i, n] of names.entries()) { await go(p, n); await p.waitForTimeout(400); await scrollBy(p, 310 + 90 * i); await scrollBy(p, -30); at[n] = await y(p) }
      const off = []
      for (const n of [...names].reverse()) {
        await go(p, n); await p.waitForTimeout(500); if (Math.abs(await y(p) - at[n]) > 3) off.push([n, 'opened at', await y(p), at[n]])
        await scrollBy(p, 30); await scrollBy(p, -20); const from = await y(p); await jump(p).tap(); await settle(p); await jump(p).tap(); await p.waitForTimeout(450)
        if (Math.abs(await y(p) - from) > 3) off.push([n, 'back went to', await y(p), from]); at[n] = await y(p)
      }
      ok(`${w} · five pages, each opened and returned to at its own place`, !off.length && new Set(Object.values(at)).size === 5, [off, at])
      await ctx.close() }
  }
})

await part('from a short page to a long one and back, and inside editors', async () => {
  for (const w of [320, 390, 430]) {
    { const { ctx, p } = await open(w, { page:'mcat', height:900, more:{ vivian_events:'[]', vivian_commitments:'[]' } }), off = []
      await scrollBy(p, 900); await scrollBy(p, -30); let at = await y(p); const top = at
      for (const short of ['Events', 'Today', 'Events']) {
        await go(p, short); await p.waitForTimeout(300); const m = await measure(p)
        if (m.most >= 200 || m.y !== 0) off.push([short, 'is short and opens at its top', m])
        for (const d of [500, -60, 40, -30]) { await scrollBy(p, d); if (await jump(p).count()) off.push([short, 'has a button']) }
        await go(p, 'MCAT'); await p.waitForTimeout(500); if (Math.abs(await y(p) - at) > 1) off.push(['the long page opened at', await y(p), at])
        await scrollBy(p, 30); await scrollBy(p, -20); const from = await y(p); if (await name(p) !== 'Scroll to top') { off.push(['no way up', await name(p)]); break }
        await jump(p).tap(); await settle(p); if (await y(p) !== 0) off.push(['not the real top', await y(p)])
        await jump(p).tap(); await p.waitForTimeout(450); at = await y(p); if (Math.abs(at - from) > 1) off.push(['back went to', at, from])
      }
      ok(`${w} · short, long, short, long: the real top, and exactly back`, top > 500 && !off.length, off)
      await ctx.close() }
    { const { ctx, p } = await open(w, { more:TASK })
      const into = async (sel, d) => { const m = await measure(p, sel); await p.mouse.move((m.left + m.right) / 2, m.top + 200); for (const k of [d, -20]) { await p.mouse.wheel(0, k); await settle(p) } return (await measure(p, sel)).y }
      const there = async sel => (await measure(p, sel)).y
      await openEditor(p); const day = await y(p), edit = await into(EDITOR, 420)
      // The picture in its header opens the picker; it is scrolled away by now.
      await p.getByRole('button', { name:'Choose color and icon' }).evaluate(e => e.click()); await p.getByPlaceholder('Search icons').waitFor(); await p.waitForTimeout(300)
      await markPicker(p)
      const kept = await there(EDITOR), deep = await into(PICKER, 1500), first = await name(p)
      await jump(p).tap(); await settle(p); const top = await there(PICKER); await jump(p).tap(); await p.waitForTimeout(450)
      ok(`${w} · in the picker over a task’s editor: its top, exactly back, and the editor stays put`, first === 'Scroll to top' && deep > 900 && top === 0 && Math.abs(await there(PICKER) - deep) <= 1 && kept === edit && await there(EDITOR) === edit, [first, deep, top, await there(PICKER), edit, kept])
      await p.locator(PICKER).getByRole('button', { name:'Done', exact:true }).click(); await p.waitForTimeout(300)
      const again = await into(EDITOR, 60), word = await name(p); await jump(p).tap(); await settle(p); const up = await there(EDITOR); await jump(p).tap(); await p.waitForTimeout(450)
      ok(`${w} · and in the editor once the picker is closed`, word === 'Scroll to top' && again > 200 && up === 0 && Math.abs(await there(EDITOR) - again) <= 1 && await y(p) === day, [word, again, up, await there(EDITOR), day, await y(p)])
      await ctx.close() }
  }
})

await part('while the page is moving', async () => {
  for (const w of [320, 390, 430]) for (const layers of [false, true]) {
    const { ctx, p } = await open(w, { page:'today', more:{ bloom_day_layers:JSON.stringify({ open:layers, on:{ apps:true, places:true, songs:true } }) } }), cdp = await ctx.newCDPSession(p), at = `${w}${layers ? ', layers open' : ''} ·`
    await scrollBy(p, 300); await p.waitForTimeout(1800)
    // Scrolls without a stop, looking every frame from the first one that counts.
    const watch = (step, n) => p.evaluate(([step, n]) => new Promise(done => {
      const seen = []; let k = 0
      const go = () => { window.scrollBy(0, step); const b = document.querySelector('[data-testid="jump-button"]'), q = b?.getBoundingClientRect(); seen.push(b ? `${b.getAttribute('aria-label')} ${Math.round(q.left)},${Math.round(q.top)}` : 'nothing'); ++k < n ? requestAnimationFrame(go) : done(seen) }
      requestAnimationFrame(go)
    }), [step, n])
    const down = await watch(9, 40), late = down.slice(6)
    ok(`${at} it comes up within a few frames of scrolling, and stays there, in one spot`, /^Jump to now/.test(late[0]) && new Set(late).size === 1, [...new Set(down)])
    const back = (await watch(-9, 30)).slice(6)
    ok(`${at} turn round and it changes at once, without a gap`, back.every(x => /^Scroll to top/.test(x)), [...new Set(back)])
    // A tap in the middle of a scroll, before it has stopped.
    await p.evaluate(() => { window.__go = setInterval(() => window.scrollBy(0, -4), 16); window.addEventListener('touchstart', () => clearInterval(window.__go), { once:true, capture:true }) })
    await p.waitForTimeout(120); const q = await jump(p).boundingBox(), from = await y(p)
    if (q) { await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:q.x + 22, y:q.y + 22 }] }); await p.waitForTimeout(200); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }) }
    await p.waitForTimeout(900)
    ok(`${at} a tap on it mid-scroll goes to the top`, !!q && from > 200 && await y(p) === 0, [q, from, await y(p)])
    await ctx.close()
  }
})

await part('on Today', async () => {
  const { ctx, p } = await open(390)
  await scrollBy(p, 900); await scrollBy(p, -30); await jump(p).tap(); await settle(p); await scrollBy(p, 90)
  ok('scrolling down after going to the top is Jump to now, with no way back in between', await name(p) === 'Jump to now', await name(p))
  await scrollBy(p, 1000); ok('and further down too', await name(p) === 'Jump to now', await name(p))
  await scrollBy(p, -60); await jump(p).tap(); await settle(p)
  await p.locator('[data-daykey="2026-12-15"]').tap(); await p.waitForTimeout(300); await scrollBy(p, 60)
  ok('another day has no way back to this one', await name(p) !== 'Back to where you were', await name(p))
  await p.locator('[data-daykey="2026-12-14"]').tap(); await p.waitForTimeout(400)
  // The Undo message, while the button is up.
  await scrollBy(p, 700); await p.locator('[data-task-row="c9"]').getByTestId('task-check').first().evaluate(e => e.click())
  await p.waitForTimeout(400); await scrollBy(p, -30)
  const toast = await p.locator('.bloom-undo-toast').count()
  ok('it keeps clear of the Undo message, + and ⋯', toast === 1 && await name(p) === 'Scroll to top' && !(await over(p)).length, [toast, await name(p), await jump(p).count() ? await over(p) : null])
  if (SHOTS) await shot(p, 'today-undo-message-390')
  await p.getByTestId('fab-more').tap(); await scrollBy(p, 60)
  ok('it isn’t there while the ⋯ menu is open', await jump(p).count() === 0)
  await ctx.close()
})

// The button is still there with the layers sidebar open, in front of it. At
// 320×568 there may be no clear spot at all; then it stays away.
await part('beside the open layer buttons', async () => {
  for (const [w, h] of [[320, 568], [390, 664], [390, 780], [430, 932]]) for (const on of ['{}', '{"apps":true,"places":true,"songs":true}']) {
    const { ctx, p } = await open(w, { height:h, more:{ bloom_day_layers:`{"open":true,"on":${on}}` } })
    if (await p.getByTestId('layer-handle').getAttribute('aria-expanded') !== 'true') await p.getByTestId('layer-handle').click()
    await scrollBy(p, 700); let there = 0; const wrong = []
    for (let i = 0; i < 8; i++) {
      await scrollBy(p, 70); await scrollBy(p, -25)
      if (!await jump(p).count()) continue
      there++; wrong.push(...(await over(p)).filter(o => !/^not in its place/.test(o)))
    }
    const n = await p.locator('.layer-btn').count()
    ok(`${w}×${h}, layers ${on === '{}' ? 'off' : 'on'}: ${there} of 8 there, over nothing`, n === 3 && (h === 568 || there >= 6) && !wrong.length, [n, there, wrong])
    await scrollBy(p, 40); await scrollBy(p, -20); await shot(p, `today-layers-open-${on === '{}' ? 'none' : 'all'}-on-${w}x${h}`)
    await ctx.close()
  }
})

await part('a link to a certain task wins', async () => {
  const { ctx, p } = await open(390)
  await scrollBy(p, 300)
  await go(p, 'Calendar'); await p.getByText('14', { exact:true }).first().click(); await p.waitForTimeout(300)
  const row = p.getByText('Activity 15').last(); await row.scrollIntoViewIfNeeded(); const r = await row.boundingBox()
  await p.mouse.move(r.x + 20, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); await p.waitForTimeout(1500)
  const task = p.locator('[data-task-row="c15"]').first(), t = await task.boundingBox()
  ok('it opens at that task, not where Today was left', !!t && t.y > 60 && t.y < 720, t)
  await ctx.close()
})

await part('when it stays away', async () => {
  for (const w of [320, 390, 430]) { const { ctx, p } = await open(w, { page:'wellness', short:true, height:900 }); const m = await measure(p); let seen = 0
    for (const d of [600, -30, 60, -40, -200]) { await scrollBy(p, d); seen += await jump(p).count() }
    ok(`${w} · Wellness with nothing in it: ${Math.round(m.most)}px to scroll, no button`, m.most < 200 && !seen, [m, seen]); await ctx.close() }
  { const { ctx, p } = await open(390, { page:'events', short:true }); const m = await measure(p); await scrollBy(p, 400); await scrollBy(p, -60)
    ok('a page with little to scroll never shows it', m.most < 260 && await jump(p).count() === 0, m); await ctx.close() }
  const { ctx, p } = await open(390, { page:'thoughts' })
  await p.getByText('☰ List').click()
  const box = p.getByPlaceholder("What's on your mind?"); await box.fill('Half a thought, not pinned'); await box.focus()
  await scrollBy(p, 900); await scrollBy(p, -60)
  ok('not while you’re typing', await box.evaluate(e => e === document.activeElement) && await jump(p).count() === 0)
  await box.evaluate(e => e.blur()); await scrollBy(p, -40); await jump(p).tap(); await settle(p); await jump(p).tap(); await p.waitForTimeout(400)
  ok('to the top and back leaves the half-typed note alone', await box.inputValue() === 'Half a thought, not pinned')
  await scrollBy(p, -40); const before = await name(p)
  await p.getByRole('button', { name:'Move to a folder' }).nth(20).evaluate(e => e.click()); await p.waitForTimeout(200)
  await p.mouse.move(20, 700); await p.mouse.wheel(0, -200); await settle(p)
  const inSheet = await p.evaluate(() => { const b = document.querySelector('[data-testid="jump-button"]'); return b ? b.style.zIndex : null })
  ok('the page’s own button goes when a sheet opens over it', before === 'Scroll to top' && !inSheet && await jump(p).count() === 0, [before, inSheet])
  await ctx.close()
  const t = await open(390); await scrollBy(t.p, 700); const under = await y(t.p); await openSaved(t.p)
  const list = await measure(t.p, SAVED); await t.p.mouse.move(180, (list.top + list.bottom) / 2); for (let i = 0; i < 3; i++) { await t.p.mouse.wheel(0, 300); await settle(t.p) }
  await t.p.mouse.wheel(0, -60); await settle(t.p); await jump(t.p).tap(); await settle(t.p)
  ok('in a list it moves the list, keeps the sheet open and leaves the page', (await measure(t.p, SAVED)).y === 0 && await t.p.locator(SAVED).isVisible() && await y(t.p) === under)
  await t.p.getByRole('button', { name:'Close', exact:true }).last().tap(); await t.p.waitForTimeout(300); await t.p.getByRole('dialog', { name:'Add to Today' }).getByRole('button', { name:'Close', exact:true }).tap(); await t.p.waitForTimeout(300); await scrollBy(t.p, 40)
  ok('closing the list forgets its way back', await name(t.p) === 'Jump to now', await name(t.p))
  await t.ctx.close()
})

await part('keyboard, and moving smoothly', async () => {
  const { ctx, p } = await open(390, { page:'mcat', motion:'no-preference' })
  await scrollBy(p, 1200); await scrollBy(p, -40)
  const was = await probe(p, null, await measure(p))
  await jump(p).focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab')
  ok('it can be reached with the keyboard and stays while it is', await jump(p).evaluate(e => e === document.activeElement))
  await p.keyboard.press('Enter'); await p.waitForTimeout(150); const mid = await y(p); await p.waitForFunction(() => scrollY === 0)
  ok('it glides when motion is allowed', mid > 0, mid)
  ok('and still holds the focus, as the way back', await name(p) === 'Back to where you were' && await jump(p).evaluate(e => e === document.activeElement))
  await p.keyboard.press('Enter'); await p.waitForTimeout(2200)
  ok('back lands on the same item', Math.abs(await probeTop(p) - was) <= 3, [was, await probeTop(p)])
  await ctx.close()
})

for (const [n, t] of Object.entries(tally)) t.words.length && console.log(`  on words ${t.words.length} times  ${n}: ${[...new Set(t.words)].slice(0, 5).join(' / ')}`), console.log(`  there first time ${t.shown} of ${t.asked}  ${n}${t.up.some(Boolean) ? `; higher by ${t.up.filter(Boolean).join(', ')}` : ''}`)
ok('no errors on any page', errors.length === 0, errors.slice(0, 4))
await browser.close(); plain.s.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
