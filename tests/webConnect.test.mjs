// Connecting websites from one pasted key (supabase/functions/web-connect),
// and what is said about each device (lib/web.js).
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { thisDevice, dnsAddress, lastHeard, lastReport, webStatusWith } from '../src/lib/web.js'

const VARS = { SUPABASE_URL: 'http://db', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 's' }
let handler, signedIn, had, profiles, listStatus, logs, saved, made
globalThis.Deno = { env: { get: k => VARS[k] }, serve: f => { handler = f } }
const J = (b, status = 200) => new Response(JSON.stringify(b), { status })
globalThis.fetch = async (url, o = {}) => {
  url = String(url)
  if (url.startsWith('http://db/auth')) return signedIn ? J({ id: 'u1' }) : J({}, 401)
  if (url.startsWith('http://db/rest')) { if (o.method === 'POST') { saved = JSON.parse(o.body); return new Response(null, { status: 201 }) } assert.match(url, /user_id=eq\.u1/); return J(had) }
  if (url === 'https://api.nextdns.io/profiles') {
    assert.equal(o.headers['X-Api-Key'], 'goodkey123')
    if (o.method === 'POST') { made = JSON.parse(o.body); return J({ data: { id: 'new123' } }) }
    return J({ data: profiles }, listStatus)
  }
  if (/\/settings\/logs$/.test(url)) return logs ? J({ data: logs }) : J({}, 404)
  throw new Error('unexpected ' + url)
}
const tmp = new URL('./.web-connect.tmp.mjs', import.meta.url)
writeFileSync(tmp, transformSync(readFileSync(new URL('../supabase/functions/web-connect/index.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm' }).code)
try { await import(tmp.href) } finally { rmSync(tmp) }
const fresh = () => { signedIn = true; had = []; profiles = [{ id: 'abc123', name: 'Home' }]; listStatus = 200; logs = { enabled: true }; saved = null; made = null }
const post = async (body) => { const r = await handler(new Request('http://x', { method: 'POST', body: JSON.stringify(body) })); return [r.status, await r.json()] }
const apiKey = 'goodkey123'

fresh(); assert.deepEqual(await post({ apiKey }), [200, { profileId: 'abc123', logsOff: false }])
assert.deepEqual([saved.user_id, saved.profile_id, saved.api_key, saved.cursor_at], ['u1', 'abc123', apiKey, null])
fresh(); signedIn = false; assert.equal((await post({ apiKey }))[0], 401); assert.equal(saved, null)
fresh(); assert.equal((await post({ apiKey: 'a whole paragraph pasted' }))[0], 400); assert.equal(saved, null)
fresh(); listStatus = 403; { const [s, r] = await post({ apiKey }); assert.equal(s, 400); assert.match(r.error, /didn’t accept that key/); assert.ok(!JSON.stringify(r).includes(apiKey)); assert.equal(saved, null) }
// None: one is made. Several: asked, and nothing saved until it is answered.
fresh(); profiles = []; assert.equal((await post({ apiKey }))[1].profileId, 'new123'); assert.deepEqual(made, { name: 'Bloom' })
fresh(); profiles = [{ id: 'abc123', name: 'Home' }, { id: 'def456', name: null }]
assert.deepEqual((await post({ apiKey }))[1], { choose: [{ id: 'abc123', name: 'Home' }, { id: 'def456', name: 'def456' }] }); assert.equal(saved, null)
assert.equal((await post({ apiKey, profileId: 'def456' }))[1].profileId, 'def456')
assert.equal((await post({ apiKey, profileId: 'zzz999' }))[0], 400)
// A new key for the one in use keeps its place in the log.
had = [{ profile_id: 'def456' }]; saved = null
assert.equal((await post({ apiKey }))[1].profileId, 'def456'); assert.ok(!('cursor_at' in saved))
fresh(); logs = { enabled: false }; assert.equal((await post({ apiKey }))[1].logsOff, true)
fresh(); logs = null; assert.equal((await post({ apiKey }))[1].logsOff, false)

// The settings profile.
const get = async (q) => { const r = await handler(new Request('http://x/?' + q)); return [r.status, r.headers.get('content-type'), await r.text()] }
const [s, type, xml] = await get('id=abc123&name=' + encodeURIComponent('Viv’s <Mac> & co'))
assert.equal(s, 200); assert.equal(type, 'application/x-apple-aspen-config')
assert.ok(xml.includes('<string>https://dns.nextdns.io/abc123/Viv%E2%80%99s%20%3CMac%3E%20%26%20co</string>'))
assert.ok(!xml.includes('<Mac>')); assert.ok(xml.includes('com.apple.dnsSettings.managed'))
if (process.env.PROFILE_OUT) writeFileSync(process.env.PROFILE_OUT, xml)
assert.equal((await get('id=abc123&name=' + encodeURIComponent('Viv’s <Mac> & co')))[2], xml, 'the same again, so it replaces itself')
assert.equal((await get('id=../evil&name=x'))[0], 400); assert.equal((await get('id=abc123'))[0], 400)

// Devices.
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
assert.equal(thisDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5).kind, 'iPhone')
assert.equal(thisDevice(mac, 0).kind, 'Mac'); assert.equal(thisDevice(mac, 5).kind, 'iPad')
assert.deepEqual(thisDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10), { kind: 'computer', name: 'Laptop' })
assert.equal(dnsAddress('abc123', 'My Laptop'), 'https://dns.nextdns.io/abc123/My%20Laptop')
const now = new Date(2026, 11, 26, 9, 0).getTime(), day = 86400000
assert.deepEqual(lastHeard(now - 5 * 60000, now), { quiet: false, words: 'Seen in the last hour' })
assert.deepEqual(lastHeard(now - 12 * day, now), { quiet: true, words: 'Last seen Dec 14' })
assert.deepEqual([5 / 60, 3, 288].map(h => lastReport(now - h * 3600000, now)), ['Last report within the hour', 'Last report 3 h ago', 'Last report Dec 14'])
const src = { last_ok: new Date(now).toISOString() }
assert.equal(webStatusWith(src, [{ name: 'Laptop', at: now }, { name: 'iPhone', at: now - 6 * day }], now).word, 'No reports from iPhone for 6 days')
// Longer than that, while another still reports, it was turned off: nothing is wrong.
assert.equal(webStatusWith(src, [{ name: 'Laptop', at: now }, { name: 'iPhone', at: now - 12 * day }], now).word, 'Connected')
assert.equal(webStatusWith(src, [{ name: 'iPhone', at: now - 12 * day }], now).word, 'No reports from iPhone for 12 days')
assert.equal(webStatusWith(src, [{ name: 'iPad', at: now - 5.5 * day }, { name: 'iPhone', at: now - 12 * day }], now).word, '2 devices haven’t reported for 5 days')
assert.equal(webStatusWith(src, [{ name: 'Laptop', at: now }, { name: '', at: now - 12 * day }], now).word, 'Connected')
assert.equal(webStatusWith({ last_error: 'NextDNS answered 403' }, [{ name: 'iPhone', at: 0 }], now).tone, 'bad')
assert.equal(webStatusWith(null, null).word, 'Not connected')
console.log('webConnect: all passed')
