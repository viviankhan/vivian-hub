// What the blob asks about you: only from what it has seen, once, and never at a bad moment.
import assert from 'node:assert/strict'
import { gaps, nextWho } from '../src/lib/whoAsk.js'
const at = (d, h) => new Date(2026, 11, d, h).getTime(), now = at(20, 14), day = (i) => `2026-12-${String(20 - i).padStart(2, '0')}`
const entries = [1, 2, 3, 4, 5].map(i => ({ date: day(i), title: 'Walk', people: ['Mara'] })).concat([1, 2].map(i => ({ date: day(i), title: 'Lab', people: ['Sam'] })), [1, 4, 8].map(i => ({ date: day(i), title: 'Climbing', people: ['Tide Pool'] })))
const base = { entries, goals: [{ id: 'g', name: 'Chemistry', why: 'Bloom wrote this.' }], now }
const all = gaps(base).map(x => x.say)
assert.deepEqual(all, ['What do you want out of Chemistry?', 'What does climbing do for you?', 'Who’s Mara to you?'])
assert.deepEqual(gaps({ now }), [], 'nothing seen, nothing asked: never a line that fits anybody')
const first = nextWho(base); assert.equal(first.key, 'who:goal:g')
const next = (more) => nextWho({ ...base, ...more })?.key ?? null
assert.equal(next({ answers: { 'who:goal:g': { text: 'x' } } }), 'who:move:climbing', 'what you’ve told it isn’t asked again')
assert.equal(next({ asked: { 'who:goal:g': { closed: at(18, 9), at: at(18, 9) } } }), 'who:move:climbing', 'nor what you closed')
assert.equal(next({ asked: { 'who:goal:g': { at: now - 600000, asks: 1 } } }), 'who:goal:g', 'the one that’s up stays up')
assert.equal(next({ asked: { 'who:goal:g': { at: now - 3 * 3600000, asks: 1 } } }), null, 'one a day')
assert.equal(next({ asked: { 'who:goal:g': { at: at(17, 9), asks: 3 } } }), 'who:move:climbing', 'left alone three times is an answer')
assert.equal(next({ asked: { 'who:a': { closed: at(18, 9) }, 'who:b': { closed: at(17, 9) } } }), null, 'two put away in a row, and it waits longer')
assert.equal(next({ checkins: [{ ts: new Date(now - 3600000).toISOString(), mood: 2 }] }), null, 'not after a low mood')
assert.equal(next({ plan: [{ s: now - 1, e: now + 9e5 }] }), null, 'not in the middle of something')
assert.equal(next({ now: at(20, 23) }), null, 'not late')
console.log('What the blob asks about you: all passed')
