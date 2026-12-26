// One photo to a food entry. Made-up meals, nights and places.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { transform } from 'esbuild'
import { photoFacts } from '../src/lib/photoFacts.js'
import { guessFood, guessSlot, placeAt, usualMeals } from '../src/lib/foodGuess.js'
import { SLOTS, mealOn } from '../src/lib/meals.js'
import { careFor, dayFacts } from '../src/lib/care.js'
import { calorieEstimate, mealEvidenceFromFood, photoRecord, photoState } from '../src/lib/foodIntake.js'

const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const woke = (...xs) => xs.map(wakeMs => ({ wakeMs }))
const bowl = { kind:'meal', name:'Chicken rice bowl', items:[], size:'meal', fits:['lunch','dinner'], shared:false, kcalLow:600, kcalHigh:850, sure:'high' }
const any = { ...bowl, fits:[] }
const ate = (id, slot, at, more = {}) => ({ id, food:'Something', slot, eatenAt:at, updatedAt:at, ...more })
const map = (...rows) => Object.fromEntries(rows.map(r => [r.id, r]))

// ── A photo file's own time and place ──
function jpeg({ when = '2026:12:18 13:12:05', zone = '', gps = null, le = true } = {}) {
  const b = new ArrayBuffer(600), v = new DataView(b), base = 12
  const u16 = (o, n) => v.setUint16(base + o, n, le), u32 = (o, n) => v.setUint32(base + o, n, le)
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(base + o + i, c.charCodeAt(0)))
  v.setUint16(0, 0xFFD8); v.setUint16(2, 0xFFE1); v.setUint16(4, 500)
  ;[0x45, 0x78, 0x69, 0x66, 0, 0].forEach((x, i) => v.setUint8(6 + i, x))
  str(0, le ? 'II' : 'MM'); u16(2, 42); u32(4, 8)
  const row = (o, tag, type, n, val) => { u16(o, tag); u16(o + 2, type); u32(o + 4, n); u32(o + 8, val) }
  u16(8, 2); row(10, 0x8769, 4, 1, 60); row(22, 0x8825, 4, 1, 120)
  u16(60, zone ? 2 : 1); row(62, 0x9003, 2, 20, 200); str(200, when)
  if (zone) { row(74, 0x9011, 2, 7, 230); str(230, zone) }
  if (gps) {
    u16(120, 4)
    row(122, 1, 2, 2, 0); str(130, gps[0] < 0 ? 'S' : 'N'); row(134, 2, 5, 3, 300)
    row(146, 3, 2, 2, 0); str(154, gps[1] < 0 ? 'W' : 'E'); row(158, 4, 5, 3, 340)
    gps.forEach((x, k) => { const a = Math.abs(x), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 6000)
      ;[[d, 1], [m, 1], [s, 100]].forEach(([p, q], i) => { u32(300 + k * 40 + i * 8, p); u32(304 + k * 40 + i * 8, q) }) })
  }
  return b
}
for (const le of [true, false]) {
  assert.equal(photoFacts(jpeg({ le })).takenAt, T(18, 13, 12) + 5000)
  const f = photoFacts(jpeg({ le, gps:[10.5123, -20.2541] }))
  assert.ok(Math.abs(f.lat - 10.5123) < 1e-4 && Math.abs(f.lng + 20.2541) < 1e-4, JSON.stringify(f))
}
assert.equal(photoFacts(jpeg({ zone:'-06:00' })).takenAt, Date.parse('2026-12-18T19:12:05Z'))
assert.deepEqual(photoFacts(new ArrayBuffer(40)), { takenAt:null, lat:null, lng:null })
assert.equal(photoFacts(jpeg({ when:'0000:00:00 00:00:00' })).takenAt, null)
assert.equal(photoFacts(jpeg().slice(0, 90)).takenAt, null)

