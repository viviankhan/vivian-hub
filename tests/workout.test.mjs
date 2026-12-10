// Reading a workout from a note, learning the usual climbs and exercises, and
// which workout to ask about (src/lib/workout.js).
import assert from 'node:assert/strict'
import { readWorkout, workoutLine, usualWorkout, workoutToAsk, workoutOfNote, isWorkoutTask, isClimbing, normGrade, workoutPlace, isEmptyWorkout } from '../src/lib/workout.js'

// ── Reading a note written in plain words ──
const w = readWorkout('Climbed a 5.9, up and down one 5.7, halfway up 3 green 5.10s. Did at least 30 sit ups and stretched my left and right splits.')
assert.deepEqual(w.climbs, [
  { grade: '5.9', way: 'top', n: 1 },
  { grade: '5.7', way: 'updown', n: 1 },
  { grade: '5.10', way: 'part', n: 3, color: 'green' },
])
assert.deepEqual(w.moves, { situps: 30 })
assert.deepEqual(w.stretches, ['Left split', 'Right split'])
assert.equal(workoutLine(w), '5.9 to the top · 5.7 up and down · 3× 5.10 partway (green) · 30 sit-ups · Stretched: left split, right split')

const w2 = readWorkout('5.8 x3 and two 5.10a, 12 push-ups, plank for 2 minutes, 6 pull ups')
assert.deepEqual(w2.climbs, [{ grade: '5.8', way: 'top', n: 3 }, { grade: '5.10a', way: 'top', n: 2 }])
assert.deepEqual(w2.moves, { pushups: 12, plank: 120, pullups: 6 })
assert.equal(workoutLine(w2), '3× 5.8 to the top · 2× 5.10a to the top · 12 push-ups · plank 2 min · 6 pull-ups')

assert.deepEqual(readWorkout('Climbed the 5.10+ twice'), { climbs: [{ grade: '5.10+', way: 'top', n: 2 }], moves: {}, stretches: [] })
assert.ok(isEmptyWorkout(readWorkout('Bought new shoes at the gym shop')), 'no grade, no exercise: nothing')
assert.ok(isEmptyWorkout(readWorkout('')))
assert.equal(normGrade('5.10 +'), '5.10+')
assert.equal(normGrade('5.11A'), '5.11a')
assert.equal(normGrade('6a'), '')

// A note logged from the sheet is taken as it is; otherwise its words are read.
const kept = { climbs: [{ grade: '5.6', way: 'top', n: 1 }], moves: {}, stretches: [] }
assert.deepEqual(workoutOfNote({ text: 'did a 5.12', workout: kept }), kept)
assert.equal(workoutOfNote({ text: 'Felt strong today' }), null)
assert.equal(workoutOfNote(null), null)

// ── What you usually do ──
const none = usualWorkout([])
assert.deepEqual(none.grades, ['5.7', '5.8', '5.9', '5.10-', '5.10', '5.10+'], 'nothing logged: 5.7 to 5.10+')
assert.equal(none.moves[0], 'situps')
const u = usualWorkout([
  readWorkout('two 5.10s, one 5.9, 10 push-ups'),
  readWorkout('5.10 twice, 5.11, 20 push-ups, 15 squats'),
])
assert.deepEqual(u.grades, ['5.9', '5.10-', '5.10', '5.10+', '5.11-', '5.11'], 'your grades, then the ones around them, easiest first')
assert.deepEqual(u.moves.slice(0, 2), ['pushups', 'squats'], 'exercises you do come first')
assert.equal(u.last.pushups, 20, 'the number from last time')
assert.equal(u.logged, 2)

// ── Which tasks are workouts ──
assert.ok(isWorkoutTask({ text: 'Climbing at Roca Climbing & Fitness' }))
assert.ok(isWorkoutTask({ text: 'Morning thing', cats: ['health', 'fitness'] }))
assert.ok(!isWorkoutTask({ text: 'Run errands' }))
assert.ok(isClimbing({ text: 'Bouldering' }))
assert.equal(workoutPlace('Climbing at Roca Climbing & Fitness'), 'Roca Climbing & Fitness')
assert.equal(workoutPlace('Yoga'), '')

// ── Which workout to ask about when the app opens ──
const now = new Date(2026, 11, 9, 22, 0).getTime()
const climb = { id: 'c-pl-1', text: 'Climbing at Roca', date: '2026-12-09', time: '20:40', durationMins: 48, done: true }
const ask = workoutToAsk({ tasks: [climb, { id: 'x', text: 'Dinner', date: '2026-12-09', time: '18:00', durationMins: 30 }], now })
assert.equal(ask.key, '2026-12-09_c-pl-1')
assert.equal(ask.climbing, true)
assert.equal(workoutToAsk({ tasks: [climb], now, answered: { '2026-12-09_c-pl-1': true } }), null, 'logged or skipped: not asked again')
assert.equal(workoutToAsk({ tasks: [climb], now, later: { '2026-12-09_c-pl-1': now + 60000 } }), null, 'put off: not yet')
assert.equal(workoutToAsk({ tasks: [climb], now, notes: { '2026-12-09_c-pl-1': { text: 'one 5.10 and 20 sit ups' } } }), null, 'already written down in the note')
assert.ok(workoutToAsk({ tasks: [climb], now, notes: { '2026-12-09_c-pl-1': { text: 'so tired' } } }), 'a note without a workout in it: still asked')
assert.equal(workoutToAsk({ tasks: [{ ...climb, time: '21:50', done: false }], now }), null, 'not over yet')
assert.equal(workoutToAsk({ tasks: [climb], now: now + 20 * 3600000 }), null, 'too long ago')

console.log('workout: all checks passed')
