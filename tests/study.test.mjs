// The study of you: records, findings that sharpen, predictions and their score.
const S = await import('../src/lib/study.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const H = 3600000, at = (date, h) => new Date(date + 'T00:00:00').getTime() + h * H
const keyOf = (i) => S.dayKey(new Date('2026-12-08T12:00:00').getTime() - i * 86400000)

console.log('— a day, read off the records —')
{
  const d = '2026-12-08'
  const recs = S.dayRecords({ today: d, days: 2,
    sessions: [{ app: 'Claude', s: at(d, 7.95), e: at(d, 8.2) }, { app: 'Netflix', s: at(d, 20), e: at(d, 21) }, { app: 'Claude', s: at(d, 24.4), e: at(d, 24.75) }],
    checkins: [{ ts: new Date(at(d, 9.9)).toISOString(), mood: 2 }, { ts: new Date(at(d, 14)).toISOString(), mood: 4 }],
    tasksOn: (k) => (k === d ? [{ title: 'Breakfast', startMs: at(d, 7.5), endMs: at(d, 7.75), done: false }, { title: 'Clock In', startMs: at(d, 8.5), endMs: at(d, 8.6), done: true }, { title: 'Work', startMs: at(d, 8.5), endMs: at(d, 17), block: true }] : []),
    arrivals: { [d]: 584 } })
  const r = recs.at(-1)
  eq('wake, bed, phone, video, mood, plans, arrival', [Math.round(r.wake), Math.round(r.bed), r.phone, r.video, r.mood, r.planned, r.missed, r.earlyMissed, r.arrive], [477, 1485, 75, 60, 3, 2, 1, 1, 584])
}

// A made-up subject: late nights (every third day) → later wake, lower mood, more missed.
const subject = (days) => Array.from({ length: days }, (_, k) => { const i = days - 1 - k, late = i % 3 === 0, date = keyOf(i), dow = new Date(date + 'T12:00:00').getDay()
  return { date, dow, weekend: [0, 6].includes(dow), wake: (k > 0 && (i + 1) % 3 === 0 ? 540 : 440) + (i % 2) * 10, bed: late ? 1500 : 1380, phone: 180 + (i % 4) * 10, night: late ? 40 : 0, video: 0,
    mood: k > 0 && (i + 1) % 3 === 0 ? 2.2 : 3.8, moods: [{ hour: 9, v: 2.5 }, { hour: 20, v: 4 }], planned: 6, missed: k > 0 && (i + 1) % 3 === 0 ? 3 : 1, earlyPlanned: 2, earlyMissed: 1, missedTitles: ['Breakfast'], plannedTitles: ['Breakfast', 'Clock In'], arrive: 570 + (i % 3) * 5 } })

console.log('— findings sharpen with days —')
eq('two days: nothing claimed yet', S.findings(subject(2)).length, 0)
eq('three days: the plain shape only', [...new Set(S.findings(subject(4)).map(f => f.level))], [1])
eq('a week: differences inside the day and the plan', ['mood-time', 'morning-slip', 'skip'].every(id => S.findings(subject(8)).some(f => f.level === 2 && f.id === id)), true)
const f21 = S.findings(subject(21))
eq('two weeks and more: what follows what', ['night-miss', 'night-mood', 'night-wake'].every(id => f21.some(f => f.level === 3 && f.id === id)), true)
eq('each says what it rests on and how sure it is', [f21.find(f => f.id === 'wake').basis, f21.find(f => f.id === 'wake').sure, S.findings(subject(4))[0].sure], ['21 days', 'well supported', 'first guess'])
eq('and reads as a sentence about you', /After a night your phone was still going past 12:30 AM, the next day's mood averages 2\.2; after an earlier night, 3\.8\./.test(f21.find(f => f.id === 'night-mood').text), true)
eq('what is still locked says how many days it needs', [S.locked(subject(4)).map(l => l.need), S.locked(subject(20)).length], [[3, 10], 0])

console.log('— predictions, written down first, then scored —')
{
  const R = subject(21), tomorrow = S.dayKey(new Date('2026-12-09T12:00:00').getTime())
  const P = S.predict(R, tomorrow)
  eq('tomorrow: wake, phone, arrival, mood, morning slip', P.map(p => p.kind), ['wake', 'phone', 'arrive', 'mood', 'slip'])
  const wake = P.find(p => p.kind === 'wake')
  eq('scored against what happened', [S.score(wake, { wake: (wake.lo + wake.hi) / 2 }), S.score(wake, { wake: wake.hi + 90 }), S.score(wake, { wake: null })], [true, false, null])
  eq('too little to go on: no predictions', S.predict(subject(2), tomorrow), [])
}
console.log('— what Bloom asks you —')
{
  const F = S.findings(subject(21))
  const Q = S.questions(F, {})
  eq('questions come from the findings, most specific first, two at a time', [Q.length, ['q:late', 'q:mood-time', 'q:skip', 'q:morning-slip', 'q:mood-holds'].includes(Q[0].id), Q[0].options.length >= 3], [2, true, true])
  eq('answered ones are not asked again', S.questions(F, { answers: { 'q:late': { choice: 'x' } } }).some(q => q.id === 'q:late'), false)
  eq('a finding marked not-me is asked about first', S.questions(F, { feedback: { wake: 'no' } })[0].id, 'no:wake')
  eq('with nothing found yet, it asks what you want to know', S.questions([], {})[0].id, 'q:goal')
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
