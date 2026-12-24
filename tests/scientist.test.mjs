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
  ok('in plain words, with both sides', /^On the day after your phone was last used after .+, your logged mood averaged 2\.\d of 5\. When it was last used earlier, 3\.\d of 5\.$/.test(S.theoryText(hit)), S.theoryText(hit))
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
  const foundOn = key(20)
  const early = (t) => Object.assign(t.filter(r => r.date <= foundOn), { names: {} })
  const run = (t) => { const first = S.reviewTheories({}, early(t), { today: key(19) }).ledger; return [first, S.reviewTheories(first, t, { today: TODAY }).ledger] }
  const [a, b] = run(table(80, 1))
  ok('a new theory has no verdict', a['t:bed>mood:1'] && !a['t:bed>mood:1'].verdict)
  ok('new days that agree: it held up', b['t:bed>mood:1'].verdict === 'held', JSON.stringify(b['t:bed>mood:1']))
  ok('the cut-off is not moved for the test', a['t:bed>mood:1'].cut === b['t:bed>mood:1'].cut)
  const [, d] = run(table(80, 1, foundOn))
  ok('new days that disagree: it is dropped', d['t:bed>mood:1'].verdict === 'dropped')
  ok('a verdict is not given twice', S.reviewTheories(d, table(80, 1), { today: TODAY }).ledger['t:bed>mood:1'].checkedOn === d['t:bed>mood:1'].checkedOn && S.reviewTheories(d, table(80, 1), { today: TODAY }).ledger['t:bed>mood:1'].verdict === 'dropped')
  const ps = S.pairsFor(table(80, 1), { driver: 'bed', outcome: 'mood', lag: 1, cut: 1450 }, { after: foundOn, before: TODAY })
  ok('the test only uses days after it was written', ps.every(p => p.date > key(19)), ps[0]?.date)
}
{
  const t = Object.assign(table(50, 0).map(r => ({ ...r, bed: r.date >= key(7) ? 1590 : 1400 + rand() * 60 })), { names: {} })
  const c = S.changes(t, { today: TODAY })
  ok('a changed week is noticed', c.some(x => x.key === 'bed') && /last used around 2:30 AM/.test(c.find(x => x.key === 'bed').text), JSON.stringify(c))
  const theory = { id: 't:bed>mood:1', driver: 'bed', outcome: 'mood', lag: 1, cut: 1500, with: 2.4, without: 3.4, gap: -1, strength: 'early pattern' }
  const lead = S.leadOf({ changed: c, theories: [theory] })
  ok('and joined to the theory about it', lead.kind === 'joined' && lead.lines.length === 2)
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
  ok('what came before a better mood, against the lows without it', h.rows[0]?.name === 'Music' && h.rows[0].rose === 6 && h.rows[0].of === 6, JSON.stringify(h))
}
{
  const r = S.study({ today: TODAY, now: at(TODAY, 12), data: {} }, {})
  ok('an empty account reads without an error', r.lead === null && r.theories.length === 0)
  const checkins = [], entries = []
  for (let i = 1; i < 40; i++) { const gym = i % 3 === 0; checkins.push({ ts: new Date(at(key(i), 20)).toISOString(), mood: gym ? 5 : 3, energy: 3, emotions: gym ? [] : ['anxiety'] }); entries.push({ date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, people: [] }) }
  const s = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }, {})
  const again = S.study({ today: TODAY, now: at(TODAY, 12), data: { checkins }, checkins, entries, effects: [] }, { ledger: s.ledger })
  ok('reading the same days again writes nothing new', !again.ledgerChanged && again.theories.length === s.theories.length, JSON.stringify(again.theories.map(t => t.id)))
  ok('from raw entries to a theory', s.theories.some(t => t.driver === 'moved' && t.outcome === 'mood') && s.ledgerChanged, JSON.stringify(s.theories.map(t => t.id)))
  ok('feelings are connected too', s.theories.some(t => t.outcome === 'feel:anxiety' && /Anxiety was logged on 0% of days/.test(t.text)), JSON.stringify(s.theories.map(t => t.text)))
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
