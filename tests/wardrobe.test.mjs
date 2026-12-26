import assert from 'node:assert/strict'
import * as W from '../src/lib/wardrobe.js'
import { neverPicked } from '../src/lib/daybreak.js'
const eq = assert.deepEqual, green = { kind: 'sweater', color: '#3F7A5A', pattern: 'plain', name: ' Green  sweater ' }
eq(W.normalizePiece(green), { kind: 'sweater', color: '#3f7a5a', color2: '', pattern: 'plain', name: 'Green sweater', at: 0 })
eq(W.normalizePiece({ kind: 'spaceship', color: '#000000' }), null); eq(W.normalizePiece({ kind: 'tee', color: 'red' }), null); eq(W.normalizePiece({ kind: 'tee', color: '#ffffff', pattern: 'leopard' }).pattern, 'plain')
let n = 0; const id = () => 'w' + ++n
const a = W.takeIn([green, { kind: 'trousers', color: '#223344' }, { kind: 'nope' }], {}, id); eq(Object.keys(a.add), ['w1', 'w2']); eq(a.wear, ['w1', 'w2'])
const b = W.takeIn([{ ...green, color: '#447e60' }, { kind: 'sweater', color: '#b03040' }], a.add, id); eq(b.wear, ['w1', 'w3']); eq(Object.keys(b.add), ['w3'])   // seen before: not added again
eq(W.takeIn([{ ...green, pattern: 'stripes' }], a.add, id).wear, ['w4'])
const all = { ...a.add, ...b.add }; all.w1.at = 5; all.w3.at = 9
eq(W.mineOf('sweater', all), 'w3'); eq(W.mineOf('sweater', all, { '2026-12-20': { items: ['w1', 'coat'] } }), 'w1'); eq(W.mineOf('coat', all), 'coat')
eq(W.piecesOf(['w1', 'gone', 'coat'], all).map(p => p.name), ['Green sweater', 'Winter coat']); eq(Object.keys(W.normalizeWardrobe({ w1: all.w1, bad: all.w1, w9: null })), ['w1'])
// Wearing your own sweater counts as wearing a sweater.
const nights = Object.fromEntries([1, 2, 3, 4].map(d => [`2026-12-0${d}`, { items: ['w1'], shown: ['sweater', 'scarf'] }])); eq(neverPicked(nights, all), ['scarf'])
console.log('wardrobe: all passed')
