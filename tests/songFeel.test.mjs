// How a song felt (src/lib/songFeel.js), what's playing now (src/lib/music.js
// parsePlayingNow, pickNowPlaying, fetchNowPlaying), and the mood links that
// read your answers (src/lib/moodLinks.js).
import assert from 'node:assert/strict'
import { FEELS, normalizeFeels, feelFor, setFeel, songTone, feelSummary, SAME_PLAY_MS } from '../src/lib/songFeel.js'
import { parsePlayingNow, pickNowPlaying, fetchNowPlaying, JUST_PLAYED_MS, trackKey } from '../src/lib/music.js'
import { linkFactors, moodLinks, moodPoints } from '../src/lib/moodLinks.js'
import { normalizeMind } from '../src/lib/mind.js'

const MIN = 60000
const T = new Date('2026-12-10T09:00:00').getTime()

// ── Answers ─────────────────────────────────────────────────────
const play = { artist: 'Phoebe Bridgers', track: 'Motion Sickness', at: T }
let L = setFeel([], play, { stars: 4, feels: ['soothed', 'bogus'], note: '  on the bus  ' }, T + MIN)
assert.equal(L.length, 1)
assert.deepEqual(L[0].feels, ['soothed'], 'unknown effects are dropped')
assert.equal(L[0].stars, 4)
assert.equal(L[0].note, 'on the bus')
assert.equal(L[0].key, trackKey(play.artist, play.track))
// The same play shown live, then arriving in the record a few minutes later, is one answer.
assert.ok(feelFor(L, { ...play, at: T + 5 * MIN }))
assert.equal(feelFor(L, { ...play, at: T + SAME_PLAY_MS + MIN }), null, 'a later play is its own')
assert.equal(feelFor(L, { ...play, track: 'Kyoto' }), null)
// Saving again replaces, and keeps the play's own time.
L = setFeel(L, { ...play, at: T + 4 * MIN }, { stars: 2, feels: ['agitated'] }, T + 6 * MIN)
assert.equal(L.length, 1)
assert.equal(L[0].at, T)
assert.deepEqual(L[0].feels, ['agitated'])
assert.equal(L[0].note, undefined)
// An empty answer takes it out.
assert.deepEqual(setFeel(L, play, { stars: 0, feels: [], note: '' }), [])
// Stars outside 1 to 5 are not kept; a row with nothing left is dropped.
assert.deepEqual(normalizeFeels([{ artist: 'a', track: 'b', at: T, stars: 9 }, null, { artist: '', track: 'x', at: T, stars: 3 }]), [])
// "No effect" is an effect you can pick.
assert.ok(FEELS.some(f => f.id === 'none'))

// Tone across answers, and the summary.
const many = normalizeFeels([
  { artist: 'A', track: 'Calm', at: T, feels: ['soothed'] },
  { artist: 'A', track: 'Calm', at: T + 3600000, feels: ['soothed', 'lifted'] },
  { artist: 'B', track: 'Loud', at: T, feels: ['agitated'], stars: 2 },
  { artist: 'C', track: 'Both', at: T, feels: ['soothed', 'anxious'] },
])
assert.equal(songTone(many, trackKey('A', 'Calm')), 'good')
assert.equal(songTone(many, trackKey('B', 'Loud')), 'hard')
assert.equal(songTone(many, trackKey('C', 'Both')), null, 'even: neither')
const sum = feelSummary(many)
assert.equal(sum.rated, 4)
assert.deepEqual(sum.byFeel[0], { id: 'soothed', label: 'Soothed me', n: 3 })
assert.deepEqual(sum.good.map(s => s.track), ['Calm'])
assert.deepEqual(sum.hard.map(s => s.track), ['Loud'])

// Kept in the synced mind blob through normalizeMind.
const m = normalizeMind({ songFeels: [{ artist: 'A', track: 'Calm', at: T, feels: ['lifted'] }, { junk: true }] })
assert.equal(m.songFeels.length, 1)
assert.deepEqual(normalizeMind(null).songFeels, [])

// ── What's playing now ──────────────────────────────────────────
const lbNow = { payload: { count: 1, playing_now: true, listens: [{ playing_now: true, track_metadata: { artist_name: 'Mitski', track_name: 'Nobody', mbid_mapping: { caa_release_mbid: '0d8c1e2a-1111-2222-3333-444455556666' } } }] } }
assert.deepEqual(parsePlayingNow(lbNow).song, { artist: 'Mitski', track: 'Nobody', cover: 'https://coverartarchive.org/release/0d8c1e2a-1111-2222-3333-444455556666/front-250' })
assert.equal(parsePlayingNow({ payload: { count: 0, listens: [] } }).song, null)
assert.ok(parsePlayingNow({ error: 'User not found' }).error)

