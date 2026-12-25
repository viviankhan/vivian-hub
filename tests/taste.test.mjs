// How the profile is shown (src/lib/taste.js). Made-up records only.
import { tasteOf, withChoice, noteSeen, topicsOf } from '../src/lib/taste.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) pass++; else { fail++; console.log('  FAIL', n, JSON.stringify(x)) } }
const parts = ['capacity', 'habits', 'body', 'likes']
const say = (n, text) => Array.from({ length: n }, (_, i) => ({ at: i, text }))
const days = (n, f, o = {}, s = 5, from = 1, v = {}) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-12-${String(from + i).padStart(2, '0')}`, { forms: { [f]: { s, o } }, v }]))
const T = (x = {}) => tasteOf({ parts, ...x })
const twenty = Array(20).fill('word').join(' ')
ok('short writer: quick facts', T({ texts: say(12, 'Good lab day') }).form === 'short')
ok('longer notes: summaries, with the true median', T({ texts: say(12, twenty) }).form === 'words' && /median 20 words/.test(T({ texts: say(12, twenty) }).formWhy))
ok('adds photos: charts', T({ checkins: Array.from({ length: 12 }, (_, i) => ({ photos: i % 2 ? ['p'] : [] })) }).form === 'pictures')
ok('used, so it stays', T({ seen: days(9, 'short', { body: 1 }) }).form === 'short' && T({ seen: days(9, 'short', {}, 40) }).form === 'short')
ok('viewed four days, never used: the next', T({ seen: days(4, 'short') }).form === 'pictures' && T({ seen: days(3, 'short') }).form === 'short')
ok('a glance under three seconds is not a view', T({ seen: days(9, 'short', {}, 1) }).form === 'short')
const all = { ...days(2, 'short', { body: 1 }), ...days(4, 'short', {}, 5, 3), ...days(4, 'pictures', {}, 5, 9), ...days(4, 'words', {}, 5, 13) }
ok('each had a turn: the one used most per view', T({ seen: all }).form === 'short' && /on 2 of the 6 days/.test(T({ seen: all }).formWhy), T({ seen: all }))
ok('a tie keeps the first view and claims nothing', (() => { const t = T({ seen: { ...days(1, 'short', { body: 1 }), ...days(3, 'short', {}, 5, 2), ...days(1, 'pictures', { body: 1 }, 5, 5), ...days(3, 'pictures', {}, 5, 6), ...days(1, 'words', { body: 1 }, 5, 9), ...days(3, 'words', {}, 5, 10) } }); return t.form === 'short' && /None of them stood out/.test(t.formWhy) })())
ok('none used at all: it settles instead of cycling', T({ seen: { ...days(4, 'short'), ...days(4, 'pictures', {}, 5, 5), ...days(4, 'words', {}, 5, 9) } }).form === 'short')
const both = noteSeen(noteSeen({}, '2026-12-01', { form: 'short', seconds: 60, open: ['body'] }), '2026-12-01', { form: 'pictures', seconds: 2 })
ok('time and opens stay with the form that had them', both['2026-12-01'].forms.short.s === 60 && both['2026-12-01'].forms.short.o.body === 1 && both['2026-12-01'].forms.pictures.s === 2 && !both['2026-12-01'].forms.pictures.o.body, both)
ok('writing about MBTI, for or against, does not bring it up', ['I don’t want MBTI or personality tests', 'Retook the MBTI, INFP again'].every(t => T({ texts: say(12, t) }).type === 'fold'))
ok('“both” or “skip” does not either', T({ told: { answers: { EI1: 'c', TF1: 's' } } }).type === 'fold')
ok('an answer or a pick does', T({ told: { answers: { EI1: 'a' } } }).type === 'lead' && T({ told: { picks: { EI: 'I' } } }).type === 'lead')
ok('opened on two days leads, on one not yet', T({ seen: days(2, 'short', { type: 1 }) }).type === 'lead' && T({ seen: days(1, 'short', { type: 1 }) }).type === 'fold')
ok('a row never in view was not passed over', T({ seen: days(9, 'short', { body: 1 }) }).type === 'fold')
ok('in view on five days and never opened: put away', T({ seen: days(5, 'short', { body: 1 }, 5, 1, { type: 1 }) }).type === 'off' && T({ seen: days(4, 'short', { body: 1 }, 5, 1, { type: 1 }) }).type === 'fold')
ok('their choice wins both ways', withChoice(T({ told: { answers: { EI1: 'a' } } }), { type: 'off' }).type === 'off' && withChoice(T(), { type: 'lead', form: 'words' }).form === 'words' && withChoice(T(), { type: 'lead' }).type === 'lead')
ok('and adapting again lets go of it', withChoice(T({ texts: say(12, 'Good lab day') }), { form: undefined }).form === 'short')
ok('what they open comes first, not what they write about', T({ texts: say(12, 'Migraine again'), seen: days(2, 'short', { likes: 1 }) }).order[0] === 'likes' && T({ texts: say(12, 'Migraine again') }).order.join() === parts.join())
ok('topics are found in a question', topicsOf('How has my sleep been?').join() === 'body')
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
