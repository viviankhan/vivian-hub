// Looking after you (src/lib/care.js): "Have you eaten?", an easier day after
// a rough stretch, and the week as recorded. Says only what was recorded,
// asks rarely, and never at night.
import assert from 'node:assert/strict'
import { dayFacts, roughStretch, easierDay, careFor, carePushes, weekView, slotAt, isTiring, isHunger, CARE_A_DAY, saysNotYet, addMeal, mealTexts } from '../src/lib/care.js'
import { mealOn } from '../src/lib/meals.js'
import { DINNER } from '../src/lib/care.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const T = '2026-12-10', Y = '2026-12-09', Y2 = '2026-12-08'
const fx = [
  { id: 'fx-sick', name: 'Under weather' }, { id: 'fx-mvj0', name: 'Sleepy' },
  { id: 'fx-hun', name: 'hungry' }, { id: 'fx-rested', name: 'Well-rested' },
]
const ci = (date, h, mood) => ({ date, mood, ts: new Date(at(date, h)).toISOString() })
const task = (date, title, h, extra = {}) => ({ id: 'r-' + title, key: `${date}_r-${title}`, kind: 'recurring', date, title, startMs: at(date, h), endMs: at(date, h) + 30 * 60000, done: false, ...extra })

// Which conditions are tiring, which mean hungry.
assert.equal(isTiring(fx[0]), true)
assert.equal(isTiring(fx[1]), true)
assert.equal(isTiring(fx[3]), false, 'Well-rested is not tiring')
assert.equal(isHunger(fx[2]), true)

// One day as recorded.
{
  const f = dayFacts({ date: Y2, checkins: [ci(Y2, 9, 3), ci(Y2, 20, 1)], episodes: [{ effectId: 'fx-mvj0', start: new Date(at(Y2, 14)).toISOString(), end: new Date(at(Y2, 20)).toISOString() }], effects: fx,
    items: [task(Y2, 'Breakfast', 7, { done: true }), task(Y2, 'Write', 10, { done: true }), task(Y2, 'Read', 11)], now: at(T, 9) })
  assert.equal(f.low, true, 'a Rough mood makes a low day')
  assert.deepEqual(f.tiring, ['Sleepy'])
  assert.equal(f.meals.breakfast, true)
  assert.equal(f.meals.lunch, false)
  assert.equal(f.done, 2); assert.equal(f.planned, 3)
}
{
  const f = dayFacts({ date: Y, checkins: [ci(Y, 9, 3), ci(Y, 20, 4)], effects: fx, now: at(T, 9) })
  assert.equal(f.low, false, 'Okay and Good is not a low day')
  assert.equal(dayFacts({ date: Y, checkins: [ci(Y, 9, 2), ci(Y, 13, 3)], effects: fx }).low, true, 'averaging 2.5 is low')
  assert.equal(dayFacts({ date: Y, effects: fx }).low, false, 'nothing logged is not low')
}

// A rough stretch: two of the last three days, or one and a short night.
{
  const low = { date: Y2, low: true, tiring: [] }, tired = { date: Y, low: false, tiring: ['Under weather'] }, fine = { date: Y, low: false, tiring: [] }
  const r = roughStretch({ facts: [low, tired], today: T })
  assert.ok(r)
  assert.deepEqual(r.days, [Y2, Y])
  assert.match(r.lines[0], /^Tuesday: a low mood logged\.$/)
  assert.match(r.lines[1], /^Wednesday: Under weather logged\.$/)
  assert.equal(roughStretch({ facts: [low, fine], today: T }), null, 'one hard day alone is not a stretch')
  const s = roughStretch({ facts: [low, fine], today: T, lastNight: { sleepMins: 300 } })
  assert.ok(s, 'one hard day and a short night')
  assert.match(s.lines.at(-1), /about 5h between your last phone use/)
  assert.equal(roughStretch({ facts: [{ date: '2026-12-01', low: true, tiring: [] }, tired], today: T }), null, 'last week does not count')
}

// What an easier day could set aside: not plans with people or places, not meals, sleep or meds.
{
  const items = [
    task(T, 'MCAT reading', 10), task(T, 'Coffee with Ann', 9), task(T, 'Lunch', 12), task(T, 'Gym', 17),
    task(T, 'Project chat with Baustin', 15), task(T, 'Laundry', 19), task(T, 'Wind down', 23), task(T, 'Old', 7),
    task(T, 'Errand', 13, { place: { name: 'Target' } }), task(T, 'Done thing', 14, { done: true }),
  ]
  const { keep, aside } = easierDay(items, at(T, 8))
  assert.deepEqual(aside.map(t => t.title), ['MCAT reading', 'Gym', 'Laundry'])
  assert.deepEqual(keep.map(t => t.title), ['Coffee with Ann', 'Lunch', 'Errand', 'Project chat with Baustin', 'Wind down'])
}

