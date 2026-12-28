// What the Log food sheet holds, and the entry Save makes of it (src/lib/foodDraft.js).
import assert from 'node:assert/strict'
import { draftOf, draftTime, isStarted, newDraft, setDraft, toRecord, withPhoto, withoutPhoto } from '../src/lib/foodDraft.js'
import { ateRecord, foodRecord, knownFoodColor, knownFoodIcon, photoRecord, photoState } from '../src/lib/foodIntake.js'
import { guessFood } from '../src/lib/foodGuess.js'

const T = (d, h, m = 0, s = 0) => new Date(2026, 11, d, h, m, s).getTime()
const now = T(18, 12, 40, 31)
const infer = at => ({ slot: new Date(at).getHours() < 11 ? 'breakfast' : 'lunch', place: { name: 'Test Cafe', near: false } })
const set = (d, ...kv) => { for (let i = 0; i < kv.length; i += 2) d = setDraft(d, kv[i], kv[i + 1], { now, infer }); return d }

// Typed: the time is now, to the second, and nothing is there to keep until something is typed.
const blank = newDraft({ now, slot: 'lunch' })
assert.equal(isStarted(blank), false)
assert.throws(() => toRecord(blank, { now }), /Type what/)
const toast = toRecord(set(blank, 'food', ' Toast '), { now })
assert.deepEqual([toast.food, toast.slot, toast.eatenAt, toast.photoAt, toast.guess, toast.foodNameMissing], ['Toast', 'lunch', now, null, undefined, false])
assert.deepEqual(Object.keys(toast).sort(), Object.keys(foodRecord({ id: 'x', food: 'Toast', slot: 'lunch', eatenAt: now }, { now, confirm: true })).sort(), 'the shape the log has always had')

// A new time takes the meal with it, unless you picked the meal or it was asked about.
assert.equal(set(blank, 'time', '08:10').slot, 'breakfast')
assert.equal(set(blank, 'slot', 'snack', 'time', '08:10').slot, 'snack')
assert.equal(set(newDraft({ now, slot: 'lunch', keepSlot: true }), 'time', '08:10').slot, 'lunch')
// A time still to come was yesterday, and going back to an earlier one is today again.
const late = set(blank, 'time', '23:00')
assert.equal(draftTime(late), T(17, 23)); assert.equal(draftTime(set(late, 'time', '11:00')), T(18, 11))
assert.throws(() => toRecord(set(blank, 'food', 'Pie', 'day', '2026-12-18', 'time', '23:00'), { now }), /hasn’t come/)
assert.throws(() => toRecord(set(blank, 'food', 'Pie', 'time', ''), { now }), /Add the time/)

// "Have you eaten?" may be saved with no words, the same as "I ate" always was.
const ate = toRecord({ ...newDraft({ now, slot: 'lunch', keepSlot: true }), mayBeBare: true }, { now })
const { id: _a, ...one } = ate, { id: _b, ...two } = ateRecord({ slot: 'lunch', at: now })
assert.deepEqual(one, two)

// A photo: its own time and meal, not counted until saved, and yours when you set them.
const photo = guessFood({ id: 'food-photo-1', facts: { takenAt: T(17, 13) }, addedAt: now, stops: [{ name: 'Test Cafe', start: T(17, 12), end: T(17, 14) }], nights: [{ wakeMs: T(17, 7) }] })
const pic = withPhoto(set(blank, 'food', 'Soup'), photo, 'img')
assert.deepEqual([pic.id, draftTime(pic), pic.slot, pic.place, isStarted(pic)], ['food-photo-1', T(17, 13), 'lunch', 'Test Cafe', true])
let r = toRecord(pic, { now })
assert.deepEqual([r.food, r.eatenAt, r.photoAt, r.timeFrom, r.answer, r.checked.join(), photoState(r)], ['Soup', T(17, 13), T(17, 13), 'photo', 'yes', 'food', 'eaten'])
assert.equal(draftTime(withPhoto(set(blank, 'time', '12:00'), photo, 'img')), T(18, 12), 'a time you set stays')
assert.equal(photoState(toRecord(set(pic, 'amount', 'none'), { now })), 'no')
r = toRecord(set(pic, 'amount', 'later'), { now }); assert.deepEqual([r.eatenAt, photoState(r)], [null, 'notyet'])
assert.equal(toRecord(set(pic, 'amount', 'half'), { now }).amount, 'half')
const off = withoutPhoto(pic)
assert.deepEqual([off.food, draftTime(off), off.guess, off.photoAt, off.id === 'food-photo-1'], ['Soup', now, null, null, false], 'taking it off puts the time back')
// No time in the photo: the time on the sheet stays, and is yours once saved.
const untimed = withPhoto(blank, guessFood({ id: 'food-photo-2', addedAt: now }), 'img')
r = toRecord(untimed, { now }); assert.deepEqual([r.eatenAt, r.timeFrom, r.foodNameMissing, r.food], [now, 'you', true, 'Food photo'])

