// The front of Insights in the real app: your moods, body and goals as pictures,
// with Synthesize between them and tomorrow's guesses under. With everything
// recorded, a lot, a little, and nothing, on three phone widths. Made-up records only.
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
const shot = async (p, name) => { if (process.env.SHOT_DIR) await p.waitForTimeout(900); if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: !!process.env.FULL }) }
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
// Everything at once: five moods, several feelings, two symptoms, three goals, and guesses from earlier days.
const MOODS7 = [4, 4, 3, 5, 4, 2, 4], FELT = [['contentment'], ['excitement', 'hope'], ['anxiety'], ['pride'], ['contentment', 'hope'], ['overwhelm', 'anxiety'], ['contentment']]
const rich = { ...full,
  journal: [1, 4, 8].map(i => ({ id: 'j' + i, at: iso(i, 21), text: 'A made-up thought', photos: [] })),
  wellness_checkins: range(40, 0).flatMap(i => [10, 20].filter(h => i || h < 15).map(h => ({ id: `m${i}-${h}`, date: key(i), mood: MOODS7[(i * 2 + h / 10) % 7], energy: [4, 3.4, 2, 4.4, 3.6, 1.6, 4][(i * 2 + h / 10) % 7], energyPicked: true, health: [4, 4, 3, 5, 3, 2, 4][(i + h / 10) % 7], emotions: FELT[(i * 2 + h / 10) % 7], note: '', photos: [], ts: iso(i, h) }))),
  wellness_episodes: [...[2, 3, 6, 11, 12, 19, 24].map(i => ({ id: 'e' + i, effectId: 'fx-migraine', start: iso(i, 10), end: iso(i, 15) })), ...[5, 14].map(i => ({ id: 'n' + i, effectId: 'fx-nausea', start: iso(i, 9), end: iso(i, 11) }))],
  time_logs: [...full.time_logs, ...[1, 3, 4].map(i => ({ id: 'd' + i, date: key(i), title: 'Duet sketches', mins: 35, createdAt: iso(i, 12) })), { id: 'p1', date: key(2), title: 'Portfolio page', mins: 25, createdAt: iso(2, 12) }],
  life_compass: { goals: [{ id: 'chem', name: 'Chemistry', words: 'chemistry' }, { id: 'duet', name: 'Duet development', words: 'duet' }, { id: 'port', name: 'Portfolio', words: 'portfolio' }] },
  study: { since: key(20), predictions: Object.fromEntries([1, 2, 3, 4, 5].map(i => [key(i), [{ id: key(i) + ':mood', kind: 'mood', forDate: key(i), lo: i === 3 ? 1 : 1.5, hi: i === 3 ? 1.2 : 5, text: '', basis: '', madeAt: at(i + 1, 12).getTime() }, { id: key(i) + ':wake', kind: 'wake', forDate: key(i), lo: i === 2 ? 600 : 520, hi: i === 2 ? 640 : 560, text: '', basis: '', madeAt: at(i + 1, 12).getTime() }]])) },
  bloom_use_local: range(30, 0).map(i => ({ id: `u${i}`, s: at(i, 8, 30 + (i * 17) % 60).getTime(), e: at(i, 10, 10 + (i * 23) % 50).getTime() })),
}
// Many things that go with a mood, some a lot and some a little: climbing most, then painting; long phone days and migraines the other way.
const web = (() => { let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, D = range(100, 1).map(i => ({ i, gym: r() < .4, art: r() < .4, read: r() < .4, long: r() < .45, hurt: r() < .25, n: r() }))
  const level = (d) => Math.max(1, Math.min(5, Math.round(2.9 + d.gym * 1.5 + d.art * .6 + d.read * .3 - d.long * .7 - d.hurt * .8 + d.n * .6)))
  return { ...full, life_compass: { goals: [] }, journal: [],
    wellness_checkins: D.map(d => ({ id: 'w' + d.i, date: key(d.i), mood: level(d), energy: d.gym ? 4 : 3 - d.hurt, energyPicked: true, health: d.hurt ? 2 : 4, emotions: level(d) > 3 ? ['hope'] : ['anxiety'], photos: [], ts: iso(d.i, 20) })),
    wellness_episodes: D.filter(d => d.hurt).map(d => ({ id: 'q' + d.i, effectId: 'fx-migraine', start: iso(d.i, 10), end: iso(d.i, 14) })),
    time_logs: D.flatMap(d => [['Laundry', 1], ['Climbing', d.gym], ['Painting', d.art], ['Reading papers', d.read]].filter(x => x[1]).map(([title], k) => ({ id: `t${d.i}-${k}`, date: key(d.i), title, mins: 40, createdAt: iso(d.i, 12 + k) }))),
    bloom_use_local: D.map(d => ({ id: 'u' + d.i, s: at(d.i, 8, Math.round(d.n * 40)).getTime(), e: at(d.i, d.long ? 13 : 10, 5).getTime() })) } })()