const live1 = pickNowPlaying({ playing: { artist: 'Mitski', track: 'Nobody', cover: null }, now: T })
assert.deepEqual(live1, { artist: 'Mitski', track: 'Nobody', cover: null, at: T, live: true })
// Still the same song half a minute later: it keeps the time it was first seen.
assert.equal(pickNowPlaying({ playing: { artist: 'Mitski', track: 'Nobody' }, prev: live1, now: T + 30000 }).at, T)
// A new song starts its own time.
assert.equal(pickNowPlaying({ playing: { artist: 'Mitski', track: 'Washing Machine Heart' }, prev: live1, now: T + 200000 }).at, T + 200000)
// Nothing live: the newest song in the record, while it's fresh.
const latest = { artist: 'Lorde', track: 'Ribs', at: T - 5 * MIN, cover: null }
assert.deepEqual(pickNowPlaying({ latest, now: T }), { artist: 'Lorde', track: 'Ribs', cover: null, at: T - 5 * MIN, live: false })
assert.equal(pickNowPlaying({ latest, now: T - 5 * MIN + JUST_PLAYED_MS + 1 }), null)
assert.equal(pickNowPlaying({ now: T }), null)
// A song that started half an hour ago still shows: the card must not vanish
// between songs while the record catches up.
assert.equal(pickNowPlaying({ latest, now: T - 5 * MIN + 30 * MIN })?.track, 'Ribs')
assert.ok(JUST_PLAYED_MS >= 30 * MIN)

// fetchNowPlaying asks for the record only when nothing is playing.
const calls = []
const fake = (answers) => async (url) => { calls.push(url); return { json: async () => answers(url) } }
let got = await fetchNowPlaying({ user: 'viv', fetchImpl: fake(() => lbNow) })
assert.equal(got.playing.track, 'Nobody'); assert.equal(calls.length, 1)
assert.match(calls[0], /\/1\/user\/viv\/playing-now$/)
calls.length = 0
got = await fetchNowPlaying({ user: 'viv', fetchImpl: fake((u) => (u.includes('playing-now') ? { payload: { listens: [] } } : { payload: { listens: [{ listened_at: T / 1000, track_metadata: { artist_name: 'Lorde', track_name: 'Ribs' } }] } })) })
assert.equal(got.playing, null); assert.equal(got.latest.track, 'Ribs'); assert.equal(calls.length, 2)
assert.match(calls[1], /listens\?count=1$/)
got = await fetchNowPlaying({ user: 'viv', fetchImpl: async () => { throw new Error('offline') } })
assert.ok(got.error); assert.equal(got.playing, null)
assert.ok((await fetchNowPlaying({ user: '' })).error)

// ── Mood links ──────────────────────────────────────────────────
// Six days: a song you said soothed you at 8 PM, a mood of 4 at 8:30;
// a song that agitated you at noon, a mood of 2 at 12:30; a mood of 3 at 9 AM.
const day = (n) => new Date(`2026-12-${String(n).padStart(2, '0')}T00:00:00`).getTime()
const plays = [], checkins = []
for (let d = 1; d <= 6; d++) {
  plays.push({ at: day(d) + 20 * 3600000, artist: 'A', track: 'Calm' }, { at: day(d) + 12 * 3600000, artist: 'B', track: 'Loud' })
  for (const [h, mood] of [[20.5, 4], [12.5, 2], [9, 3]]) checkins.push({ ts: new Date(day(d) + h * 3600000).toISOString(), mood })
}
const feels = normalizeFeels([{ artist: 'A', track: 'Calm', at: day(1) + 20 * 3600000, feels: ['soothed'] }, { artist: 'B', track: 'Loud', at: day(1) + 12 * 3600000, feels: ['agitated'] }])
const F = linkFactors({ plays, songFeels: feels, now: day(7) })
assert.equal(F.find(f => f.id === 'songs-good').spans.length, 7, 'every play of the song, and the answered play')
const links = moodLinks(moodPoints({ checkins }), F)
const good = links.find(l => l.id === 'link-songs-good'), hard = links.find(l => l.id === 'link-songs-hard')
assert.equal(good.withMean, 4); assert.equal(hard.withMean, 2)
assert.match(good.text, /^Moods you logged within an hour of songs you said soothed you/)
for (const l of links) assert.doesNotMatch(l.text, /\b(because|causes?|should|proud|allowed|deserve)\b/i)
// With no answers, no song links.
assert.equal(moodLinks(moodPoints({ checkins }), linkFactors({ plays, now: day(7) })).filter(l => /songs-/.test(l.id)).length, 0)

