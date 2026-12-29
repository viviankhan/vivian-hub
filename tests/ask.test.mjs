// Questions about anything recorded, answered from the records.
const A = await import('../src/lib/ask.js'); const S = await import('../src/lib/searchIndex.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const now = new Date('2026-12-08T15:00:00').getTime()
const rows = S.buildIndex({
  commitments: [
    { text: 'Felix: continue the stain', date: '2026-12-03', durationMins: 120, person: 'Felix Lane' },
    { text: 'Felix Lane Orientation', date: '2026-12-08', durationMins: 60, cat: 'meeting' },
    { text: 'Lab meeting: Milo', date: '2026-11-20', durationMins: 90 },
    { text: 'Laundry', date: '2026-12-07' },
  ],
  journal: [{ at: '2026-12-08T19:43:00Z', text: 'I took ibuprofen this morning. I think it’s helping.' }],
  dayNotes: { '2026-11-12': 'started ibuprofen taper' },
  episodes: [{ effectId: 'fx-migraine', start: '2026-12-01T18:00:00Z', note: 'aura first' }, { effectId: 'fx-migraine', start: '2026-12-06T18:00:00Z', note: '' }],
  effects: [{ id: 'fx-migraine', name: 'Migraine' }],
  checkins: [{ ts: '2026-12-08T15:53:00Z', date: '2026-12-08', note: 'overslept', emotions: [] }],
})
const records = [{ date: '2026-12-06', mood: 2.0 }, { date: '2026-12-07', mood: 4.0, wake: 430, phone: 200, planned: 6, missed: 1 }, { date: '2026-12-08', mood: 3.0, wake: 477, arrive: 584, phone: 150, planned: 8, missed: 2 }]
const findings = [{ id: 'wake', text: 'You are first on your phone around 7:40 AM.', sure: 'early pattern', basis: '6 days' }]
const ask = (q) => A.answer(q, { rows, records, findings, now })

console.log('— when —')
eq('the window is read out of the question', [A.timeWindow('migraines last week', now).label, A.timeWindow('what did I do yesterday?', now).from, A.timeWindow('in November', now).from, A.timeWindow('the last 3 days', now).from, A.timeWindow('felix', now).from], ['last week', '2026-12-07', '2026-11-01', '2026-12-06', null])
console.log('— answers —')
eq('how many times', ask('How many times did I have a migraine?').text, '“migraine” appears 2 times (2 conditions), from Tue, Dec 1 to Sun, Dec 6.')
eq('narrowed by time, and plurals still find it', [ask('how many migraines this week').text, ask('how many migraines last week').text], ['Nothing recorded matches “migraines” this week.', '“migraines” appears 2 times last week (2 conditions), from Tue, Dec 1 to Sun, Dec 6.'])
eq('how long', ask('How much time with Felix?').text, '3h 0m across 2 recorded times matching “felix”.')
eq('when last, when first', [ask('When did I last take ibuprofen?').text, ask('when did I first mention ibuprofen').text], ['The last time “ibuprofen” appears is Tue, Dec 8: I took ibuprofen this morning. I think it’s helping.', 'The first time “ibuprofen” appears is Thu, Nov 12: started ibuprofen taper.'])
eq('mood over a window', ask('How was my mood the last 3 days?').text, 'Your mood the last 3 days was okay on average over 3 days with a check-in. Lowest on Sun, Dec 6 (low), highest on Mon, Dec 7 (good).')
eq('a day', ask('What did I do yesterday?').text, 'Yesterday: first on your phone at 7:10 AM, 3h 20m on the phone, mood good, 5 done, 1 you didn’t get to. 1 thing recorded that day.')
eq('a pattern comes from the findings', ask('When do I usually wake up?').text, 'You are first on your phone around 7:40 AM. That’s from 6 days.')
eq('it shows what the answer rests on', ask('felix').rows.map(r => r.title), ['Felix Lane Orientation', 'Felix: continue the stain'])
eq('nothing found says so; nothing asked explains itself', [ask('unicorns').text, /Ask about something you recorded/.test(ask('how many?').text)], ['Nothing recorded matches “unicorns”.', true])
console.log('— who and what affects you —')
{ const { around } = await import('../src/lib/around.js'), day = (i) => { const d = new Date(2026, 11, 7 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  let seed = 5; const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  const make = (hit) => Object.assign(Array.from({ length: 80 }, (_, k) => { const robin = r() < .4 ? 1 : 0, sam = r() < .4 ? 1 : 0, gym = r() < .4 ? 1 : 0; return { date: day(79 - k), weekend: false, mood: 3 + (hit ? gym - robin * 1.2 : 0) + r() * .6, 'with:Robin': robin, 'with:Sam': sam, moved: gym } }), { things: ['with:Robin', 'with:Sam'], names: {} })
  const asks = (q, table = clear) => A.affectAnswer(q, (what, only) => around(what, { table, only, today: '2026-12-08' })), clear = make(true), flat = make(false)
  const bad = asks('Who affects me badly'); console.log('   ', bad.text)
  eq('who it goes with, and that it isn’t why', [bad.rows[0].title, bad.rows[0].kind, /Robin/.test(bad.text), /That doesn’t show why\.$/.test(bad.text), bad.rows.some(x => x.title === 'Exercise')], ['Robin', 'Early pattern', true, true, false])
  eq('said other ways', ['who brings me down?', 'Who makes me feel worse', 'who is bad for my mood', 'Which people drain me', 'who hurts me'].map(q => asks(q)?.rows !== undefined), [true, true, true, true, true])
  eq('what lifts it is asked of everything', asks('what helps my mood?').rows[0].title, 'Exercise')
  eq('one person by name', [/Robin/.test(asks('Does Robin affect my mood?').text), /hasn’t come up on enough/.test(asks('does Alex bring me down').text)], [true, true])
  console.log('   ', asks('Who affects me badly', flat).text)
  eq('no one is named when nothing is there', /^No one clearly goes with lower moods/.test(asks('Who affects me badly', flat).text), true)
  eq('too few days', asks('Who affects me badly', Object.assign(clear.slice(-6), { things: clear.things, names: {} })).text, 'No one has come up on enough rated days to say. Bloom only knows who and what you log or write about.')
  eq('other questions are left to the rest', ['who helps me with chemistry', 'what did I make', 'what do I do to feel good', 'what made me sad yesterday', 'Who is Felix', 'when did I get bad sleep', 'how was my mood'].map(q => asks(q)), Array(7).fill(null)) }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