// A full week as it can really be: five moods with one far ahead, a few feelings, four symptoms, three goals, and two things that come with the journal.
const like = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, D = range(100, 1).map(i => ({ i, lab: r() < .4, wrote: r() < .5, comps: r() < .5, up: r() }))
  const down = (d) => { const y = D.find(x => x.i === d.i + 1); return !!y && y.wrote && y.comps }, mood = (d) => down(d) ? (d.up < .4 ? 1 : 2) : d.lab && d.up < .5 ? 4 : 3
  return { ...full, life_compass: { goals: [{ id: 'mbl', name: 'Pottery project', words: 'pottery' }, { id: 'imm', name: 'Course 5100', words: 'lecture' }, { id: 'body', name: 'Body: climbing, walking', words: 'climbing' }] },
    wellness_checkins: D.map(d => ({ id: 'w' + d.i, date: key(d.i), mood: mood(d), energy: D[D.indexOf(d) - 1] && down(D[D.indexOf(d) - 1]) ? 1 : d.lab ? 4 : 3, energyPicked: true, health: 3, emotions: d.wrote ? ['regret'] : d.i % 3 ? [] : d.i % 2 ? ['contentment'] : ['anxiety'], photos: [], ts: iso(d.i, 20) })),
    time_logs: D.flatMap(d => [['Laundry', 20], [d.lab ? 'Team lunch with Mara' : '', 60], ['Pottery glazing', d.i % 2 ? 90 : 0], ['Lecture notes', d.i % 5 ? 0 : 50], ['Climbing', d.i % 6 ? 0 : 40]].filter(x => x[1]).map(([title, mins], k) => ({ id: `t${d.i}-${k}`, date: key(d.i), title, mins, createdAt: iso(d.i, 12 + k) }))),
    journal: D.filter(d => d.wrote).map(d => ({ id: 'j' + d.i, at: iso(d.i, 21), text: d.comps ? 'Worried about the qualifying exam again.' : d.i % 2 ? 'The kitchen smelled of cinnamon rolls.' : 'Long bus ride home.', photos: [] })),
    wellness_effects: [['a', 'Fingers stiff', 'flame'], ['b', 'Bloated', 'pulse'], ['c', 'Sleepy', 'moon'], ['d', 'Headachy', 'brain']].map(([id, name, icon]) => ({ id, name, icon, color: '#c47d72' })),
    wellness_episodes: ['a', 'b', 'c', 'd'].flatMap((f, k) => range(6, 1).filter(i => i % (k + 1) === 0).map(i => ({ id: f + i, effectId: f, start: iso(i, 9 + k), end: iso(i, 11 + k) }))) } })()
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
  for (const size of WIDTHS) for (const [name, data] of Object.entries({ rich, full, thin, laundry, empty })) { if (process.env.LOOK !== '1' && !process.env.LOOK.split(',').includes(`${size[0]}-${name}`)) continue
    const p = await start(size, data), w = size[0]
    await shot(p, `${w}-${name}-1-front`)
    for (const id of ['lv-go-body', 'lv-go-mind', 'lv-go-goals', 'lv-synth']) { if (name === 'empty' && id !== 'lv-synth' && id !== 'lv-go-body') continue
      await p.getByTestId(id).click(); await p.waitForTimeout(800); await shot(p, `${w}-${name}-2-${id.replace(/lv-(go-)?/, '')}`); await p.getByTestId('ins-back').click(); await p.waitForTimeout(200) }
    await p.context().close()
  }
  console.log(errors); await browser.close(); server.close(); process.exit(0)
}

