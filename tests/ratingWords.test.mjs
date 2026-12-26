// A rating is said in words and beside your own usual, never as a number out of 5.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { rated, beside, under, usual } from '../src/lib/ratingWords.js'
import { symptomSays } from '../src/lib/areaFacts.js'
assert.deepEqual([1, 2.2, 3.5, 3.9, 5].map(v => rated(v)), ['rough', 'low', 'between okay and good', 'good', 'great'])
assert.deepEqual([rated(1, 'energy'), rated(4.1, 'energy'), rated(3, 'body')], ['drained', 'lively', 'okay'])
assert.deepEqual([beside(2, 4), beside(3.9, 4.1), beside(4.1, 3.9), beside(4, 4)], ['low', 'a little lower', 'a little higher', 'the same'])
assert.equal(under(3.6), 'okay')
const today = '2026-12-20', key = (i) => { const d = new Date(2026, 11, 20 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const rows = (f, n = 40) => Array.from({ length: n }, (_, k) => ({ date: key(n - 1 - k), mood: f(n - 1 - k) }))
assert.deepEqual([4.5, 3.4, 3.1, 1.5].map(v => { const u = usual(rows(i => (i < 7 ? v : 3)), 'mood', today); return [u.way, u.little] }), [['higher', false], ['higher', true], ['same', true], ['lower', false]])
assert.equal(usual(rows(() => 3, 9), 'mood', today).way, null, 'too few earlier days to know what is usual')
assert.equal(usual(rows(i => (i < 7 ? null : 3)), 'mood', today), null)
const u = usual(rows(i => ({ 2: 5, 4: 1 }[i] ?? 3)), 'mood', today); assert.deepEqual([u.high, u.low], ['Friday', 'Wednesday'])
// A symptom: when it starts, or how often beside before, or how long since the last.
const ep = (i, h) => ({ effectId: 'x', start: new Date(2026, 11, 20 - i, h).toISOString() }), row = (...d) => ({ id: 'x', name: 'Migraine', dates: d.map(key) })
assert.equal(symptomSays(row(19, 11, 3, 2), [2, 3, 11, 19].map(i => ep(i, 8)), today).head, 'Migraine usually starts in the morning.')
assert.equal(symptomSays(row(9, 2), [ep(2, 8), ep(9, 20)], today).head, 'Migraine was last logged 2 days ago.')
const mixed = [[1, 6], [4, 14], [8, 19], [12, 23], [40, 9], [70, 15]].map(x => ep(...x))
assert.equal(symptomSays(row(12, 8, 4, 1), mixed, today).head, 'Migraine has been logged more often lately.')
assert.match(symptomSays(row(12, 8, 4, 1), mixed.slice(0, 5), today).head, /last logged yesterday/, 'not called more often when logging had only just begun')
// And nowhere in what Bloom says is a rating given out of 5. (MoodPick is the slider itself, read out by a screen reader.)
for (const dir of ['../src/lib/', '../src/lib/evidence/', '../src/components/']) for (const f of readdirSync(new URL(dir, import.meta.url))) if (/\.jsx?$/.test(f) && !['Edits.jsx', 'MoodPick.jsx'].includes(f)) assert.ok(!/\}(\/5\b| (out )?of 5\b)/.test(readFileSync(new URL(dir + f, import.meta.url), 'utf8')), f)
console.log('Ratings in words: all passed')
