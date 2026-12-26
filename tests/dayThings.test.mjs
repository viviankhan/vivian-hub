// Your own tasks, what you write about and your medicines as things Insights
// can compare (src/lib/dayThings.js), and what may be behind a link (src/lib/why.js).
import { dayThings, notesFrom, THINGS, wroteOn } from '../src/lib/dayThings.js'
import { dayTable, driversOf, driverOf, driverName, outdated, study } from '../src/lib/scientist.js'
import { lastProgress } from '../src/lib/goalProgress.js'
import { whyOf } from '../src/lib/why.js'
import { cellPath, hugPath } from '../src/lib/blob.js'
import { inRows } from '../src/lib/scene.js'
let bad = 0, n = 0; const ok = (name, c, got) => { n++; if (!c) { bad++; console.log('  FAIL', name, got ?? '') } }
const T = '2026-12-26', key = (i) => { const d = new Date(T + 'T12:00:00'); d.setDate(d.getDate() - i); return d.toLocaleDateString('en-CA') }, at = (i) => Date.parse(key(i) + 'T20:00:00')
let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
const D = Array.from({ length: 80 }, (_, i) => ({ i: i + 1, lunch: r() < .5, wrote: r() < .6, exam: r() < .5, tea: r() < .5, u: r(), up: r() }))
const entries = D.flatMap(d => [{ date: key(d.i), title: 'Laundry' }, ...(d.lunch ? [{ date: key(d.i), title: 'Team lunch' }] : []), ...((d.lunch ? d.u < .75 : d.u < .25) ? [{ date: key(d.i), title: 'Dishes' }] : []), ...(d.i === 3 ? [{ date: key(3), title: 'Once only' }] : [])])
const texts = D.filter(d => d.wrote).map(d => ({ at: at(d.i), text: d.exam ? 'Worried about the qualifying exam again.' : d.tea ? 'Quiet kitchen today.' : 'Long bus ride home.', from: 'your journal' }))
const meds = [{ title: 'Vitamin D', takenDates: D.filter(d => d.i % 3).map(d => key(d.i)), skipped: D.filter(d => !(d.i % 3)).map(d => ({ date: key(d.i) })) }]
{ const x = dayThings({ entries, texts, meds })
  ok('a task done often is one', x.keys.includes('task:Team lunch'), x.keys)
  ok('one done every day has nothing to be compared with', !x.keys.includes('task:Laundry'))
  ok('one done once is left out', !x.keys.includes('task:Once only'))
  ok('what you write about is one', x.keys.some(k => /^said:.*exam/.test(k)), x.keys)
  const said = x.keys.find(k => /exam/.test(k)), off = D.find(d => !d.wrote), other = D.find(d => d.wrote && !d.exam)
  ok('a day with nothing written is unknown', x.on[said][key(off.i)] === undefined); ok('a day about something else is a no', x.on[said][key(other.i)] === 0)
  ok('a medicine: taken is yes, skipped is no', x.on['med:Vitamin D'][key(1)] === 1 && x.on['med:Vitamin D'][key(3)] === 0)
  ok('one never skipped has nothing to be compared with', !dayThings({ meds: [{ ...meds[0], skipped: [] }] }).keys.length)
  ok('one kept from before stays', dayThings({ entries: entries.slice(0, 4), keep: ['task:Team lunch'] }).keys.includes('task:Team lunch'))
  ok('few enough to keep the bar fair', x.keys.length <= THINGS.tasks + THINGS.said + THINGS.meds)
  ok('nothing recorded, nothing said', dayThings({}).keys.length === 0) }
{ const l = notesFrom({ entries: [{ once: true, date: key(1), title: 'Dentist', desc: 'jaw was sore' }, { repeats: true, date: key(1), title: 'Gym', desc: 'same every time' }], timeLogs: [{ date: key(1), title: 'Read', note: 'slow going' }], songFeels: [{ at: at(2), track: 'A song', note: 'made me cry' }], remembered: [{ date: key(2), note: 'hands ached' }], folders: [{ fields: [{ id: 'f', type: 'text' }, { id: 'g', type: 'moneyOut' }] }], records: [{ date: key(3), values: { f: 'car broke down', g: '40' } }] })
  ok('notes under tasks, on time, songs, days and records are all read', ['jaw was sore', 'slow going', 'made me cry', 'hands ached', 'car broke down'].every(t => l.some(x => x.text === t)), l)
  ok('a repeating task’s description isn’t read as a note about a day', !l.some(x => /same every/.test(x.text))) }