// What goes with a picture you tap.
for (const [w, h] of WIDTHS) { const p = await start([w, h], web), what = `${w}px, around`; await p.getByTestId('lv-go-mind').click(); await p.waitForTimeout(600)
  const pic = p.getByTestId('ins-mind').locator('button.pic.mood').first(), high = await p.getByTestId('ins-mind').locator('button.pic').evaluateAll(l => l.every(e => e.getBoundingClientRect().height >= 43.9)); await pic.click()
  const one = p.getByTestId('around-one'), all = await one.evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return { d: e.dataset.driver, size: +e.dataset.size, s: +e.dataset.s, l: r.left, r: r.right, t: r.top, b: r.bottom } })), of = (d) => all.find(x => x.d === d)
  ok(`${what}: a mood opens to what comes with it, climbing bigger than reading`, high && of('task:Climbing') && of('sym:fx-migraine') && (!of('did:learning') || of('did:learning').s < of('task:Climbing').s), all)
  ok(`${what}: what comes with a better mood and a lower one are apart`, await p.getByTestId('around-more').locator('[data-driver="task:Climbing"]').count() === 1 && await p.getByTestId('around-less').locator('[data-driver="sym:fx-migraine"]').count() === 1, await p.getByTestId("around").evaluate(e => [...e.querySelectorAll(".around-side")].map(s => s.className + ": " + [...s.querySelectorAll("[data-driver]")].map(x => x.dataset.driver).join()).join(" | ")))
  ok(`${what}: none is on another or off the screen`, all.every((a, i) => a.l >= 0 && a.r <= w && all.every((b, j) => i === j || a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1)) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), all)
  const mi = p.locator('[data-driver="sym:fx-migraine"]'); await mi.evaluate(e => e.scrollIntoView({ block: 'center' })); await mi.click(); const say = await p.getByTestId('around-say').innerText()
  ok(`${what}: one says it in words, with its days, and no number out of 5`, /mood tends to be lower on days you log migraine/i.test(say) && /From \d+ days with it and \d+ without/.test(say) && !/\/5|of 5\b|because|causes/i.test(say), say)
  await p.getByTestId('around-say').getByRole('button', { name: 'This is wrong' }).click(); await p.waitForTimeout(400); ok(`${what}: marked wrong, it goes`, await p.locator('[data-driver="sym:fx-migraine"]').evaluateAll(l => l.every(e => !/on days you log migraine/i.test(e.ariaLabel))))
  const mid = p.getByTestId('around-close'); await mid.evaluate(e => e.scrollIntoView({ block: 'center' })); await mid.click(); ok(`${what}: the middle goes back to all of them`, await p.getByTestId('around').count() === 0 && await p.locator('button.pic.mood').count() > 1)
  await p.context().close()
}
for (const [w, h] of WIDTHS) { const p = await start([w, h], rich); await p.getByTestId('lv-go-mind').click(); await p.waitForTimeout(600); const b = await p.locator('button.pic').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height] })); ok(`${w}px: with ten moods and feelings, all are there and big enough to tap`, b.length === 10 && b.every(x => x[0] >= 43.9 && x[1] >= 43.9), b); await p.context().close() }
{ const p = await start(WIDTHS[0], thin); await p.getByTestId('lv-go-mind').click(); await p.waitForTimeout(500); await p.locator('button.pic.mood').first().click(); ok('a little recorded: it says there are too few days', /^Not enough comparable days yet\.$/.test(await p.getByTestId('around-none').innerText())); await p.context().close() }

