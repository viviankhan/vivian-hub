// The scientist: finds a real pattern, ignores noise, tests on new days only, and reads what you wrote.
import * as S from '../src/lib/scientist.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const TODAY = '2026-12-20'
const key = (back) => { const d = new Date(TODAY + 'T12:00:00'); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const at = (k, h, m = 0) => new Date(`${k}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
let seed = 11
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

// A table with one thing planted: a late phone lowers the next day's mood.
const table = (n, effect, flipAfter = null) => {
  const rows = []
  for (let i = n; i >= 0; i--) {
    const date = key(i), late = rand() < 0.5, prev = rows[rows.length - 1]
    const dir = flipAfter && date > flipAfter ? -1 : 1
    rows.push({ date, weekend: [0, 6].includes(new Date(date + 'T12:00:00').getDay()), bed: late ? 1540 + rand() * 40 : 1380 + rand() * 40, phone: 200 + rand() * 60, video: 30 + rand() * 30, wake: 480 + rand() * 60,
      mood: 3.4 - dir * (prev && prev.bed > 1500 ? effect : 0) + (rand() - 0.5) * 0.6, energy: null, moved: rand() < 0.4 ? 1 : 0, people: rand() < 0.5 ? 1 : 0 })
  }
  return Object.assign(rows, { names: {} })
}

{
  const t = table(50, 1), found = S.findTheories(t, { today: TODAY })
  const hit = found.find(x => x.id === 't:bed>mood:1')
  ok('a real pattern is found', hit && hit.gap < -0.6, JSON.stringify(found.map(x => x.id)))
  ok('and is the stronger kind', hit?.strength === 'early pattern', hit?.p)
  ok('in plain words, with both sides', /^The day after your phone was in use past .+, you rated your mood (between low and okay|low) on average, compared with (between okay and good|okay|good) after nights it stopped earlier\.$/.test(S.theoryText(hit)), S.theoryText(hit))
  ok('the same days give the same answer', JSON.stringify(S.findTheories(t, { today: TODAY })) === JSON.stringify(found))
}
{
  let strong = 0, runs = 30
  for (let i = 0; i < runs; i++) strong += S.findTheories(table(50, 0), { today: TODAY }).some(x => x.strength === 'early pattern') ? 1 : 0
  ok('noise rarely passes the higher bar', strong <= 6, `${strong} of ${runs}`)
}
ok('too few days say nothing', S.findTheories(table(8, 1), { today: TODAY }).length === 0)
{
  // Missing records stay unknown.
  const t = table(50, 1).map(r => ({ ...r, mood: null }))
  ok('no moods, no theory about mood', !S.findTheories(Object.assign(t, { names: {} }), { today: TODAY }).some(x => x.outcome === 'mood'))
}
{
  // A weekend effect is not mistaken for the thing that happens on weekends.
  const ps = []
  for (let i = 60; i > 0; i--) { const date = key(i), weekend = [0, 6].includes(new Date(date + 'T12:00:00').getDay()); ps.push({ date, weekend, x: weekend ? 1 : 0, y: (weekend ? 4 : 3) + (rand() - 0.5) * 0.2 }) }
  ok('something that only happens on weekends can’t claim the weekend’s mood', S.shuffleP(ps) > 0.5, S.shuffleP(ps))
}
{
  const foundOn = key(30)
  const early = (t) => Object.assign(t.filter(r => r.date <= foundOn), { names: {} })
  const run = (t) => { const first = S.reviewTheories({}, early(t), { today: key(29) }).ledger; return [first, S.reviewTheories(first, t, { today: TODAY }).ledger] }
  const [a, b] = run(table(80, 1))
  ok('a new theory has no verdict', a['t:bed>mood:1'] && !a['t:bed>mood:1'].verdict)
  ok('new days that agree: it held up', b['t:bed>mood:1'].verdict === 'held', JSON.stringify(b['t:bed>mood:1']))
  ok('the cut-off is not moved for the test', a['t:bed>mood:1'].cut === b['t:bed>mood:1'].cut)
  const [, d] = run(table(80, 1, foundOn))
  ok('new days that disagree: it is dropped', d['t:bed>mood:1'].verdict === 'dropped')
  ok('a verdict is not given twice', S.reviewTheories(d, table(80, 1), { today: TODAY }).ledger['t:bed>mood:1'].checkedOn === d['t:bed>mood:1'].checkedOn && S.reviewTheories(d, table(80, 1), { today: TODAY }).ledger['t:bed>mood:1'].verdict === 'dropped')
  const ps = S.pairsFor(table(80, 1), { driver: 'bed', outcome: 'mood', lag: 1, cut: 1450 }, { after: foundOn, before: TODAY })
  ok('the test only uses days after it was written', ps.every(p => p.date > key(29)), ps[0]?.date)
}
{
  const t = Object.assign(table(50, 0).map(r => ({ ...r, bed: r.date >= key(7) ? 1590 : 1400 + rand() * 60 })), { names: {} })
  const c = S.changes(t, { today: TODAY })
  // Weeks with nothing going on: six things are watched, and seldom does one seem to change.
  let seemed = 0; for (let n = 0; n < 60; n++) seemed += S.changes(Object.assign(Array.from({ length: 35 }, (_, i) => ({ date: key(35 - i), mood: 3 + (rand() - .5) * 2.4 })), { names: {} }), { today: TODAY }).length
  ok('an ordinary week isn’t called a change', seemed <= 6, seemed)
  const odd = Object.assign(table(50, 0).map(r => ({ ...r, wake: r.date === key(3) || r.date === key(5) ? 180 : 540 + rand() * 30 })), { names: {} })
  ok('two odd mornings don’t move the week', !S.changes(odd, { today: TODAY }).some(x => x.key === 'wake'))
  ok('a changed week is noticed', c.some(x => x.key === 'bed') && /last recorded phone use was around 2:30 AM/.test(c.find(x => x.key === 'bed').text), JSON.stringify(c))
  const theory = { id: 't:bed>mood:1', driver: 'bed', outcome: 'mood', lag: 1, cut: 1500, with: 2.4, without: 3.4, gap: -1, strength: 'early pattern', verdict: 'held' }
  const lead = S.leadOf({ changed: c, theories: [theory] })
  ok('and joined to the theory about it, once that has held up', lead.kind === 'joined' && lead.lines.length === 2)
  const early = { ...theory, verdict: null }
  ok('one still being checked never leads: the change is said alone', S.leadOf({ changed: c, theories: [early] }).kind === 'change' && !S.leadOf({ changed: c, theories: [early] }).theory && S.leadOf({ theories: [early] }) === null)
  ok('unless you said it isn’t you', S.leadOf({ changed: c, theories: [theory], feedback: { [theory.id]: 'no' } }).kind === 'change')
}
{
  const texts = S.writings({ journal: [3, 5, 8].map(i => ({ at: new Date(at(key(i), 20)).toISOString(), text: 'I want more freedom. I’m a bit tired.' })), thoughts: [{ createdAt: new Date(at(key(2), 9)).toISOString(), text: 'I’m a scientist. I need to buy milk. I love climbing with my friends' }] })
  const v = S.valuesPortrait(texts, [{ date: key(2), title: 'Read paper', mins: 60 }], { from: key(59), to: TODAY })
  ok('writing with nothing logged to match is said as a gap, not a failure', /wrote about this on 3 days\. Nothing you logged.*may have happened/.test(v.rows.find(r => r.id === 'freedom')?.gap || ''), JSON.stringify(v.rows))
  const said = S.selfStatements(texts), lines = said.flatMap(g => g.lines.map(l => l.text))
  ok('things you said about yourself, word for word', lines.includes("I'm a scientist.") && lines.includes('I love climbing with my friends'), JSON.stringify(lines))
  ok('a passing state or a chore is not who you are', !lines.some(l => /bit tired|milk/.test(l)))
  ok('said three times, listed once', lines.filter(l => /freedom/.test(l)).length === 1)
  const id = said.find(g => g.id === 'am').lines[0].id
  ok('one you took off stays off', !S.selfStatements(texts, { hidden: { [id]: 'no' } }).some(g => g.id === 'am'))
}
{
  const checkins = [], plays = [{ at: at(key(40), 1) }]
  for (let i = 1; i <= 12; i++) { const k = key(i); checkins.push({ ts: new Date(at(k, 10)).toISOString(), mood: 2 }, { ts: new Date(at(k, 14)).toISOString(), mood: i % 2 ? 4 : 2 }); if (i % 2) plays.push({ at: at(k, 12) }) }
  const h = S.whatHelped({ checkins, plays })
  ok('plays during low spells are counted, never compared', h.rows.length === 1 && h.rows[0].observed.length === 6 && !h.rows[0].with && /doesn’t compare/.test(h.rows[0].text), JSON.stringify(h))
}
{
  const r = S.study({ today: TODAY, now: at(TODAY, 12), data: {} }, {})
  const hunch = { id: 't:moved>mood:0', driver: 'moved', outcome: 'mood', lag: 0, cut: null, with: 4, without: 3, gap: 1, nWith: 6, nWithout: 20, p: .02, strength: 'first guess', foundOn: key(5) }
  const h = S.study({ today: TODAY, now: at(TODAY, 12), data: {} }, { ledger: { [hunch.id]: hunch, 't:said:time>mood:0': { ...hunch, id: 't:said:time>mood:0', driver: 'said:time', strength: 'early pattern' } } })
  ok('a first guess is tested but not said, and waits with the weaker ones', !h.theories.length && h.others.some(t => t.id === hunch.id) && !!h.ledger[hunch.id])
  ok('a filler word like “time” is never a subject', !h.others.some(t => t.driver === 'said:time'))
  ok('an empty account reads without an error', r.lead === null && r.theories.length === 0)
  const checkins = [], entries = []
  for (let i = 1; i < 40; i++) { const gym = i % 3 === 0; checkins.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: gym ? 5 : 3, energy: 3, emotions: gym ? [] : ['anxiety'] }); entries.push({ date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, people: [] }) }
  const s = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }, {})
  const again = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }, { ledger: s.ledger })
  ok('reading the same days again writes nothing new', !again.ledgerChanged && again.theories.length === s.theories.length, JSON.stringify(again.theories.map(t => t.id)))
  ok('from raw entries to a theory', s.theories.some(t => t.driver === 'task:Climbing' && t.outcome === 'mood') && s.ledgerChanged, JSON.stringify(s.theories.map(t => t.id)))
  ok('feelings are connected too', s.theories.some(t => t.outcome === 'feel:anxiety' && /you tagged anxiety on 0% of days with a check-in/.test(t.text)), JSON.stringify(s.theories.map(t => t.text)))
}
// ── Coverage: a missing record is unknown ─────────────────────
{
  const base = { today: TODAY, now: at(TODAY, 12), workName: 'Office' }
  const stop = (name, k, a, b) => ({ name, start: at(k, a), end: b == null ? null : at(k, b) })
  const day = (extra, k) => S.dayTable({ ...base, ...extra }).find(r => r.date === k)
  const office = { placeStops: [stop('Office, 1 Main St', '2026-12-17', 9, 17)] }
  ok('time at work stands by itself, with no mood or task that day', day(office, '2026-12-17').work === 480, day(office, '2026-12-17').work)
  const mood = { ...office, checkins: [{ ts: new Date(at('2026-12-19', 12)).toISOString(), mood: 3 }] }
  ok('a mood and no location record: work is unknown, not 0', day(mood, '2026-12-19').work === null, day(mood, '2026-12-19').work)
  ok('an hour somewhere else is not proof either', day({ placeStops: [...office.placeStops, stop('Home', '2026-12-18', 9, 10)] }, '2026-12-18').work === null)
  ok('a working day covered elsewhere is 0', day({ placeStops: [...office.placeStops, stop('Home', '2026-12-18', 7, 12), stop('', '2026-12-18', 12, 18)] }, '2026-12-18').work === 0)
  ok('overlapping stops are counted once', day({ placeStops: [stop('Office', '2026-12-17', 9, 17), stop('Office', '2026-12-17', 10, 12)] }, '2026-12-17').work === 480)
  ok('a stop at work that never ended is unknown', day({ placeStops: [stop('Office', '2026-12-17', 9, null)] }, '2026-12-17').work === null)
  ok('a phone quiet for days is not proof of being elsewhere', day({ placeStops: [{ name: 'Home', start: at('2026-12-15', 8), end: at('2026-12-18', 20) }] }, '2026-12-17').work === null)
  const over = S.dayTable({ ...base, placeStops: [{ name: 'Office', start: at('2026-12-16', 22), end: at('2026-12-17', 2) }] })
  ok('a night at work is split at midnight', over.find(r => r.date === '2026-12-16').work === 120 && over.find(r => r.date === '2026-12-17').work === 120)

  const effects = [{ id: 'head', name: 'Headache', kind: 'physical' }], episodes = [6, 7, 8, 9, 10].map(i => ({ effectId: 'head', start: new Date(at(key(i), 10)).toISOString(), end: new Date(at(key(i), 12)).toISOString() }))
  const t = S.dayTable({ ...base, effects, episodes, checkins: [{ ts: new Date(at(key(2), 12)).toISOString(), mood: 3 }] })
  ok('no symptom logged is never read as no symptom', !t.some(r => Object.entries(r).some(([k, v]) => k.startsWith('state:') && v === 0)) && !Object.keys(t.names).some(k => k.startsWith('state:')))
  const st = S.strata(episodes, effects, { today: TODAY, now: base.now })
  ok('symptom days are only the logged ones', st.rows[0].dates.length === 5 && !st.rows[0].dates.includes(key(2)), JSON.stringify(st.rows))
  const wx = S.dayTable({ ...base, weather: { [key(2)]: { sun: 90, hi: 4, wet: 0, snow: 2 } } })
  ok('the weather is on the day it was, and unknown on the rest', (r => r.sun === 90 && r.warm === 4 && r.wet === 1)(wx.find(r => r.date === key(2))) && wx.find(r => r.date === key(3)).wet === null)
  ok('a body rating is an observation', S.dayTable({ ...base, checkins: [{ ts: new Date(at(key(2), 12)).toISOString(), mood: 3, health: 2 }] }).find(r => r.date === key(2)).body === 2)
  const row = day({ entries: [{ date: '2026-12-18', title: 'Laundry', people: [] }] }, '2026-12-18')
  ok('a day with other things logged isn’t called a day without exercise', row.moved === 0 && /on other days you logged something\./.test(S.theoryText({ driver: 'moved', outcome: 'mood', lag: 0, with: 4, without: 3 })))
  ok('a day with nothing logged is unknown', day({}, '2026-12-18').moved === null)
}
// ── Low spells: nothing counted twice ─────────────────────────
{
  const c = (k, h, m, mood) => ({ ts: new Date(at(k, h, m)).toISOString(), mood })
  const checkins = [c('2026-12-10', 10, 0, 2), c('2026-12-10', 10, 10, 2), c('2026-12-10', 10, 20, 2), c('2026-12-10', 11, 0, 4),
    c('2026-12-12', 10, 0, 2), c('2026-12-12', 10, 10, 2), c('2026-12-12', 10, 20, 2), c('2026-12-12', 11, 0, 2)]
  const sp = S.lowSpells({ checkins })
  ok('three lows and one better mood are one spell; three lows and no change are one more', sp.length === 2 && sp[0].rose && !sp[1].rose, JSON.stringify(sp))
  ok('two spells are too few to say anything', S.whatHelped({ checkins, plays: [{ at: at('2026-12-10', 10, 25) }] }).rows.length === 0)
  // Six spells: three with a play in the middle and none nearby, three with plays only around them.
  const six = [], plays = []
  for (const d of ['01', '05', '09']) { const k = '2026-12-' + d; six.push(c(k, 10, 0, 2), c(k, 11, 0, 4)); plays.push({ at: at(k, 10, 30) }) }
  for (const d of ['13', '17', '21']) { const k = '2026-12-' + d; six.push(c(k, 10, 0, 2), c(k, 11, 0, 2)); plays.push({ at: at(k, 9) }, { at: at(k, 11, 30) }) }
  const m = S.whatHelped({ checkins: six, plays })
  ok('six spells with uneven music records make no comparison', m.spells === 6 && m.rows.length === 1 && !m.rows[0].with && !/followed|higher/.test(m.rows[0].text) && m.rows[0].observed.length === 3, JSON.stringify(m))
  ok('and nothing claims the feed was working', !/feed/.test(JSON.stringify(m)))
  // Both sides of a comparison need the same proof. Exercise: something logged that day.
  const many = [], timeLogs = []
  const log = (k, h, title) => timeLogs.push({ title, mins: 0, createdAt: new Date(at(k, h)).toISOString() })
  for (let i = 1; i <= 8; i++) { const k = key(i); many.push(c(k, 10, 0, 2), c(k, 10, 10, 2), c(k, 14, 0, i % 2 ? 4 : 2)); log(k, 12, i % 2 ? 'Gym' : 'Laundry') }
  const e = S.whatHelped({ checkins: many, timeLogs }).rows.find(r => r.name === 'Exercise')
  ok('each spell counts once, with its dates', e.with.of === 4 && e.without.of === 4 && e.with.dates.length === 4 && e.unknown === 0, JSON.stringify(e))
  // Places: an arrival inside a spell the location records don't otherwise cover.
  const stops = [], lows = []
  for (let i = 1; i <= 12; i++) { const k = key(i), up = i > 6; lows.push(c(k, 10, 0, 2), c(k, 14, 0, up ? 4 : 2))
    if (i <= 6) stops.push({ name: 'Home', start: at(k, 9), end: at(k, 15) })
    else if (i <= 9) stops.push({ name: 'Park', start: at(k, 13, 30), end: at(k, 15) })                                             // seen, but most of the spell is a blank
    else stops.push({ name: 'Home', start: at(k, 9), end: at(k, 12) }, { name: 'Park', start: at(k, 12), end: at(k, 15) }) }
  const pk = S.whatHelped({ checkins: lows, placeStops: stops }).rows.find(r => r.name === 'Park')
  ok('a spell with it recorded but no coverage is left out, not counted for it', pk.with.of === 3 && pk.without.of === 6 && pk.unknown === 3 && pk.unknownSeen === 3, JSON.stringify(pk))
}
// ── Your marks change what is shown, never what was counted ───
{
  const values = { rows: [{ id: 'body', name: 'Your body and health', gap: 'gap A' }, { id: 'fun', name: 'Play and rest', gap: 'gap B' }] }
  ok('a theme you marked “Not me” is not the lead', S.leadOf({ values, feedback: { 'value:body': 'no' } }).value === 'fun')
  ok('and with none left there is no lead', S.leadOf({ values, feedback: { 'value:body': 'no', 'value:fun': 'hide' } }) === null)
  const checkins = [], entries = []
  for (let i = 1; i < 40; i++) { const gym = i % 3 === 0; checkins.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: gym ? 5 : 3 }); entries.push({ date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, people: [] }) }
  const input = { today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }
  const a = S.study(input, {}), id = a.theories[0].id
  const marked = (v) => S.study(input, { ledger: a.ledger, feedback: { [id]: v } })
  ok('a mark doesn’t change a pattern or its check', JSON.stringify(marked('yes').ledger) === JSON.stringify(a.ledger) && JSON.stringify(marked('no').ledger) === JSON.stringify(a.ledger) && !marked('no').ledgerChanged)
  const e = a.theories[0].evidence
  ok('its evidence has dates, a count out of all days, and sources', e.withDates.length + e.withoutDates.length === e.eligible && e.total >= e.eligible && e.sources.length === 2, JSON.stringify(e).slice(0, 300))
  const old = { 't:work>mood:0': { id: 't:work>mood:0', driver: 'work', outcome: 'mood', lag: 0, cut: 200, gap: 1, foundOn: key(20) }, 't:bed>state:x:1': { id: 't:bed>state:x:1', driver: 'bed', outcome: 'state:x', lag: 1, cut: 200, gap: 1, foundOn: key(20) } }
  const o = S.study(input, { ledger: old })
  ok('patterns from before the fix are kept in the account, not shown or checked', Object.keys(old).every(k => JSON.stringify(o.ledger[k]) === JSON.stringify(old[k])) && !o.theories.some(t => t.id in old))
}
// ── The days used are kept, not worked out again ─────────────
{
  const mk = (n, { swap = false, bad = [] } = {}) => { const checkins = [], entries = []
    for (let i = n; i >= 1; i--) { const gym = i % 3 === 0; checkins.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: bad.includes(i) ? 1 : (swap ? !gym : gym) ? 5 : 3 }); entries.push({ date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, people: [] }) }
    return { today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] } }
  const id = 't:moved>mood:0', old = { id, driver: 'moved', outcome: 'mood', lag: 0, cut: null, with: 4.9, without: 3.1, nWith: 7, nWithout: 13, gap: 1.8, p: 0.001, strength: 'early pattern', foundOn: key(21) }
  const a = S.study(mk(40, { bad: [6] }), { ledger: { [id]: old } }), t = a.theories.find(x => x.id === id), d = t.check.days
  ok('a check keeps its own exact days, all after the pattern was written', t.verdict === 'held' && a.ledger[id].check.days === d && d.withDates.length === t.check.nWith && d.withoutDates.length === t.check.nWithout && [...d.withDates, ...d.withoutDates].every(k => k > key(21) && k < TODAY), JSON.stringify(t.check))
  ok('with its exceptions and how many days there were', d.against.join() === key(6) && d.eligible === 20 && d.total === 20 && d.from === key(20) && d.to === key(1), JSON.stringify(d))
  ok('the days it was written from are separate', t.evidence.withDates.every(k => k <= key(21)) && t.evidence.recomputed === true)
  const b = S.study(mk(40, { swap: true }), { ledger: a.ledger }).theories.find(x => x.id === id)
  ok('changing the records later doesn’t change a saved check', JSON.stringify(b.check) === JSON.stringify(t.check))
  const n = S.study(mk(40), {}), nid = n.theories[0].id, later = S.study(mk(40, { bad: [6, 9] }), { ledger: n.ledger }).theories.find(x => x.id === nid)
  ok('a new pattern keeps the days it was written from', n.ledger[nid].days.withDates.length === n.ledger[nid].nWith && JSON.stringify(later.evidence) === JSON.stringify(n.ledger[nid].days) && !later.evidence.recomputed)
  const legacy = { ...old, verdict: 'held', checkedOn: key(3), check: { with: 5, without: 3, nWith: 6, nWithout: 11, gap: 2 } }
  const g = S.study(mk(40), { ledger: { [id]: legacy } })
  ok('a check saved without its days stays that way', JSON.stringify(g.ledger[id]) === JSON.stringify(legacy) && !g.theories.find(x => x.id === id).check.days)
}
// ── A pattern that held up, read against the days on the map ──
// Checked 49 days ago. What it was found on and how its check came out never
// change; whether it is still said as true depends on the last 28 days.
{
  const { organism } = await import('../src/lib/organism.js')
  const id = 't:moved>mood:0', gym = (i) => i % 3 === 0
  const run = (moodOn, { feedback = {}, skip = () => false, ledger = null } = {}) => { const checkins = [], entries = []
    for (let i = 100; i >= 1; i--) { if (skip(i)) continue; checkins.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: moodOn(i) }); entries.push({ date: key(i), title: gym(i) ? 'Climbing' : 'Laundry', mins: 60, people: [] }) }
    const s = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }, { ledger: ledger || kept, feedback })
    const org = organism({ table: s.table, theories: s.theories, hidden: (x) => S.putAway(feedback, x) })
    return { s, t: { lately: {}, ...s.theories.find(x => x.id === id) }, link: org.links.find(l => l.id === id), lead: s.lead } }
  const span = (a, b, test) => { const l = []; for (let i = a; i >= b; i--) if (test(i)) l.push(key(i)); return l }
  const days = (a, b) => ({ from: key(a), to: key(b), eligible: a - b + 1, total: a - b + 1, withDates: span(a, b, gym), withoutDates: span(a, b, i => !gym(i)), against: [], againstWithout: [] })
  const kept = { [id]: { id, driver: 'moved', outcome: 'mood', lag: 0, cut: null, with: 5, without: 3, nWith: 10, nWithout: 20, gap: 2, p: 0.001, strength: 'early pattern', outcomeName: null, foundOn: key(71), days: { ...days(100, 71), also: [], sources: ['a', 'b'] },
    verdict: 'held', checkedOn: key(49), check: { with: 5, without: 3, nWith: 7, nWithout: 14, gap: 2, days: days(70, 50) } } }
  const same = (r) => JSON.stringify(r.s.ledger[id]) === JSON.stringify(kept[id])
  const was = (i) => (gym(i) ? 5 : 3), flip = (i) => (i > 35 ? was(i) : gym(i) ? 1 : 5)

  const old = run(was)
  ok('checked long ago and still so: it leads, with a solid line', old.link?.held && old.lead.theory === id && old.lead.label === 'This keeps showing up' && old.t.lately.state === 'holds', JSON.stringify([old.link, old.lead, old.t.lately]))

  const rev = run(flip), n = rev.t.lately
  ok('reversed for 35 days: no line on the map', !rev.link, JSON.stringify(rev.link))
  ok('and nothing says it keeps showing up or is so now', !/keeps showing up|tends to be better/.test(JSON.stringify([rev.lead, rev.t.head, rev.t.line])), JSON.stringify(rev.lead))
  ok('it says that hasn’t been true lately', rev.lead?.theory === id && rev.lead.title === 'Your mood tended to be better on days you logged exercise.' && rev.lead.turn === 'That hasn’t been true lately.', JSON.stringify(rev.lead))
  ok('the newer days have their own dates and counts', n?.state === 'reversed' && n.days.from === key(27) && n.days.to === key(1) && n.nWith === 9 && n.nWithout === 18 && n.with === 1 && n.without === 5 && n.text === 'On days you logged exercise, you rated your mood rough on 9 days, compared with great on 18 other comparable days.', JSON.stringify(n))
  ok('and the earlier check keeps its own', rev.t.check.nWith === 7 && rev.t.check.nWithout === 14 && rev.t.span?.from === key(70) && rev.t.span.to === key(50))
  ok('what was found, and its check, are kept as they were, and nothing new is written', same(rev) && same(old))
  ok('looking again changes nothing', JSON.stringify(run(flip, { ledger: rev.s.ledger }).s.ledger) === JSON.stringify(rev.s.ledger) && !run(flip, { ledger: rev.s.ledger }).s.ledgerChanged)

  const thin = run(was, { skip: (i) => i < 28 && ![3, 6, 9, 10, 11, 13, 14, 16].includes(i) })
  ok('three days on one side lately are too few: no line, not the lead, no claim', !thin.link && thin.lead?.theory !== id && thin.t.lately.state === 'thin' && thin.t.lately.nWith === 3 && /tended to be better/.test(thin.t.head) && same(thin), JSON.stringify([thin.t.lately, thin.lead]))
  const none = run(was, { skip: (i) => i < 28 })
  ok('nothing recorded lately: the same', !none.link && none.lead?.theory !== id && none.t.lately.state === 'thin' && none.t.lately.nWith === 0 && same(none), JSON.stringify(none.t.lately))
  ok('a few odd days don’t turn it round', (() => { const r = run(i => ([3, 6].includes(i) ? 1 : was(i))); return r.link?.held && r.t.lately.state === 'holds' })())
  const faint = run(i => (i > 35 ? was(i) : gym(i) ? 3.5 : 3))
  ok('the same way but under half the difference isn’t called reversed', !faint.link && faint.t.lately.state === 'weaker' && faint.lead?.turn === 'It’s been less clear lately.', JSON.stringify([faint.t.lately, faint.lead]))
  const back = run(i => (i > 60 || i < 25 ? was(i) : gym(i) ? 1 : 5))
  ok('one that comes back is said as true again', back.link?.held && back.lead.label === 'This keeps showing up', JSON.stringify(back.t.lately))
  for (const v of ['no', 'hide']) { const r = run(flip, { feedback: { [id]: v } }); ok(`put away (“${v}”): still away, whatever the newer days say`, !r.link && r.lead?.theory !== id && same(r), JSON.stringify(r.lead)) }
  const gone = { [id]: { ...kept[id], verdict: 'dropped' } }, g = run(was, { ledger: gone })
  ok('one that didn’t hold up isn’t opened again', g.t.verdict === 'dropped' && !g.link && g.lead?.theory !== id && JSON.stringify(g.s.ledger[id]) === JSON.stringify(gone[id]))
  // A feeling that is rare now would lose its column, and with it any newer days.
  const f = 'feel:joy', ft = { ...kept[id], id: 't:moved>feel:joy:0', outcome: f, outcomeName: 'Joy', with: .9, without: .1, gap: .8, check: { with: .9, without: .1, nWith: 7, nWithout: 14, gap: .8 } }
  const cs = [], es = []; for (let i = 1; i < 100; i++) { cs.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: 3, emotions: ['a', 'b', 'c', 'd', ...(i > 90 && gym(i) ? ['joy'] : [])] }); es.push({ date: key(i), title: gym(i) ? 'Climbing' : 'Laundry', people: [] }) }
  const fs = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins: cs }, checkins: cs, entries: es, effects: [] }, { ledger: { [ft.id]: ft } }).theories.find(x => x.id === ft.id) || {}
  ok('its feeling is still counted when it’s rare now', fs.lately?.nWith === 9 && fs.lately.state !== 'holds', JSON.stringify(fs.lately))
}
// ── The drawing only has what was logged ──────────────────────
{
  const c = (i, h, extra) => ({ ts: new Date(at(key(i), h)).toISOString(), mood: 3, ...extra })
  const w = S.waves([c(9, 10), c(8, 10, { energy: 4 }), c(8, 20), c(5, 10), c(60, 10)], { today: TODAY })
  ok('a missing day breaks the line', w.mood.parts.length === 2 && w.mood.parts[0].length === 3, JSON.stringify(w.mood.parts))
  ok('energy that wasn’t logged has no point', w.energy.points.length === 1 && w.mood.days === 3)
}
{ // One stretch of days: a lower mood while waiting on a score.
  const day = (i) => { const d = new Date(2026, 9, 1 + i, 12); return d.toLocaleDateString('en-CA') }, wait = (i) => i >= 40 && i < 50
  const mk = (low) => ({ today: day(76), now: new Date(2026, 9, 77, 12).getTime(), entries: [], data: { dayNotes: { a: { title: 'Exam', date: day(40), score: '82', foundOut: day(50) } } }, checkins: Array.from({ length: 76 }, (_, i) => ({ ts: new Date(2026, 9, 1 + i, 20).toISOString(), mood: low(i) ? 2 : 3 + (i * 7 % 3 ? 1 : 0), energy: 3 })) })
  const p = S.study(mk(wait), {}), t = p.theories.find(x => x.driver === 'wait:Exam' && x.outcome === 'mood')
  ok('the wait to hear is looked at, and said as what happened', t && t.head === 'Your mood was lower while you waited to hear about Exam.' && /one stretch of days/.test(t.text), p.theories.map(x => [x.id, x.head]))
  const q = S.study(mk(i => Math.floor(i / 10) % 2 === 0), {}); ok('not when other stretches were as low', !q.theories.some(x => x.driver === 'wait:Exam'), q.theories.map(x => x.id)) }
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