// A medication, and a plan with a fixed time, a person or a place, stay whatever they are called.
{
  const items = [
    task(T, 'Examplex 10', 9, { dose: true }), task(T, 'Budget sync', 10, { stays: true }),
    task(T, 'Sort photos', 11, { stays: false, dose: false }),
  ]
  const { keep, aside } = easierDay(items, at(T, 8))
  assert.deepEqual(keep.map(t => t.title), ['Examplex 10', 'Budget sync'])
  assert.deepEqual(aside.map(t => t.title), ['Sort photos'])
}

// "Have you eaten?"
const noMeals = { meals: { breakfast: false, lunch: false, dinner: false } }
{
  const base = { today: T, answered: {}, todayFacts: noMeals, active: true }
  assert.equal(careFor({ ...base, now: at(T, 12) }), null, 'not before half past one')
  const lunch = careFor({ ...base, now: at(T, 13, 45) })
  assert.equal(lunch.kind, 'eat'); assert.equal(lunch.slot, 'lunch'); assert.equal(lunch.key, `care:${T}:lunch`)
  assert.equal(lunch.reason, 'No breakfast or lunch is recorded today.')
  assert.equal(careFor({ ...base, now: at(T, 13, 45), todayFacts: { meals: { breakfast: true } } }), null, 'breakfast recorded: no lunch ask')
  assert.equal(careFor({ ...base, now: at(T, 13, 45), active: false }), null, 'a day you did not use Bloom says nothing')
  assert.equal(careFor({ ...base, now: at(T, 13, 45), on: false }), null, 'turned off')
  assert.equal(careFor({ ...base, now: at(T, 13, 45), answered: { [`care:${T}:off`]: 1 } }), null, 'not today')
  const dinner = careFor({ ...base, now: at(T, 20), todayFacts: { meals: { lunch: true } } })
  assert.equal(dinner.slot, 'dinner'); assert.equal(dinner.reason, 'No dinner is recorded today.')
  assert.equal(careFor({ ...base, now: at(T, 20) }).reason, 'No meals are recorded today.')
  assert.equal(careFor({ ...base, now: at(T, 20), saidGoodnight: true }), null, 'after goodnight, nothing')
  assert.equal(careFor({ ...base, now: at(T, 22, 30) }), null, 'not after 10 PM')
  assert.equal(careFor({ ...base, now: at(T, 7) }), null, 'not before 8 AM')
}
// Hungry, and nothing eaten since.
{
  const base = { today: T, answered: {}, todayFacts: { meals: { lunch: true, breakfast: true, dinner: false } }, active: true }
  const h = careFor({ ...base, now: at(T, 18), hungry: { at: at(T, 17, 5) } })
  assert.equal(h.kind, 'eat')
  assert.match(h.reason, /^You logged hungry at 5:05\sPM, and no meal is recorded since\.$/)
  assert.equal(h.slot, 'dinner')
  assert.equal(careFor({ ...base, now: at(T, 18), hungry: { at: at(T, 17, 5) }, mealSince: () => true }), null, 'a meal since')
  assert.equal(careFor({ ...base, now: at(T, 21), hungry: { at: at(T, 17, 5) } }).key, `care:${T}:dinner`, 'three hours on, the hunger ask is over (the dinner one may come)')
}
// Rarely: at most CARE_A_DAY a day, an hour apart.
{
  const base = { today: T, todayFacts: noMeals, active: true, now: at(T, 20) }
  assert.equal(careFor({ ...base, answered: { [`care:${T}:lunch`]: at(T, 19, 30) } }), null, 'within the hour of the last one')
  assert.ok(careFor({ ...base, answered: { [`care:${T}:lunch`]: at(T, 14) } }), 'an hour on, the dinner one')
  const full = Object.fromEntries(Array.from({ length: CARE_A_DAY }, (_, i) => [`care:${T}:x${i}`, at(T, 9)]))
  assert.equal(careFor({ ...base, answered: full }), null, 'the day’s asks are used')
  assert.equal(careFor({ ...base, answered: { [`care:${T}:eat-off`]: at(T, 9) } }), null, 'no more meal asks today')
}
// The easier day, in the morning only, with something to set aside.
{
  const rough = { days: [Y2, Y], lines: ['Tuesday: a low mood logged.'] }
  const aside = [task(T, 'A', 10), task(T, 'B', 11)]
  const e = careFor({ today: T, now: at(T, 9), answered: {}, rough, aside })
  assert.equal(e.kind, 'easy'); assert.deepEqual(e.lines, rough.lines)
  assert.equal(careFor({ today: T, now: at(T, 13), answered: {}, rough, aside }), null, 'mornings only')
  assert.equal(careFor({ today: T, now: at(T, 9), answered: {}, rough, aside: aside.slice(0, 1) }), null, 'one thing is not worth a sheet')
  assert.equal(careFor({ today: T, now: at(T, 9), answered: { [`care:${T}:easy`]: at(T, 8) }, rough, aside }), null, 'once')
}

