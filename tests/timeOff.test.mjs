// Days off work (lib/timeOff.js). Made-up places and times only.
import { workOff, workRows, elsewhereAllWork, withWorkOff, holidayOn, reasonFor, daysToSpans, workSigns, unsureKey } from '../src/lib/timeOff.js'
let pass = 0, fail = 0
const ok = (n, c, extra = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, extra) } }
const LAB = { lat: 45.3929, lng: -87.8417, radius: 200, name: 'Lab' }, HOME = { lat: 45.4329, lng: -87.8817 }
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
// Two weeks at work with 40 minutes of Outlook a day from 9:30, then away.
const usual = [9, 10, 11, 14, 15, 16, 17, 18, 21, 22]
const mail = (d, mins, h = 9, m = 30) => ({ app: 'Outlook', s: at(d, h, m), e: at(d, h, m) + mins * 60000 })
const past = usual.flatMap(d => [lab(at(d, 8, 50), at(d, 17, 30)), home(at(d, 17, 50), at(d === 11 ? 14 : d === 18 ? 21 : d + 1, 8, 30))])
const used = usual.map(d => mail(d, 40))
const FAR = { key: null, name: '', lat: 45.0, lng: -93.4, start: at(22, 21), end: null }
const away = [...past.slice(0, -1), home(at(22, 17, 50), at(22, 19)), FAR]
{
  const day23 = (o) => run({ stops: away, sessions: used, now: at(23, 12), ...o })
  const off = day23()
  ok('far away near Christmas with no sign of work: off', off.days[day(23)]?.mode === 'off' && off.days[day(23)].label === 'Away' && off.skips['w@' + day(23)] && !off.ask, JSON.stringify(off))
  const rem = day23({ sessions: [...used, mail(23, 35)] })
  ok('the same place, but your usual Outlook: working remotely', rem.days[day(23)]?.mode === 'remote', JSON.stringify(rem.days))
  ok('a remote day keeps Work and After Work, and drops only the commute', rem.skips['bus@' + day(23)] && !rem.skips['w@' + day(23)] && !rem.skips['aw@' + day(23)])
  ok('logged work says so too', day23({ logged: [{ title: 'Draft figures', cat: 'lab', s: at(23, 9), e: at(23, 10, 15) }] }).days[day(23)]?.mode === 'remote')
  ok('a workout is not work', day23({ logged: [{ title: 'Work out', cat: 'fitness', s: at(23, 9), e: at(23, 11) }] }).days[day(23)]?.mode === 'off')
  const eve = run({ stops: away, sessions: [...used, mail(24, 11)], now: at(24, 14) })
  const light = run({ stops: away, sessions: [...usual.map(d => mail(d, 12)), mail(24, 10)], now: at(24, 15) })
  ok('ten minutes of email is a glance, even when that is near your usual', light.days[day(24)]?.mode === 'off', JSON.stringify(light.days))
  ok('Christmas Eve with a glance at email: both days off, no question', eve.days[day(24)]?.label === 'Christmas Eve' && eve.days[day(24)].mode === 'off' && eve.days[day(23)]?.mode === 'off' && !eve.ask)
  const cal = { events: [{ title: 'Out of office', startDate: day(23), endDate: day(26) }] }
  ok('no work apps against a usual that is known: settled', day23({ sessions: [...used, { app: 'YouTube', s: at(23, 9), e: at(23, 10) }, { app: 'YouTube', s: at(23, 11), e: at(23, 11, 20) }] }).days[day(23)]?.maybe === false)
  ok('two minutes of music before dawn settles nothing (ChatGPT, comms #54)', day23({ sessions: [...used, { app: 'Music', s: at(23, 5), e: at(23, 5, 2) }] }).days[day(23)]?.maybe === true)
  ok('nor does “Holiday work”, “Winter break” or a work trip', ['Holiday work', 'Winter break', 'Work trip'].every(title => day23({ sessions: [], events: [{ title, startDate: day(23), endDate: day(23) }] }).days[day(23)]?.maybe === true))
  ok('no app records: possible, until the calendar or you say so (ChatGPT, comms #45)', day23({ sessions: [] }).days[day(23)]?.maybe === true && day23({ sessions: [], ...cal }).days[day(23)]?.maybe === false && day23({ sessions: [], vacations: [{ id: 'v-1', label: 'Trip', startDate: day(23), endDate: day(23) }] }).days[day(23)]?.maybe === undefined)
}
{
  const xmas = (o) => run({ stops: away, sessions: used, now: at(25, 13), ...o }).days[day(25)]
  ok('Christmas with an hour of email is still off', xmas({ sessions: [...used, mail(25, 35)] })?.mode === 'off')
  ok('ninety minutes of logged work on a holiday is a workday (ChatGPT, comms #43)', xmas({ logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 10, 30) }] })?.mode === 'remote')
  ok('the same stretch logged twice counts once', xmas({ logged: [1, 2].map(() => ({ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 9, 40) })) })?.mode !== 'remote')
  ok('a little logged work on a holiday: ask, don’t call it off (ChatGPT, comms #45)', [20, 40].every(m => { const r = run({ stops: away, sessions: used, now: at(25, 13), logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 9, m) }] }); return !r.days[day(25)] && r.ask?.dates.includes(day(25)) }))
  ok('hours logged without a start time count', xmas({ logged: [{ title: 'Grant', cat: 'lab', date: day(25), mins: 90 }] })?.mode === 'remote')
  { const o = { stops: away, sessions: used, now: at(25, 13), logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 9, 30) }], exceptions: { [unsureKey(day(25))]: true } }
    ok('“Not sure”: not asked again, and later work still settles it', !(run(o).ask?.dates || []).includes(day(25)) && !run(o).days[day(25)] && run({ ...o, now: at(25, 16), logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 12) }] }).days[day(25)]?.mode === 'remote') }
  ok('no app records and nothing logged: off, still reversible', xmas({ sessions: [] })?.mode === 'off' && xmas({ sessions: [], exceptions: { ['w@' + day(25)]: false } })?.mode !== 'off')
  ok('later signs of work turn an off day into a remote one', xmas({ now: at(25, 11) })?.mode === 'off' && xmas({ now: at(25, 16), logged: [{ title: 'Grant', cat: 'lab', s: at(25, 13), e: at(25, 15) }] })?.mode === 'remote')
  ok('a day you marked off stays off, whatever the signs', xmas({ vacations: [{ id: 'v-1', label: 'Vacation', startDate: day(25), endDate: day(25) }], logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 12) }] })?.why === 'told')
  ok('Christmas spent working is a remote day', xmas({ logged: [{ title: 'Grant', cat: 'lab', s: at(25, 9), e: at(25, 12) }] })?.mode === 'remote')
}
{
  // Mid-month, nothing on the calendar, no holiday near.
  const mid = (o) => run({ stops: [...past.slice(0, 10), home(at(15, 17, 50))], sessions: used.slice(0, 5), now: at(16, 12), ...o })
  ok('at home with no clue either way: asked once', mid().ask?.dates.join() === day(16) && mid().ask.place === 'Home' && !mid().days[day(16)], JSON.stringify(mid()))
  ok('nothing is hidden until you answer', !Object.keys(mid().skips).some(k => k.endsWith(day(16))))
  ok('at home on your usual Outlook: remote, not asked', mid({ sessions: [...used.slice(0, 5), mail(16, 40)] }).days[day(16)]?.mode === 'remote')
  ok('I was at work is remembered', !mid({ exceptions: { ['w@' + day(16)]: false } }).ask)
  ok('a trip on your calendar settles it', mid({ events: [{ title: 'Ski trip', startDate: day(16), endDate: day(17) }] }).days[day(16)]?.label === 'Ski trip')
  ok('two days are one question', run({ stops: [...past.slice(0, 10), home(at(15, 17, 50))], now: at(17, 12) }).ask.dates.join() === [day(16), day(17)].join())
}
{
  const v = (label, id) => ({ id: 'v-' + id, label, startDate: day(23), endDate: day(23) })
  const r = (vs) => run({ stops: away, sessions: used, vacations: vs, now: at(23, 12) }).days[day(23)]
  ok('saying remote makes it remote, and the newest answer wins', r([v('Working remotely', 1)]).mode === 'remote' && r([v('Working remotely', 1), v('Time off', 2)]).mode === 'off' && r([v('WFH', 3), v('Time off', 2)]).mode === 'remote')
}
ok('too few days at work to know your usual: unsure, not none', workSigns({ date: day(23), from: at(23, 9), to: at(23, 12), sessions: used, atWork: [day(21), day(22)] }).sign === 'unsure')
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
ok('weekends have no Work to take off', none(run({ stops: [home(at(25, 18))], now: at(26, 14) }), day(26)))
{
  const v = [{ label: 'Break', startDate: day(24), endDate: '2027-01-03' }]
  const r = run({ vacations: v, now: at(23, 8) })
  ok('time off takes Work off ahead of time, across the new year', r.days[day(24)]?.why === 'told' && r.skips['w@2026-12-31'] && r.skips['w@2027-01-01'] && !r.skips['w@2027-01-04'])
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
  ok('what you said stays, even with your phone near work (ChatGPT, comms #45)', (() => { const d = run({ stops: [lab(at(25, 9), at(25, 12))], now: at(25, 14), vacations: [{ id: 'v-1', label: 'Vacation', startDate: day(25), endDate: day(25) }] }); return d.days[day(25)]?.why === 'told' && d.days[day(25)].near && d.skips['w@' + day(25)] })())
  ok('going in on a holiday keeps Work', !run({ stops: [lab(at(25, 9), at(25, 12))], now: at(25, 14) }).days[day(25)])
  ok('a holiday is never asked about', !run({ stops: [home(at(24, 18))], now: at(25, 14) }).ask)
  ok('put back on a holiday stays', !run({ stops: [home(at(24, 18))], now: at(25, 14), exceptions: { ['w@' + day(25)]: false } }).skips['w@' + day(25)])
}
{
  const hand = (o) => run({ now: at(16, 8), exceptions: { ['w@' + day(17)]: true }, ...o })
  const r = hand()
  ok('Work taken off by hand takes After Work with it, and only that', r.skips['aw@' + day(17)] && !['bus', 'lm', 'med', 'wo', 'walk'].some(id => r.skips[id + '@' + day(17)]) && !r.skips['aw@' + day(16)], JSON.stringify(r.skips))
  ok('and no note or question comes of it', none(r, day(17)))
  ok('After Work put back by hand stays', !hand({ exceptions: { ['w@' + day(17)]: true, ['aw@' + day(17)]: false } }).skips['aw@' + day(17)])
  ok('so does one you ticked, one with tasks in it, and one on a day Work is its own task', !hand({ recorded: (id, d) => id === 'aw' && d === day(17) }).skips['aw@' + day(17)]
    && !hand({ keepIds: new Set(['aw']) }).skips['aw@' + day(17)] && !hand({ workElse: (d) => d === day(17) }).skips['aw@' + day(17)])
  ok('a day gone by is left as it was', !hand({ now: at(18, 8) }).skips['aw@' + day(17)])
  const two = [...tasks, { ...work, id: 'w2', label: '1:00 PM — Work' }]
  ok('another Work block still on that day keeps it', !hand({ tasks: two }).skips['aw@' + day(17)])
}
const H = (d) => holidayOn(d)
ok('moving holidays land right', H('2026-11-26')?.name === 'Thanksgiving' && H('2027-05-31')?.name === 'Memorial Day' && H('2027-09-06')?.name === 'Labor Day' && H('2027-01-18')?.name === 'Martin Luther King Jr. Day')
ok('weekend holidays are observed', H('2026-07-03')?.name === 'Independence Day (observed)' && H('2027-07-05')?.major && H('2027-12-24')?.name === 'Christmas (observed)' && H('2027-12-31')?.name === 'New Year’s Day (observed)')
ok('your calendar says what for first', reasonFor(day(24), { events: [{ title: 'Bonaire Trip', startDate: day(22), endDate: day(28) }] }) === 'Bonaire Trip')
ok('a birthday on the calendar is not a reason', reasonFor(day(23), { events: [{ title: 'Birthday', startDate: day(23), endDate: day(23) }] }) === '')
ok('answers become stretches', JSON.stringify(daysToSpans([day(17), day(18), day(21), day(23)], 'Vacation').map(v => [v.startDate, v.endDate])) === JSON.stringify([[day(17), day(21)], [day(23), day(23)]]))
ok('nothing to hide leaves the saved skips as they are', (() => { const e = {}; return withWorkOff(e, {}) === e })())
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
