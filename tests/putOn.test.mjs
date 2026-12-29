import assert from 'node:assert/strict'
import { isPut, lineMins, putOn, spotOf, seenAt } from '../src/lib/putOn.js'
import { draftOf, toRecord } from '../src/lib/foodDraft.js'
import { ateRecord } from '../src/lib/foodIntake.js'
const eq = assert.deepEqual, tasks = [{ id: 'r-1' }, { id: 'occ-r-2-2026-12-28' }], steps = () => ['a', 'a/x', 'b']
const at = (on) => [...putOn([{ id: 'p', at: 1, on }], tasks, steps).keys()]
eq(at('r-1'), ['r-1']); eq(at('r-1~a'), ['r-1~a']); eq(at('r-1~a/x'), ['r-1~a/x'])
eq(at(spotOf('occ-r-2-2026-12-28', 'b')), ['r-2~b']); eq(at('r-2~b'), ['r-2~b'])   // changed for one day: the same task
eq(at('r-1~x'), ['r-1~a/x']); eq(at('r-1~b/a'), ['r-1~a'])   // the step was moved
eq(at('r-1~gone'), ['r-1']); eq(at('r-9'), []); eq(at(''), []); eq(at(undefined), [])
eq(putOn([{ id: 'q', at: 5, on: 'r-1' }, { id: 'p', at: 1, on: 'r-1' }], tasks).get('r-1').map(x => x.id), ['p', 'q'])
eq([isPut('', tasks), isPut('r-2~b', tasks), isPut('r-9', tasks), isPut(undefined, tasks)], [true, true, false, false])
// On the line it's where its task is; with no task, or one with no time, it's at its own.
const timed = [{ id: 'r-1', _mins: 1320 }, { id: 'occ-r-2-2026-12-28', _mins: 480 }, { id: 'any', _mins: null }]
eq(['r-1', 'r-1~a/x', 'r-2~b', 'any', 'r-9', '', undefined].map(on => lineMins(on, timed)), [1320, 1320, 480, null, null, null, null])
// With its steps open, beside its own step; inside a folded one, beside that; folded away, nowhere of its own.
const seen = new Map([['r-1~a', .4], ['r-1~b/x', .6]])
eq(['r-1~a', 'r-1~a/k', 'r-1~x', 'r-1', 'r-2~a', ''].map(on => seenAt(on, seen)), [.4, .4, .6, null, null, null]); eq(seenAt('r-1~a', new Map()), null)
// A meal keeps it when it's edited.
const now = Date.parse('2026-12-28T12:00:00'), meal = { ...ateRecord({ slot: 'lunch', what: 'Soup', at: now }), on: 'r-1~a' }
eq(toRecord({ ...draftOf(meal), note: 'good' }, { now: now + 60000 }).on, 'r-1~a'); eq(toRecord(draftOf({ ...meal, on: '' }), { now: now + 60000 }).on, '')
console.log('putOn: all passed')
