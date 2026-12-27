// Did you eat? (src/lib/meals.js): a meal counts when something says it
// happened in its window; a weekday with nothing is "no lunch recorded", and
// several of those in a row are asked about, with or without a Lunch task.
import assert from 'node:assert/strict'
import { mealOn, mealGaps, mealRecord, isMealTitle, SLOTS } from '../src/lib/meals.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const [BREAKFAST, LUNCH] = SLOTS
const rec = (date, title, h, m, how) => ({ id: 'r-' + title.toLowerCase(), kind: 'recurring', date, title, startMs: at(date, h, m), done: how !== 'none', assumed: how === 'clock' })
const one = (date, title, h, m, done = true) => ({ id: 'c-' + title, kind: 'commitment', date, title, startMs: at(date, h, m), done, assumed: false })

// What counts.
assert.equal(isMealTitle('Lunch'), true)
assert.equal(isMealTitle('Eating out at a café'), true)
assert.equal(isMealTitle('MCAT lunch reading: bonds'), false, 'a meal word naming a study slot is not a meal')
assert.equal(isMealTitle('Lunch & Special Q&A session'), false)
assert.equal(mealOn(LUNCH, [rec('2026-12-08', 'Lunch', 12, 0, 'tick')]).had, true, 'your own tick')
assert.equal(mealOn(LUNCH, [rec('2026-12-08', 'Lunch', 12, 0, 'clock')]).had, false, 'the clock inside Work is not a meal')
assert.equal(mealOn(LUNCH, [rec('2026-12-08', 'Lunch', 12, 0, 'clock')]).task?.id, 'r-lunch', 'the unticked task is kept, to tick if you say you had it')
assert.equal(mealOn(LUNCH, [one('2026-12-08', 'Eating out at a café', 12, 40)]).how, 'logged', 'an eating-out stop at lunchtime')
assert.equal(mealOn(LUNCH, [one('2026-12-08', 'Eating out at a café', 18, 20)]).had, false, 'the same stop at 6:20 PM is not lunch')
assert.equal(mealOn(BREAKFAST, [one('2026-12-08', 'Eating out at a café', 8, 0)]).had, true, '…and at 8 AM it is breakfast')
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 13), text: 'Had a quick lunch with Sam' }]).how, 'wrote')
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 16), text: 'I ate a lot of candy today' }]).had, false, 'eating something is not lunch')
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 16), text: 'skipped lunch again' }]).had, false, 'saying you skipped it is not having it')
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 16), text: "I didn't have lunch" }]).had, false)
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 16), text: 'Lunch was skipped, busy day' }]).had, false)
assert.equal(mealOn(LUNCH, [], [{ at: at('2026-12-08', 16), text: 'Lunch was great' }]).had, true)

