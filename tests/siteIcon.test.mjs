// A site's own icon (supabase/functions/site-icon), and picking an app's (lib/appIcons.js).
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { transformSync } from 'esbuild'
import { pickApp, knownIcon } from '../src/lib/appIcons.js'
import { coverFor, coverFailed } from '../src/lib/coverLookup.js'

let handler, signedIn = true, log = ['nature.com', 'plain.org', 'none.org', 'sly.com'], web = {}, asked = []
globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: 'http://db', SUPABASE_ANON_KEY: 'anon' })[k] }, serve: f => { handler = f } }
globalThis.fetch = async (url) => {
  url = String(url)
  if (url.startsWith('http://db/auth')) return new Response('{}', { status: signedIn ? 200 : 401 })
  if (url.startsWith('http://db/rest')) { const r = /root=eq\.([^&]+)/.exec(url)[1]; return new Response(JSON.stringify(log.includes(r) ? [{ root: r }] : [])) }
  asked.push(url)
  const hit = web[url]
  return hit ? (hit.to ? new Response(null, { status: 302, headers: { location: hit.to } }) : new Response(hit)) : new Response('no', { status: 404 })
}
const tmp = new URL('./.site-icon.tmp.mjs', import.meta.url)
writeFileSync(tmp, transformSync(readFileSync(new URL('../supabase/functions/site-icon/index.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm' }).code)
try { await import(tmp.href) } finally { rmSync(tmp) }
const get = async (site) => { asked = []; const r = await handler(new Request('http://x/?site=' + encodeURIComponent(site))); return [r.status, await r.json()] }
const png = (n) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, n]), url = (n, t = 'image/png') => `data:${t};base64,${Buffer.from(png(n)).toString('base64')}`

web = { 'https://nature.com/': { to: 'https://www.nature.com/' }, 'https://www.nature.com/': '<link rel="icon" sizes="32x32" href="/s.png"><link href=\'https://cdn.nature.com/big.png?a=1&amp;b=2\' rel="apple-touch-icon">', 'https://www.nature.com/s.png': png(1), 'https://cdn.nature.com/big.png?a=1&b=2': png(2) }
assert.deepEqual(await get('nature.com'), [200, { icon: url(2) }], 'the home screen one, on another host, after a redirect')
delete web['https://cdn.nature.com/big.png?a=1&b=2']
assert.deepEqual(await get('nature.com'), [200, { icon: url(1) }], 'the next when that is gone')
web = { 'https://plain.org/apple-touch-icon.png': '<html>not here</html>', 'https://plain.org/favicon.ico': png(3) }
assert.deepEqual(await get('plain.org'), [200, { icon: url(3) }], 'a page is not a picture')
assert.deepEqual(await get('none.org'), [200, { icon: null }])
// Never anywhere private, nor outside the log.
web = { 'https://sly.com/': { to: 'https://169.254.169.254/' }, 'https://sly.com/favicon.ico': { to: 'http://sly.com/x' }, 'https://sly.com/apple-touch-icon.png': { to: 'https://db.internal/' } }
assert.deepEqual(await get('sly.com'), [200, { icon: null }]); assert.ok(asked.every(u => /^https:\/\/(www\.)?sly\.com\//.test(u)), asked.join())
for (const bad of ['127.0.0.1', 'localhost', 'a.internal', 'x.com:80', 'x.com/y', '']) { assert.equal((await get(bad))[0], 400, bad); assert.equal(asked.length, 0) }
assert.equal((await get('other.com'))[0], 403); assert.equal(asked.length, 0)
signedIn = false; assert.equal((await get('nature.com'))[0], 401); assert.equal(asked.length, 0)

// The app that is really called that.
const app = (...names) => names.map(n => ({ trackName: n, artworkUrl100: 'https://a/' + encodeURIComponent(n) }))
const pick = (list, name) => { const u = pickApp(app(...list), name); return u && decodeURIComponent(u.slice(10)) }
assert.equal(pick(['YouTube Music', 'YouTube'], 'YouTube'), 'YouTube')
assert.equal(pick(['Discord - Talk, Play, Hang Out'], 'Discord'), 'Discord - Talk, Play, Hang Out')
assert.equal(pick(['Claude by Anthropic'], 'Claude'), 'Claude by Anthropic')
assert.equal(pick(['Notes Plus', 'My Notes'], 'Notes'), null)
assert.equal(pick(['Amazon Prime Video'], 'Prime Video'), 'Amazon Prime Video')
const ids = (...l) => l.map(([trackName, bundleId]) => ({ trackName, bundleId, artworkUrl100: 'https://a/' + bundleId }))
assert.equal(pickApp(ids(['Firefox Focus', 'org.mozilla.ios.Focus'], ['Firefox Private, Safe Browser', 'org.mozilla.ios.Firefox']), 'Firefox'), 'https://a/org.mozilla.ios.Firefox')
assert.equal(pickApp(ids(['Google Chrome', 'com.google.chrome.ios']), 'Chrome'), 'https://a/com.google.chrome.ios')
assert.equal(pickApp(ids(['Notes Plus', 'com.x.notesplus']), 'Notes'), null)
const rated = (...l) => l.map(([trackName, userRatingCount]) => ({ trackName, userRatingCount, artworkUrl100: 'https://a/' + trackName }))
assert.equal(pickApp(rated(['Duolingo Helper', 40], ['Duolingo Language Lessons', 2e6]), 'Duolingo'), 'https://a/Duolingo Language Lessons', 'the popular one, not a hanger-on')
assert.equal(pickApp(rated(['YouTube Music', 5e6]), 'Music'), null)
assert.equal(pickApp(undefined, 'x'), null)
assert.match(knownIcon('Bloom'), /apple-touch-icon\.png$/)

// A cover that no longer loads is passed over.
globalThis.window = new EventTarget()
const song = { artist: 'a', track: 'b', cover: 'https://gone' }
assert.equal(coverFor(song), 'https://gone'); coverFailed('https://gone'); assert.equal(coverFor(song), null)
console.log('site icons: all passed')
