// Did you eat? (src/lib/meals.js): a meal counts when something says it
// happened in its window; a weekday with nothing is "no lunch recorded", and
// several of those in a row are asked about, with or without a Lunch task.
import assert from 'node:assert/strict'
import { mealOn, mealGaps, mealRecord, isMealTitle, loggedOnDays, mealMoodLink, mealMoodText, freeGap, SLOTS } from '../src/lib/meals.js'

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
  assert.equal(mealGaps(days, { now: at('2026-12-14', 20), answered: { 'pattern:meal-lunch:2026-12-07': 1 } }).some(x => x.slot === 'lunch'), true, 'a new week asks again')
}
// The record for the profile.
{
  const r = mealRecord(days, { now, textsOn: d => texts[d] || [] })
  assert.deepEqual(r.map(x => [x.title, x.had, x.days]), [['Breakfast', 1, 6], ['Lunch', 0, 6]])
}
// What was already logged on those days is shown back, not asked again.
{
  const checkins = [
    { date: '2026-12-03', ts: '2026-12-03T15:00:00Z', mood: 2, emotions: ['sad'], note: 'No time to eat lunch at work' },
    { date: '2026-12-03', ts: '2026-12-03T09:00:00Z', mood: 3, emotions: ['sad', 'anx'], note: 'Long meeting' },
    { date: '2026-12-09', ts: '2026-12-09T20:00:00Z', mood: 3, emotions: [], note: '', via: 'pattern' },
  ]
  const l = loggedOnDays(['2026-12-03', '2026-12-04', '2026-12-09'], { checkins, moodLabel: v => ['', 'Rough', 'Low', 'Okay'][v], emotionName: id => ({ sad: 'Sadness', anx: 'Anxiety' })[id] })
  assert.deepEqual(l[0], { date: '2026-12-03', moods: ['Okay', 'Low'], emotions: ['Sadness', 'Anxiety'], notes: ['No time to eat lunch at work'] }, 'in time order; only the note about eating')
  assert.deepEqual(l[1], { date: '2026-12-04', moods: [], emotions: [], notes: [] }, 'a day with nothing logged')
  assert.deepEqual(l[2].moods, [], 'a mood saved from a meal question is not that day\'s mood')
}
// Mood on days with lunch recorded against days without.
{
  const wk = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08']
  const ds = Object.fromEntries(wk.map((d, i) => [d, i < 3 ? [rec(d, 'Lunch', 12, 0, 'tick')] : []]))
  const moods = { '2026-11-30': [4], '2026-12-01': [4, 5], '2026-12-02': [3], '2026-12-03': [2], '2026-12-04': [3], '2026-12-07': [2], '2026-12-08': [] }
  const link = mealMoodLink(ds, { slot: LUNCH, now: at('2026-12-08', 20), moodsOn: d => moods[d] || [] })
  assert.equal(link.id, 'meal-lunch:mood')
  assert.deepEqual([link.with.days, link.with.mean, link.without.days, link.without.mean], [3, 3.8, 3, 2.3], 'a day with no mood logged is left out')
  assert.equal(link.delta, -1.5)
  assert.deepEqual([link.from, link.to], ['2026-11-30', '2026-12-07'])
  assert.equal(mealMoodText(link), 'On days with no lunch recorded, your mood averaged 2.3 (3 days). On days with lunch recorded, 3.8 (3 days).')
  assert.equal(mealMoodLink(ds, { slot: LUNCH, now: at('2026-12-08', 20), moodsOn: d => (d === '2026-12-07' ? [] : moods[d] || []) }), null, 'fewer than 3 days on one side: nothing to say')
}
// The first free stretch at lunchtime.
{
  const D = '2026-12-10'
  const task = (h, m, mins, extra = {}) => ({ startMs: at(D, h, m), endMs: at(D, h, m) + mins * 60000, ...extra })
  const clock = (ms) => new Date(ms).toTimeString().slice(0, 5)
  const work = task(9, 0, 480, { block: true })
  let g = freeGap([work, task(11, 0, 45), task(12, 0, 30)], { date: D })
  assert.deepEqual([clock(g.startMs), clock(g.endMs), g.mins], ['12:30', '13:00', 30], 'a 15-minute gap is too short; Work, a block, is not busy')
  g = freeGap([work, task(11, 0, 45), task(12, 10, 50)], { date: D })
  assert.deepEqual([clock(g.startMs), clock(g.endMs)], ['11:45', '12:10'], '25 minutes is enough')
  assert.equal(freeGap([task(11, 0, 50), task(11, 55, 70)], { date: D }), null, 'nothing 20 minutes long')
  g = freeGap([task(12, 30, 30)], { date: D, now: at(D, 12, 4) })
  assert.equal(clock(g.startMs), '12:04', 'while free, it starts now')
  assert.equal(freeGap([task(12, 30, 30)], { date: D, now: at(D, 12, 15) }), null, '15 minutes left before the next thing')
  assert.equal(freeGap([], { date: D, now: at(D, 13, 5) }), null, 'past the window')
  g = freeGap([{ startMs: NaN, done: true }], { date: D })
  assert.equal(clock(g.startMs), '11:00', 'something with no time does not fill the window')
}
console.log('meals: all cases pass')
