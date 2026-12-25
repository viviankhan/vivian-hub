// The health profile (src/lib/healthProfile.js): physical and mental kept
// apart, the words written about each condition, what came with it (counted,
// never explained), medications and the notes that mention them, a medicine
// written about that isn't on the med list, mood by time of day, conditions
// left on, and meals counted by what says they were had.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const { healthProfile, medNames, partOfDay, profileExport, newMedMentions } = await import(resolve(REPO, 'src/lib/healthProfile.js'))

const iso = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString()
const now = new Date(2026, 11, 10, 18, 0).getTime()
const data = {
  recurring: [
    { id: 'r-lunch', label: '12:30 — Lunch', days: [], startDate: '2026-12-01', freq: 'daily', durationMins: 30 },
    { id: 'r-meds', label: '21:00 — Take meds', days: [], startDate: '2026-12-01', freq: 'daily', durationMins: 5,
      subtasks: [{ id: 's1', text: 'Sulfasalazine' }, { id: 's2', text: 'Hydroxychloroquine' }, { id: 's3', text: 'Folic Acid' }, { id: 's4', text: 'Calcium' }] },
  ],
  commitments: [],
  medIds: { 'r-meds': true },
  completions: {
    '2026-12-07_r-lunch': true,
    '2026-12-04_r-meds': true, '2026-12-05_r-meds': true, '2026-12-06_r-meds': true, '2026-12-07_r-meds': true,
    '2026-12-08_r-meds': false, '2026-12-09_r-meds': true,
  },
  exceptions: {},
  effects: [
    { id: 'fx-hungry', name: 'Hungry', kind: 'physical', color: '#E2A04A', icon: 'sparkle' },
    { id: 'fx-anxious', name: 'Anxious', kind: 'mental', color: '#8896B0', icon: 'storm' },
    { id: 'fx-calm', name: 'Calm', kind: 'mental', color: '#7BB0A6', icon: 'meditation' },
  ],
  episodes: [
    { id: 'e1', effectId: 'fx-hungry', start: iso(8, 15), end: iso(8, 16), note: 'Sweaty, rock in my stomach, heartbeat in my stomach, shaky', intensity: 6 },
    { id: 'e2', effectId: 'fx-hungry', start: iso(9, 15, 30), end: iso(9, 16), note: '', intensity: 4 },
    { id: 'e3', effectId: 'fx-anxious', start: iso(9, 10), end: iso(9, 11), note: 'Before lab meeting' },
    { id: 'e4', effectId: 'fx-calm', start: iso(1, 10), end: iso(1, 11) },   // before the range
  ],
  checkins: [
    { id: 'c1', mood: 2, ts: iso(9, 17), emotions: ['tired'], note: 'Long day' },
    { id: 'c2', mood: 4, ts: iso(10, 9), emotions: [], note: '' },
  ],
  journal: [
    { id: 'j1', at: iso(8, 21), text: 'Started folic acid today' },
    { id: 'j2', at: iso(9, 22), text: 'Lab all day' },
    { id: 'j3', at: iso(9, 23), text: 'Need a refill soon' },
  ],
  dayNotes: { '2026-12-08_r-meds': { date: '2026-12-08', at: iso(8, 21, 5), text: 'Skipped sulfasalazine, stomach', title: 'Take meds', skipped: true } },
}
const p = healthProfile(data, { from: '2026-12-04', to: '2026-12-10', now })

assert.deepEqual(medNames(data), ['Sulfasalazine', 'Hydroxychloroquine', 'Folic Acid', 'Calcium'], '"Take meds" alone is too vague to look for')
assert.equal(partOfDay(new Date(2026, 11, 8, 15).getTime()), 'afternoon')

// Physical and mental, apart.
assert.deepEqual(p.physical.map(c => c.name), ['Hungry'])
assert.deepEqual(p.mental.map(c => c.name), ['Anxious'], 'nothing from before the range')

const h = p.physical[0]
assert.equal(h.times, 2)
assert.equal(h.days, 2)
assert.equal(h.mins, 90)
assert.deepEqual(h.intensity, { avg: 5, peak: 6, rated: 2 })
assert.equal(h.usual, 'afternoon')
assert.deepEqual(h.notes.map(n => n.text), ['Sweaty, rock in my stomach, heartbeat in my stomach, shaky'], 'its words, kept')
assert.deepEqual(h.with.map(w => w.line), [
  'No breakfast was recorded that day on 2 of the 2 times.',
  'No lunch was recorded that day on 2 of the 2 times.',
  'A dose was marked skipped that day or the day before on 2 of the 2 times.',
], 'a low mood on only 1 of 2 days is not said')
assert.equal(h.leftOn, 0)
assert.equal(p.mental[0].usual, null, 'once is not "usually"')
assert.deepEqual(p.mental[0].with, [])

// Mood.
assert.equal(p.mood.count, 2)
assert.equal(p.mood.avg, 3)
assert.deepEqual(p.mood.lowDays, ['2026-12-09'])
assert.deepEqual(p.mood.notes.map(n => n.text), ['Long day'])

// Meds and the notes that mention them.
assert.equal(p.meds.length, 1)
assert.equal(p.meds[0].taken, 5)
assert.deepEqual(p.meds[0].skipped.map(s => s.date), ['2026-12-08'])
assert.deepEqual(p.medNotes.map(n => n.text), ['Need a refill soon', 'Skipped sulfasalazine, stomach', 'Started folic acid today'], 'by name or by medicine words, newest first; "Lab all day" is not one')

