// The Assistant, receipts and food go to one place only: Gemma on Cloudflare,
// which says it doesn't train on what's sent. Nothing may fall back elsewhere.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { transformSync } from 'esbuild'

const VARS = { SUPABASE_URL:'http://db', SUPABASE_ANON_KEY:'anon', SUPABASE_SERVICE_ROLE_KEY:'s', GEMINI_API_KEY:'old' }
let door = [{ url:'https://door.example', key:'secret-token' }], env, handler, asked = [], status = 200, answer = '{}', finish = 'stop', logged = []
globalThis.Deno = { env:{ get:(k) => env[k] }, serve:(f) => { handler = f } }
console.error = (...a) => logged.push(a.join(' '))
globalThis.fetch = async (url, o = {}) => {
  url = String(url)
  if (url.startsWith('http://db/rest/v1/ai_door')) return new Response(JSON.stringify(door))
  if (url.startsWith('http://db/auth')) return new Response('{"id":"u1"}')
  if (url.startsWith('http://db/')) return new Response('true')
  asked.push({ url, auth:o.headers?.Authorization, body:JSON.parse(o.body) })
  if (status !== 200) return new Response('echo of the private words', { status })
  return new Response(JSON.stringify({ choices:[{ message:{ content:answer }, finish_reason:finish }] }))
}
const load = async (name, vars = VARS) => {
  env = vars
  const src = readFileSync(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url), 'utf8')
  assert.ok(!/generativelanguage|GEMINI|groq/i.test(src), name + ' has no other AI in it')
  const js = transformSync(src, { loader:'ts', format:'esm' }).code.replace(/import \{ createClient \} from ["']npm:[^"']+["'];?/, 'const createClient = () => ({});')
  const file = new URL(`./.${name}.${Math.random().toString(36).slice(2)}.tmp.mjs`, import.meta.url)
  writeFileSync(file, js); try { await import(file.href) } finally { rmSync(file) }
}
const call = async (body) => { asked = []; const r = await handler(new Request('http://x', { method:'POST', body:JSON.stringify(body) })); return [r.status, await r.json()] }
const block = (name) => { const s = readFileSync(new URL(`../supabase/functions/${name}/index.ts`, import.meta.url), 'utf8'); const i = s.indexOf('// ── The AI:'); return s.slice(i, s.indexOf('\n}\n', i)) }
assert.ok(block('parse-event').length > 500)
assert.equal(block('parse-event'), block('parse-receipt')); assert.equal(block('parse-event'), block('parse-meal'))

const rightPlace = (pictures) => {
  assert.equal(asked.length, 1, 'asked once')
  const { url, auth, body } = asked[0]
  assert.equal(url, 'https://door.example')
  assert.equal(auth, 'Bearer secret-token')
  assert.equal(body.chat_template_kwargs.enable_thinking, false)
  assert.deepEqual(body.messages[0].content.slice(1).map(c => c.image_url.url), pictures)
}
const failsQuietly = async (body) => {
  for (const s of [400, 401, 403, 404, 429, 500, 503]) {
    status = s; const [code, r] = await call(body)
    assert.ok(code >= 500, String(s)); assert.equal(asked.length, 1, 'no second place is tried'); assert.ok(!JSON.stringify(r).includes('private words'))
  }
  status = 200; answer = 'private words, not JSON'
  assert.ok(!JSON.stringify(await call(body)).includes('private words'))
}

await load('parse-event')
answer = '```json\n{"summary":"One","actions":[{"kind":"create","title":"Dentist","date":"2026-12-28","time":"14:00"}]}\n```'
let r = await call({ command:'dentist monday at 2', today:'2026-12-26', images:[{ data:'AAAA', mimeType:'image/png' }], documents:[{ name:'a.pdf', text:'Quiz 1 | Sep 15' }] })
assert.equal(r[0], 200); assert.equal(r[1].actions[0].title, 'Dentist')
rightPlace(['data:image/png;base64,AAAA'])
assert.ok(asked[0].body.messages[0].content[0].text.includes('Quiz 1 | Sep 15'))
r = await call({ command:'x', documents:[{ name:'a.pdf', mimeType:'application/pdf', data:'JVBE' }] })
assert.equal(r[0], 400); assert.equal(asked.length, 0, 'a PDF file is never sent on')
answer = '{"summary":"x","actions":[{'; finish = 'length'
assert.equal((await call({ command:'x' }))[0], 422); finish = 'stop'
await failsQuietly({ command:'x' })