// ── Which meal: from waking, not from the clock ──
const slot = (o) => guessSlot(o).slot
assert.equal(slot({ at:T(18, 8), nights:woke(T(18, 7)), read:any }), 'breakfast')
assert.equal(slot({ at:T(18, 12, 30), nights:woke(T(18, 7)), read:any }), 'lunch')
assert.equal(slot({ at:T(18, 18, 30), nights:woke(T(18, 7)), read:any }), 'dinner')
assert.equal(slot({ at:T(18, 14), nights:woke(T(18, 13)), read:any }), 'breakfast', 'up at 1 PM: the first food is breakfast')
assert.equal(slot({ at:T(18, 18, 30), nights:woke(T(18, 13)), read:any }), 'lunch', 'up at 1 PM: 6:30 PM is lunch')
assert.equal(slot({ at:T(19, 0, 15), nights:woke(T(18, 13)), read:any }), 'dinner', 'past midnight is still that day')
// Never the clock alone.
assert.equal(slot({ at:T(18, 12, 30), read:any }), 'meal')
assert.equal(slot({ at:T(18, 12, 30), read:bowl }), 'lunch', 'the clock and the food')
// What is already logged since waking.
assert.equal(slot({ at:T(18, 11), nights:woke(T(18, 7)), read:any, entries:map(ate('a', 'breakfast', T(18, 8))) }), 'lunch')
assert.notEqual(slot({ at:T(18, 14), nights:woke(T(18, 7)), read:any, entries:map(ate('a', 'lunch', T(18, 12))) }), 'lunch')
assert.equal(slot({ at:T(18, 12, 40), nights:woke(T(18, 7)), read:any, entries:map(ate('a', 'lunch', T(18, 12, 20))) }), 'lunch', 'a second plate at the same sitting')
assert.equal(slot({ at:T(18, 12), nights:woke(T(18, 7)), read:any, entries:map(ate('y', 'lunch', T(17, 12))) }), 'lunch', 'yesterday’s doesn’t count')
// The food.
assert.equal(slot({ at:T(18, 15), nights:woke(T(18, 7)), read:{ ...any, size:'snack' } }), 'snack')
assert.equal(slot({ at:T(18, 10, 15), nights:woke(T(18, 7)), read:{ ...any, fits:['breakfast'] } }), 'breakfast')
// Your own usual: lunch 8 hours after waking, on three days, beats the general rule.
const late = map(...[14, 15, 16].flatMap(d => [ate('l' + d, 'lunch', T(d, 15)), ate('b' + d, 'breakfast', T(d, 10)), ate('d' + d, 'dinner', T(d, 21))]))
const mornings = woke(T(14, 7), T(15, 7), T(16, 7), T(18, 7))
assert.equal(usualMeals(late, mornings).lunch.since, 8)
const g = guessSlot({ at:T(18, 15), nights:mornings, entries:late, read:any })
assert.equal(g.slot, 'lunch'); assert.ok(g.clues.includes('usual') && g.sure)

// ── Where ──
const stops = [{ name:'Test Cafe', kind:'food', lat:10, lng:20, start:T(18, 12), end:T(18, 13), lastAt:T(18, 13) }, { trip:true, name:'', start:T(18, 13), end:T(18, 13, 20) }, { name:'Home', kind:'home', lat:11, lng:21, start:T(18, 13, 20), end:null, lastAt:T(18, 14) }]
assert.equal(placeAt({ at:T(18, 12, 30), stops })?.name, 'Test Cafe')
assert.equal(placeAt({ at:T(18, 13, 10), stops }), null, 'on the way')
assert.deepEqual(placeAt({ at:T(18, 14, 10), stops }), { name:'Home', kind:'home' })
assert.equal(placeAt({ at:T(18, 14, 30), stops })?.near, true, 'half an hour since the last check-in: near')
for (const at of [T(18, 14, 50), T(18, 17), T(19, 9)]) assert.equal(placeAt({ at, stops }), null, 'a stale check-in says nothing')
assert.equal(placeAt({ at:T(17, 14, 10), stops }), null, 'nor about another day')
assert.equal(placeAt({ at:T(18, 19), lat:10.0003, lng:20, stops })?.name, 'Test Cafe', 'the photo’s own place wins')
assert.equal(placeAt({ at:T(18, 19), lat:50, lng:50, stops }), null, 'somewhere unknown is not Home')

