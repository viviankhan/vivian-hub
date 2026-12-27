// The layers drawn down the right of the day, and the cloud rules behind them.
const L = await import('../src/lib/dayLanes.js'); const W = await import('../src/lib/wellness.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const H = 3600000, day = { from: 0, to: 24 * H }
console.log('— a cloud —')
eq('energy puffs it up or shrinks it; 3 leaves it', [W.cloudScale(1), W.cloudScale(3), W.cloudScale(5), W.cloudScale(null)].map(x => Math.round(x * 100)), [70, 100, 130, 100])
eq('healthy lightens, sick darkens, unsaid leaves it', [W.cloudShade('#808080', 5), W.cloudShade('#808080', 1), W.cloudShade('#808080', null), W.cloudShade('#808080', 3)], ['#c6c6c6', '#404040', '#808080', '#808080'])
eq('its colour is the feelings tagged, mixed', [W.cloudTint(['sadness']), W.cloudTint([]), W.cloudTint(['sadness', 'anger'])], ['#7fa8c9', W.CLOUD_PLAIN, '#ad999e'])
eq('sad rains, happy glimmers, anxious is windswept', [W.weatherOf(['sadness']), W.weatherOf(['gratitude', 'pride']), W.weatherOf(['anxiety', 'loneliness']), W.weatherOf(['anger']), W.weatherOf(['emo-custom'])], [['rain'], ['glimmer'], ['wind', 'rain'], ['storm'], []])
eq('good or steady states have no severity', ['Healthy', 'Well-rested', 'Feeling okay', 'Migraine', 'In pain', 'Unwell', 'Anxious'].map(n => W.isGoodState({ name: n })), [true, true, true, false, false, false, false])
eq('hers, and ones like them, are read the right way round', ['Flexible', 'Pain free', 'No nausea', 'Hydrated', 'Strong', 'Not rested', 'Less energetic', 'Not well', 'Strong headache', 'Dehydrated', 'hungry', 'Bloated', 'Full body ache', 'Fingers stiff', 'Sleepy'].map(n => W.isGoodState({ name: n })), [true, true, true, true, true, ...Array(10).fill(false)])
eq('what you said when making it wins over its name', [W.isGoodState({ name: 'Migraine', good: true }), W.isGoodState({ name: 'Healthy', good: false })], [true, false])
eq('a condition’s 1 to 10 says how much there is, never against a usual', [W.strengthLabel(2), W.strengthLabel(5), W.strengthLabel(9), W.strengthLabel(10), W.strengthLabel(4, true), W.strengthLabel(5, true), W.strengthLabel(10, true)], ['Barely there', 'Pretty bad', 'Really bad', 'Worst it gets', 'A little', 'Pretty good', 'Best it gets'])
console.log('— lanes —')
const apps = L.appMarks([{ app: 'ChatGPT', s: 8 * H, e: 8.5 * H }, { app: 'Spotify', s: 8.5 * H, e: 8.6 * H }, { app: 'ChatGPT', s: 8.6 * H, e: 9 * H }, { app: 'Prime Video', s: 10 * H, e: 11 * H }, { app: 'Blip', s: 12 * H, e: 12 * H + 20000 }], day)
eq('one mark per stretch on the phone: the app used most, and how many apps', apps.map(a => [a.glyph, a.badge, a.label, a.s / H, a.e / H]), [['C', 2, 'ChatGPT and 1 more', 8, 9], ['PV', null, 'Prime Video', 10, 11]])
const bd = L.appBreakdown(apps[0].uses)
eq('the popup: time and opens per app, then the order', [bd.apps.map(a => [a.app, a.mins, a.opens]), bd.rows.map(r => [r.app, r.mins])], [[['ChatGPT', 54, 2], ['Spotify', 6, 1]], [['ChatGPT', 30], ['Spotify', 6], ['ChatGPT', 24]]])
const songs = L.songMarks([{ at: 8 * H, track: 'A', artist: 'x' }, { at: 8 * H + 4 * 60000, track: 'B', artist: 'y' }, { at: 12 * H, track: 'C', artist: 'z' }], day)
eq('songs close together are one stretch', songs.map(s => s.label), ['2 songs, from A · x', 'C · z'])
eq('places: a pin for a stay, the way you went for a trip', L.placeMarks([{ kind: 'stay', label: 'Home', start: 0, end: H }, { kind: 'travel', mode: 'walk', label: 'Walk', start: H, end: 2 * H }]).map(p => [p.glyph, p.label, p.travel]), [['glyph:pin', 'Home', false], ['glyph:walk', 'Walk', true]])
{
  const home = { kind: 'stay', label: 'Home', start: 0, end: H, lat: 1, lng: 2 }, go = { kind: 'travel', label: 'Walk', start: H, end: 2 * H, lat: 5, lng: 6 }, gym = { kind: 'stay', label: 'Gym', start: 2 * H, end: 3 * H, lat: 3, lng: 4 }
  eq('on the map: a stay is one spot, a trip is where it began and ended', L.placeMarks([home, go, gym]).map(m => m.spots.map(p => [p.lat, p.lng])), [[[1, 2]], [[1, 2], [3, 4]], [[3, 4]]])
  eq('still on the way: where you were last seen', L.placeMarks([home, go])[1].spots.map(p => p.lat), [1, 5])
  const listen = Array.from({ length: 52 }, (_, i) => ({ at: 9 * H + i * 180000, track: 'T' + i, artist: 'x' })), pxAnHour = (n) => (t) => t / H * n
  const fifty = L.songMarks(listen, day, pxAnHour(200)), sizes = (n) => L.songMarks(listen, day, pxAnHour(n)).map(m => m.plays.length).join()
  eq('a long listen is a mark for every five songs, one after another', [fifty.length, sizes(200), fifty.every((m, i) => !i || m.s === fifty[i - 1].e)], [11, '5,5,5,5,5,5,5,5,5,5,2', true])
  eq('tens where fives would crowd, and more where tens would', [sizes(73), sizes(46)], ['10,10,10,10,10,2', '15,15,15,7'])
  eq('all shades of the theme, and not all the same one', [fifty.every(m => /var\(--teal\).*var\(--forest\)/.test(m.color)), new Set(fifty.map(m => m.color)).size > 2], [true, true])
}
eq('the sidebar is only as wide as its layers need', [0, 1, 2, 3].map(n => L.laneLayout(n, 78).panelW), [78, 120, 158, 196])
console.log('— the empty parts fade —')
const cs = (busy, high = 2000) => L.clearStretches(busy, high).map(c => [c.y0, c.y1, c.fadeIn, c.fadeOut])
eq('nothing in the day: all of it', cs([]), [[0, 2000, 0, 0]])
eq('today, what is still to come is clear too', cs([[0, 300]]), [[314, 2000, 90, 0]])
eq('between two things, and after the last', cs([[0, 300], [700, 900]]), [[314, 686, 90, 90], [914, 2000, 90, 0]])
eq('a shorter gap fades over less', cs([[0, 300], [450, 1000]], 1000), [[314, 436, 49, 49]])
eq('a place that ran through the night: nothing of the box behind the sleep', L.awakeOnly([[0, 900], [100, 200], [390, 500]], [[0, 400]]), [[400, 900], [400, 500]])
eq('a sliver stays as it is', cs([[0, 300], [350, 1000]], 1000), [])
eq('something long under something short is still something', cs([[0, 900], [100, 200]], 900), [])
eq('the mask runs down the day in order', (() => { const y = [...L.fadeMask(L.clearStretches([[0, 300], [700, 900]], 2000), 8).matchAll(/ (\d+)px/g)].map(m => +m[1]); return y.every((v, i) => !i || v >= y[i - 1]) })(), true)
console.log('— asleep —')
const use = [{ app: 'A', s: -1.5 * H, e: -1 * H }, { app: 'A', s: 1 * H, e: 1.1 * H }, { app: 'A', s: 7.95 * H, e: 8.2 * H }, { app: 'A', s: 12 * H, e: 12.5 * H }, { app: 'A', s: 22 * H, e: 22.6 * H }]
const z = L.sleepSpans(use, day)
eq('the night runs from when the phone went down to when it was picked up', z.map(x => [x.s / H, x.e / H]), [[1.1, 7.95]])
eq('no phone record either side: no guess', L.sleepSpans([], day), [])
{
  const d = new Date(day.from - 12 * H), key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
  eq('what you logged comes first', L.sleepSpans(use, day, [{ date: key, bedSrc: 'phone', bedMs: 0, wakeSrc: 'you', wakeMs: 7 * H }]).map(x => [x.s / H, x.e / H]), [[1.1, 7]])
}
const run = L.moodRuns(L.ribbonPieces(L.moodStops([{ ts: new Date(9 * H).toISOString(), mood: 5, emotions: ['gratitude'], health: 5 }, { ts: new Date(12 * H).toISOString(), mood: 1, emotions: ['sadness'], health: 1 }], day), z, 13 * H))
eq('moods: one stretch, wide when buzzing and thin when drained, then it fades out', run.map(r => r.map(p => [p.at / H, p.w, p.fade])), [[[9, 1, false], [12, .25, false], [13, .125, true]]])
eq('in the colours of how you felt', run[0].slice(0, 2).map(p => p.color), [W.cloudShade('#ead79a', 5), W.cloudShade('#7fa8c9', 1)])
{
  // A long grey stretch, then two feelings logged a minute apart, the last one short.
  const m = L.meltRun([{ y: 400, color: '#808080', w: 1 }, { y: 1200, color: '#f0d090', w: .7 }, { y: 1202, color: '#c0b0e8', w: .4 }, { y: 1260, color: '#c0b0e8', w: .12, fade: true }])
  const c = s => s.match(/\d+/g).map(Number), most = f => Math.max(...m.slice(1).map((p, i) => f(p, m[i])))
  eq('the mood wash starts and ends clear', [m[0].a < .02, m[m.length - 1].a < .02, Math.max(...m.map(p => p.a))], [true, true, 1])
  eq('and never steps: strength, width and colour all ease', [most((p, q) => Math.abs(p.a - q.a)) < .12, most((p, q) => Math.abs(p.w - q.w)) < .08, most((p, q) => (p.a > .05 && q.a > .05 ? Math.max(...c(p.color).map((v, k) => Math.abs(v - c(q.color)[k]))) : 0)) < 16], [true, true, true])
  eq('a short one is still as strong', Math.max(...L.meltRun([{ y: 100, color: '#808080', w: .5 }, { y: 120, color: '#808080', w: .1, fade: true }]).map(p => p.a)), 1)
}
eq('moods stop at sleep', L.moodRuns(L.ribbonPieces([{ at: 0.5 * H, color: '#111111', width: 8 }, { at: 10 * H, color: '#222222', width: 10 }], z, 13 * H)).map(r => [r[0].at / H, r[1].at / H]), [[.5, 1.1], [10, 12]])
const U = await import('../src/lib/usage.js')
{
  const ev = (what, app, min, sec = 0) => ({ kind: 'signal', task_id: `${what}:${app}`, at: new Date(Date.UTC(2026, 11, 8, 15, min, sec)).toISOString() })
  const got = U.appSessions([ev('open', 'LinkedIn', 12), ev('open', 'Claude', 12, 8), ev('close', 'Claude', 30), ev('open', 'Outlook', 40), ev('close', 'Outlook', 45), ev('close', 'LinkedIn', 59)])
  eq('a flipped LinkedIn signal no longer runs for hours under other apps', got.map(x => [x.app, Math.round((x.e - x.s) / 1000)]), [['LinkedIn', 8], ['Claude', 1072], ['Outlook', 300], ['LinkedIn', 180]])
  // Her real signals, 11:00–11:24, labels as the server guessed them.
  const at = (hms, ms = 0) => new Date(Date.parse('2026-12-08T' + hms + 'Z') + ms).toISOString()
  const real = [['open:LinkedIn', '17:00:34', 985], ['close:Messages', '17:00:35', 7], ['close:Claude', '17:23:11', 962], ['open:Claude', '17:23:20', 52], ['open:LinkedIn', '17:23:20', 91], ['open:Claude', '17:23:56', 573], ['close:LinkedIn', '17:23:56', 596], ['close:Claude', '17:24:02', 38]]
    .map(([task_id, t, ms]) => ({ kind: 'signal', task_id, at: at(t, ms) }))
  eq('her real switch: LinkedIn closes when Claude opens, and each later signal is read the right way round', U.appSessions(real).map(x => [x.app, Math.round((x.e - x.s) / 1000)]), [['LinkedIn', 1365], ['Claude', 37], ['LinkedIn', 5], ['Claude', 180]])
  const vid = U.appSessions([ev('open', 'Crunchyroll', 0), ev('open', 'Messages', 5), ev('close', 'Messages', 6), ev('close', 'Crunchyroll', 40)])
  eq('a show still plays on under other apps', vid.map(x => [x.app, Math.round((x.e - x.s) / 60000)]), [['Crunchyroll', 40], ['Messages', 1]])
}
eq('first pick-up of the morning', [U.firstUseOn([{ s: 2 * H, e: 2.1 * H }, { s: 8 * H, e: 8.2 * H }, { s: 7.95 * H, e: 8 * H }], 0), U.firstUseOn([{ s: 20 * H, e: 21 * H }], 0)], [7.95 * H, null])
{
  const M0 = await import('../src/lib/music.js')
  const c1 = 'https://coverartarchive.org/release/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/front-250', c2 = c1.replace(/a/g, 'b').replace('coverbrtbrchive', 'coverartarchive')
  const sm = L.songMarks([{ at: 8 * H, track: 'A1', artist: 'x', cover: c1 }, { at: 8 * H + 3 * 60000, track: 'A2', artist: 'x', cover: c1 }, { at: 8 * H + 6 * 60000, track: 'B1', artist: 'y', cover: c2 }, { at: 8 * H + 9 * 60000, track: 'C1', artist: 'z' }], day)
  eq('one mark for up to five: the cover heard most, and how many songs', sm.map(m => [m.cover === c1, m.plays.length, m.label]), [[true, 4, '4 songs, from A1 · x']])
  const rep = L.songMarks([0, 4, 8, 12, 16].map((m, i) => ({ at: 9 * H + m * 60000, track: i < 4 ? 'Loop' : 'Other', artist: 'x' })), day)
  eq('a song on repeat reads as a count, in the list you get by tapping', rep[0].lines, ['5 songs (2 different)', 'Loop · x ×4', 'Other · x'])
  eq('the same song reported twice in a minute is one play', M0.mergePlays([{ at: 1000000, artist: 'x', track: 'Loop' }, { at: 1030000, artist: 'x', track: 'Loop' }, { at: 1200000, artist: 'x', track: 'Loop' }], []).length, 2)
}
{
  const px = (rgb, n) => Array.from({ length: n }, () => [...rgb, 255]).flat()
  eq('a cover trails its colourful part, not its black background', L.coverColor([...px([0, 0, 0], 100), ...px([230, 40, 60], 20)]), '#e6283c')
  eq('a grey cover trails grey; nothing to read is grey too', [L.coverColor(px([120, 120, 120], 10)), L.coverColor([])], ['#787878', '#8C96A3'])
}
{
  const P = (names) => names.map((t, i) => ({ at: 9 * H + i * 4 * 60000, track: t, artist: 'x' }))
  const tl = (names) => L.songTimeline(P(names)).map(r => [r.kind, r.songs.map(s => s.track).join('+'), r.times, r.mins])
  eq('one song again and again is one row', tl(['Loop', 'Loop', 'Loop', 'Other']), [['song', 'Loop', 3, 12], ['song', 'Other', 1, 3]])
  eq('two songs going round are one row', tl(['Intro', 'A', 'B', 'A', 'B', 'A', 'B', 'End']), [['song', 'Intro', 1, 4], ['loop', 'A+B', 3, 24], ['song', 'End', 1, 3]])
  eq('a leftover half-round stays its own row; no repeats, no folding', [tl(['A', 'B', 'A', 'B', 'A']), tl(['A', 'B', 'C'])], [[['loop', 'A+B', 2, 16], ['song', 'A', 1, 3]], [['song', 'A', 1, 4], ['song', 'B', 1, 4], ['song', 'C', 1, 3]]])
}
{
  const C = await import('../src/lib/coverLookup.js')
  eq('looked up by the first artist and the plain title', [C.searchTerm({ artist: 'Glimlip, Yasper, MONODUKE', track: 'Miscellaneous' }), C.searchTerm({ artist: 'A feat. B', track: 'Song (Remastered 2011)' })], ['Glimlip Miscellaneous', 'A Song'])
  eq('the artwork is taken at a useful size; no result is no cover', [C.artworkFrom({ results: [{ artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/y/100x100bb.jpg' }] }), C.artworkFrom({ results: [] }), C.artworkFrom(null)], ['https://is1-ssl.mzstatic.com/image/thumb/x/y/200x200bb.jpg', null, null])
}
console.log('— ListenBrainz —')
const M = await import('../src/lib/music.js')
eq('an empty profile is fine', M.parseListens({ payload: { count: 0, latest_listen_ts: 0, listens: [], oldest_listen_ts: 0, user_id: 'x' } }), { plays: [], oldest: null })
eq('listens become plays', M.parseListens({ payload: { listens: [{ listened_at: 1700000100, track_metadata: { artist_name: 'Lorde', track_name: 'Liability' } }, { listened_at: 1700000000, track_metadata: { artist_name: '', track_name: 'x' } }] } }), { plays: [{ at: 1700000100000, artist: 'Lorde', track: 'Liability', cover: null, song: null }], oldest: 1700000000000 })
{
  const pages = [
    { payload: { listens: [{ listened_at: 300, track_metadata: { artist_name: 'A', track_name: 'c' } }, { listened_at: 200, track_metadata: { artist_name: 'A', track_name: 'b' } }] } },
    { payload: { listens: [{ listened_at: 100, track_metadata: { artist_name: 'A', track_name: 'a' } }] } },
    { payload: { listens: [] } },
  ]
  const urls = []
  const got = await M.fetchListens({ user: 'Lumi X', from: 150000, fetchImpl: async (u) => { urls.push(u); return { json: async () => pages[urls.length - 1] } } })
  eq('a matched song knows its cover', M.parseListens({ payload: { listens: [{ listened_at: 5, track_metadata: { artist_name: 'A', track_name: 't', mbid_mapping: { release_mbid: '12345678-1234-1234-1234-123456789abc' } } }] } }).plays[0].cover, 'https://coverartarchive.org/release/12345678-1234-1234-1234-123456789abc/front-250')
  eq('merging keeps the cover, whichever copy had it', M.mergePlays([{ at: 5000, artist: 'A', track: 't' }], [{ at: 5000, artist: 'A', track: 't', cover: 'u' }]), [{ at: 5000, artist: 'A', track: 't', cover: 'u' }])
  eq('pages back with max_ts until it passes what is wanted, oldest first', [got.plays.map(p => p.track), urls.length, /Lumi%20X\/listens\?count=100$/.test(urls[0]), /max_ts=200$/.test(urls[1])], [['b', 'c'], 2, true, true])
}
{
  const H = 3600000, now = 100 * 24 * H, keepFrom = now - 30 * 24 * H
  eq('no whole read yet: everything kept is read', M.readFrom({ readTo: null, now, keepFrom }), keepFrom)
  eq('read a few minutes ago: the last day is read again', M.readFrom({ readTo: now - 20 * 60000, now, keepFrom }), now - 24 * H)
  eq('last whole read two days ago: from an hour before it', M.readFrom({ readTo: now - 48 * H, now, keepFrom }), now - 49 * H)
  eq('never further back than what is kept', M.readFrom({ readTo: keepFrom - 5 * H, now, keepFrom }), keepFrom)
  eq('asked for everything', M.readFrom({ readTo: now - H, now, keepFrom, everything: true }), keepFrom)
  // The hole: songs at 7:30–8:00 reached the record after 8:05's had been read.
  const early = [{ at: now - 2 * H, artist: 'A', track: 'one' }], late = [{ at: now - 90 * 60000, artist: 'A', track: 'two' }], newest = [{ at: now - 60 * 60000, artist: 'A', track: 'three' }]
  const held = M.mergePlays(early, newest)
  const from = M.readFrom({ readTo: now - 30 * 60000, now, keepFrom })
  eq('a song that came in late is still read and filled in', M.mergePlays(held, [...late, ...newest].filter(p => p.at >= from)).map(p => p.track), ['one', 'two', 'three'])
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
