// Which label a new task starts with.
import assert from 'node:assert/strict'
import { buildLabelModel, historyFromData, predictLabel } from '../src/lib/predictLabel.js'

const guess = (title, rows, valid = null) => predictLabel(title, buildLabelModel(rows.map(([title, cat, at = 0]) => ({ title, cat, at }))), valid)
const times = (n, row) => Array.from({ length: n }, () => row)

// Dec 27: one conference made Breakfast a meeting.
const conference = [['Check-In, Breakfast, and T-Shirt Pickup', 'meeting'], ...times(2, ['Break and Refreshments', 'meeting']), ['Order sign for bed and breakfast', 'personal'], ['Breakfast', 'personal']]
const meals = [...times(6, ['Lunch', 'health']), ['Eat dinner', 'health'], ['Dinner with Ann', 'social']]
assert.equal(guess('Breakfast', [...conference, ...meals]), 'health')
assert.equal(guess('breakfast ', [...conference, ...meals]), 'health')
assert.notEqual(guess('Breakfast', conference), 'meeting')

// Your own label for that same title, most recent first.
assert.equal(guess('Shopping', [['Shopping', 'personal', 1], ['Shopping', 'errands', 2], ['Shopping', 'errands', 3]]), 'errands')
assert.equal(guess('Piano', [['Piano', 'fun']]), 'fun')
// Split down the middle: nothing.
assert.equal(guess('Review slides', [['Slides', 'class'], ['Slides', 'career']]), null)
// A different word that starts the same isn't the same word; another form of it is.
assert.equal(guess('Workout', times(5, ['Work', 'career'])), null)
assert.equal(guess('Tutoring', [['Tutored', 'class']]), 'class')
// One passing mention in a long title isn't enough. A label that's gone is never given.
assert.equal(guess('Pickup', [['Check-In, Breakfast, and T-Shirt Pickup', 'meeting']]), null)
assert.equal(guess('Piano', [['Piano', 'fun']], new Set(['health'])), null)
assert.equal(guess('', meals), null)
assert.equal(predictLabel('Lunch', buildLabelModel([])), null)

assert.deepEqual(historyFromData({ commitments: [{ text: 'A', cat: 'x', createdAt: '2026-12-01T00:00:00Z' }, { text: 'B' }], recurring: [{ label: '9:30 AM — C', cat: 'y' }] }),
  [{ title: 'A', cat: 'x', at: Date.parse('2026-12-01T00:00:00Z') }, { title: 'C', cat: 'y', at: 0 }])
console.log('predictLabel: ok')