// Days in plain words are worked out by the code, even when the AI gets them wrong.
const dayOf = async (today, nowTime, command, act) => {
  answer = JSON.stringify({ summary:'On the wrong day, Dec 28', actions:[{ kind:'create', title:'It', date:'2026-12-28', taskId:'t', ...act }] })
  return (await call({ command, today, nowTime, tasks:[{ id:'t', title:'Old one' }] }))[1]
}
for (const [today, now, words, want] of [
  ['2026-12-26', '15:00', 'friday at noon', '2027-01-01'], ['2026-12-26', '15:00', 'on Thurs morning', '2026-12-31'], ['2026-12-26', '15:00', 'saturday 5pm', '2027-01-02'],
  ['2026-12-26', '15:00', 'next thursday 9am', '2026-12-31'], ['2026-12-26', '15:00', 'next sunday', '2027-01-03'], ['2026-12-29', '10:00', 'next monday', '2027-01-04'], ['2026-12-29', '10:00', 'next thursday', '2027-01-07'],
  ['2026-12-27', '10:00', 'next monday', '2026-12-28'], ['2026-12-26', '15:00', 'tmrw night', '2026-12-27'], ['2026-12-26', '00:40', 'tomorrow at 11am', '2026-12-26'], ['2026-12-26', '00:40', 'tonight', '2026-12-25'], ['2026-12-31', '15:00', 'tomorrow', '2027-01-01'],
  // A real date, or words the code doesn't know, stay as the AI read them.
  ['2026-12-26', '15:00', 'Mon Dec 28', '2026-12-28'], ['2026-12-26', '15:00', 'the last week of December', '2026-12-28'],
  ['2026-12-26', '15:00', 'in two days on wednesday', '2026-12-30'], ['2026-12-26', '15:00', 'in three days', '2026-12-29'], ['2026-12-26', '15:00', 'in a week', '2027-01-02'], ['2026-12-26', '15:00', 'in 2 weeks', '2027-01-09'],
]) for (const kind of ['create', 'reschedule']) {
  const got = await dayOf(today, now, 'do it ' + words, { kind, dateFrom:words })
  assert.equal(got.actions[0].date, want, `${kind} "${words}" said ${today} ${now}`)
  if (want !== '2026-12-28') assert.ok(!got.summary.includes('Dec 28'), 'the summary names the right day')
}
assert.equal((await dayOf('2026-12-26', '15:00', 'plan this', { dateFrom:'friday' })).actions[0].date, '2026-12-28', 'words that weren’t typed are left alone')
assert.equal((await dayOf('2026-12-26', '15:00', 'yoga tuesdays and thursdays', { dateFrom:'tuesdays and thursdays', repeat:{ freq:'weekly', days:['tuesday', 'thursday'] } })).actions[0].date, '2026-12-29')
for (const [words, from, to, start, end] of [['from friday to the following tuesday', 'friday', 'the following tuesday', '2027-01-01', '2027-01-05'], ['away monday through friday', 'monday', 'friday', '2026-12-28', '2027-01-01']]) {
  const e = (await dayOf('2026-12-26', '15:00', words, { kind:'event', date:'2026-12-27', endDate:'2026-12-31', dateFrom:from, endFrom:to })).actions[0]
  assert.deepEqual([e.startDate, e.endDate, 'endFrom' in e], [start, end, false])
}

// "00:00, no length" read off a file means no time was given.
answer = JSON.stringify({ summary:'', actions:[{ kind:'create', title:'Quiz', date:'2027-01-20', time:'00:00', dateFrom:'Jan 20' }, { kind:'create', title:'Party', date:'2027-01-20', time:'00:00', durationMins:60, dateFrom:'Jan 20' }] })
assert.deepEqual((await call({ today:'2026-12-26', documents:[{ name:'a', text:'Quiz Jan 20' }] }))[1].actions.map(a => a.time), ['', '00:00'])

// One part of a long file comes back as notes, whole ones only when it was cut short.
answer = JSON.stringify({ notes:['p. 12: Quiz 1, Wed Jan 20', ' '] })
assert.deepEqual((await call({ read:'pages 11 to 15', command:'', documents:[{ name:'a', text:'picture 1: page 11' }], images:[{ data:'AAAA' }] }))[1], { notes:['p. 12: Quiz 1, Wed Jan 20'] })

await load('parse-receipt')
answer = '{"vendor":"Ace","date":"12/20/2026","total":"$14.50","lineItems":[{"name":"Tape","amount":4}]}'
r = await call({ image:'BBBB', today:'2026-12-26' })
assert.deepEqual([r[0], r[1].vendor, r[1].date, r[1].total, r[1].lineItems], [200, 'Ace', '2026-12-20', 14.5, [{ name:'Tape', amount:4 }]])
rightPlace(['data:image/jpeg;base64,BBBB'])
await failsQuietly({ image:'BBBB' })

for (const name of ['parse-event', 'parse-receipt', 'parse-meal']) for (const d of [[], [{ url:'', key:'k' }], { message:'no such table' }]) {
  door = d; await load(name); assert.equal((await call({ command:'x', image:'BBBB' }))[0], 503); assert.equal(asked.length, 0)
}
// The Worker lets in only the key whose hash it holds, and runs only Gemma.
const { default: worker } = await import('../cloudflare/bloom-ai.js')
const { createHash } = await import('node:crypto')
let ran = [], fails = ''
const wenv = { KEY_HASH:createHash('sha256').update('secret-token').digest('hex'), AI:{ run:async (m, a) => { ran.push(m); if (fails) throw new Error(fails); return { got:a } } } }
const knock = (key, body = '{"messages":[]}') => worker.fetch(new Request('http://w', { method:'POST', headers:key ? { authorization:'Bearer ' + key } : {}, body }), wenv)
for (const k of ['', 'wrong', wenv.KEY_HASH]) assert.equal((await knock(k)).status, 401)
assert.equal(ran.length, 0)
assert.equal((await worker.fetch(new Request('http://w'), wenv)).status, 404)
assert.deepEqual(await (await knock('secret-token', '{"model":"other","x":1}')).json(), { got:{ model:'other', x:1 } }); assert.match(ran[0], /gemma/)
fails = '3036: You have used up your daily free allocation'; assert.equal((await knock('secret-token')).status, 429)
fails = 'could not generate'; assert.equal((await knock('secret-token')).status, 502)
assert.ok(!/private|secret-token/.test(logged.join()), 'nothing sent or said is logged')
console.log('One private AI for the Assistant, receipts and food: all passed')
