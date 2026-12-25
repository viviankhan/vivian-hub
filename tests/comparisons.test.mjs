// The wider comparisons: meals, a quiet phone overnight, how much was done, mood as the start. Made-up records.
import * as S from '../src/lib/scientist.js'
import { healthProfile, profileExport } from '../src/lib/healthProfile.js'
import { ateRecord, foodRecord } from '../src/lib/foodIntake.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const TODAY = '2026-12-20', now = new Date(2026, 11, 20, 15).getTime(), HOUR = 3600000
const at = (back, h, m = 0) => new Date(2026, 11, 20 - back, h, m).getTime()
const key = (back) => { const d = new Date(2026, 11, 20 - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const weekday = (back) => ![0, 6].includes(new Date(2026, 11, 20 - back).getDay())
const base = { today: TODAY, now, checkins: [], entries: [], journal: [], episodes: [], effects: [], sessions: [], placeStops: [], plays: [], data: {} }

{
  const food = [ateRecord({ slot: 'lunch', at: at(4, 12, 30) }), ateRecord({ slot: 'lunch', what: 'Soup', at: at(33, 12, 30) })]
  ok('“I ate” with nothing said is a nameless entry, eaten then', food[0].foodNameMissing && food[0].food === 'Lunch' && food[0].eatenAt === at(4, 12, 30) && food[0].servings === null && food[0].labelKcal === null)
  ok('and with words keeps them', food[1].food === 'Soup' && !food[1].foodNameMissing)
  const photo = foodRecord({ id: 'p', food: 'Toast', slot: 'breakfast', photoAt: at(5, 8), photoSource: 'camera' }, { now })
  const label = foodRecord({ id: 'y', food: 'Yogurt', slot: 'snack', eatenAt: at(3, 16), servings: '1/2', labelKcal: '180', labelConfirmed: true }, { now, confirm: true })
  const data = { foodLog: [...food, photo, label], mealAnswers: [{ at: at(6, 12, 40), slot: 'lunch' }], checkins: [{ ts: new Date(at(5, 9)).toISOString(), mood: 3 }], episodes: [] }
  const p = healthProfile(data, { from: key(40), to: TODAY, now }), lunch = p.meals.find(m => m.slot === 'lunch')
  ok('a logged meal counts, even a month old', !weekday(33) || lunch.hadDates.includes(key(33)), JSON.stringify(lunch))
  ok('so does an answer to “Have you eaten?”', !weekday(6) || lunch.hadDates.includes(key(6)), JSON.stringify(lunch))
  ok('a photo is not a meal', !p.meals.find(m => m.slot === 'breakfast')?.hadDates.includes(key(5)) && !p.food.some(f => f.id === 'p'))
  ok('calories only with a checked label and a portion', p.food.find(f => f.id === 'y').kcal === 90 && p.food.filter(f => f.kcal != null).length === 1)
  ok('food words are not read as medicine notes', p.medNotes.length === 0 && p.newMeds.length === 0)
  ok('the download has the food log', profileExport(data, { from: key(40), to: TODAY, now }).food.length === 4)
}
{
  const p = healthProfile({ foodLog: [ateRecord({ slot: 'snack', what: 'Apple', at: at(1, 16) })] }, { from: key(1), to: key(1), now })
  ok('one snack is enough for the page not to say nothing was logged', !p.empty && p.food.length === 1)
}
{
  // Planted: energy is higher on days lunch was recorded.
  const checkins = [], foodLog = []
  for (let i = 1; i <= 58; i++) { const ate = i % 2 === 0; checkins.push({ id: 'c' + i, ts: new Date(at(i, 17)).toISOString(), mood: 3, energy: ate ? 4 : 2 }); if (ate) foodLog.push(ateRecord({ slot: 'lunch', at: at(i, 12, 30) })) }
  const s = S.study({ ...base, checkins, data: { foodLog, checkins, episodes: [] } })
  const t = s.theories.find(x => x.driver === 'meal:lunch' && x.outcome === 'energy')
  ok('lunch recorded or not is compared with energy', t && t.gap > 1.5, JSON.stringify(s.theories.map(x => x.id)))
  ok('without calling the other days a missed lunch', /When you used Bloom and no lunch was recorded,/.test(t?.text || '') && !/skipp|missed/.test(t?.text || ''), t?.text)
}
{
  // The phone goes quiet at midnight and wakes at 5 or 9; a third day has no evening record.
  const sessions = []
  for (let i = 1; i <= 50; i++) { const long = i % 2 === 0; if (i % 7) sessions.push({ s: at(i, 23), e: at(i, 23, 59), app: 'X' }); sessions.push({ s: at(i, long ? 9 : 5), e: at(i, long ? 9 : 5, 20), app: 'X' }) }
  const checkins = Array.from({ length: 50 }, (_, j) => ({ id: 'c' + j, ts: new Date(at(j + 1, 15)).toISOString(), mood: (j + 1) % 2 === 0 ? 4 : 2 }))
  const table = S.dayTable({ ...base, sessions, checkins })
  ok('a night’s quiet stretch is measured across midnight', Math.abs(table.find(r => r.date === key(2)).quiet - 541) < 2, table.find(r => r.date === key(2)).quiet)
  ok('and unknown when the evening before wasn’t recorded', table.find(r => r.date === key(6)).quiet === null, table.find(r => r.date === key(6)).quiet)
  const t = S.findTheories(table, { today: TODAY }).find(x => x.driver === 'quiet' && x.outcome === 'mood')
  ok('a longer one is compared with that day’s mood', !!t && /your phone was quiet overnight for more than/.test(S.theoryText(t)) && !/sleep|slept/i.test(S.theoryText(t)), t && S.theoryText(t))
}
{
  // A lower mood comes the day before a day with less logged.
  const checkins = [], entries = []
  for (let i = 60; i >= 1; i--) { const low = (i * 3) % 7 < 3; checkins.push({ id: 'c' + i, ts: new Date(at(i, 12)).toISOString(), mood: low ? 2 : 4 }); for (let n = 0; n < (low ? 2 : 6); n++) entries.push({ date: key(i - 1), title: 'Laundry', mins: 10 }) }
  const table = S.dayTable({ ...base, checkins, entries }), found = S.findTheories(table, { today: TODAY })
  const t = found.find(x => x.driver === 'mood' && x.outcome === 'done')
  ok('a mood can come first', t?.lag === 1 && /On the day after your logged mood averaged above .+, you logged or ticked off an average of 6\.0 things\./.test(S.theoryText(t)), JSON.stringify(found.map(x => x.id)))
  ok('a day with nothing logged is unknown, not zero', S.dayTable({ ...base, checkins }).every(r => r.done === null))
  ok('the kind of thing logged is never set against how much was logged', !found.some(x => /^(did:|moved|people|wrote|meal:)/.test(x.driver) && x.outcome === 'done'))
}
{
  // Many more pairs than before, still quick, still rarely fooled by noise.
  let seed = 5, strong = 0; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const t0 = Date.now()
  for (let run = 0; run < 12; run++) {
    const genres = {}, checkins = [], entries = [], sessions = []
    for (let i = 1; i <= 90; i++) {
      genres[key(i)] = { total: 9, known: 9, by: { [['jazz', 'rock', 'folk'][Math.floor(rand() * 3)]]: 9 } }
      checkins.push({ id: 'c' + i, ts: new Date(at(i, 12)).toISOString(), mood: 1 + Math.floor(rand() * 5), energy: 1 + Math.floor(rand() * 5), emotions: rand() < .5 ? ['anxiety'] : [] })
      for (let n = 0; n < 1 + rand() * 6; n++) entries.push({ date: key(i), title: ['Laundry', 'Climbing', 'Read paper'][Math.floor(rand() * 3)], mins: 10 })
      const w = at(i, 6) + rand() * 4 * HOUR, b = at(i, 21) + rand() * 3 * HOUR
      sessions.push({ s: w, e: w + rand() * HOUR, app: 'X' }, { s: b, e: b + rand() * HOUR, app: 'X' })
    }
    const found = S.findTheories(S.dayTable({ ...base, genres, checkins, entries, sessions }), { today: TODAY })
    strong += found.some(x => x.strength === 'early pattern') ? 1 : 0
  }
  const each = (Date.now() - t0) / 12
  ok('noise rarely passes the higher bar', strong <= 3, `${strong} of 12`)
  ok('and one reading stays quick', each < 1500, `${Math.round(each)} ms`)
  console.log(`       ${strong} of 12 noise runs, ${Math.round(each)} ms each`)
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
