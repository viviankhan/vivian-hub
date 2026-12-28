// The day's clouds round the campfire (src/lib/pets.js).
import { asleepPet, cast, climateOf, makePets, natureOf, NATURE, odds, poseOf, stepPets } from '../src/lib/pets.js'
import { COMPLEX_EMOTIONS } from '../src/lib/wellness.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const roll = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
const day = '2026-12-26', ci = (date, mood, emotions = []) => ({ id: date + mood + emotions, date, ts: date + 'T18:00:00Z', mood, emotions })
const who = cast([ci('2026-12-25', 1, ['anger']), ci(day, 4, ['excitement', 'gratitude']), ci(day, 4), ci(day, 2, ['anxiety', 'loneliness', 'pride'])], day)
ok('today’s moods and feelings, six at most', who.length === 6 && who[0].v === 4 && who.filter(p => p.kind === 'mood').length === 2, who.map(p => p.id).join())
ok('yesterday’s don’t carry over', !who.some(p => p.id === 'anger' || p.id === 'mood:1') && cast([ci('2026-12-25', 1)], day).length === 0)
ok('every feeling has its own nature', COMPLEX_EMOTIONS.every(e => NATURE[e.id]))
ok('one you made up goes by the mood it came with', natureOf({ kind: 'feeling', id: 'emo-x', v: 5 }) === NATURE[5])
ok('cold in snow, or by the thermometer; warm at 20', climateOf({ temp: 24, camp: { snowing: 1 } }) === 'cold' && climateOf({ temp: 3, camp: {} }) === 'cold' && climateOf({ temp: 22, camp: {} }) === 'warm' && climateOf({ temp: 14, camp: {} }) === 'mild')
ok('with no forecast, by the season', climateOf({ camp: { season: 'winter' } }) === 'cold' && climateOf({ camp: { season: 'summer' } }) === 'warm')
const env = (climate, x = {}) => ({ climate, wet: false, sleepy: 0, naps: [{ x: 93, y: -20 }, { x: -92, y: 9 }], medal: { x: 120, y: 54 }, rnd: roll(99), ...x })
const time = (climate, x) => { const e = env(climate, x), pets = makePets(who, e), had = {}; let bad = 0, far = 0
  for (let i = 0; i < 20000; i++) { stepPets(pets, .05, e); for (const p of pets) { had[p.id] ??= {}; had[p.id][p.act] = (had[p.id][p.act] || 0) + 1 / 20000; const q = poseOf(p, i * .05); far = Math.max(far, p.y); if (![q.x, q.y, q.sx, q.sy].every(Number.isFinite) || Math.abs(p.x) > 170 || p.y > (e.deep || 62) + 2 || (Math.abs(p.x) < 40 && p.y < 36)) bad++ } }
  const all = (a) => Object.values(had).reduce((s, h) => s + (h[a] || 0), 0) / who.length; return { had, all, bad, far } }
const cold = time('cold'), warm = time('warm')
ok('cold: mostly in the pile, and nobody flat on the grass', cold.all('cuddle') > .45 && cold.had.anxiety.splay === undefined, cold.all('cuddle'))
ok('warm: on the grass and playing, hardly any pile', warm.all('splay') > .2 && warm.all('cuddle') < .1 && warm.all('play') > cold.all('play') * 2, `${warm.all('splay')} ${warm.all('cuddle')} ${warm.all('play')} ${cold.all('play')}`)
const roomy = time('mild', { deep: 110 }); ok('with more ground in front, they use it, and still not the fire', roomy.far > 90 && roomy.far <= 112, roomy.far)
ok('nobody walks through the fire or off the edge', cold.bad + warm.bad === 0, cold.bad + warm.bad)
const top = (id, kind = 'feeling', v = 3) => Object.entries(odds({ id, kind, v }, env('mild'))).sort((a, b) => b[1] - a[1])[0][0]
ok('each does what it is', ['excitement', 'anger', 'hope', 'pride', 'gratitude', 'loneliness', 'anxiety', 'disgust', 'contentment'].map(i => top(i)).join() === 'play,stomp,gaze,stand,comfort,apart,pace,back,nap')
const e = env('mild', { rnd: roll(5) }), two = makePets([{ id: 'loneliness', kind: 'feeling', v: 2, size: 40 }, { id: 'gratitude', kind: 'feeling', v: 4, size: 40 }], e); let met = 0
for (let i = 0; i < 12000; i++) { stepPets(two, .05, e); if (two[1].act === 'comfort' && two[1].by === 'loneliness' && Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y) < 40) met++ }
ok('a grateful one goes and sits with a lonely one', met > 500, met)
const late = time('mild', { sleepy: 1 }), early = time('mild'); ok('late in the night, most of them are resting', late.all('nap') + late.all('cuddle') + late.all('splay') > .7 && late.all('play') < early.all('play'))
{ const e = env('mild', { over: true, sleepy: 1 }), pets = makePets(who, env('mild')); for (let i = 0; i < 1200; i++) stepPets(pets, .05, e); ok('when the story is over they all lie down', pets.every(p => ['cuddle', 'nap', 'splay'].includes(p.act)), pets.map(p => p.act).join()) }
ok('asleep only once it’s lying down', asleepPet({ ...who[0], act: 'nap', there: true }) && !asleepPet({ ...who[0], act: 'nap', there: false }))
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
