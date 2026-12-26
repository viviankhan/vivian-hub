// The front of Insights in the real app: one thing to read and three blobs,
// Body, Mind and Goals, with Synthesize between them. With a lot recorded, a
// little, and nothing, on three phone widths. Made-up records only.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { openArea, openMore, openView, toFront } from './insightsView.mjs'
const DIST = process.env.DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = [], WIDTHS = [[320, 640], [390, 844], [430, 932]], HOME = `http://127.0.0.1:${server.address().port}${BASE}`
const shot = async (p, name) => { if (process.env.SHOT_DIR) await p.waitForTimeout(900); if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) }
const key = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const at = (i, h, m = 0) => new Date(2026, 11, 20 - i, h, m), iso = (...a) => at(...a).toISOString(), range = (a, b) => Array.from({ length: a - b + 1 }, (_, k) => a - k)

// A lot: 40 days with a few gaps, exercise on every third, and better moods on those.
const gym = (i) => i % 3 === 0, gaps = [8, 9, 17, 22]
const full = {
  wellness_checkins: range(40, 0).filter(i => !gaps.includes(i)).map(i => ({ id: 'm' + i, date: key(i), mood: gym(i) ? 5 : 3, ...(i % 4 ? { energy: gym(i) ? 4 : 2 } : {}), emotions: gym(i) ? ['joy'] : ['anxiety'], note: i % 6 === 0 ? 'I want more time to study science.' : '', photos: [], ts: iso(i, i ? 20 : 9) })),
  wellness_episodes: [2, 3, 11, 19].map(i => ({ id: 'e' + i, effectId: 'fx-migraine', start: iso(i, 10), end: iso(i, 15) })),
  time_logs: range(40, 1).flatMap(i => [...(i % 7 === 4 ? [] : [{ id: 'l' + i, date: key(i), title: gym(i) ? 'Climbing' : 'Laundry', mins: 60, createdAt: iso(i, 18) }]), ...(i % 2 ? [{ id: 's' + i, date: key(i), title: 'Chemistry problem set', mins: 45 + i, createdAt: iso(i, 16) }] : [])]),
  life_compass: { goals: [{ id: 'chem', name: 'Chemistry', words: 'chemistry' }] },
  commitments: [], bloom_use_local: range(30, 0).map(i => ({ id: `u${i}`, s: at(i, 9).getTime(), e: at(i, 9, 40).getTime() })),
}
// A little: two moods and one thing done, all this week.
const thin = { wellness_checkins: [1, 3].map(i => ({ id: 'm' + i, date: key(i), mood: i === 1 ? 4 : 3, emotions: [], photos: [], ts: iso(i, 20) })), wellness_episodes: [], time_logs: [{ id: 'l1', date: key(2), title: 'Watered plants', mins: 20, createdAt: iso(2, 18) }], commitments: [] }
// Laundry on five days, by hand and long. And something planned once, with a deadline, finished two days ago.
const laundry = { ...{ wellness_checkins: [], wellness_episodes: [], commitments: [] }, time_logs: [1, 2, 3, 5, 6].map(i => ({ id: 'w' + i, date: key(i), title: 'Laundry', mins: 180, createdAt: iso(i, 18) })) }
const empty = { wellness_checkins: [], wellness_episodes: [], time_logs: [], commitments: [] }

const start = async ([width, height], data, opts = {}) => {
  const p = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', deviceScaleFactor: 2, hasTouch: true, ...opts })).newPage()
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/portrait could not/.test(m.text())) errors.push(m.text()) })
  await p.route(u => u.hostname !== '127.0.0.1', r => (process.env.SHOT_DIR && /fonts\.g/.test(r.request().url()) ? r.continue() : r.abort()))   // the real fonts, for pictures only
  await p.clock.install({ time: new Date(2026, 11, 20, 15) })
  await p.goto(HOME, { waitUntil: 'networkidle' })
  await p.evaluate(d => { for (const [k, v] of Object.entries(d)) localStorage.setItem(k.startsWith('bloom_') ? k : 'vivian_' + k, JSON.stringify(v)) }, data)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  for (let i = 0; i < 6 && await p.locator('.mind-scrim').isVisible(); i++) { await p.locator('.mind-scrim .mind-link').last().click(); await p.waitForTimeout(400) }
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.getByTestId('lv-synth').waitFor(); await p.waitForTimeout(900)
  return p
}
if (process.env.LOOK) {
  for (const size of WIDTHS) for (const [name, data] of Object.entries({ full, thin, laundry, empty })) { if (process.env.LOOK !== '1' && !process.env.LOOK.includes(`${size[0]}-${name}`)) continue
    const p = await start(size, data), w = size[0]
    await shot(p, `${w}-${name}-1-front`)
    for (const id of ['lv-go-body', 'lv-go-mind', 'lv-go-goals', 'lv-synth']) { if (name === 'empty' && id !== 'lv-synth' && id !== 'lv-go-body') continue
      await p.getByTestId(id).click(); await p.waitForTimeout(800); await shot(p, `${w}-${name}-2-${id.replace(/lv-(go-)?/, '')}`); await p.getByTestId('ins-back').click(); await p.waitForTimeout(200) }
    await p.context().close()
  }
  console.log(errors); await browser.close(); server.close(); process.exit(0)
}