// ── The whole entry ──
const base = { id:'p', addedAt:T(18, 20), nights:woke(T(18, 7)), stops }
let e = guessFood({ ...base, read:bowl, facts:{ takenAt:T(18, 12, 30) } })
assert.deepEqual([e.food, e.slot, e.eatenAt, e.place, e.timeFrom, e.nutrition?.kcal], ['Chicken rice bowl', 'lunch', T(18, 12, 30), 'Test Cafe', 'photo', [600, 850]], 'an old photo lands at its own time')
const rec = photoRecord(e, { now:T(18, 20) })
assert.deepEqual([photoState(rec), rec.inferred, rec.amount, rec.servings], ['eaten', true, undefined, null], 'worked out, and no portion claimed')
assert.equal(calorieEstimate(rec), null, 'a photo’s range is never the label’s number')
assert.equal(guessFood({ ...base, read:{ ...bowl, kcalLow:200, kcalHigh:900 }, facts:{ takenAt:T(18, 12) } }).nutrition, null, 'too wide to say anything')
assert.equal(guessFood({ ...base, read:bowl, source:'camera' }).timeFrom, 'camera')
for (const facts of [{}, { takenAt:T(19, 9) }]) {
  e = guessFood({ ...base, read:bowl, facts })
  assert.deepEqual([e.timeFrom, e.eatenAt, e.place, e.slot], ['added', null, '', 'meal'], 'no known time: no place, no meal type, not counted')
}
for (const kind of ['package', 'ingredients', 'menu', 'shelf', 'screenshot', 'shared', 'unsure']) {
  e = guessFood({ ...base, read:kind === 'shared' ? { ...bowl, shared:true } : kind === 'unsure' ? { ...bowl, sure:'low' } : { ...bowl, kind }, facts:{ takenAt:T(18, 12, 30) } })
  assert.deepEqual([e.eatenAt, photoState(photoRecord(e, { now:T(18, 20) })), !!e.nutrition], [null, 'ask', kind === 'package'], kind)
}
for (const read of [null, { ...bowl, kind:'none', name:'' }]) {
  const r = photoRecord(guessFood({ ...base, read, facts:{ takenAt:T(18, 12) } }), { now:T(18, 20) })
  assert.deepEqual([photoState(r), r.eatenAt, r.foodNameMissing], ['unread', null, true])
}
// Only what you settled teaches Bloom your usual times.
assert.equal(usualMeals(map(...[14, 15, 16].map(d => ate('x' + d, 'lunch', T(d, 15), { inferred:true, checked:[] }))), mornings).lunch.n, 0)
assert.equal(usualMeals(map(...[14, 15, 16].map(d => ate('x' + d, 'lunch', T(d, 15), { inferred:true, checked:['slot'] }))), mornings).lunch.n, 3)
// Meal reminders: a photo not settled is neither a meal nor a missing one.
const LUNCH = SLOTS.find(s => s.id === 'lunch'), all = () => true, texts = r => mealEvidenceFromFood(map(r), all)
const open_ = photoRecord({ ...guessFood({ ...base, read:{ ...bowl, kind:'package' }, facts:{ takenAt:T(18, 12, 30) } }) }, { now:T(18, 20) })
assert.deepEqual([mealOn(LUNCH, [], texts(open_)).had, mealOn(LUNCH, [], texts(open_)).unsure], [false, true])
for (const answer of ['no', 'notyet']) assert.equal(texts({ ...open_, answer }).length, 0, 'answered: it says nothing about a meal')
assert.equal(mealOn(LUNCH, [], texts({ ...rec, slot:'meal' })).had, true, 'a meal of no named kind at lunchtime')
const askAt = (r) => careFor({ today:'2026-12-18', now:T(18, 14), todayFacts:dayFacts({ date:'2026-12-18', texts:texts(r), now:T(18, 14) }) })
assert.equal(askAt(open_), null); assert.equal(askAt({ ...open_, answer:'no' })?.slot, 'lunch')
// A name you corrected is used the next time.
assert.equal(usualMeals(map(...[1, 2, 3].map(h => ate('h' + h, 'lunch', T(14, 12 + h)))), mornings).lunch.n, 1, 'three on one day are one day')
const fixed = { ...rec, id:'old', food:'Burrito bowl', checked:['food'] }
for (const no of [{ ...fixed, checked:[] }, { ...fixed, eatenAt:null }]) assert.equal(guessFood({ ...base, read:bowl, entries:map(no) }).food, 'Chicken rice bowl', 'only a name you corrected on something you ate')
assert.equal(photoState({ ...rec, eatenAt:null, maybe:'x' }), 'same')
assert.equal(guessFood({ ...base, read:bowl, entries:map(fixed) }).food, 'Burrito bowl')

