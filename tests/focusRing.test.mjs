// The Focus ring's lengths (src/lib/focusRing.js): a step's piece is what was
// done in it plus what is still planned.
import { ringPieces, placePieces } from '../src/lib/focusRing.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('ok', n) } else { fail++; console.log('FAIL', n, x) } }
const M = 60000
const list = [{ id: 'a', subs: [{ id: 'x' }, { id: 'y' }] }, { id: 'b', subs: [] }]
const shares = { a: 10 * M, 'a/x': 5 * M, 'a/y': 5 * M, b: 10 * M }
const at = (done, acc = {}, cur = null) => ringPieces(list, { done, acc, cur, since: null }, shares, 0)
let p = at({}, {}, 'a/x')
ok('as planned before anything', p[0].len === 10 * M && p[0].fill === 0 && p[0].subs.length === 2 && p[1].len === 10 * M, JSON.stringify(p))
p = at({ 'a/x': 2 * M })
ok('done quicker: it joins the piece, which shrinks', p[0].len === 7 * M && p[0].fill === 2 * M && p[0].subs.map(c => c.id).join() === 'y', JSON.stringify(p[0]))
p = at({ 'a/x': 9 * M })
ok('done slower: the piece grows', p[0].len === 14 * M && p[0].fill === 9 * M)
p = at({}, { 'a/x': 8 * M }, 'a/x')
ok('running over grows it while it happens', p[0].len === 13 * M && p[0].subs[0].len === 8 * M)
p = at({ 'a/x': 0 })
ok('ticked with no time keeps its planned length', p[0].len === 10 * M && p[0].fill === 5 * M)
p = at({ a: 6 * M, 'a/x': 2 * M })
ok('the step ticked: one whole piece, as long as it took', p[0].done && p[0].len === 6 * M && p[0].fill === p[0].len && !p[0].subs.length)
p = at({ a: 1000 })
ok('never too thin to see', p[0].len === 0.02 * 20 * M)
const q = placePieces(at({ 'a/x': 2 * M }), 0)
ok('they fill the ring, end to end', q.a.a === 0 && Math.abs(q.a.b - q.b.a) < 1e-9 && Math.abs(q.b.b - 1) < 1e-9, JSON.stringify(q))
ok('what is open sits under the part not filled yet', q['a/y'].a >= q.a.f && q['a/y'].b <= q.a.b + 1e-9)
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1)
