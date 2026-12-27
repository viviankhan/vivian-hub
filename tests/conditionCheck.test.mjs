import assert from 'node:assert/strict'
import { CHECK, dueCheck, gapFor, rateEpisode, skipCheck, usualLength } from '../src/lib/conditionCheck.js'
import { checkInRecords, effectTotalsBetween, endEpisode, happensOnce, isOnce, makeEffect, strengthsOf } from '../src/lib/wellness.js'
import { applyDetails } from '../src/lib/quickLog.js'

const H = 3600000, T = new Date(2026, 11, 27, 12, 0).getTime(), iso = (ms) => new Date(ms).toISOString()
const fx = [{ id: 'm', name: 'Migraine', kind: 'physical' }, { id: 'a', name: 'Anxious', kind: 'mental' }]
const one = (over = {}) => ({ id: 'e', effectId: 'm', start: iso(T), end: null, note: '', photos: [], intensity: 5, ...over })
const due = (episodes, now, more = {}) => dueCheck({ episodes, effects: fx, now, ...more })?.ep.id ?? null
const past = (hours) => hours.map((h, i) => one({ id: 'p' + i, start: iso(T - (i + 2) * 48 * H), end: iso(T - (i + 2) * 48 * H + h * H) }))

// Nothing sooner than two hours, and only what's physical and still going.
assert.equal(due([one()], T + 1.9 * H), null)
assert.equal(due([one()], T + 2 * H), 'e')
assert.equal(due([one({ effectId: 'a' })], T + 9 * H), null)
assert.equal(due([one({ end: iso(T + H) })], T + 9 * H), null)
assert.equal(due([one({ end: iso(T) })], T + 9 * H), null, 'logged with Status off')

// How long it usually lasts sets the first check, halfway there. One left on overnight, or a single moment, says nothing.
assert.equal(usualLength(past([6, 6]), 'm'), null)
assert.equal(usualLength([...past([6, 10, 8]), one({ id: 'x', start: iso(T - 900 * H), end: iso(T - 870 * H) }), one({ id: 'y', start: iso(T), end: iso(T) })], 'm'), 8 * H)
assert.equal(due([one(), ...past([6, 10, 8])], T + 3.5 * H), null)
assert.equal(due([one(), ...past([6, 10, 8])], T + 4 * H), 'e')
assert.equal(gapFor(one(), past([.5, .5, .5]), T), 2 * H)

// The same again waits longer each time. A change comes back to two hours.
let l = rateEpisode([one()], 'e', 5, T + 2 * H)
assert.equal(gapFor(l[0], l, T + 2 * H), 4 * H)
l = rateEpisode(l, 'e', 4, T + 6 * H)
assert.equal(gapFor(l[0], l, T + 6 * H), 8 * H)
const worse = rateEpisode(l, 'e', 8, T + 14 * H)
assert.equal(gapFor(worse[0], worse, T + 14 * H), 2 * H)
assert.deepEqual(strengthsOf(worse[0]), [5, 5, 4, 8])
assert.equal(worse[0].intensity, 8)
// Strong is never left past four hours; nearly gone is asked about soon.
let s = one({ intensity: 8 }); s = [s]; for (const h of [2, 6, 10]) s = rateEpisode(s, 'e', 8, T + h * H)
assert.equal(gapFor(s[0], s, T + 10 * H), CHECK.strong)
let low = [one({ intensity: 2 })]; for (const h of [2, 4]) low = rateEpisode(low, 'e', 2, T + h * H)
assert.equal(gapFor(low[0], low, T + 4 * H), 2 * H)
// Still going, with no number, waits longer too, and never past a day.
let none = [one({ intensity: null })]; for (const h of [2, 6, 14, 30, 54]) none = rateEpisode(none, 'e', null, T + h * H)
assert.equal(gapFor(none[0], none, T + 54 * H), 24 * H); assert.equal(none[0].intensity, null)
// Going for days, once a day.
assert.equal(gapFor(one(), [], T + 80 * H), 24 * H)

// Dragged about for a moment, it's one answer.
const twice = rateEpisode(rateEpisode([one()], 'e', 6, T + 2 * H), 'e', 7, T + 2 * H + 60000)
assert.deepEqual(strengthsOf(twice[0]), [5, 7]); assert.equal(twice[0].checks, 1)
// × waits, twice as long.
const no = skipCheck([one()], 'e', T + 2 * H)
assert.equal(due(no, T + 5.9 * H), null); assert.equal(due(no, T + 6 * H), 'e')

// In something fixed, after it. Through the night, once she's been up a while.
assert.equal(due([one()], T + 3 * H, { busyUntil: T + 4 * H }), null)
assert.equal(due([one()], T + 4 * H, { busyUntil: T + 4 * H }), 'e')
const woke = T + 20 * H
assert.equal(due([one()], woke + 5 * 60000, { wokeAt: woke }), null)
assert.equal(due([one()], woke + CHECK.up, { wokeAt: woke }), 'e')
// The one waiting longest first.
assert.equal(due([one({ id: 'new', start: iso(T + H) }), one()], T + 9 * H), 'e')
// Correcting one that's over changes its last number and asks nothing.
const over = rateEpisode(endEpisode(l, 'm', new Date(T + 7 * H)), 'e', 3, T + 90 * H)
assert.deepEqual(strengthsOf(over[0]), [5, 5, 3]); assert.equal(over[0].checkedAt, l[0].checkedAt)

// Status off: one moment, as many times as it happens, beside one that's running.
for (const n of ['Bowel movement', 'BM', 'Nosebleed', 'Hot flash', 'Threw up']) assert.equal(happensOnce(n), true, n)
for (const n of ['Migraine', 'Nauseous', 'Swollen joints', 'Fatigued', 'Feeling low']) assert.equal(happensOnce(n), false, n)
assert.equal(makeEffect({ name: 'Nosebleed' }).once, true); assert.equal(makeEffect({ name: 'Nosebleed', once: false }).once, false); assert.equal('once' in makeEffect({ name: 'Migraine' }), false)
const got = checkInRecords({ conditions: [{ effectId: 'm', once: true, intensity: 3 }], episodes: [one()], now: new Date(T + H) }).episodes
assert.equal(got.length, 2); assert.ok(isOnce(got[0])); assert.equal(got[0].intensity, 3)
const ci = { id: 'c', date: '2026-12-27', ts: iso(T), mood: 3 }
assert.ok(isOnce(applyDetails({ checkins: [ci], checkinId: 'c', conditions: [{ effectId: 'm', once: true }], date: '2026-12-27' }).episodes[0]))
// It counts, with no time to it.
const sum = effectTotalsBetween([one({ end: iso(T) }), one({ id: 'f', start: iso(T + H), end: iso(T + 2 * H), intensity: 4, ratings: [{ at: iso(T), n: 9 }, { at: iso(T), n: 4 }] })], '2026-12-27', '2026-12-27', T + 5 * H).get('m')
assert.deepEqual([sum.count, sum.mins, sum.peak], [2, 60, 9])
assert.equal(effectTotalsBetween([one({ end: iso(T) })], '2026-12-26', '2026-12-26', T + 5 * H).size, 0)
console.log('conditionCheck: ok')