// Six weekdays at work with no Lunch task anywhere: breakfast ticked once,
// lunch never recorded, an eating-out stop in the evening, a candy note.
const dates = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09']
const now = at('2026-12-09', 20)
const days = Object.fromEntries(dates.map(d => [d, [
  rec(d, 'Breakfast', 7, 35, d === '2026-12-08' ? 'tick' : 'none'),
  rec(d, 'Work', 8, 30, 'clock'),
  ...(d === '2026-12-02' ? [one(d, 'MCAT lunch reading', 11, 30)] : []),
  ...(d === '2026-12-09' ? [one(d, 'Eating out at a café', 18, 20)] : []),
]]))
days['2026-12-05'] = []   // Saturday: not looked at
const texts = { '2026-12-09': [{ at: at('2026-12-09', 16, 20), text: 'I ate lots of candy today' }] }
const hungry = { '2026-12-08': ['Hungry'], '2026-12-09': ['Hungry', 'Sleepy'] }
{
  const p = mealGaps(days, { now, textsOn: d => texts[d] || [], conditionsOn: d => hungry[d] || [] })
  assert.deepEqual(p.map(x => x.id), ['meal-lunch', 'meal-breakfast'], 'lunch (5 of 5) before breakfast (4 of 5)')
  const lunch = p[0]
  assert.equal(lunch.noTask, true, 'there is no Lunch task to tick')
  assert.equal(lunch.of, 5)
  assert.deepEqual(lunch.misses.map(m => m.date), ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09'])
  assert.deepEqual(lunch.conditions, [{ name: 'Hungry', dates: ['2026-12-08', '2026-12-09'] }], 'a condition logged on two of those days')
  assert.equal(lunch.key, 'pattern:meal-lunch:2026-12-07')
  const breakfast = p[1]
  assert.equal(breakfast.noTask, false)
  assert.deepEqual(breakfast.misses.map(m => m.date), ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-09'])
  assert.equal(breakfast.misses[0].task.id, 'r-breakfast', 'the planned breakfast that day, to tick')
}
// A breakfast taken off the day (no task that day) is still no breakfast recorded.
{
  const d2 = { ...days, '2026-12-09': days['2026-12-09'].filter(t => t.title !== 'Breakfast') }
  const b = mealGaps(d2, { now }).find(x => x.slot === 'breakfast')
  assert.equal(b.misses.at(-1).date, '2026-12-09')
  assert.equal(b.misses.at(-1).task, null)
}
// The latest weekday had lunch: no question.
{
  const d2 = { ...days, '2026-12-09': [...days['2026-12-09'], rec('2026-12-09', 'Lunch', 12, 0, 'tick')] }
  assert.equal(mealGaps(d2, { now }).some(x => x.slot === 'lunch'), false)
}
// Today's lunch isn't judged before its window is over; days you didn't use Bloom don't count.
{
  const early = mealGaps(days, { now: at('2026-12-09', 14) })
  assert.equal(early.find(x => x.slot === 'lunch').misses.at(-1).date, '2026-12-08')
  const quiet = mealGaps(days, { now, activeOn: d => d >= '2026-12-08' })
  assert.equal(quiet.length, 0, 'only two days with anything logged: too few to say')
}
// Once a week; "don't ask" stops it.
{
  assert.equal(mealGaps(days, { now, answered: { 'pattern:meal-lunch:2026-12-07': 1 } }).some(x => x.slot === 'lunch'), false)
  assert.equal(mealGaps(days, { now, answered: { 'pattern:meal-lunch:off': 1 } }).some(x => x.slot === 'lunch'), false)
  // Round-trip as storage does on reload; Later stays scoped to this pattern.
  {
    const offered = (elapsed, key = 'meal-lunch') => {
      const answered = JSON.parse(JSON.stringify({[`pattern:${key}:later`]: now}))
      return mealGaps(days, { now: now + elapsed, answered }).some(x => x.slot === 'lunch')
    }
    assert.equal(offered(0), false, 'Later closes the current prompt')
    assert.equal(offered(119 * 60000), false, 'still quiet just before two hours')
    assert.equal(offered(120 * 60000), true, 'eligible at two hours')
    assert.equal(offered(0, 'other-task'), true, 'other patterns are unaffected')
  }
  assert.equal(mealGaps(days, { now: at('2026-12-14', 20), answered: { 'pattern:meal-lunch:2026-12-07': 1 } }).some(x => x.slot === 'lunch'), true, 'a new week asks again')
}
// The record for the profile.
{
  const r = mealRecord(days, { now, textsOn: d => texts[d] || [] })
  assert.deepEqual(r.map(x => [x.title, x.had, x.days]), [['Breakfast', 1, 6], ['Lunch', 0, 6]])
}
console.log('meals: all cases pass')

// ── What you ate, on the meal it belongs to ──
{
  const { foodOnTasks } = await import('../src/lib/meals.js')
  const from = new Date(2026, 11, 27).getTime(), to = new Date(2026, 11, 28).getTime(), at = (h, m = 0) => from + (h * 60 + m) * 60000
  const day = [{ id: 'b', title: 'Breakfast', start: 507, end: 526 }, { id: 'h', title: 'Get the horse trailer', start: 526, end: 616 }, { id: 'l', title: 'Lunch', start: 720, end: 750 }]
  const on = (...foods) => Object.fromEntries([...foodOnTasks(day, Object.fromEntries(foods.map((f, i) => [i, { id: i, ...f }])), from, to)].map(([id, fs]) => [id, fs.map(f => f.id)]))
  assert.deepEqual(on({ slot: 'breakfast', eatenAt: at(8, 30) }), { b: [0] })
  assert.deepEqual(on({ slot: 'breakfast', eatenAt: at(10, 18) }), { b: [0] })          // logged late, same meal
  assert.deepEqual(on({ slot: 'meal', eatenAt: at(8, 40) }, { slot: 'snack', eatenAt: at(12, 10) }), { b: [0], l: [1] })
  assert.deepEqual(on({ slot: 'snack', eatenAt: at(10) }, { slot: 'dinner', eatenAt: at(12, 30) }, { slot: 'breakfast', eatenAt: null }), {})
  assert.deepEqual(on({ slot: 'lunch', eatenAt: at(8, 35) }), {})                       // lunch isn't breakfast
  assert.deepEqual(on({ slot: 'breakfast', eatenAt: at(8, 30) - 86400000 }), {})        // another day
  assert.equal(foodOnTasks(day, null, from, to).size, 0)
}
console.log('foodOnTasks: ok')
