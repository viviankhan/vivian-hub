// Days off work (lib/timeOff.js). Made-up places and times only.
import { workOff, workRows, elsewhereAllWork, withWorkOff, holidayOn, reasonFor, daysToSpans } from '../src/lib/timeOff.js'
let pass = 0, fail = 0
const ok = (n, c, extra = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, extra) } }
const LAB = { lat: 44.02, lng: -92.46, radius: 200, name: 'Lab' }, HOME = { lat: 44.06, lng: -92.50 }
const WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const day = (d) => `2026-12-${String(d).padStart(2, '0')}`
const work = { id: 'w', label: '9:00 AM — Work', days: WD, block: true, durationMins: 480, location: { ...LAB, autoStart: true } }
const tasks = [work, { id: 'aw', label: '5:30 PM — After Work', days: WD, block: true }, { id: 'bus', label: '5:15 PM — Bus Ride', days: WD },
  { id: 'lm', label: '8:30 AM — Lab meeting', days: ['thursday'], location: LAB }, { id: 'med', label: '9:00 PM — Take meds', days: WD, location: LAB },
  { id: 'wo', label: '6:00 PM — Work out', days: WD, block: true }, { id: 'walk', label: '7:00 AM — Walk Prince', days: WD }]
const isMed = (id) => id === 'med'
const home = (s, e = null) => ({ key: 'home', name: 'Home', ...HOME, start: s, end: e })
const lab = (s, e = null) => ({ key: 'lab', name: 'Lab', lat: LAB.lat, lng: LAB.lng, start: s, end: e })
const none = (r, d) => !r.days[d] && !r.ask?.dates.includes(d)
const run = (o) => workOff({ tasks, isMed, ...o })

