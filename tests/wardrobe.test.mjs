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
// Categories: tap one and only what it can't be worn with comes off.
const mk = (kind, color, at) => ({ kind, color, pattern: 'plain', name: '', at }), closet = { w1: mk('sweater', '#cc3333', 1), w2: mk('sweater', '#3355cc', 2), w3: mk('tee', '#ffffff', 3), w4: mk('trousers', '#223344', 4), w5: mk('skirt', '#33aa55', 5) }
eq(W.putOn(['coat', 'w1', 'w4', 'boots'], 'w2', closet), ['coat', 'w2', 'w4', 'boots']); eq(W.putOn(['w1', 'w4'], 'w5', closet), ['w1', 'w5']); eq(W.putOn(['w1', 'w4'], 'w3', closet), ['w1', 'w4', 'w3']); eq(W.putOn(['coat', 'boots', 'hat'], 'jacket', closet), ['jacket', 'boots', 'hat']); eq(W.putOn(['w1', 'hat'], 'hat', closet), ['w1']); eq(W.putOn(['hat'], 'scarf', closet), ['hat', 'scarf'])
eq(W.RACKS.flatMap(r => r.kinds).length, 21); eq(W.rackOf('dress'), 'dresses')
eq(W.onRack('tops', closet, { by: 'color' }), ['w1', 'w2', 'w3', 'longsleeve']); eq(W.onRack('tops', closet, { by: 'worn', outfits: { '2026-12-01': { items: ['w2'] }, '2026-12-05': { items: ['w1'] } }, own: true }), ['w1', 'w2', 'w3']); eq(W.onRack('tops', closet, { suits: ['tee', 'coat'], own: true }), ['w3', 'w2', 'w1']); eq(W.onRack('extras', closet, { suits: ['gloves'] })[0], 'gloves')
eq(W.onRack('', closet, { own: true }).length, 5)
// The cut: said by the photo, or read from the name of one saved before.
const cut = (kind, name, c) => W.cutOf(W.normalizePiece({ kind, name, cut: c, color: '#223344' }))
eq([cut('trousers', 'Black leggings'), cut('trousers', 'Blue jeans'), cut('tee', 'Red tank top'), cut('trousers', 'Navy dress pants'), cut('longsleeve', 'Green turtleneck'), cut('sweater', 'Green turtleneck')], ['leggings', 'jeans', 'tank', 'slacks', 'turtleneck', 'turtleneck'])
eq([cut('trousers', 'Blue pants'), cut('trousers', 'Blue pants', 'slacks'), cut('trousers', 'Blue jeans', 'plain'), cut('tee', 'x', 'slacks'), cut('scarf', 'Turtleneck scarf')], ['', 'slacks', '', '', ''])
const pants = (name, cut) => ({ kind: 'trousers', color: '#111111', pattern: 'plain', name, cut }), have = { w1: { ...pants('Black leggings'), at: 1 } }
eq(W.sameAs(pants('Black jeans'), have), null); eq(W.sameAs(pants('Black pants', 'leggings'), have), 'w1'); eq(W.sameAs(pants('Black pants'), have), 'w1')
eq(W.pieceOf('w1', { w1: { kind: 'trousers', cut: 'slacks', name: '' } }).name, 'Dress pants')
console.log('wardrobe: all passed')
