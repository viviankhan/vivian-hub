// Which one thing is said above Today's timeline (src/lib/oneLine.js).
import { rankLines, rememberAs, ORDER, URGENT } from '../src/lib/oneLine.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(x)) }
const it = (kind, o = {}) => ({ key: kind, kind, ...o }), kinds = (l, o) => rankLines(l, o).map(x => x.kind).join()

ok('nothing waiting, nothing said', rankLines([]).length === 0 && rankLines(null).length === 0 && rankLines([null, false, undefined]).length === 0)
ok('whatever order they arrive in, the same one leads', kinds([it('night'), it('miss'), it('eat'), it('fit-ask')]) === 'fit-ask,eat,miss,night' && kinds([it('fit-ask'), it('eat'), it('night'), it('miss')]) === 'fit-ask,eat,miss,night')
ok('every kind sorts into the one order', kinds([...ORDER].reverse().map(k => it(k))) === ORDER.join())
ok('an overlap outranks everything that looks back', ['miss', 'late', 'pattern', 'app', 'night', 'away'].every(k => kinds([it(k), it('fit-ask')]).startsWith('fit-ask')))
ok('what to do next outranks looking back, and not a question about now', kinds([it('late'), it('do-now'), it('mood')]) === 'mood,do-now,late')
ok('records come last', kinds([it('taken-off'), it('changes'), it('night')]) === 'night,changes,taken-off')
ok('one whose notification you tapped goes first', kinds([it('fit-ask'), it('morning', { asked: true })]) === 'morning,fit-ask')
ok('a kind it doesn’t know is kept, at the end', kinds([it('new'), it('taken-off')]) === 'taken-off,new')
ok('two of a kind keep the order they came in', rankLines([it('did', { key: 'b' }), it('did', { key: 'a' })]).map(x => x.key).join() === 'b,a')
ok('put away stays away', kinds([it('mood', { dismissed: true }), it('miss')]) === 'miss')
ok('past its time, it’s gone', kinds([it('fit-ask', { until: 100 }), it('miss')], { now: 100 }) === 'miss' && kinds([it('fit-ask', { until: 101 })], { now: 100 }) === 'fit-ask')
ok('no end given means it stays', kinds([it('miss', { until: null })], { now: 1e15 }) === 'miss')
ok('two about the same thing are one, the more pressing', kinds([it('miss', { about: ['d_1'] }), it('did', { about: ['d_1'] })]) === 'did')
ok('one that also covers something else is kept', kinds([it('miss', { about: ['d_1', 'd_2'] }), it('did', { about: ['d_1'] })]) === 'did,miss')
ok('one put away or expired doesn’t hide another about the same thing', kinds([it('did', { about: ['a'], dismissed: true }), it('late', { about: ['a'] })]) === 'late' && kinds([it('did', { about: ['a'], until: 1 }), it('late', { about: ['a'] })], { now: 5 }) === 'late')
ok('the same key twice is once', rankLines([it('did'), it('did')]).length === 1)
ok('nothing is dropped otherwise', rankLines(ORDER.map(k => it(k))).length === ORDER.length)
ok('while a timer runs, only what can’t wait', kinds([it('eat'), it('miss'), it('do-now'), it('fit-ask'), it('med-note')], { focus: true }) === 'fit-ask' && kinds(ORDER.map(k => it(k)), { focus: true }) === URGENT.join())
// One thing from Insights, invented here: { key, kind, text, version, until, open }.
const found = (version, o = {}) => ({ key: 'insight:walks', kind: 'insight', text: 'An invented finding.', version, until: 1000, open: 'walks', ...o })
ok('one from Insights comes after everything about today', kinds([found('a'), ...['fit-ask', 'eat', 'med-note', 'do-now', 'did', 'miss', 'inbox'].map(k => it(k))]) === 'fit-ask,eat,med-note,do-now,did,miss,inbox,insight')
ok('it comes through as it was given', rankLines([found('a')])[0].open === 'walks')
ok('it expires, and waits while a timer runs', !rankLines([found('a')], { now: 1000 }).length && !rankLines([found('a')], { focus: true }).length)
const put = { [rememberAs(found('a'))]: 5 }
ok('put away, it stays gone', !rankLines([found('a')], { answered: put }).length)
ok('new evidence is said once', rankLines([found('b')], { answered: put }).length === 1 && !rankLines([found('b')], { answered: { ...put, [rememberAs(found('b'))]: 6 } }).length)
ok('two versions at once are one', rankLines([found('b'), found('a')]).map(x => x.version).join() === 'b')
const given = [it('night'), it('eat')]; rankLines(given)
ok('the list it was given is left as it was', given[0].kind === 'night')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