// ── Your own effects and pictures ───────────────────────────────
{
  const sf = await import('../src/lib/songFeel.js')
  // A kept one: an id, a name, a tone; junk and bad tones cleaned.
  const c = sf.makeChoice('  Made me   dance ', 'good', T)
  assert.match(c.id, /^fl-[a-z0-9]+$/); assert.equal(c.label, 'Made me dance'); assert.equal(c.tone, 'good')
  assert.equal(sf.makeChoice('x', 'great').tone, 'neutral')
  const choices = sf.normalizeChoices([c, { id: 'bad', label: 'nope' }, { id: 'fl-abcd', label: '' }, { ...c }, { id: 'fl-zzzz1', label: 'Gone', tone: 'hard', hidden: true }])
  assert.deepEqual(choices.map(x => x.label), ['Made me dance', 'Gone'])
  assert.equal(choices[1].hidden, true)
  // A name already on offer is found again, not added twice; a removed one is not.
  assert.equal(sf.ownMatch('soothed ME', choices).id, 'soothed')
  assert.equal(sf.ownMatch('made me dance', choices).id, c.id)
  assert.equal(sf.ownMatch('gone', choices), null)
  // An answer keeps kept ids and once-only effects; unknown ids are dropped.
  const play = { artist: 'A', track: 'Calm', at: T }
  let list = sf.setFeel([], play, { feels: [c.id, 'fl-zzzz1', 'made-up'], own: [{ label: 'Cried a bit', tone: 'neutral' }, { label: 'cried a bit' }, { label: '' }] }, T)
  assert.deepEqual(list[0].feels, [c.id, 'fl-zzzz1'])
  assert.deepEqual(list[0].own, [{ label: 'Cried a bit', tone: 'neutral' }])
  // An answer with only a once-only effect is kept.
  list = sf.setFeel([], play, { feels: [], own: [{ label: 'Wanted to drive', tone: 'good' }] }, T)
  assert.equal(list.length, 1)
  // Tones of your own count toward which way a song leans.
  assert.equal(sf.songTone(list, list[0].key), 'good')
  list = sf.setFeel([], play, { feels: ['fl-zzzz1'] }, T)
  assert.equal(sf.songTone(list, list[0].key, choices), 'hard', 'a removed kept effect still counts by its tone')
  assert.deepEqual(sf.answerLabels(list[0], choices), ['Gone'])
  // The summary names your own effects.
  list = sf.normalizeFeels([
    { artist: 'A', track: 'Calm', at: T, feels: [c.id] },
    { artist: 'A', track: 'Calm', at: T + 3600000, feels: [c.id], own: [{ label: 'Sang along', tone: 'good' }] },
  ])
  const sum = sf.feelSummary(list, { choices })
  assert.deepEqual(sum.byFeel.map(f => [f.label, f.n]), [['Made me dance', 2], ['Sang along', 1]])
  assert.equal(sum.good[0].track, 'Calm')
  // Mood links count them too.
  const LF = linkFactors({ plays: [play], songFeels: list, feelChoices: choices, now: T + 86400000 })
  assert.ok(LF.find(f => f.id === 'songs-good').spans.length >= 2)
  // Your own picture: a photo id per song, junk dropped, one removed.
  let art = sf.setArt({}, play, 'wp-abc123')
  assert.equal(sf.artFor(art, { artist: ' a ', track: 'CALM' }), 'wp-abc123')
  assert.deepEqual(sf.normalizeArt({ x: 'http://evil', y: 'wp-ok12', z: 5 }), { y: 'wp-ok12' })
  art = sf.setArt(art, play, null)
  assert.deepEqual(art, {})
  // normalizeMind keeps both.
  const m = normalizeMind({ feelChoices: [c], songArt: { 'a — calm': 'wp-abc123' } })
  assert.equal(m.feelChoices[0].label, 'Made me dance'); assert.equal(m.songArt['a — calm'], 'wp-abc123')
}

console.log('songFeel: all passed')