// Where things are on the front, and whether any words are cut or covered.
const front = (p) => p.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } }, q = (s) => document.querySelector(s)
  const hits = [...document.querySelectorAll('.bl-hit, .bl-hub')].map(e => ({ id: e.dataset.testid, ...box(e), x: box(e).l + box(e).w / 2, y: box(e).t + box(e).h / 2, words: [...e.querySelectorAll('b, i, span')].filter(x => !x.children.length).map(x => { const g = document.createRange(); g.selectNodeContents(x); const r = g.getBoundingClientRect(); return { text: x.textContent, size: parseFloat(getComputedStyle(x).fontSize), l: r.left, r: r.right, t: r.top, b: r.bottom } }) }))
  // The corners of each word box have to be inside its own circle.
  const out = hits.flatMap(h => h.words.filter(w => [[w.l, w.t + 3], [w.r, w.t + 3], [w.l, w.b - 3], [w.r, w.b - 3]].some(([x, y]) => Math.hypot(x - h.x, y - h.y) > h.w / 2)).map(w => `${h.id}: ${w.text}`))
  const first = q('[data-testid=ins-first]'), f = box(first)
  return { hits, out, first: f, cut: first.scrollWidth > first.clientWidth || [...first.children].some(e => e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflow !== 'visible'), bar: q('.bottom-nav').getBoundingClientRect().top, head: box(q('.header')).b, wide: document.documentElement.scrollWidth <= innerWidth, y: scrollY,
    owns: hits.every(h => q(`[data-testid=${h.id}]`).contains(document.elementFromPoint(h.x, h.y)) && [0, 1, 2, 3].every(k => q(`[data-testid=${h.id}]`).contains(document.elementFromPoint(h.x + Math.cos(k * 1.571) * h.w * .46, h.y + Math.sin(k * 1.571) * h.w * .46)))) }
})
const avg = (l) => String(Math.round(l.reduce((a, b) => a + b, 0) / l.length * 10) / 10)
const inLast = (n) => full.wellness_checkins.filter(c => c.date > key(n)), moods = inLast(7).map(c => c.mood), energies = inLast(7).filter(c => c.energy).map(c => c.energy)
const chemWeek = full.time_logs.filter(l => l.date > key(7) && /Chem/.test(l.title)), hm = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`, climbs = full.time_logs.filter(l => l.title === 'Climbing' && l.date > key(28)).length
// The longest thing the front can have to say, for the least room it can have.
const long = { ...full, life_compass: { goals: [{ id: 'chem', name: 'Organic chemistry, second semester, and all of the lab reports for it', words: 'chemistry' }] } }

for (const size of WIDTHS) {
  const [w, h] = size, places = {}
  for (const [name, data] of Object.entries({ full, thin, laundry, empty, long })) {
    const p = await start(size, data), m = await front(p), what = `${w}px, ${name}`
    ok(`${what}: the first thing and all three blobs are on the first screen, whole`, m.y === 0 && m.first.t >= m.head - 1 && m.first.b <= Math.min(...m.hits.map(x => x.t)) + 1 && m.hits.length === 4 && m.hits.every(x => x.l >= 0 && x.r <= w && x.b <= m.bar + 1) && m.wide && !m.cut, JSON.stringify([m.first, m.bar, m.hits.map(x => [x.id, x.t, x.b])]))
    ok(`${what}: nothing touches anything, and every tap lands on its own blob`, m.hits.every((a, i) => m.hits.every((b, j) => i >= j || Math.hypot(a.x - b.x, a.y - b.y) >= (a.w + b.w) / 2 - 1)) && m.hits.every(x => x.w >= 44 && x.h >= 44) && m.owns, JSON.stringify(m.hits.map(x => [x.id, x.x, x.y, x.w])))
    ok(`${what}: words are 14px or more and inside their blob`, m.out.length === 0 && m.hits.every(x => x.words.length && x.words.every(y => y.size >= 14)), m.out.join(' | '))
    ok(`${what}: no row of tabs, no list and one search button`, await p.locator('.living [role=tab], .living li').count() === 0 && await p.locator('.living button').count() <= 6)
    places[name] = m.hits.map(x => x.x); places[name + 'R'] = m.hits.slice(0, 3).map(x => x.w)
    await shot(p, `${w}-${name}`)
    if (name === 'empty') {
      ok(`${what}: it says so, with no number but how far back it looked`, (await p.getByTestId('ins-first').innerText()).trim() === 'Nothing recorded in the last 28 days.' && (await p.getByTestId('lv-map').innerText()).match(/Nothing\s+recorded/g).length === 3 && !/\d/.test(await p.getByTestId('lv-map').innerText()) && await p.locator('.speck, .shine, .bl-neck').count() === 0, await p.getByTestId('study').innerText())
      const b = await openArea(p, 'body'); ok(`${what}: Body says there is nothing, and its views are still there`, (await b.getByTestId('ins-none').innerText()) === 'Nothing recorded for Body in the last 28 days.' && await b.getByTestId('ins-item').count() === 0)
      const l = await openArea(p, 'synth'); ok(`${what}: Synthesize says there are no links, in one line`, (await l.getByTestId('ins-none').innerText()) === 'Nothing recorded links Body, Mind and Goals yet.' && await l.getByTestId('bl-thread').count() === 0)
    }
    // What a blob says is worth nothing without the time it is about.
    if (name !== 'empty') { const says = await p.locator('.bl-hit span').evaluateAll(e => e.map(x => [...x.children].map(i => i.textContent).join(' '))); ok(`${what}: each number in a blob says over what time`, says.every(t => !/\d/.test(t) || /this week$|in (28|60) days$|of (7|28) days$/.test(t)), says.join(' | ')) }
    if (name === 'empty') {
      // Nothing recorded: every word on the front and the four pages, with More open, is one of these.
      const plain = /^(Insights|Back to|Body|Mind|Goals|Synthesize|Nothing|recorded|More|Show less|Nothing recorded in the last 28 days\.|Nothing recorded for (Body|Mind|Goals) in the last 28 days\.|Nothing recorded links Body, Mind and Goals yet\.|No goal progress recorded this week)$/, extra = []
      for (const a of ['front', 'body', 'mind', 'goals', 'synth']) { if (a === 'front') await toFront(p); else { await openArea(p, a); await openMore(p) }
        extra.push(...await p.getByTestId('study').evaluate(r => { const c = r.cloneNode(true); c.querySelectorAll('[data-testid=ins-parts]').forEach(e => e.remove()); const w = document.createTreeWalker(c, 4), out = []; while (w.nextNode()) if (w.currentNode.textContent.trim()) out.push(w.currentNode.textContent.trim()); return out })) }
      ok(`${what}: no example sentence or number anywhere in it`, extra.length > 20 && extra.every(t => plain.test(t)), extra.filter(t => !plain.test(t)).join(' | '))
      // And the longer views: something to read in each, no number but 0 and the dates looked at, and nothing from anyone's records.
      // Goals lists the goals Bloom starts from, marked as that, and how it weighs them, so its numbers are left out.
      if (w === 390) for (const v of ['body', 'sleep', 'recent', 'state', 'screen', 'music', 'study', 'goals', 'time', 'skills', 'places', 'records']) {
        const t = (await (await openView(p, v)).locator('.lv-part-in').innerText()).trim(), nums = v === 'goals' ? [] : t.replace(/\b(7|14|28|30|60|90) days\b/g, '').match(/\d+/g) || []
        ok(`${what}: ${v} says there is nothing, with no example`, t.length > 10 && nums.every(n => n === '0') && !/laundry|migraine|climbing|chemistry|duet development|for example|e\.g\./i.test(t) && (v !== 'goals' || /This is a starting list/.test(t)), t.slice(0, 1500)) }
    }
    if (name === 'thin') {
      const t = await p.getByTestId('study').innerText()
      ok(`${what}: only what was recorded: two moods, and one done chore is not goal progress, nothing for Body`, /You rated your mood 3\.5 of 5 on average\.\s+2 days rated in the last 7 days\./.test(t) && /Mood 3\.5\/5/.test(t) && /No (goal )?progress\s+recorded\s+this week/.test(t) && !/done|plants/i.test(t) && /Body\s+Nothing\s+recorded/.test(t) && await p.locator('.bl-blob.mind .speck').count() === 2 && await p.locator('.bl-blob.goals .speck').count() === 1 && await p.locator('.bl-blob.body .speck').count() === 0, t)
      const l = await openArea(p, 'synth'); ok(`${what}: and no link is claimed`, await l.getByTestId('ins-none').count() === 1)
    }
    if (name === 'laundry') {
      const t = await p.getByTestId('study').innerText(), g = await openArea(p, 'goals'); await openMore(p)
      ok(`${what}: laundry is nowhere on the front or under Goals, and it says there was no progress`, !/laundry|15h/i.test(t) && /No (goal )?progress\s+recorded\s+this week/.test(t) && (await g.getByTestId('ins-none').innerText()) === 'No goal progress recorded this week' && !/laundry|done|finished/i.test(await g.locator('.bl-list').innerText()), t)
    }
    if (name === 'full') {
      ok(`${what}: what leads is something recorded, not the pattern still being checked`, new RegExp(`^(You recorded .* toward Chemistry\\.|You rated your mood ${avg(moods).replace('.', '\\.')} of 5 on average\\.)\\s`).test((await p.getByTestId('ins-first').innerText()).trim()), await p.getByTestId('ins-first').innerText())
      ok(`${what}: Body and Mind are joined to the middle by it, and Goals isn’t`, await p.locator('.bl-neck.body, .bl-neck.mind').count() === 2 && await p.locator('.bl-neck.goals').count() === 0)
      for (const [id, wants] of [['body', [/Migraine was logged on 4 days\./, new RegExp(`You rated your energy ${avg(energies).replace('.', '\\.')} of 5 on average\\.\\s+${energies.length} days rated`)]], ['mind', [new RegExp(`You rated your mood ${avg(moods).replace('.', '\\.')} of 5 on average\\.\\s+${moods.length} days rated`)]], ['goals', [new RegExp(`You recorded ${hm(chemWeek.reduce((a, l) => a + l.mins, 0))} toward Chemistry\\.\\s+Chemistry problem set\\. On ${chemWeek.length} of the last 7 days\\.`)]]]) {
        const a = await openArea(p, id), t = await a.innerText(), rows = await a.locator('.lv-row').evaluateAll(b => b.map(x => x.getBoundingClientRect().height))
        ok(`${what}: ${id} opens to its things, each a real number`, rows.length === (id === 'goals' ? 1 : 3) && !/still seeing|early evidence|laundry/i.test(t) && rows.every(x => x >= 44) && wants.every(r => r.test(t)), t)
        ok(`${what}: and starts at the top with its name in focus`, await p.evaluate(() => scrollY === 0 && document.activeElement.tagName === 'H1') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await shot(p, `${w}-${name}-${id}`)
        await openMore(p); const all = await a.innerText(); ok(`${what}: nothing still being checked is under More either`, !/still seeing|early evidence/i.test(all), all); const views = await a.getByTestId('ins-parts').locator('button').count()
        ok(`${what}: More adds the rest and at most five views`, await a.locator('.bl-list .lv-row').count() >= (id === 'goals' ? 1 : 3) && views >= 2 && views <= 5, String(views))
        if (id === 'mind') ok(`${what}: and Bloom’s own time open isn’t passed off as the app used most`, !/most used app/.test(all), all)
        if (id === 'body') ok(`${what}: with exercise days counted`, all.includes(`Exercise was logged on ${climbs} days.`), all)
        await shot(p, `${w}-${name}-${id}-more`)
      }
      const l = await openArea(p, 'synth')
      ok(`${what}: Synthesize has the link, drawn once and dashed until it is checked`, /Your mood tends to be better on days you log exercise\./.test(await l.innerText()) && await l.locator('.bl-thread.early[data-k="body,mind"]').count() === 1 && await l.locator('.bl-list .lv-row').count() <= 3, await l.innerText())
      ok(`${what}: with its dates and how many of those days it is from`, /I’m still seeing whether this holds up\. Nov \d+ to Dec \d+: \d+ of \d+ days could be compared, \d+ with it and \d+ without\./.test(await l.innerText()), await l.innerText())
      await shot(p, `${w}-${name}-synth`)
      await l.locator('.lv-row').first().click(); ok(`${what}: and it opens to its days`, await l.getByTestId('portrait-evidence').isVisible() && /When it didn’t fit/i.test(await l.innerText()))
      await p.getByTestId('ins-back').click(); ok(`${what}: Back is the front again`, await p.getByTestId('lv-synth').isVisible() && await p.getByTestId('ins-back').count() === 0)
      // Two deep, and back to where you were.
      await openArea(p, 'mind'); await openMore(p); const row = p.getByTestId('ins-view-screen'); await row.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(100); const y = await p.evaluate(() => scrollY)
      await row.click(); await p.getByTestId('lv-part-screen').waitFor(); await p.waitForTimeout(200)
      const top = await p.evaluate(() => scrollY); await p.getByTestId('ins-back').click(); await p.waitForTimeout(200)
      ok(`${what}: a view opens at its top, and Back returns to the same place in Mind`, top === 0 && Math.abs(await p.evaluate(() => scrollY) - y) <= 2 && await row.isVisible(), `${y} ${top} ${await p.evaluate(() => scrollY)}`)
      await toFront(p); await p.getByTestId('ins-first').click(); ok(`${what}: the first thing opens the blob it is from`, await p.locator('[data-testid=ins-goals], [data-testid=ins-mind]').count() === 1)
      await shot(p, `${w}-${name}-first`)
    }
    if (name === 'long') { const g = await p.getByTestId('lv-go-goals').innerText(); ok(`${what}: Goals still names the goal and how much, never only that there was progress`, /Organic/.test(g) && /\dh/.test(g) && !/^Progress/m.test(g), g)
      await openArea(p, 'body'); await p.getByTestId('ins-back').click() }
    await p.context().close()
  }
  ok(`${w}px: the blobs keep their places, and an empty one is smaller than a little, which is smaller than a lot`, places.full.every((x, i) => Math.abs(x - places.empty[i]) <= 14) && places.emptyR.every((r, i) => r < places.fullR[i]) && places.thinR[1] < places.fullR[1] && places.thinR[1] > places.thinR[0], JSON.stringify(places))
}
// Something you planned once and kept is named, and so is a goal with something in it.
{
  const p = await start([390, 844], { ...thin, commitments: [{ id: 'g1', text: 'Grant application', date: key(2), done: true, cat: 'deadline', durationMins: 0 }], log: [{ id: 'k1', date: key(2), label: 'Grant application', storageKey: 'g1', ts: iso(2, 12) }] })
  await shot(p, '390-kept'); ok('and its name is in the blob', /Goals\s+Grant\s+application\s+this week/.test(await p.getByTestId('lv-go-goals').innerText()), await p.getByTestId('lv-go-goals').innerText())
  const g = await openArea(p, 'goals'), t = await g.innerText()
  ok('a finished commitment is named in Goals, with its day', /You finished “Grant application”\.\s+On Fri, Dec 18\./.test(t), t); await p.context().close()
}
// Motion: the edge ripples, stops when the phone asks for less, and never carries a number.
{
  const edge = (p) => p.locator('.bl-blob.mind .skin').getAttribute('d')
  const a = await start([390, 844], full), one = await edge(a); await a.waitForTimeout(700); ok('the edges move slowly', one !== await edge(a)); await a.context().close()
  const b = await start([390, 844], full, { reducedMotion: 'reduce' }), two = await edge(b); await b.waitForTimeout(700)
  ok('with motion turned down nothing on the page moves', two === await edge(b) && await b.getByTestId('study').evaluate(e => e.getAnimations({ subtree: true }).length === 0))
  // By keyboard.
  await b.getByTestId('lv-go-body').focus(); await b.keyboard.press('Tab'); await b.keyboard.press('Tab')
  ok('Tab goes from blob to blob, with an outline', await b.evaluate(() => document.activeElement.dataset.testid === 'lv-go-goals' && getComputedStyle(document.activeElement).outlineStyle !== 'none'))
  await b.keyboard.press('Enter'); await b.waitForTimeout(200); ok('and Enter opens it', await b.getByTestId('ins-goals').isVisible())
  // The words a screen reader gets.
  await toFront(b); ok('each blob is read out with how much was recorded', /^Body\. \d+ of 28 days recorded\. Migraine, 4 of 28 days\.$/.test(await b.getByTestId('lv-go-body').getAttribute('aria-label')), await b.getByTestId('lv-go-body').getAttribute('aria-label'))
  for (const v of ['body', 'sleep', 'recent', 'state', 'screen', 'music', 'study', 'goals', 'time', 'skills', 'places', 'records']) { const view = await openView(b, v); ok(`${v} is behind its blob`, (await view.locator('.lv-part-in').innerText()).trim().length > 0 || v === 'music') }
  await b.context().close()
}
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