// A photo joins an "I ate" opened to be finished: its time and meal stay.
const bare = ateRecord({ slot: 'lunch', at: T(18, 12) }), both = toRecord(set(withPhoto(draftOf(bare), photo, 'img'), 'food', 'Stew'), { now })
assert.deepEqual([both.id, both.eatenAt, both.slot, both.food, both.guess.photo, both.recordedAt], [bare.id, bare.eatenAt, 'lunch', 'Stew', 'food-photo-1', bare.recordedAt])

// Entries already there come back out exactly as they went in.
const label = foodRecord({ id: 'l', food: 'Yogurt', slot: 'snack', eatenAt: T(17, 9, 5, 7), servings: '1/2', labelKcal: '180', servingSize: '170 g', labelConfirmed: true }, { now: T(17, 10), confirm: true })
const photoOld = photoRecord({ ...photo, food: 'Pasta', eatenAt: photo.photoAt, answer: 'yes', amount: 'most', nutrition: { kcal: [400, 600], portion: '1 plate' } }, { now: T(17, 14) })
for (const was of [label, photoOld]) assert.deepEqual({ ...toRecord(draftOf(was), { now }), updatedAt: was.updatedAt }, was)
assert.equal(toRecord(draftOf({ ...label, updatedAt: now + 50 }), { now }).updatedAt, now + 51)
// Another food: the old one's label and estimate don't stay with it.
r = toRecord(set(draftOf(label), 'food', 'Toast'), { now })
assert.deepEqual([r.food, r.labelKcal, r.labelSource], ['Toast', null, null])
assert.equal(toRecord(set(draftOf(photoOld), 'food', 'Soup'), { now }).nutrition, undefined)
assert.deepEqual(toRecord(set(draftOf(photoOld), 'amount', 'half'), { now }).nutrition.kcal, [400, 600])
// A photo waiting: a time it was taken is suggested, a time it was added isn't, and choosing one starts from its day.
assert.equal(draftTime(draftOf(photoRecord(photo, { now }))), T(17, 13))
const note = { ...foodRecord({ id: 'n', food: 'Yogurt', slot: 'lunch', photoAt: T(16, 9), photoSource: 'import' }, { now }) }
assert.equal(draftTime(draftOf(note)), null)
assert.equal(draftTime(set(draftOf(note), 'time', '10:00')), T(16, 10))
// An icon you picked stays with the entry, through a rename, until it's taken off. The next time you have it, it starts with it.
const egg = toRecord(set(blank, 'food', 'Eggs', 'icon', 'glyph:pan'), { now })
assert.equal(egg.icon, 'glyph:pan')
assert.equal(toRecord(set(draftOf(egg), 'food', 'Two eggs'), { now }).icon, 'glyph:pan')
assert.equal('icon' in toRecord(set(draftOf(egg), 'icon', ''), { now }), false)
// So does its color.
const red = toRecord(set(blank, 'food', 'Steak', 'color', '#AA3344'), { now })
assert.equal(red.color, '#AA3344')
assert.equal(toRecord(set(draftOf(red), 'food', 'Two steaks'), { now }).color, '#AA3344')
assert.equal('color' in toRecord(set(draftOf(red), 'color', ''), { now }), false)
assert.equal(knownFoodColor({ [red.id]: red }, 'steak'), '#AA3344')
assert.equal(knownFoodColor({ [red.id]: red }, 'soup'), '')
assert.deepEqual([knownFoodIcon({ a: egg }, ' eggs '), knownFoodIcon({ a: egg }, 'Toast'), knownFoodIcon({ a: egg, b: { ...toast, food: 'Eggs', updatedAt: egg.updatedAt + 1 } }, 'Eggs')], ['glyph:pan', '', ''])
console.log('Log food drafts: time, meal, photo, label and old entries checks passed')
