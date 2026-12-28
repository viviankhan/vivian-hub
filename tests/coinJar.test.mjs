// The coin jar (lib/coinJar.js): what counts, how much, and what it buys.
import { COINS, STUFFS, likeHers, coinsFrom, isGrand, jarOf, pricesFor, stuffRank, usualTotal, worthOf } from '../src/lib/coinJar.js'
import { dayRecap, goodnightCoin, normalizeBadge } from '../src/lib/goodnight.js'
let pass = 0, fail = 0
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, JSON.stringify(a), 'not', JSON.stringify(b)) } }
const at = (h) => new Date(2026, 11, 26, h).getTime(), t = (id, more = {}) => ({ id, title: id, done: true, startMs: at(9), endMs: at(9) + 1800000, ...more })
eq('a small thing is one', worthOf(t('Dishes')), 1)
eq('meds, a set time and a long task count more', [worthOf(t('Meds', { dose: true })), worthOf(t('Dentist', { stays: true })), worthOf(t('Lab', { endMs: at(12) }))], [3, 2, 3])
const goal = (x) => ['Thesis', 'Gym'].indexOf(x.title)
eq('her goals, the first one most', [worthOf(t('Thesis'), { goal }), worthOf(t('Gym'), { goal }), worthOf(t('Dishes'), { goal })], [3, 2, 1])
eq('what she said wins', [worthOf(t('Dishes'), { hers: { dishes: 5 } }), worthOf(t('Meds', { dose: true }), { hers: { meds: 1 } })], [5, 1])
{ const hers = { 'khan academy mcat prep': 5, lunch: 1, 'noah’s arc movie w mom (copy)': 1 }, g = (x) => (/mcat/i.test(x.title) ? 1 : -1)
  eq('like what she said: same words, or a word and the goal', ['MCAT prep', 'MCAT study', 'Noah’s Arc movie w mom', 'Breakfast'].map(x => likeHers(x, hers, g)), [5, 5, 1, 1])
  eq('not like it', ['Shower', 'Bloom dev', 'Bus ride', 'Call mom', ''].map(x => likeHers(x, hers, g)), [null, null, null, null, null])
  eq('a word in common is not enough by itself', likeHers('MCAT study', hers), null)
  eq('her own word for it still wins', worthOf(t('MCAT prep'), { hers: { ...hers, 'mcat prep': 2 }, goal: g }), 2)
  eq('the closest one counts', likeHers('Walk Prince again', { 'walk prince': 4, 'walk home': 1 }), 4)
  eq('five coins', COINS.length, 5) }
eq('never over five', worthOf(t('Thesis', { dose: true, stays: true, endMs: at(12) }), { goal }), 5)
eq('only what was ticked, once', coinsFrom([t('A'), t('A'), t('B', { done: false }), t('C', { assumed: true }), t('D', { block: true })]).map(c => c.id), ['A'])
eq('her usual day', [usualTotal([10, 0, 20, 0, 12, 14]), usualTotal([30]), usualTotal([])], [13, 12, 12])
for (const u of [6, 12, 40]) eq(`prices always rise (${u})`, pricesFor(u).every((p, i, all) => p.price >= 1 && (!i || p.price > all[i - 1].price)), true)
const coins = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), title: 'x', worth: 1 }))
eq('nothing done buys nothing', [jarOf([], 20).best, jarOf([], 20).next], [null, { id: 'copper', name: 'Copper', needs: 2 }])
eq('a usual day buys opal', jarOf(coins(20), 20).best, 'opal')
eq('the best there is has nothing after it', [jarOf(coins(60), 20).best, jarOf(coins(60), 20).next], ['stardust', null])
eq('only a day well over her usual glows for its material', [isGrand('moonstone'), isGrand('stardust'), isGrand('opal'), isGrand('copper'), isGrand('')], [true, true, false, false, false])
eq('ten materials', [STUFFS.length, stuffRank('gold') > stuffRank('silver'), stuffRank('tin')], [10, true, -1])
{ const day = (stuffs) => dayRecap({ date: '2026-12-26', tasks: [], now: at(22), stuffs })
  eq('goodnight gives the best it can buy', day(['copper', 'silver']).badge.stuff, 'silver')
  eq('with an empty jar the medal is what it always was', 'stuff' in day([]).badge, false)
  const saved = normalizeBadge({ glyph: 'glyph:sun', stuff: 'copper' })
  eq('more done after: it goes up', goodnightCoin(saved, day(['copper', 'silver', 'gold'])).badge.stuff, 'gold')
  eq('a metal picked before that was automatic goes up too', goodnightCoin(normalizeBadge({ glyph: 'glyph:sun', stuff: 'copper', chose: true }), day(['copper', 'gold'])).badge.stuff, 'gold')
  eq('something unticked after: it stays', goodnightCoin(normalizeBadge({ glyph: 'glyph:sun', stuff: 'gold' }), day(['copper'])).badge.stuff, 'gold')
  eq('an old or odd one is read as before', [normalizeBadge({ glyph: 'glyph:sun' }).stuff, normalizeBadge({ glyph: 'glyph:sun', stuff: 'cheese' }).stuff], [undefined, undefined]) }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