// Where things are on the front, and whether any words are cut or covered.
const front = (p) => p.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } }, q = (s) => document.querySelector(s)
  const hits = [...document.querySelectorAll('.bl-hit, .bl-hub')].map(e => ({ id: e.dataset.testid, ...box(e) })), hub = hits.find(x => x.id === 'lv-synth')
  const pics = [...document.querySelectorAll('.bl-hit .pic')].map(e => ({ area: e.closest('.bl-hit').dataset.testid.slice(6), kind: e.dataset.kind, id: e.dataset.id, n: Number(e.dataset.n), s: Number(e.dataset.s), ...box(e) }))
  const words = [...document.querySelectorAll('.bl-hit i, .bl-hit > b')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return { text: e.textContent, size: parseFloat(getComputedStyle(e).fontSize), ...box(g) } })
  const over = (a, b, d = 1) => a.l < b.r - d && b.l < a.r - d && a.t < b.b - d && b.t < a.b - d, meet = []
  pics.forEach((a, i) => pics.forEach((b, j) => { if (i < j && over(a, b)) meet.push(`${a.id}+${b.id}`) }))
  words.forEach((a, i) => words.forEach((b, j) => { if (i < j && over(a, b, 2)) meet.push(`${a.text}+${b.text}`) }))
  for (const p of pics) { const x = Math.max(p.l, Math.min(p.r, hub.l + 41)), y = Math.max(p.t, Math.min(p.b, hub.t + 41)); if (Math.hypot(x - hub.l - 41, y - hub.t - 41) < 39) meet.push(`${p.id}+Synthesize`) }
  const world = box(q('[data-testid=lv-places]')); for (const p of [...pics, ...words]) if (over(p, world)) meet.push(`${p.id || p.text}+the globe`)
  if (!q('[data-testid=lv-places]').contains(document.elementFromPoint(world.l + world.w / 2, world.t + world.h / 2))) meet.push('the globe is covered')
  return { hits, pics, words, meet, bar: q('.bottom-nav').getBoundingClientRect().top, wide: document.documentElement.scrollWidth <= innerWidth, y: scrollY,
    owns: hits.every(h => q(`[data-testid=${h.id}]`).contains(document.elementFromPoint(h.l + h.w * (h.id === 'lv-go-body' ? .3 : h.id === 'lv-go-goals' ? .7 : .5), h.t + h.h * .6))) }
})
const chemWeek = full.time_logs.filter(l => l.date > key(7) && /Chem/.test(l.title)), hm = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
// The longest thing the front can have to say, for the least room it can have.
const long = { ...full, life_compass: { goals: [{ id: 'chem', name: 'Organic chemistry, second semester, and all of the lab reports for it', words: 'chemistry' }] } }

