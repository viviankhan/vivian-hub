// What a cloud by the campfire says when it's tapped (src/lib/cloudSays.js).
import assert from 'node:assert/strict'
import { cloudSays, voiceOf } from '../src/lib/cloudSays.js'
import { cast, nightOf } from '../src/lib/pets.js'
import { saysWorth, STUFFS, valueOf } from '../src/lib/coinJar.js'
import { normalizeYou } from '../src/lib/callYou.js'
const at = (h, m = 0, d = 27) => new Date(2026, 11, d, h, m), date = '2026-12-27', ci = (when, day, o) => ({ id: +when, ts: when.toISOString(), date: day, ...o })
const checkins = [ci(at(10, 46), date, { mood: 4, emotions: ['gratitude'], note: 'private words' }), ci(at(19), date, { mood: 3, emotions: [] }), ci(at(13), date, { mood: 2, emotions: ['sadness'], via: 'nudge', about: 'Rise and Shine is at 7:00 AM.' }), ci(at(0, 11, 28), '2026-12-28', { mood: 3, emotions: ['pride'], via: 'bedtime', about: 'Bedtime' })]
const was = { checkins, date, tasks: [{ title: 'Brunch with mom', startMs: +at(10), endMs: +at(11), done: true }, { title: 'Gym', startMs: +at(19), endMs: +at(20) }], sessions: [{ app: 'TikTok', startMs: +at(12, 50), endMs: +at(13, 10) }], places: [{ name: 'Library', startMs: +at(18), endMs: +at(21) }] }
const says = (id, kind = 'feeling', v = 3) => cloudSays({ id, kind, v }, was)
assert.deepEqual(says('gratitude'), [{ big: 'Brunch with mom', small: 'Gratitude, 10:46 AM' }])
assert.deepEqual(says('sadness').map(x => x.big), ['TikTok'])                 // not what Bloom asked
assert.deepEqual(says('mood:3', 'mood').map(x => x.big), ['Bedtime', 'Library'])   // newest first; an unticked gym didn't happen
assert(!JSON.stringify([says('gratitude'), says('sadness')]).includes('private'))
// Past midnight is still that evening, so its cloud is by that fire and not the next one.
assert.equal(nightOf(checkins[3]), date); assert(cast(checkins, date).some(p => p.id === 'pride')); assert(!cast(checkins, '2026-12-28').length); assert.equal(nightOf({ date: '2026-12-01' }), '2026-12-01')
assert.equal(voiceOf({ kind: 'feeling', id: 'pride', v: 3 }), 'pride'); assert.equal(voiceOf({ kind: 'feeling', id: 'emo-1', v: 2 }), 'm2')
// What a medal is worth goes up with its material, and a usual day is 100.
assert(STUFFS.every((s, i) => !i || valueOf(s.id) > valueOf(STUFFS[i - 1].id))); assert.equal(valueOf('opal'), 100); assert.equal(valueOf(''), 0); assert.equal(saysWorth(30), '30 soul')
// A birthday is kept, tidied, and stays out of what the Assistant is sent.
const birth = { date: '2000-03-01', time: '08:00', place: { name: 'Rochester', lat: 44, lng: -92, zone: 'America/Chicago' } }
assert.deepEqual(normalizeYou({ nick: 'V', birth }).birth, birth); assert(!('birth' in normalizeYou({ nick: 'V', birth: { date: 'x' } })))
const { savedYou } = await import('../src/lib/callYou.js'); globalThis.localStorage = { getItem: () => JSON.stringify({ you: { nick: 'V', birth } }) }; assert.deepEqual(savedYou(), { nick: 'V', pronouns: '' })
// The clouds' story is the timer: five minutes, the same place after opening Bloom again, no two nights running alike.
const { STORIES, STORY_MS, storyOf, talkNow, tapsOpen } = await import('../src/lib/bedtimeStory.js'), T0 = 1e12
assert(tapsOpen(T0, T0) && tapsOpen(T0, T0 + STORY_MS - 1) && !tapsOpen(T0, T0 + STORY_MS) && !tapsOpen(undefined, T0) && !tapsOpen(NaN, T0))
const heard = new Set(); for (let t = 0; t < STORY_MS + 60000; t += 500) { const x = talkNow(date, T0, T0 + t); if (x) { heard.add(x.line); assert(t < STORY_MS) } } assert.deepEqual([...heard], [...new Set(storyOf(date))])
assert(STORIES.every(s => s.length === 12 && s.every(l => l.length <= 42 && !/\b(you|your|must|should)\b/i.test(l)))); assert.notEqual(storyOf('2026-12-27'), storyOf('2026-12-28'))
console.log('cloudSays: all passed')
