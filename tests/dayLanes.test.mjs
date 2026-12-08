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
console.log('— lanes —')
const apps = L.appMarks([{ app: 'ChatGPT', s: 8 * H, e: 9 * H }, { app: 'Spotify', s: 8.5 * H, e: 8.7 * H }, { app: 'Prime Video', s: 10 * H, e: 11 * H }, { app: 'Blip', s: 12 * H, e: 12 * H + 20000 }], day)
eq('an app stretch each, overlapping ones side by side, blips dropped', apps.map(a => [a.glyph, a.col, a.label]), [['C', 0, 'ChatGPT'], ['S', 1, 'Spotify'], ['PV', 0, 'Prime Video']])
const songs = L.songMarks([{ at: 8 * H, track: 'A', artist: 'x' }, { at: 8 * H + 4 * 60000, track: 'B', artist: 'y' }, { at: 12 * H, track: 'C', artist: 'z' }], day)
eq('songs close together are one stretch', songs.map(s => s.label), ['2 songs, from A · x', 'C · z'])
eq('places: a pin for a stay, the way you went for a trip', L.placeMarks([{ kind: 'stay', label: 'Home', start: 0, end: H }, { kind: 'travel', mode: 'walk', label: 'Walk', start: H, end: 2 * H }]).map(p => [p.glyph, p.label, p.travel]), [['📍', 'Home', false], ['🚶', 'Walk', true]])
const m = L.moodStops([{ ts: new Date(9 * H).toISOString(), mood: 5, emotions: ['gratitude'], health: 5 }, { ts: new Date(20 * H).toISOString(), mood: 1, emotions: ['sadness'], health: 1 }], day)
eq('mood ribbon: wide and light when buzzing and well, thin and dark when drained and sick', m.map(x => [x.width, x.color]), [[16, W.cloudShade('#ead79a', 5)], [4, W.cloudShade('#7fa8c9', 1)]])
const U = await import('../src/lib/usage.js')
eq('first pick-up of the morning', [U.firstUseOn([{ s: 2 * H, e: 2.1 * H }, { s: 8 * H, e: 8.2 * H }, { s: 7.95 * H, e: 8 * H }], 0), U.firstUseOn([{ s: 20 * H, e: 21 * H }], 0)], [7.95 * H, null])
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