for (const size of WIDTHS) {
  const [w] = size
  for (const [name, data] of Object.entries({ rich, full, thin, laundry, empty, long })) {
    const p = await start(size, data), m = await front(p), what = `${w}px, ${name}`
    ok(`${what}: Mind, Body, Goals and Synthesize are on the first screen, whole`, m.y === 0 && m.hits.length === 4 && m.hits.every(x => x.l >= 0 && x.r <= w && x.b <= m.bar + 1) && m.wide, JSON.stringify([m.bar, m.hits.map(x => [x.id, x.t, x.b])]))
    ok(`${what}: no picture or word is on another, and every tap lands on its own`, m.meet.length === 0 && m.owns && m.hits.every(x => x.w >= 44 && x.h >= 44), m.meet.join(' | '))
    ok(`${what}: words can be read and stay on the page`, m.words.every(x => x.size >= 12 && x.l >= 0 && x.r <= w), JSON.stringify(m.words.map(x => [x.text, x.l, x.r])))
    ok(`${what}: no tabs, no list, and no rating out of 5`, await p.locator('.living [role=tab], .living li').count() === 0 && !/\/5|of 5|of 28/.test(await p.getByTestId('study').innerText()))
    if (name === 'rich' || name === 'full') {
      const mind = m.pics.filter(x => x.area === 'mind'), top = mind.reduce((a, b) => (b.s > a.s ? b : a)), rest = mind.filter(x => x !== top), moods = mind.filter(x => x.kind === 'mood')
      ok(`${what}: the mood logged most is the biggest thing on the page, by far`, top.kind === 'mood' && moods.every(x => x.n <= top.n) && m.pics.every(x => x === top || x.s <= top.s * .8) && rest.every(x => x.s <= top.s * .55 || x.s <= 40), JSON.stringify(mind.map(x => [x.id, x.n, x.s])))
      ok(`${what}: more check-ins is never a smaller cloud`, rest.every(a => rest.every(b => a.n <= b.n || a.s >= b.s)))
      const body = m.pics.filter(x => x.area === 'body')
      ok(`${what}: Body has energy as a battery and the symptoms' own icons`, body.some(x => x.kind === 'energy') && body.some(x => x.id === 'fx-migraine') && await p.locator('.bl-hit.body [data-level]').count() >= 1, JSON.stringify(body.map(x => x.id)))
      const goals = m.pics.filter(x => x.area === 'goals'), t = await p.getByTestId('lv-go-goals').innerText()
      ok(`${what}: Goals has the goal's icon, name and time`, goals.length >= 1 && /Chemistry\s+\dh/.test(t) && goals.every(a => goals.every(b => a.n <= b.n || a.s >= b.s)), t)
      ok(`${what}: tomorrow is drawn from the days behind it`, await p.getByTestId('guess').count() >= 2 && await p.locator('[data-testid=guess][data-kind=mood] svg.flow svg').count() >= 4)
    }
    if (name === 'rich') {
      const row = p.locator('[data-testid=guess][data-kind=mood]')
      ok(`${what}: with how the earlier guesses went`, await row.locator('.tried .hit').count() === 4 && await row.locator('.tried .miss').count() === 1)
      await row.locator('button').click(); ok(`${what}: and a guess opens to what it says`, /I’d expect your mood to be around/.test(await row.getByTestId('study-prediction').innerText())); await row.locator('button').click()
      const mind = await openArea(p, 'mind'); ok(`${what}: Mind has every mood and two weeks of clouds`, await mind.locator('.pic.mood').count() >= 4 && await mind.getByTestId('days-mood').getByRole('button').count() === 14)
      await mind.locator(`[data-date="${key(4)}"]`).click(); const jr = mind.getByTestId('day-journal'); await jr.evaluate(e => e.scrollIntoView({ block: 'center' })); const y0 = await p.evaluate(() => scrollY); await jr.click()
      const sheet = p.getByTestId('journal-sheet'); ok(`${what}: what you wrote that day opens your journal, with no keyboard`, /A made-up thought/.test(await sheet.innerText()) && await p.evaluate(() => document.activeElement.tagName !== 'TEXTAREA'))
      ok(`${what}: over everything, the bar at the bottom included`, await sheet.evaluate(e => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 20)) && r.bottom <= innerHeight + 1 })); await shot(p, `${w}-rich-journal`)
      await sheet.getByRole('button', { name: 'Close' }).click(); ok(`${what}: and closing it leaves you where you were`, await sheet.count() === 0 && await p.evaluate(() => scrollY) === y0 && await jr.isVisible())
      ok(`${what}: Body has two weeks of batteries`, await (await openArea(p, 'body')).getByTestId('days-energy').getByRole('button').count() === 14)
      const g = await openArea(p, 'goals'), sizes = await g.locator('.tile .pic-disc').evaluateAll(e => e.map(x => x.offsetWidth)); ok(`${what}: Goals has each goal, as big as its time`, sizes.length === 3 && sizes[0] > sizes[1] && sizes[1] > sizes[2], sizes.join())
      ok(`${what}: nothing runs off the side`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await p.context().close(); continue
    }
    await shot(p, `${w}-${name}`)
    if (name === 'empty') {
      ok(`${what}: it says so, with no number but how far back it looked`, (await p.getByTestId('ins-first').innerText()).trim() === 'Nothing recorded in the last 28 days.' && (await p.getByTestId('lv-map').innerText()).match(/Nothing\s+recorded/g).length === 3 && !/\d/.test(await p.getByTestId('lv-map').innerText()) && await p.locator('.pic').count() === 0, await p.getByTestId('study').innerText())
      const b = await openArea(p, 'body'); ok(`${what}: Body says there is nothing, and its views are still there`, (await b.getByTestId('ins-none').innerText()) === 'Nothing recorded for Body in the last 28 days.' && await b.getByTestId('ins-item').count() === 0)
      const l = await openArea(p, 'synth'); ok(`${what}: Synthesize says there are no links, in one line`, (await l.getByTestId('ins-none').innerText()) === 'Nothing recorded links Body, Mind and Goals yet.' && await l.getByTestId('pattern-pic').count() === 0)
    }
    if (name === 'empty') {
      // Nothing recorded: every word on the front and the four pages, with More open, is one of these.
      const plain = /^(Insights|Back to|Body|Mind|Goals|Synthesize|Nothing|recorded|Nothing recorded|More|Show less|Nothing recorded in the last 28 days\.|Nothing recorded for (Body|Mind|Goals) in the last 28 days\.|Nothing recorded links Body, Mind and Goals yet\.|No goal progress recorded this week|Tomorrow|There aren’t enough days recorded to guess from yet\.)$/, extra = []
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
      ok(`${what}: only what was recorded: two moods, and one done chore is not goal progress, nothing for Body`, m.pics.map(x => x.id).sort().join() === 'mood:3,mood:4' && /No progress logged this week/.test(t) && !/done|plants/i.test(t) && /Body\s+Nothing\s+recorded/.test(t) && (await p.locator('.bl-hit').evaluateAll(e => e.map(x => x.dataset.days))).join() === '2,0,1', t)
      const l = await openArea(p, 'synth'); ok(`${what}: and no link is claimed`, await l.getByTestId('ins-none').count() === 1)
    }
    if (name === 'laundry') {
      const t = await p.getByTestId('study').innerText(), g = await openArea(p, 'goals'); await openMore(p)
      ok(`${what}: laundry is nowhere on the front or under Goals, and it says there was no progress`, !/laundry|15h/i.test(t) && /No (goal )?progress\s+logged\s+this week/.test(t) && (await g.getByTestId('ins-none').innerText()) === 'No goal progress recorded this week' && !/laundry|done|finished/i.test(await g.locator('.bl-list').innerText()), t)
    }
    if (name === 'full') {
      ok(`${what}: nothing is said in words on top that the pictures already show, and no pattern still being checked`, await p.getByTestId('ins-first').count() === 0 && !/tends to/.test(await p.getByTestId('study').innerText()))
      for (const [id, wants] of [['body', [/Migraine starts\s+in the mornings/, /Energy (about|higher|lower)/]], ['mind', [/Mood about the\s+same as usual/]], ['goals', [new RegExp(`${hm(chemWeek.reduce((a, l) => a + l.mins, 0))} toward Chemistry this week`)]]]) {
        const a = await openArea(p, id), t = await a.innerText(), rows = await a.locator('.lv-say').evaluateAll(b => b.map(x => x.getBoundingClientRect().height))
        ok(`${what}: ${id} opens to pictures with a few words each`, rows.length >= 1 && rows.length === await a.locator('.tile-art svg').evaluateAll(e => new Set(e.map(x => x.closest('.tile'))).size) && !/still seeing|early evidence|laundry/i.test(t) && rows.every(x => x >= 44) && !/of 5\b|\/5/.test(t) && wants.every(r => r.test(t)), t)
        ok(`${what}: and starts at the top with its name in focus`, await p.evaluate(() => scrollY === 0 && document.activeElement.tagName === 'H1') && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        const first = a.locator('.lv-say').first(); await first.evaluate(e => e.scrollIntoView({ block: 'center' })); await first.click(); ok(`${what}: and one opens to what was recorded`, /\.\s*/.test(await a.locator('.lv-finding-in').innerText()) && await a.getByTestId('ins-all').count() === 1); await first.click()
        await shot(p, `${w}-${name}-${id}`)
        await openMore(p); const all = await a.innerText(); ok(`${what}: nothing still being checked is under More either`, !/still seeing|early evidence/i.test(all), all); const views = await a.getByTestId('ins-parts').locator('button').count()
        ok(`${what}: More adds the rest and at most five views`, await a.locator('.bl-list .lv-say').count() >= rows.length && views >= 2 && views <= 5, String(views))
        if (id === 'mind') ok(`${what}: and Bloom’s own time open isn’t passed off as the app used most`, !/most used app/.test(all), all)
        if (id === 'body') ok(`${what}: with exercise beside her usual week`, /exercise (as|than) usual/i.test(all), all)
        await shot(p, `${w}-${name}-${id}-more`)
      }
      const l = await openArea(p, 'synth')
      ok(`${what}: Synthesize has the link, drawn, under “Still checking”`, /Your mood tends to be better on days you do “Climbing”\./.test(await l.innerText()) && /Still checking/.test(await l.innerText()) && !/Keeps showing up/.test(await l.innerText()) && await l.locator('.bl-list .lv-say').count() <= 6, await l.innerText())
      ok(`${what}: and what it starts from is said once, with no track of steps`, await l.getByTestId('pattern-card').count() === new Set(await l.getByTestId('pattern-card').evaluateAll(e => e.map(x => x.dataset.driver))).size && !/Noticed|Held up/.test(await l.innerText()), await l.innerText())
      await l.locator('.lv-say').first().click(); ok(`${what}: with what might be behind it, its dates and how many of those days it is from`, /I’m still seeing whether this holds up\. Nov \d+ to Dec \d+: \d+ of \d+ days could be compared, \d+ with it and \d+ without\./.test(await l.innerText()), await l.innerText())
      await shot(p, `${w}-${name}-synth`)
      ok(`${what}: and it opens to its days`, await l.getByTestId('portrait-evidence').isVisible() && /When it didn’t fit/i.test(await l.innerText()))
      await p.getByTestId('ins-back').click(); ok(`${what}: Back is the front again`, await p.getByTestId('lv-synth').isVisible() && await p.getByTestId('ins-back').count() === 0)
      // Two deep, and back to where you were.
      await openArea(p, 'mind'); await openMore(p); const row = p.getByTestId('ins-view-screen'); await row.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(100); const y = await p.evaluate(() => scrollY)
      await row.click(); await p.getByTestId('lv-part-screen').waitFor(); await p.waitForTimeout(200)
      const top = await p.evaluate(() => scrollY); await p.getByTestId('ins-back').click(); await p.waitForTimeout(200)
      ok(`${what}: a view opens at its top, and Back returns to the same place in Mind`, top === 0 && Math.abs(await p.evaluate(() => scrollY) - y) <= 2 && await row.isVisible(), `${y} ${top} ${await p.evaluate(() => scrollY)}`)
    }
    if (name === 'long') { const g = await p.getByTestId('lv-go-goals').innerText(); ok(`${what}: Goals still names the goal and how much, never only that there was progress`, /Organic/.test(g) && /\dh/.test(g) && !/^Progress/m.test(g), g)
      await openArea(p, 'body'); await p.getByTestId('ins-back').click() }
    await p.context().close()
  }
}
// Days with nothing logged: one she wrote about afterwards, one like the others around it, and one with nothing to go on.
for (const w of WIDTHS) {
  const said = { ...rich, wellness_checkins: rich.wellness_checkins.filter(c => c.date !== key(5)).map(c => (c.id === 'm4-20' ? { ...c, note: 'Better now. Yesterday was awful, I cried a lot.' } : c)) }
  const p = await start(w, said), at = `${w[0]}px, a day not logged`, mind = await openArea(p, 'mind'), day = (i) => mind.locator(`[data-date="${key(i)}"]`)
  ok(`${at}: worked out from what she wrote the next day, and drawn as not logged`, /probably rough, not logged/.test(await day(5).getAttribute('aria-label')) && await day(5).evaluate(e => e.className === 'filled'), await day(5).getAttribute('aria-label'))
  await day(5).click(); const open = mind.getByTestId('day-open'), text = await open.innerText()
  ok(`${at}: opened, it says so and shows her words`, /Probably rough\. You didn’t log it\./.test(text) && /“Yesterday was awful, I cried a lot\.”/.test(text), text); await shot(p, `day-${w[0]}`)
  ok(`${at}: everything in it can be tapped and nothing runs off`, await open.getByRole('button').evaluateAll(b => b.length === 5 && b.every(e => e.getBoundingClientRect().height >= 44)) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await open.locator('[data-v="2"]').click(); await p.waitForTimeout(500)
  ok(`${at}: one tap corrects it, and it counts as logged from then on`, /You logged your mood as low\./.test(await open.innerText()) && /: low$/.test(await day(5).getAttribute('aria-label')), await open.innerText())
  await day(3).click(); ok(`${at}: a logged day tells what was recorded, by name`, /You logged/.test(await open.innerText()) && /Climbing/.test(await open.innerText()) && /Migraine/.test(await open.innerText()) && await open.getByRole('button').count() <= 1, await open.innerText())
  await p.context().close()
}
// Her own tasks and what she writes about, each with what may be behind it, grouped by colour.
for (const w of WIDTHS) {
  const p = await start(w, like), at = `${w[0]}px, tasks and writing`
  const over = await p.evaluate(() => { const h = document.querySelector('.bl-hub').getBoundingClientRect(), cx = h.x + h.width / 2, cy = h.y + h.height / 2, r = h.width / 2; return [...document.querySelectorAll('.bl-hit .pic i')].filter(e => { const b = e.getBoundingClientRect(), x = Math.max(b.left, Math.min(cx, b.right)), y = Math.max(b.top + 2, Math.min(cy, b.bottom - 2)); return Math.hypot(x - cx, y - cy) < r - 3 }).map(e => e.textContent) })
  ok(`${at}: Synthesize covers no word`, over.length === 0, over.join())
  ok(`${at}: each area is one soft shape`, await p.locator('.bl-shape .edge').count() === 3)
  const l = await openArea(p, 'synth'), card = (d) => l.locator(`[data-driver="${d}"]`)
  const from = await l.getByTestId('pattern-card').evaluateAll(e => e.map(x => x.dataset.driver)), heads = await l.innerText()
  ok(`${at}: it starts from who, what or where, never only that she wrote or did a lot`, from.some(d => /Mara/.test(d)) && !from.some(d => ['wrote', 'done'].includes(d)), from.join())
  ok(`${at}: a link in a joined-up one isn’t drawn again under it`, await l.getByTestId('chain').evaluateAll(c => c.length > 0) && !from.some(d => /exam/.test(d)), from.join())
  const force = await l.locator('.pattern-round').evaluateAll(e => e.map(x => [Number(x.dataset.force), x.offsetWidth])); ok(`${at}: a stronger one is bigger`, force.every(([f, s]) => force.every(([g, z]) => f <= g || s >= z)) && force[0][0] > 0, JSON.stringify(force))
  const chain = await l.getByTestId('chain').first().innerText(); ok(`${at}: links join up: the exam, a lower mood after it, less energy after that`, /exam[\s\S]*next day[\s\S]*Lower mood[\s\S]*next day[\s\S]*Less energy/i.test(chain), chain)
  await l.getByTestId('chain-pic').first().click(); ok(`${at}: opened, it shows the months it held and the days around it`, /Month by month: .*Nov yes/.test(await l.getByTestId('over-months').getAttribute('aria-label')) && /biggest next day/.test(await l.getByTestId('over-days').getAttribute('aria-label')))
  const why = await l.getByTestId('why').innerText()
  ok(`${at}: opened, it quotes what she wrote, and claims no cause`, /What you wrote\s+Worried about the qualifying exam again\./.test(why) && /Why, maybe/.test(why) && !/because|causes/i.test(why), why)
  ok(`${at}: nothing runs off the side`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await l.locator('.pattern-out').evaluateAll(e => e.every(x => x.scrollWidth <= x.clientWidth + 1)))
  await p.context().close()
}
// Something you planned once and kept is named, and so is a goal with something in it.
{
  const p = await start([390, 844], { ...thin, commitments: [{ id: 'g1', text: 'Grant application', date: key(2), done: true, cat: 'deadline', durationMins: 0 }], log: [{ id: 'k1', date: key(2), label: 'Grant application', storageKey: 'g1', ts: iso(2, 12) }] })
  await shot(p, '390-kept'); ok('and its name is in the blob', /Goals\s+Grant\s+applic/.test(await p.getByTestId('lv-go-goals').innerText()), await p.getByTestId('lv-go-goals').innerText())
  const g = await openArea(p, 'goals'); await g.locator('.lv-say').first().click(); const t = await g.innerText()
  ok('a finished commitment is named in Goals, with its day', /You finished “Grant application”\.\s+On Fri, Dec 18\./.test(t), t); await p.context().close()
}
// Motion, the keyboard, and what is read out.
{
  const b = await start([390, 844], full, { reducedMotion: 'reduce' })
  ok('with motion turned down nothing on the page moves', await b.getByTestId('study').evaluate(e => e.getAnimations({ subtree: true }).length === 0))
  // By keyboard.
  await b.getByTestId('lv-go-body').focus(); await b.keyboard.press('Tab')
  ok('Tab goes from blob to blob, with an outline', await b.evaluate(() => document.activeElement.dataset.testid === 'lv-go-goals' && getComputedStyle(document.activeElement).outlineStyle !== 'none'))
  await b.keyboard.press('Enter'); await b.waitForTimeout(200); ok('and Enter opens it', await b.getByTestId('ins-goals').isVisible())
  // The words a screen reader gets.
  await toFront(b); ok('each blob is read out with what it says', /^Body\. \w+, Migraine\.$/.test(await b.getByTestId('lv-go-body').getAttribute('aria-label')), await b.getByTestId('lv-go-body').getAttribute('aria-label'))
  for (const v of ['body', 'sleep', 'recent', 'state', 'screen', 'music', 'study', 'goals', 'time', 'skills', 'places', 'records']) { const view = await openView(b, v); ok(`${v} is behind its blob`, (await view.locator('.lv-part-in').innerText()).trim().length > 0 || v === 'music') }
  await b.context().close()
}
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
