// Something that keeps not happening (src/lib/patterns.js): a meal ticked only
// by the clock still counts as not done; other tasks trust the clock.
import assert from 'node:assert/strict'
import { repeatPatterns, isMeal, weekKey } from '../src/lib/patterns.js'
import { pruneMind } from '../src/lib/mind.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const now = at('2026-12-10', 18)
const dates = ['2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']
const lunch = (date, how) => ({ key: `${date}_r-lunch`, id: 'r-lunch', kind: 'recurring', date, title: 'Lunch', startMs: at(date, 12, 30), endMs: at(date, 13),
  done: how !== 'none', hasRecord: how === 'tick', assumed: how === 'clock' })
const walk = (date, how) => ({ ...lunch(date, how), key: `${date}_r-walk`, id: 'r-walk', title: 'Walk Prince', startMs: at(date, 7), endMs: at(date, 7, 30) })
const day = (fn, hows) => Object.fromEntries(dates.map((d, i) => [d, [fn(d, hows[i])]]))

assert.equal(isMeal({ title: 'Lunch' }), true)
assert.equal(isMeal({ title: 'Eat dinner' }), true)
assert.equal(isMeal({ title: 'Lunch with Sam' }), true)
assert.equal(isMeal({ title: 'Launch flow run' }), false)
assert.equal(weekKey(at('2026-12-10', 9)), '2026-12-07', 'Thursday belongs to the week starting Monday the 7th')
assert.equal(weekKey(at('2026-12-13', 9)), '2026-12-07', 'Sunday too')

// Lunch inside Work: ticked by the clock every day, by Vivian on one.
{
  const p = repeatPatterns(day(lunch, ['tick', 'clock', 'clock', 'tick', 'clock', 'clock']), { now })
  assert.equal(p.length, 1, 'a meal the clock ticked is not taken as eaten')
  assert.equal(p[0].title, 'Lunch')
  assert.equal(p[0].meal, true)
  assert.equal(p[0].of, 5, 'the last five days it was planned')
  assert.deepEqual(p[0].misses.map(m => m.date), ['2026-12-05', '2026-12-07', '2026-12-09', '2026-12-10'])
  assert.equal(p[0].clockTicked, 4)
  assert.equal(p[0].key, 'pattern:r-lunch:2026-12-07')
}

// The same days for a walk: the clock's tick is trusted.
assert.deepEqual(repeatPatterns(day(walk, ['tick', 'clock', 'clock', 'tick', 'clock', 'clock']), { now }), [], 'not a meal: the clock counts')
assert.equal(repeatPatterns(day(walk, ['tick', 'none', 'none', 'tick', 'none', 'none']), { now }).length, 1, 'not a meal, left unticked: a pattern')

// Not a pattern.
assert.deepEqual(repeatPatterns(day(lunch, ['tick', 'tick', 'none', 'none', 'tick', 'tick']), { now }), [], 'two of five is not a pattern')
assert.deepEqual(repeatPatterns(day(lunch, ['none', 'none', 'none', 'none', 'none', 'tick']), { now }), [], 'ticked today: it has stopped, so not asked')
assert.deepEqual(repeatPatterns({ '2026-12-09': [lunch('2026-12-09', 'none')], '2026-12-10': [lunch('2026-12-10', 'none')] }, { now }), [], 'too few days to say')

// Today's lunch that hasn't ended yet doesn't count yet.
{
  const early = at('2026-12-10', 12, 45)
  const p = repeatPatterns(day(lunch, ['none', 'none', 'tick', 'none', 'none', 'none']), { now: early })
  assert.deepEqual(p[0].misses.map(m => m.date), ['2026-12-04', '2026-12-05', '2026-12-08', '2026-12-09'], 'today is left out until lunch is over')
}

// Asked once a week, and never again once turned off.
{
  const days = day(lunch, ['none', 'none', 'none', 'none', 'none', 'none'])
  assert.deepEqual(repeatPatterns(days, { now, answered: { 'pattern:r-lunch:2026-12-07': 1 } }), [], 'answered this week')
  assert.equal(repeatPatterns(days, { now: at('2026-12-14', 18), answered: { 'pattern:r-lunch:2026-12-07': 1 } }).length, 1, 'a new week asks again while it is still happening')
  assert.deepEqual(repeatPatterns(days, { now, answered: { 'pattern:r-lunch:off': 1 } }), [], 'turned off')
  // Round-trip as storage does on reload; Later stays scoped to this pattern.
  {
    const offered = (elapsed, key = 'r-lunch') => {
      const answered = JSON.parse(JSON.stringify({[`pattern:${key}:later`]: now}))
      return repeatPatterns(days, { now: now + elapsed, answered }).some(x => x.id === 'r-lunch')
    }
    assert.equal(offered(0), false, 'Later closes the current prompt')
    assert.equal(offered(119 * 60000), false, 'still quiet just before two hours')
    assert.equal(offered(120 * 60000), true, 'eligible at two hours')
    assert.equal(offered(0, 'other-task'), true, 'other patterns are unaffected')
  }
}

// Conditions logged on the same days are listed when they came up twice or more.
{
  const logged = { '2026-12-07': ['Hungry'], '2026-12-09': ['Hungry', 'Migraine'], '2026-12-10': ['Calm'] }
  const p = repeatPatterns(day(lunch, ['tick', 'none', 'none', 'tick', 'none', 'none']), { now, conditionsOn: d => logged[d] || [] })
  assert.deepEqual(p[0].conditions, [{ name: 'Hungry', dates: ['2026-12-07', '2026-12-09'] }])
}

// Nothing from before Bloom started watching.
assert.deepEqual(repeatPatterns(day(lunch, ['none', 'none', 'none', 'none', 'none', 'none']), { now, since: at('2026-12-09', 0) }), [], 'two days since it started is too few')

// Blocks and one-offs are not looked at.
{
  const block = (d) => ({ ...lunch(d, 'none'), id: 'r-work', title: 'Work', block: true })
  const once = (d) => ({ ...lunch(d, 'none'), id: 'c-' + d, kind: 'commitment' })
  assert.deepEqual(repeatPatterns(Object.fromEntries(dates.map(d => [d, [block(d), once(d)]])), { now }), [])
}

console.log('patterns: all cases pass')

// "Don't ask about Lunch" is kept for good; a week's answer ages out.
{
  const m = pruneMind({ answered: { 'pattern:r-lunch:off': 1, 'pattern:meal-lunch:2026-11-02': 1, 'nudge:2026-11-02:off': 1 } }, now)
  assert.deepEqual(Object.keys(m.answered), ['pattern:r-lunch:off'])
}
