// Questions about anything recorded, answered from the records.
const A = await import('../src/lib/ask.js'); const S = await import('../src/lib/searchIndex.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const now = new Date('2026-12-08T15:00:00').getTime()
const rows = S.buildIndex({
  commitments: [
    { text: 'Jacob: continue the stain', date: '2026-12-03', durationMins: 120, person: 'Jacob Ray' },
    { text: 'Jacob Ray Orientation', date: '2026-12-08', durationMins: 60, cat: 'meeting' },
    { text: 'Lab meeting: Kodi', date: '2026-11-20', durationMins: 90 },
    { text: 'Laundry', date: '2026-12-07' },
  ],
  journal: [{ at: '2026-12-08T19:43:00Z', text: 'I took prednisone this morning. I think it’s helping.' }],
  dayNotes: { '2026-11-12': 'started prednisone taper' },
  episodes: [{ effectId: 'fx-migraine', start: '2026-12-01T18:00:00Z', note: 'aura first' }, { effectId: 'fx-migraine', start: '2026-12-06T18:00:00Z', note: '' }],
  effects: [{ id: 'fx-migraine', name: 'Migraine' }],
  checkins: [{ ts: '2026-12-08T15:53:00Z', date: '2026-12-08', note: 'overslept', emotions: [] }],
})
const records = [{ date: '2026-12-06', mood: 2.0 }, { date: '2026-12-07', mood: 4.0, wake: 430, phone: 200, planned: 6, missed: 1 }, { date: '2026-12-08', mood: 3.0, wake: 477, arrive: 584, phone: 150, planned: 8, missed: 2 }]
const findings = [{ id: 'wake', text: 'You are first on your phone around 7:40 AM.', sure: 'early pattern', basis: '6 days' }]
const ask = (q) => A.answer(q, { rows, records, findings, now })

console.log('— when —')
eq('the window is read out of the question', [A.timeWindow('migraines last week', now).label, A.timeWindow('what did I do yesterday?', now).from, A.timeWindow('in November', now).from, A.timeWindow('the last 3 days', now).from, A.timeWindow('jacob', now).from], ['last week', '2026-12-07', '2026-11-01', '2026-12-06', null])
console.log('— answers —')
eq('how many times', ask('How many times did I have a migraine?').text, '“migraine” appears 2 times (2 conditions), from Tue, Dec 1 to Sun, Dec 6.')
eq('narrowed by time, and plurals still find it', [ask('how many migraines this week').text, ask('how many migraines last week').text], ['Nothing recorded matches “migraines” this week.', '“migraines” appears 2 times last week (2 conditions), from Tue, Dec 1 to Sun, Dec 6.'])
eq('how long', ask('How much time with Jacob?').text, '3h 0m across 2 recorded times matching “jacob”.')
eq('when last, when first', [ask('When did I last take prednisone?').text, ask('when did I first mention prednisone').text], ['The last time “prednisone” appears is Tue, Dec 8: I took prednisone this morning. I think it’s helping.', 'The first time “prednisone” appears is Thu, Nov 12: started prednisone taper.'])
eq('mood over a window', ask('How was my mood the last 3 days?').text, 'Your mood the last 3 days averaged 3.0 of 5 over 3 days with a check-in. Lowest 2.0 on Sun, Dec 6, highest 4.0 on Mon, Dec 7.')
eq('a day', ask('What did I do yesterday?').text, 'Yesterday: first on your phone at 7:10 AM, 3h 20m on the phone, mood 4.0 of 5, 5 of 6 planned things done. 1 thing recorded that day.')
eq('a pattern comes from the findings', ask('When do I usually wake up?').text, 'You are first on your phone around 7:40 AM. (early pattern, from 6 days)')
eq('it shows what the answer rests on', ask('jacob').rows.map(r => r.title), ['Jacob Ray Orientation', 'Jacob: continue the stain'])
eq('nothing found says so; nothing asked explains itself', [ask('unicorns').text, /Ask about something you recorded/.test(ask('how many?').text)], ['Nothing recorded matches “unicorns”.', true])
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