const checkins = D.map(d => { const y = D.find(x => x.i === d.i + 1), low = y?.wrote && y.exam; return { ts: new Date(at(d.i)).toISOString(), mood: low ? (d.up < .4 ? 1 : 2) : 4, energy: d.lunch ? 4 : 2, energyPicked: true } })
const table = dayTable({ today: T, now: at(0), entries, texts, medDays: meds, checkins, journal: texts.map(t => ({ at: t.at, text: t.text })) })
const said = table.things.find(k => /exam/.test(k))
{ ok('they are compared like anything else', ['task:Team lunch', said, 'med:Vitamin D'].every(k => driversOf(table).some(d => d.key === k)))
  ok('one written down stays readable', !!driverOf('task:Team lunch') && !outdated({ driver: 'task:Team lunch', outcome: 'energy', id: 'x' }) && /Team lunch/.test(driverName('task:Team lunch')))
  const full = { driver: 'task:Dishes', outcome: 'energy', lag: 0, cut: null }, w = whyOf(full, table)
  ok('one task that only goes along with another is traced to the other', w[0]?.kind === 'instead' && w[0].driver === 'task:Team lunch', w)
  ok('that you wrote, or did a lot, is never a cause by itself', !driversOf(table).some(d => ['wrote', 'done'].includes(d.key)) && outdated({ driver: 'wrote', outcome: 'mood', id: 'x' }))
  ok('no more than three, one of each', w.length <= 3 && new Set(w.map(x => x.kind)).size === w.length)
  ok('it never says one thing causes another', w.every(x => !/because|cause/i.test(x.text)))
  ok('no difference, no reason', whyOf({ driver: 'task:Team lunch', outcome: 'phone', lag: 0, cut: null }, table).length === 0)
  const none = study({ today: T, now: at(0) }, {}); ok('an empty account reads', none.theories.length === 0) }
{ const nums = (d) => d.match(/-?\d+\.\d/g).map(Number), at = { w: 200, h: 100 }, cells = [{ x: 40, y: 50, r: 20 }, { x: 160, y: 50, r: 20 }]
  for (const d of [cellPath(200, 100, 2), hugPath(cells, { ...at, pad: 8 })]) { const v = nums(d); ok('a shape is one closed line, inside its space', /^M.*Z$/.test(d) && v.every((x, i) => Number.isFinite(x) && x >= -3 && x <= (i % 2 ? at.h : at.w) + 3), [Math.min(...v), Math.max(...v)]) }
  const v = nums(hugPath(cells, { ...at, pad: 8 })), ys = v.filter((_, i) => i % 2 && Math.abs(v[i - 1] - 100) < 8), ends = v.filter((_, i) => i % 2 && Math.abs(v[i - 1] - 160) < 12)
  ok('it dips in where there is nothing', Math.max(...ys) < Math.max(...ends), [ys, ends]); ok('the same each time', cellPath(200, 100, 2) === cellPath(200, 100, 2)) }
{ const g = (k, n) => ({ items: Array.from({ length: n }, (_, i) => ({ id: k + i, label: 'Word ' + i, size: 1 + i, tall: 1 })) })
  const { placed, bands } = inRows([g('a', 3), g('b', 3)], 300, 260, {}), a = placed.filter(x => x.id[0] === 'a'), b = placed.filter(x => x.id[0] === 'b')
  ok('each group has its own space', a.length && b.length && Math.max(...a.map(x => x.y + x.h / 2)) <= Math.min(...b.map(x => x.y - x.h / 2)) + 1, bands); ok('and stays in the width', placed.every(x => x.x - x.w / 2 >= -1 && x.x + x.w / 2 <= 301)) }
// Who, where, and your goals.
{ const people = D.flatMap(d => [{ date: key(d.i), title: 'Laundry' }, ...(d.lunch ? [{ date: key(d.i), title: 'Tea', people: ['Mara'] }] : []), ...(d.i % 6 === 0 ? [{ date: key(d.i), title: 'Pottery glazing' }] : [])])
  const notes = [{ at: at(200), text: 'Old' }, { at: at(D.find(d => !d.lunch).i), text: 'Phoned Mara about the trip.' }], H = 3600000
  const places = D.map(d => ({ name: d.tea ? 'City Library, 5th St' : 'Home', start: at(d.i) - 8 * H, end: at(d.i) - 6 * H })), goals = [{ id: 'p', name: 'Pottery', words: 'pottery' }]
  const x = dayThings({ entries: people, texts: notes, places, goals, today: T }), quiet = D.filter(d => !d.lunch)
  ok('someone you name is one, in a task or in what you wrote', x.on['with:Mara'][key(D.find(d => d.lunch).i)] === 1 && x.on['with:Mara'][key(quiet[0].i)] === 1 && x.on['with:Mara'][key(quiet[1].i)] === 0, x.keys)
  ok('whether anyone came up is known for each day', x.social[key(quiet[1].i)] === 0 && x.social[key(quiet[0].i)] === 1)
  ok('two places that take turns are said once', x.keys.filter(k => k.startsWith('at:')).length === 1, x.keys)
  ok('a day toward a goal, and the days it had been too long', x.on['goal:Pottery'][key(6)] === 1 && x.on['since:Pottery'][key(3)] === 1 && x.on['since:Pottery'][key(5)] === 0, x.keys)
  const q = wroteOn({ driver: 'said:qualifying exam', lag: 1, evidence: { withDates: [key(2), key(5)] } }, [{ at: at(3), text: 'Slept in. Worried about the qualifying exam again. Then tea.' }, { at: at(6), text: 'Nothing much.' }])
  ok('it quotes the sentence about it, from the day it was written', q.length === 1 && q[0].date === key(3) && q[0].text === 'Worried about the qualifying exam again.', q)
  const l = lastProgress({ all: people, goals, today: T })
  ok('when a goal last had progress', l[0].ago === '6 days ago' && /Pottery glazing/.test(l[0].sub), l) }
{ // An exam's score and when you found out: the week before, the wait, the week after.
  const { resultsFrom, dayThings: run } = await import('../src/lib/dayThings.js'), r = resultsFrom({ a: { title: 'Exam', date: '2026-11-10', score: '82', foundOut: '2026-11-20' }, b: { title: 'Chat', date: '2026-11-11', text: 'fine' } })
  const x = run({ results: r, from: '2026-10-01', today: '2026-12-15' }), n = (k) => Object.values(x.on[k] || {}).filter(Boolean).length
  ok('a score and two dates are enough for the days around it', r.length === 1 && n('before:Exam') === 7 && n('wait:Exam') === 10 && n('after:Exam') === 7 && x.on['wait:Exam']['2026-11-10'] === 1 && x.on['after:Exam']['2026-11-20'] === 1, x.keys)
  const y = run({ results: [{ ...r[0], found: '' }], from: '2026-10-01', today: '2026-12-15' }); ok('with no date you found out, only the week before', y.keys.join() === 'before:Exam', y.keys) }
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