ok('work rows: Work, After Work, the bus, what is at work; not meds, a workout or the dog', workRows(tasks, { isMed }).rows.map(t => t.id).join() === 'w,aw,bus,lm')
ok('an After Work block with tasks arranged inside stays', !workRows(tasks, { isMed, keepIds: new Set(['aw']) }).rows.some(t => t.id === 'aw'))
{
  const r = run({ stops: [home(at(22, 18))], now: at(23, 11, 5) })
  ok('home two hours into Work, nothing says why: asked, with where and when', r.ask?.dates.join() === day(23) && r.ask.place === 'Home' && r.ask.from === at(23, 9) && r.ask.to === at(23, 11, 5), JSON.stringify(r.ask))
  ok('nothing is hidden until you answer', !r.days[day(23)] && !r.skips['w@' + day(23)])
  ok('No is remembered and not asked again', !run({ stops: [home(at(22, 18))], now: at(23, 11, 5), exceptions: { ['w@' + day(23)]: false } }).ask)
  const e = run({ stops: [home(at(23, 18))], now: at(24, 11, 5) })
  ok('Christmas Eve at home: logged, not asked', e.days[day(24)]?.label === 'Christmas Eve' && e.days[day(24)].place === 'Home' && e.skips['w@' + day(24)] && !e.ask)
  const FAR = { key: null, name: '', lat: 45.0, lng: -93.4, start: at(22, 21), end: null }
  const f = run({ stops: [lab(at(22, 9), at(22, 19)), FAR], now: at(23, 9, 20) })
  ok('far away as Work starts: logged as Away', f.days[day(23)]?.label === 'Away' && !f.ask, JSON.stringify(f))
  ok('far away yesterday and Christmas Eve today: both logged', (() => { const x = run({ stops: [lab(at(22, 9), at(22, 19)), FAR], now: at(24, 9, 20) }); return x.days[day(23)]?.label === 'Away' && x.days[day(24)]?.label === 'Christmas Eve' && !x.days[day(22)] && !x.ask })())
  ok('a trip on your calendar names it', run({ stops: [home(at(22, 18))], events: [{ title: 'Ski trip', startDate: day(23), endDate: day(24) }], now: at(23, 11, 5) }).days[day(23)]?.label === 'Ski trip')
}
ok('too early to say', none(run({ stops: [home(at(23, 18))], now: at(24, 10, 30) }), day(24)))
ok('nothing from the phone is not proof', none(run({ stops: [], now: at(24, 14) }), day(24)))
ok('a phone that went quiet days ago is not proof', none(run({ stops: [home(at(18, 18))], now: at(24, 14) }), day(24)))
ok('got to work late: it is a work day again', none(run({ stops: [home(at(23, 18), at(24, 13)), lab(at(24, 13))], now: at(24, 14) }), day(24)))
ok('was at work first, then left', none(run({ stops: [lab(at(24, 7), at(24, 8, 50)), home(at(24, 8, 55))], now: at(24, 14) }), day(24)))
ok('half the time unaccounted for: unknown', none(run({ stops: [home(at(24, 9), at(24, 10))], now: at(24, 12) }), day(24)))
ok('overlapping records are not counted twice', none(run({ stops: [home(at(24, 9), at(24, 10)), home(at(24, 9), at(24, 10))], now: at(24, 11) }), day(24)))
ok('two places: no single name', elsewhereAllWork({ date: day(24), work, stops: [home(at(24, 8), at(24, 10)), { key: 'x', name: 'Shop', lat: 44.1, lng: -92.6, start: at(24, 10), end: null }], now: at(24, 12) })?.place === '')
ok('Work with no place says nothing', !workOff({ tasks: [{ ...work, location: null }], stops: [home(at(23, 18))], now: at(24, 14) }).ask?.dates.includes(day(24)))
ok('a ticked or started Work stays', none(run({ stops: [home(at(23, 18))], now: at(24, 14), recorded: (id, d) => id === 'w' && d === day(24) }), day(24)))
ok('Work moved to the afternoon is judged from there', none(run({ stops: [home(at(23, 18))], now: at(24, 12), startOf: () => 13 * 60 }), day(24)))
{
  const a = run({ stops: [home(at(15, 18))], now: at(17, 12) }).ask
  ok('two days are one question', a.dates.join() === [day(16), day(17)].join())
}
ok('weekends have no Work to take off', none(run({ stops: [home(at(25, 18))], now: at(26, 14) }), day(26)))
{
  const v = [{ label: 'Break', startDate: day(24), endDate: '2027-01-03' }]
  const r = run({ vacations: v, now: at(23, 8) })
  ok('time off takes Work off ahead of time, across the new year', r.days[day(24)]?.why === 'time off' && r.skips['w@2026-12-31'] && r.skips['w@2027-01-01'] && !r.skips['w@2027-01-04'])
  ok('one day in it with no Work is left alone', !r.ask?.dates.includes(day(26)))
  const back = { ['w@' + day(24)]: false, ['aw@' + day(24)]: false }
  const b = run({ vacations: v, exceptions: back, now: at(23, 8) })
  ok('put back stays put back', b.days[day(24)].putBack && !b.skips['w@' + day(24)] && !!b.skips['w@' + day(25)])
  ok('and a saved false wins over a skip', withWorkOff(back, { ['w@' + day(24)]: true })['w@' + day(24)] === false)
}
{
  const r = run({ stops: [home(at(24, 18))], now: at(25, 10, 5) })
  ok('Christmas at home an hour into Work: off, no question', r.days[day(25)]?.label === 'Christmas' && r.skips['w@' + day(25)] && !r.skips['med@' + day(25)] && !r.ask?.dates.includes(day(25)))
  ok('not from the date alone', !run({ now: at(25, 14) }).days[day(25)] && !run({ stops: [home(at(24, 18))], now: at(25, 9, 30) }).days[day(25)] && !run({ stops: [home(at(24, 18))], now: at(24, 20) }).days[day(25)])
  ok('going in on a holiday keeps Work', !run({ stops: [lab(at(25, 9), at(25, 12))], now: at(25, 14) }).days[day(25)])
  ok('a holiday is never asked about', !run({ stops: [home(at(24, 18))], now: at(25, 14) }).ask)
  ok('put back on a holiday stays', !run({ stops: [home(at(24, 18))], now: at(25, 14), exceptions: { ['w@' + day(25)]: false } }).skips['w@' + day(25)])
}
const H = (d) => holidayOn(d)
ok('moving holidays land right', H('2026-11-26')?.name === 'Thanksgiving' && H('2027-05-31')?.name === 'Memorial Day' && H('2027-09-06')?.name === 'Labor Day' && H('2027-01-18')?.name === 'Martin Luther King Jr. Day')
ok('weekend holidays are observed', H('2026-07-03')?.name === 'Independence Day (observed)' && H('2027-07-05')?.major && H('2027-12-24')?.name === 'Christmas (observed)' && H('2027-12-31')?.name === 'New Year’s Day (observed)')
ok('your calendar says what for first', reasonFor(day(24), { events: [{ title: 'Bonaire Trip', startDate: day(22), endDate: day(28) }] }) === 'Bonaire Trip')
ok('a birthday on the calendar is not a reason', reasonFor(day(23), { events: [{ title: 'Birthday', startDate: day(23), endDate: day(23) }] }) === '')
ok('far from work is being away', reasonFor(day(23), { away: true }) === 'Away')
ok('answers become stretches', JSON.stringify(daysToSpans([day(17), day(18), day(21), day(23)], 'Vacation').map(v => [v.startDate, v.endDate])) === JSON.stringify([[day(17), day(21)], [day(23), day(23)]]))
ok('nothing to hide leaves the saved skips as they are', (() => { const e = {}; return withWorkOff(e, {}) === e })())
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