{
  // A step with days of its own is counted by itself, and a dose you couldn't take is neither taken nor skipped.
  const rec = data.recurring.map(r => r.id === 'r-meds' ? { ...r, subtasks: [...r.subtasks, { id: 'z', text: 'Zentrol', days: ['wednesday'] }] } : r)
  const q = healthProfile({ ...data, recurring: rec, completions: { ...data.completions, '2026-12-08_r-meds': false },
    dayNotes: { '2026-12-08_r-meds': { date: '2026-12-08', unavailable: true }, '2026-12-09_r-meds~z': { date: '2026-12-09', unavailable: true, unavailableReason: 'notWithMe' } } }, { from: '2026-12-04', to: '2026-12-10', now })
  const [all, zen] = q.meds
  assert.deepEqual([all.taken, all.skipped.length, all.unavailable.map(x => x.date), all.unanswered.length], [5, 0, ['2026-12-08'], 0])
  assert.deepEqual([zen.title, zen.due, zen.taken, zen.skipped.length, zen.unavailable], ['Zentrol', 1, 0, 0, [{ date: '2026-12-09', reason: 'notWithMe' }]])
  assert.equal(q.physical.some(c => c.with.some(w => w.kind === 'dose')), false)
}

// Meals: days you used Bloom. Breakfast on weekdays (Fri 4, Mon 7 – Thu 10);
// lunch is planned every day, so the weekend counts too. Ticked by you on the 7th.
assert.deepEqual(p.meals.map(m => [m.title, m.had, m.days, m.missedDates]), [
  ['Breakfast', 0, 5, ['2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']],
  ['Lunch', 1, 7, ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09', '2026-12-10']],
])
{
  const early = healthProfile(data, { from: '2026-12-04', to: '2026-12-10', now: new Date(2026, 11, 10, 12, 45).getTime() })
  assert.equal(early.meals.find(m => m.title === 'Lunch').days, 6, 'today’s lunch is not counted until its window is over')
  const ate = healthProfile({ ...data, journal: [...data.journal, { id: 'j9', at: iso(8, 13), text: 'Had lunch with Sam' }], commitments: [{ id: 'c-pl-1', text: 'Eating out at a café', date: '2026-12-09', time: '12:40', done: true }] }, { from: '2026-12-04', to: '2026-12-10', now })
  assert.deepEqual(ate.meals.find(m => m.title === 'Lunch').missedDates, ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-10'], 'a note that says so, and an eating-out stop, count')
}

// A medicine written about that isn't on the med list.
{
  const x = healthProfile({ ...data, journal: [...data.journal,
    { id: 'j5', at: iso(8, 13), text: 'I took prednisone this morning. Flaring up a little.' },
    { id: 'j6', at: iso(9, 18), text: 'Took prednisone again. Worried about the deadline.' }] }, { from: '2026-12-04', to: '2026-12-10', now })
  assert.deepEqual(x.newMeds.map(m => [m.name, m.dates]), [['Prednisone', ['2026-12-08', '2026-12-09']]], 'named by its spelling; "deadline" is not a medicine')
  assert.deepEqual(newMedMentions([{ at: iso(8, 9), text: 'Started sulfasalazine and 10 mg Zyrtec' }], ['Sulfasalazine']).map(m => m.name), [], 'one on the list is not new; a brand name before its dose is not caught')
  assert.deepEqual(newMedMentions([{ at: iso(8, 9), text: 'Zyrtec 10 mg at night' }], []).map(m => m.name), ['Zyrtec'], 'a word right before a dose is')
  assert.deepEqual(p.newMeds, [])
}

// Mood by time of day: the averages, once two parts have 3 check-ins each.
{
  const ci = (d, h, mood) => ({ id: `m${d}${h}`, mood, ts: iso(d, h), emotions: [], note: '' })
  const x = healthProfile({ ...data, checkins: [ci(7, 23, 2), ci(8, 0, 1), ci(9, 1, 2), ci(7, 10, 3), ci(8, 11, 4), ci(9, 9, 3), ci(9, 15, 3)] }, { from: '2026-12-04', to: '2026-12-10', now })
  assert.deepEqual(x.mood.byPart, { morning: { avg: 3.3, n: 3 }, afternoon: { avg: 3, n: 1 }, night: { avg: 1.7, n: 3 } })
  assert.deepEqual(p.mood.byPart, {}, 'two check-ins are not enough')
}

// A condition that ran 16 hours or more was probably left on.
{
  const x = healthProfile({ ...data, episodes: [...data.episodes, { id: 'e9', effectId: 'fx-anxious', start: iso(5, 15), end: iso(7, 0) }] }, { from: '2026-12-04', to: '2026-12-10', now })
  const a = x.mental.find(c => c.name === 'Anxious')
  assert.equal(a.leftOn, 1)
  assert.equal(a.mins, 60, 'its 33 hours are not counted')
}

assert.equal(healthProfile({}, { from: '2026-12-04', to: '2026-12-10', now }).empty, true)
{
  const x = profileExport(data, { from: '2026-12-04', to: '2026-12-10', now })
  assert.deepEqual(x.episodes.map(e => e.id), ['e1', 'e2', 'e3'], 'only the timeframe')
  assert.equal(x.episodes[0].note, 'Sweaty, rock in my stomach, heartbeat in my stomach, shaky')
  assert.deepEqual(x.conditions.map(c => c.name), ['Hungry', 'Anxious'])
  assert.deepEqual(x.journal.map(j => j.text), ['Started folic acid today', 'Lab all day', 'Need a refill soon'])
  assert.equal('2026-12-08_r-meds' in x.ticks, true)
  assert.deepEqual(x.medications[0].items, ['Sulfasalazine', 'Hydroxychloroquine', 'Folic Acid', 'Calcium'])
  assert.equal(JSON.stringify(x).includes('"place"'), false, 'no places in the file')
}
console.log('healthProfile: all cases pass')
