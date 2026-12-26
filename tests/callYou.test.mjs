// What Bloom calls you, the line under the clothes, the day's beads and the sky's look.
import assert from 'node:assert/strict'
import { called, fill, normalizeYou, savedYou, words } from '../src/lib/callYou.js'
import { wearLine } from '../src/lib/weather.js'
import { dayBeads } from '../src/lib/daybreak.js'
import { skyHeight, skyLook } from '../src/lib/skyLook.js'
import { liftPrompt } from '../src/lib/goodnight.js'
import { readFileSync } from 'node:fs'
const eq = assert.deepEqual
eq(called('Good morning', 'Sunny'), 'Good morning, Sunny'); eq(called('How are you?', 'Sunny'), 'How are you, Sunny?')
eq(called('How are you?', ''), 'How are you?'); eq(called('Good morning', '   '), 'Good morning')
eq(called('Good morning', '$& $1'), 'Good morning, $& $1')
eq(normalizeYou(null), { nick: '', pronouns: '' }); eq(normalizeYou({ nick: '  Sun  ny{} ', pronouns: 'she/her' }), { nick: 'Sun ny', pronouns: 'she/her' })
eq(words('she/her'), ['she', 'her', 'her']); eq(words('They/Them'), ['they', 'them', 'their']); eq(words('she/they'), ['she', 'her', 'her']); eq(words('ze/zir/zirs'), ['ze', 'zir', 'zirs']); eq(words(''), ['they', 'them', 'their'])
eq(fill('Sleep well, {name}.', { nick: 'Sunny' }), 'Sleep well, Sunny.'); eq(fill('Sleep well, {name}.', {}), 'Sleep well.')
eq(fill('{they} finished {it}.', { pronouns: 'she/her' }), 'She finished {it}.')
// Asking ChatGPT for goodnight lines says the pronouns, never the name.
assert(liftPrompt(null, { nick: 'Sunny', pronouns: 'she/her' }).includes('My pronouns are she/her.')); assert(!liftPrompt(null, { nick: 'Sunny', pronouns: 'she/her' }).includes('Sunny')); assert(!liftPrompt().includes('pronouns'))
globalThis.localStorage = { getItem: () => '{}' }; eq(savedYou(), null)
globalThis.localStorage = { getItem: () => JSON.stringify({ you: { nick: 'Sunny' } }) }; eq(savedYou(), { nick: 'Sunny', pronouns: '' }); delete globalThis.localStorage
assert(/pronouns are \$\{pronouns\}/.test(readFileSync('supabase/functions/parse-event/index.ts', 'utf8')))
// One short line, whatever the weather.
const day = (o) => ({ feelsLo: 15, feelsHi: 20, gust: 10, uv: 2, wet: [], ...o })
eq(wearLine(day({ feelsLo: -8, feelsHi: -2 })), 'Dress warm. Layer up'); eq(wearLine(day({ feelsLo: -8 }), { ahead: true }), 'Layer up tomorrow')
eq(wearLine(day({ wet: [{ kind: 'rain' }] })), 'Bring an umbrella'); eq(wearLine(day({ gust: 60, wet: [{ kind: 'rain' }] })), 'Rain jacket today'); eq(wearLine(day({ feelsHi: 31, uv: 8 })), 'Dress light. Sunscreen too')
eq(wearLine(day({ wet: [{ kind: 'ice' }] })), 'Icy out. Wear good boots'); eq(wearLine(day({ feelsLo: 6 }), { lean: 'cold' }), 'Dress warm. Layer up'); eq(wearLine(null), '')
// Seven beads at most, and the big one is never the one left out.
const rows = Array.from({ length: 12 }, (_, i) => ({ key: 'k' + i, title: i === 11 ? 'Organic chemistry exam' : 'Thing ' + i, startMs: i * 36e5, endMs: i * 36e5 + 18e5 }))
const beads = dayBeads(rows, 0); eq(beads.length, 7); eq(beads.at(-1).big, true); assert(beads.every((b, i) => !i || b.at >= beads[i - 1].at)); eq(dayBeads([], 0), []); eq(dayBeads([{ ...rows[3], done: true }], 0), [])
// The sky: a sun only by day, stars only when it is dark, and words that can be read on it.
for (const kind of ['clear', 'partly', 'cloudy', 'fog', 'snow', 'rain', 'ice', 'storm']) for (const phase of ['day', 'twilight', 'night']) {
  const l = skyLook({ phase, kind }); eq(l.colors.length, 5); eq(l.sunOn > 0, phase === 'day'); eq(l.stars > 0, phase !== 'day'); if (phase === 'night') eq(l.ink, 'light')
}
assert(skyHeight(60) > skyHeight(10) && skyHeight(-1) >= 0)
console.log('callYou, wearLine, dayBeads, skyLook: all passed')
