// Genres: only real ones, only from enough music, and never a guess from silence. Made-up songs.
import * as G from '../src/lib/genres.js'
import { parseListens, mergePlays } from '../src/lib/music.js'
import * as S from '../src/lib/scientist.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const t = (tag, count, genre = true) => ({ tag, count, ...(genre ? { genre_mbid: id(900) } : {}) })
const TODAY = '2026-12-20', now = new Date(TODAY + 'T15:00:00').getTime()
const day = (back) => new Date(2026, 11, 20 - back, 14).getTime()
const key = (back) => { const d = new Date(2026, 11, 20 - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

ok('a stray tag is not a genre', JSON.stringify(G.genresOf({ tag: { recording: [t('seen live', 50, false), t('Trip Hop', 8), t('electronic', 3)] } })) === JSON.stringify({ g: ['trip hop'], from: 'song' }))
ok('the album’s are used when the song has none, and it says so', G.genresOf({ tag: { recording: [t('sad', 3, false)], release_group: [t('jazz', 2)], artist: [t('rock', 9)] } }).from === 'album')
ok('then the artist’s', G.genresOf({ tag: { recording: [], artist: [t('rock', 9)] } }).from === 'artist')
ok('nothing tagged is nothing', G.genresOf({ tag: {} }) === null && G.genresOf(undefined) === null)

const listen = (n, song) => ({ listened_at: n, track_metadata: { artist_name: 'A', track_name: 'T' + n, mbid_mapping: song ? { recording_mbid: song } : undefined } })
const got = parseListens({ payload: { listens: [listen(1000, id(1)), listen(2000, null), listen(3000, 'not-an-id')] } }).plays
ok('a play keeps its song id, or null when the song wasn’t matched', got[0].song === id(1) && got[1].song === null && got[2].song === null)
const old = { at: 1000000, artist: 'A', track: 'T1000', cover: null }
ok('a play kept from before gets its song id', mergePlays([old], got)[0].song === id(1), JSON.stringify(mergePlays([old], got)[0]))

{
  const asks = [], plays = Array.from({ length: 450 }, (_, i) => ({ at: day(1), song: id(i) }))
  const fetchImpl = async (url, o) => { const b = JSON.parse(o.body); asks.push({ url, method: o.method, b }); return { ok: true, json: async () => Object.fromEntries(b.recording_mbids.filter(x => x !== id(3)).map(x => [x, { tag: { recording: [t('jazz', 1)] } }])) } }
  const r = await G.fetchGenres({ plays: [...plays, { at: day(1), song: null }], known: { [id(0)]: { g: ['folk'], from: 'song', at: now }, [id(9999)]: { g: ['x'], at: now } }, now, fetchImpl })
  ok('asked in batches, only for songs it doesn’t know', asks.length === 3 && asks.flatMap(a => a.b.recording_mbids).length === 449)
  ok('it sends song ids and nothing else', asks.every(a => a.method === 'POST' && a.url === 'https://api.listenbrainz.org/1/metadata/recording/' && Object.keys(a.b).sort().join() === 'inc,recording_mbids' && a.b.inc === 'tag'))
  ok('a song with no genre is remembered as that', r.known[id(3)].g.length === 0 && r.known[id(0)].g[0] === 'folk' && !r.known[id(9999)])
  asks.length = 0
  await G.fetchGenres({ plays, known: r.known, now: now + 1000, fetchImpl }); ok('and not asked again the same day', asks.length === 0)
  const down = await G.fetchGenres({ plays, known: {}, now, fetchImpl: async () => { throw new Error('offline') } })
  ok('offline: nothing is marked as having no genre', down.error && Object.keys(down.known).length === 0)
  const odd = await G.fetchGenres({ plays, known: {}, now, fetchImpl: async () => ({ ok: false, status: 429 }) })
  ok('refused: the same', odd.error && Object.keys(odd.known).length === 0)
}
const D = (total, known, by) => ({ total, known, by })
ok('three plays make a day with it', G.genreOn(D(6, 6, { jazz: 3 }), 'jazz') === 1)
ok('one play is neither', G.genreOn(D(6, 6, { jazz: 1 }), 'jazz') === null)
ok('other music and none of it: 0', G.genreOn(D(6, 5, { rock: 5 }), 'jazz') === 0)
ok('no music recorded is unknown, not 0', G.genreOn(undefined, 'jazz') === null && G.genreOn(D(2, 2, { rock: 2 }), 'jazz') === null)
ok('too many songs with no genre is unknown on both sides', G.genreOn(D(10, 5, { jazz: 5 }), 'jazz') === null && G.genreOn(D(10, 5, { rock: 5 }), 'jazz') === null)
{
  const kept = { [key(5)]: D(20, 20, { jazz: 9 }), [key(200)]: D(9, 9, {}) }
  const m = G.mergeGenreDays(kept, { [key(5)]: D(4, 4, { jazz: 1 }), [key(1)]: D(8, 8, { rock: 8 }) }, { now })
  ok('a half-forgotten day doesn’t replace its full count', m[key(5)].total === 20 && m[key(1)].total === 8 && !m[key(200)])
}
{
  // Planted: mood is lower on days with shoegaze. Some days have no music at all.
  const genres = {}, checkins = []
  for (let i = 1; i <= 60; i++) {
    const on = (i * 7) % 5 < 2
    if (i % 6) genres[key(i)] = on ? D(10, 10, { shoegaze: 8, rock: 2 }) : D(10, 9, { jazz: 9 })
    checkins.push({ id: 'c' + i, ts: new Date(day(i)).toISOString(), mood: on ? 2 : 4 })
  }
  const s = S.study({ today: TODAY, now, checkins, genres, plays: [], entries: [], journal: [], episodes: [], effects: [], sessions: [], placeStops: [], data: {} })
  const th = s.theories.find(x => x.driver === 'genre:shoegaze' && x.outcome === 'mood')
  ok('a planted genre and mood pattern is written down', !!th, JSON.stringify(s.theories.map(x => x.id)))
  ok('in words that say what was recorded', /music tagged “shoegaze” was recorded, your logged mood averaged 2\.0 of 5\. When other music was recorded, but none tagged that, 4\.0 of 5\./.test(th?.text || ''), th?.text)
  ok('days with no music are on neither side', th && ![...th.evidence.withDates, ...th.evidence.withoutDates].some(k => !genres[k]))
  ok('and it says where genres come from', th?.evidence.sources.some(x => /MusicBrainz/.test(x)))
  const c = s.currents.rows.find(r => r.name === 'shoegaze')
  ok('the last 28 days draw only days it was recorded', c && c.dates.every(k => genres[k]?.by.shoegaze >= 3) && c.mood.with.avg === 2 && c.mood.without.avg === 4, JSON.stringify(c))
  ok('a genre on fewer than 3 days isn’t drawn', G.currents({ [key(1)]: D(9, 9, { folk: 9 }), [key(2)]: D(9, 9, { folk: 9 }) }, {}, { keys: [key(1), key(2)] }).rows.length === 0)
  // A pattern under test keeps its column even when that genre goes out of the top.
  const later = S.dayTable({ today: TODAY, now, checkins, genres: { [key(1)]: D(9, 9, { rock: 9 }) }, keep: ['genre:shoegaze', 'feel:sad'] })
  ok('a genre being checked is still followed after you stop playing it', later.find(r => r.date === key(1))['genre:shoegaze'] === 0 && 'feel:sad' in later[0])
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