// ── The server's reader, with the network stood in for ──
const src = readFileSync(new URL('../supabase/functions/parse-meal/index.ts', import.meta.url), 'utf8')
const { code } = await transform(src, { loader:'ts', format:'esm' })
let handler, who = '{"id":"00000000-0000-4000-8000-000000000001"}', quota = () => new Response('true'), reply = '', sent = [], env = {}, status = 200
const logged = []; for (const k of ['log', 'error', 'warn']) { const was = console[k]; console[k] = (...a) => { logged.push(a.join(' ')); was(...a) } }
globalThis.Deno = { env:{ get:k => env[k] }, serve:f => { handler = f } }
const realFetch = globalThis.fetch
globalThis.fetch = async (url, o) => {
  if (String(url).includes('/auth/')) return new Response(who || '{}', { status:who ? 200 : 401 })
  if (String(url).includes('/rpc/')) return quota()
  sent.push(JSON.parse(o.body))
  if (status !== 200) return new Response('provider words about the photo', { status })
  return new Response(JSON.stringify({ choices:[{ message:{ content:reply } }] }))
}
const load = async (vars) => {
  env = vars
  const file = new URL(`./.parseMeal.${Math.random().toString(36).slice(2)}.tmp.mjs`, import.meta.url)
  writeFileSync(file, code); try { await import(file.href) } finally { rmSync(file) }
}
const VARS = { CLOUDFLARE_AI_TOKEN:'k', CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32), SUPABASE_URL:'http://x', SUPABASE_ANON_KEY:'a', SUPABASE_SERVICE_ROLE_KEY:'s' }
const seg = (m, ...d) => [0xff, m, 0, d.length + 2, ...d]
const pic = (...extra) => Buffer.from([0xff, 0xd8, ...seg(0xe0, 74, 70, 73, 70, 0), ...extra.flat(), ...seg(0xda, 1), ...Array(100).fill(7), 0xff, 0xd9]).toString('base64')
const good = pic()
const call = async (body, method = 'POST') => { const r = await handler(new Request('http://x', { method, ...(method === 'POST' ? { body:JSON.stringify(body) } : {}) })); return [r.status, await r.json()] }
// Off without its key: nothing is read or sent on.
for (const vars of [{ ...VARS, CLOUDFLARE_AI_TOKEN:'' }, { ...VARS, CLOUDFLARE_ACCOUNT_ID:'' }, { ...VARS, SUPABASE_SERVICE_ROLE_KEY:'' }]) {
  await load(vars)
  assert.deepEqual(await call(null, 'GET'), [200, { available:false }]); assert.equal((await call({ image:good }))[0], 503)
}
assert.equal(sent.length, 0)
await load(VARS)
assert.deepEqual(await call(null, 'GET'), [200, { available:true }])
reply = JSON.stringify({ kind:'meal', name:'  Rice   bowl ', items:[{ name:'Rice', amount:'1 cup' }, {}], size:'huge', fits:['lunch', 'tea'], shared:true, portion:' 1  bowl ', kcalLow:900, kcalHigh:'600', nutrients:{ protein:'20', fiber:3.14, sodium:-1, junk:4, caffeine:null }, sure:'yes', extra:1 })
assert.deepEqual(await call({ image:good }), [200, { kind:'meal', name:'Rice bowl', items:[{ name:'Rice', amount:'1 cup' }], size:'meal', fits:['lunch'], shared:true, portion:'1 bowl', kcalLow:600, kcalHigh:900, nutrients:{ protein:20, fiber:3.1 }, sure:'low' }])
assert.equal(sent[0].messages[0].content[1].image_url.url, 'data:image/jpeg;base64,' + good)
reply = '{"kind":"meal","kcalLow":500}'
assert.deepEqual((await call({ image:good }))[1].kcalHigh, 0, 'half a range is no range')
// A word instead of a photo: only the words go, as a quoted string.
sent = []; reply = '{"kind":"meal","name":"Black coffee","portion":"1 cup","kcalLow":0,"kcalHigh":5,"nutrients":{"caffeine":95},"sure":"high"}'
let coffee = await call({ food:'  black\n coffee " ' })
assert.deepEqual([coffee[0], coffee[1].kcalHigh, coffee[1].nutrients.caffeine, sent[0].messages[0].content.length], [200, 5, 95, 1])
assert.ok(sent[0].messages[0].content[0].text.endsWith(JSON.stringify('black coffee "')))
sent = []
for (const body of [{ food:'x'.repeat(101) }, { food:'toast', image:good }, { food:'  ' }, { food:7 }]) assert.equal((await call(body))[0], 400)
sent = []
// Only a plain JPEG with no camera details, from someone signed in, within a count that could be checked.
for (const image of [undefined, 7, 'aaaa', 'not base64!', 'data:image/jpeg;base64,' + good, pic(seg(0xe1, 69, 120)), pic(seg(0xfe, 65)), Buffer.from('\x89PNG' + 'x'.repeat(200), 'latin1').toString('base64')]) assert.equal((await call({ image }))[0], 400, String(image).slice(0, 30))
assert.equal((await call({ image:'A'.repeat(2_000_004) }))[0], 413)
for (const w of ['', '{}', '{"id":"u"}', 'null']) { who = w; assert.equal((await call({ image:good }))[0], 401) }
who = '{"id":"00000000-0000-4000-8000-000000000001"}'
for (const q of [() => new Response('false'), () => new Response('no', { status:404 }), () => { throw new Error('down') }]) { quota = q; assert.equal((await call({ image:good }))[0], 429, 'no count, no reading') }
assert.equal(sent.length, 0, 'none of those reached the reader')
quota = () => new Response('true')
for (const s of [400, 403, 429, 500]) { status = s; const r = await call({ image:good }); assert.equal(r[0], 502); assert.ok(!JSON.stringify(r).includes('provider words')) }
status = 200; reply = 'Private words from the photo'
assert.ok(!JSON.stringify(await call({ image:good })).includes('Private')); assert.ok(!/Private|provider words/.test(logged.join()), 'nothing about a photo is logged')
globalThis.fetch = realFetch
console.log('Food from a photo: time, meal, place, eaten or not, corrections and the reader all passed')
