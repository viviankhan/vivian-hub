// How the profile is shown (src/lib/taste.js). Made-up records only.
import { tasteOf, noteSeen, nextForm, topicsOf } from '../src/lib/taste.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) pass++; else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
const parts = ['capacity', 'habits', 'body', 'likes']
const say = (n, text) => Array.from({ length: n }, (_, i) => ({ at: i, text }))
const days = (n, f, o = {}, s = 5, from = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-12-${String(from + i).padStart(2, '0')}`, { f, s, o }]))
const T = (x = {}) => tasteOf({ parts, ...x })
const long = 'This is a much longer note that goes on for a while about the day and everything in it.'
ok('short writer: short facts', T({ texts: say(12, 'Good lab day') }).form === 'short')
ok('long writer: sentences', T({ texts: say(12, long) }).form === 'words')
ok('adds photos: pictures', T({ checkins: Array.from({ length: 12 }, (_, i) => ({ photos: i % 2 ? ['p'] : [] })) }).form === 'pictures')
ok('used, so it stays', T({ seen: days(9, 'short', { body: 1 }) }).form === 'short')
ok('on screen long enough counts as used', T({ seen: days(9, 'short', {}, 40) }).form === 'short')
ok('unused four days: the next form', T({ seen: days(4, 'short') }).form === 'pictures' && T({ seen: days(3, 'short') }).form === 'short')
const all = { ...days(2, 'short', { body: 1 }), ...days(4, 'short', {}, 5, 3), ...days(4, 'pictures', {}, 5, 7), ...days(4, 'words', {}, 5, 11) }
ok('all three tried: back to the one that got used', T({ seen: all }).form === 'short' && /used it on 2 days/.test(T({ seen: all }).formWhy), T({ seen: all }))
ok('a hand-picked form always wins', T({ seen: days(9, 'words'), told: { form: 'words' } }).form === 'words')
ok('writing longer later does not flip it mid-way', T({ texts: say(12, long), seen: days(2, 'short', { body: 1 }) }).form === 'short')
ok('no sign of interest: at the end', T({ texts: say(12, 'Good lab day') }).type === 'fold')
ok('"personality" on its own is not interest', T({ texts: say(12, 'He has a big personality') }).type === 'fold')
ok('wrote about it: leads', T({ texts: say(1, 'Retook the MBTI, INFP again') }).type === 'lead')
ok('looked it up: leads', T({ webRows: [{ root: '16personalities.com', bucket: '2026-12-10T10:00:00Z' }] }).type === 'lead')
ok('opened on two days: leads; one: not yet', T({ seen: days(2, 'short', { type: 1 }) }).type === 'lead' && T({ seen: days(1, 'short', { type: 1 }) }).type === 'fold')
ok('passed over five days: gone', T({ seen: days(5, 'short', { body: 1 }) }).type === 'off' && T({ seen: days(4, 'short', { body: 1 }) }).type === 'fold')
ok('put away by hand beats interest', T({ texts: say(3, 'MBTI again'), told: { type: 'off' } }).type === 'off')
ok('what you open comes first', T({ seen: days(2, 'short', { likes: 1 }) }).order[0] === 'likes')
ok('then what you write about', T({ texts: say(12, 'Migraine again, no sleep') }).order[0] === 'body')
ok('no record: the usual order', T().order.join() === parts.join() && T().type === 'fold')
let s = noteSeen({}, '2026-12-01', { form: 'short', seconds: 4.4, open: ['body'] }); s = noteSeen(s, '2026-12-01', { form: 'short', seconds: 10, open: ['likes'] })
ok('a day adds up', s['2026-12-01'].s === 14 && s['2026-12-01'].o.body && s['2026-12-01'].o.likes, s)
ok('the forms go round, topics are found', nextForm('words') === 'short' && topicsOf('How has my sleep been?').join() === 'body')
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