// The meal a moment belongs to.
assert.equal(slotAt(at(T, 8)), 'breakfast')
assert.equal(slotAt(at(T, 12)), 'lunch')
assert.equal(slotAt(at(T, 18)), 'dinner')
assert.equal(slotAt(at(T, 23)), 'snack')

// Reminders for later today, for when Bloom is closed.
{
  const p = carePushes({ today: T, now: at(T, 9), answered: {}, todayFacts: noMeals, base: '/bloom/' })
  assert.deepEqual(p.map(x => x.id), [`care:${T}:lunch`, `care:${T}:dinner`])
  assert.equal(p[0].at, at(T, 13, 30)); assert.equal(p[1].at, at(T, 19, 45))
  assert.equal(p[0].url, '/bloom/?care=1')
  assert.match(p[0].body, /recorded/)
  assert.deepEqual(carePushes({ today: T, now: at(T, 9), answered: {}, todayFacts: { meals: { lunch: true, dinner: false } } }).map(x => x.id), [`care:${T}:dinner`])
  assert.deepEqual(carePushes({ today: T, now: at(T, 15), answered: {}, todayFacts: noMeals }).map(x => x.id), [`care:${T}:dinner`], 'only what is still ahead')
  assert.deepEqual(carePushes({ today: T, now: at(T, 9), answered: { [`care:${T}:off`]: 1 }, todayFacts: noMeals }), [])
  assert.deepEqual(carePushes({ today: T, now: at(T, 9), answered: {}, todayFacts: noMeals, on: false }), [])
}

// This week.
{
  const facts = [Y2, Y, T].map(d => dayFacts({ date: d, checkins: d === Y2 ? [ci(d, 9, 1)] : [ci(d, 9, 3)], effects: fx, items: [], now: at(T, 9) }))
  const w = weekView({ facts, nights: [{ date: Y, bedMs: at(Y, 23), wakeMs: at(T, 7), sleepMins: 480 }] })
  assert.equal(w.rows.length, 3)
  assert.equal(w.rows[2].night.sleepMins, 480, 'the night before a day sits on that day')
  assert.equal(w.rows[1].night, null)
  assert.equal(w.totals.lowDays, 1); assert.equal(w.totals.checkins, 3); assert.equal(w.totals.avgSleep, 480)
}

// "Have you eaten?" answered: kept as a note, never a task. Typing "No" in the
// box is a no (Dec 10: "Dinner: No" landed on the day at 7:43 PM).
{
  for (const w of ['No', 'no', 'nope', 'Not yet', "haven't", 'nothing yet', 'nah']) assert.equal(saysNotYet(w), true, w)
  for (const w of ['', 'pasta', 'Noodles', 'nori rolls', 'a sandwich']) assert.equal(saysNotYet(w), false, w)
  const now = at(T, 19, 43)
  const old = { at: at(T, 8) - 20 * 86400000, slot: 'lunch' }
  const meals = addMeal([old], { at: now, slot: 'dinner', what: 'pasta' }, now)
  assert.equal(meals.length, 1)                          // the three-week-old one is dropped
  assert.deepEqual(meals[0], { at: now, slot: 'dinner', what: 'pasta' })
  const texts = mealTexts(meals, T)
  assert.deepEqual(texts, [{ at: now, text: 'ate dinner' }])
  assert.equal(mealOn(DINNER, [], texts).had, true)      // the answer still counts as dinner
  assert.deepEqual(mealTexts(meals, Y), [])
}

console.log('care: ok')
