import assert from 'node:assert/strict'
import { addLook, byTime, changeLook, nightOf, normalizeLooks, onOneDay, putLook, setsOutClothes, removeLook, sameClothes, shotAt } from '../src/lib/looks.js'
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
// Set out for tomorrow. Which steps are about it:
for (const t of ["Set out tomorrow's clothes", 'Set out clothes', 'Lay out outfit', 'Pick tomorrow’s outfit', 'Clothes for tomorrow', 'Put clothes out for tomorrow']) eq(setsOutClothes(t), true, t)
for (const t of ['Wash clothes', 'Hang clothes to dry', 'Change into work clothes', 'Put clothes away', 'Get clothes out of dryer', 'Pack clothes for tomorrow', 'Set out vitamins', '']) eq(setsOutClothes(t), false, t)
const PM = Date.parse('2026-12-26T22:30:00'), AM = Date.parse('2026-12-27T01:10:00'), N = '2026-12-26', X = '2026-12-27', step = 'r-1~s', what = "Set out tomorrow's clothes"
eq([nightOf(PM), nightOf(AM)], [N, N])
// Put on that step: it's tomorrow's clothes, and the day it was taken keeps its other look. Undo puts it back.
const days = { [N]: addLook(addLook({}, { id: 'a', at: T, items: ['w1'], pics: ['p1'] }).outfit, { id: 'b', at: PM, items: ['w2'], pics: ['p2'], note: 'n', name: '' }).outfit }
const put = putLook(days, N, 'b', step, what); eq(put[N].items, ['w1']); eq(put[N].looks.length, 1)
eq(put[X].looks, [{ id: 'b', at: PM, items: ['w2'], pics: ['p2'], note: 'n', name: what, on: step, laid: true }]); eq(put[X].items, ['w2'])
eq(normalizeOutfits(put)[X].looks, put[X].looks)   // kept whole through a save
const back = putLook(put, X, 'b', undefined); eq(normalizeOutfits(back)[N].looks, normalizeOutfits(days)[N].looks); eq(back[N].items, ['w2']); eq(back[X].looks, []) 
// Any other task: it stays what you had on, with its clothes.
const other = putLook(days, N, 'b', 'r-2', 'Dinner out'); eq([other[N].looks[1].on, other[N].looks[1].name], ['r-2', 'Dinner out']); eq(other[X], undefined); eq(other[N].items, ['w2'])
// It's the plan until a photo of getting dressed, even one soon after it. A coat picked at goodnight stays when it's renamed.
const on = addLook(put[X], { id: 'c', at: PM + 10 * M, items: ['w5'], pics: [] }); eq(on.outfit.looks.length, 2); eq(on.outfit.items, ['w5'])
eq(changeLook({ ...put[X], items: ['w2', 'coat'] }, 'b', { name: 'x' }).items, ['w2', 'coat'])
// Left on both days, it's on the one it was set out for; days with nothing twice are left as they are.
const L = (id, more = {}) => ({ id, at: PM, items: ['w1'], pics: [], ...more }), both = { [N]: { items: [], looks: [L('b'), L('z')] }, [X]: { items: ['w1'], looks: [L('b', { on: 'r-1~s', laid: true })] } }
eq(Object.values(onOneDay(both)).map(o => o.looks.map(l => l.id)), [['z'], ['b']]); eq(normalizeOutfits(both)[N].looks.map(l => l.id), ['z']); eq(onOneDay(put), put)
console.log('looks: all passed')
