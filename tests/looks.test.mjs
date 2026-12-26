import assert from 'node:assert/strict'
import { addLook, byTime, changeLook, normalizeLooks, removeLook, sameClothes, shotAt } from '../src/lib/looks.js'
import { normalizeOutfits } from '../src/lib/daybreak.js'
const eq = assert.deepEqual, T = Date.parse('2026-12-26T13:15:00'), M = 60000
// Four photos of one outfit are one look, at the time of the first.
eq(byTime([{ at: T + 3 * M }, { at: T }, { at: T + 5 * M }]).map(g => [g.at, g.shots.length]), [[T, 3]])
eq(byTime([{ at: T }, { at: T + 300 * M }]).length, 2)
// The same tee looking black in shadow isn't a second tee; two in one photo are.
eq(sameClothes([[{ kind: 'tee', color: '#223' }, { kind: 'trousers' }], [{ kind: 'tee', color: '#111' }, { kind: 'shoes' }]]).map(p => p.kind), ['tee', 'trousers', 'shoes'])
eq(sameClothes([[{ kind: 'sweater' }, { kind: 'sweater' }]]).length, 2)
// It replaces last night's plan, keeps its note, and joins one close by.
let r = addLook({ items: ['coat'], note: 'warm', lo: 1, hi: 5 }, { id: 'a', at: T, items: ['w1'], pics: ['p1'] })
eq([r.outfit.items, r.outfit.note, r.outfit.lo], [['w1'], 'warm', 1])
r = addLook(r.outfit, { id: 'b', at: T - 5 * M, items: ['w2'], pics: ['p2'] }); eq(r.id, 'a'); eq(r.outfit.looks, [{ id: 'a', at: T - 5 * M, items: ['w1', 'w2'], pics: ['p1', 'p2'] }])
// Changed for the evening: both are kept, and the later one is what's on.
r = addLook(r.outfit, { id: 'c', at: T + 300 * M, items: ['w9'], pics: ['p3'] }); eq(r.outfit.looks.length, 2); eq(r.outfit.items, ['w9'])
eq(removeLook(r.outfit, 'c').items, ['w1', 'w2']); eq(removeLook(removeLook(r.outfit, 'c'), 'a').items, [])
eq(changeLook(r.outfit, 'a', { at: T }).looks[0].at, T)
eq(normalizeLooks([{ id: 'x' }, null, { at: 5 }]), [])
// Kept through a save, and a day with a photo is never aged out.
const many = Object.fromEntries(Array.from({ length: 140 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), { items: ['tee'] }])); many['2026-01-01'] = r.outfit
const kept = normalizeOutfits(many); eq(kept['2026-01-01'].looks.length, 2); eq(kept['2026-01-02'], undefined); eq(Object.keys(kept).length, 121)
eq(normalizeOutfits({ '2026-12-26': { items: ['tee'] } })['2026-12-26'].looks, undefined)
eq(shotAt(T, '2026-12-26', '2026-12-26', T + M), T); eq(shotAt(null, '2026-12-26', '2026-12-26', T), T); eq(shotAt(T + 1e9, null, '2026-12-26', T), T)
eq(new Date(shotAt(null, '2026-12-20', '2026-12-26', T)).toDateString(), new Date('2026-12-20T12:00:00').toDateString())
console.log('looks: all passed')
