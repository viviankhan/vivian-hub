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
    arrivals: { [d]: 584 } })
  const r = recs.at(-1)
  eq('wake, bed, phone, video, mood, arrival', [Math.round(r.wake), Math.round(r.bed), r.phone, r.video, r.mood, r.arrive], [477, 1485, 75, 60, 3, 584])
}

// A made-up subject: late nights (every third day) → later wake, lower mood, more missed.
const subject = (days) => Array.from({ length: days }, (_, k) => { const i = days - 1 - k, late = i % 3 === 0, date = keyOf(i), dow = new Date(date + 'T12:00:00').getDay()
  return { date, dow, weekend: [0, 6].includes(dow), wake: (k > 0 && (i + 1) % 3 === 0 ? 540 : 440) + (i % 2) * 10, bed: late ? 1500 : 1380, phone: 180 + (i % 4) * 10, night: late ? 40 : 0, video: 0,
    mood: k > 0 && (i + 1) % 3 === 0 ? 2.2 : 3.8, moods: [{ hour: 9, v: 2.5 }, { hour: 20, v: 4 }], planned: 6, missed: k > 0 && (i + 1) % 3 === 0 ? 3 : 1, earlyPlanned: 2, earlyMissed: 1, missedTitles: ['Breakfast'], plannedTitles: ['Breakfast', 'Clock In'], arrive: 570 + (i % 3) * 5 } })

console.log('— findings sharpen with days —')
eq('two days: nothing claimed yet', S.findings(subject(2)).length, 0)
eq('three days: the plain shape only', [...new Set(S.findings(subject(4)).map(f => f.level))], [1])
eq('a week: differences inside the day and the plan', ['mood-time'].every(id => S.findings(subject(8)).some(f => f.level === 2 && f.id === id)), true)
const f21 = S.findings(subject(21))
eq('two weeks and more: what follows what', ['night-mood', 'night-wake'].every(id => f21.some(f => f.level === 3 && f.id === id)), true)
eq('does not guess about missed tasks', f21.some(f => ['follow', 'skip', 'morning-slip', 'night-miss'].includes(f.id)), false)
eq('each says what it rests on and how sure it is', [f21.find(f => f.id === 'wake').basis, f21.find(f => f.id === 'wake').sure, S.findings(subject(4))[0].sure], ['21 days', 'well supported', 'first guess'])
eq('and reads as a sentence about you', /After nights when your phone was still active past 12:30 AM, you rated your mood low on average the next day, compared with good after earlier nights\./.test(f21.find(f => f.id === 'night-mood').text), true)
eq('what is still locked says how many days it needs', [S.locked(subject(4)).map(l => l.need), S.locked(subject(20)).length], [[3, 10], 0])

console.log('— predictions, written down first, then scored —')
{
  const R = subject(21), tomorrow = S.dayKey(new Date('2026-12-09T12:00:00').getTime())
  const P = S.predict(R, tomorrow)
  eq('tomorrow: wake, phone, arrival and mood', P.map(p => p.kind), ['wake', 'phone', 'arrive', 'mood'])
  const wake = P.find(p => p.kind === 'wake')
  eq('scored against what happened', [S.score(wake, { wake: (wake.lo + wake.hi) / 2 }), S.score(wake, { wake: wake.hi + 90 }), S.score(wake, { wake: null })], [true, false, null])
  // Three weekdays, only one with a morning reading, and two weekend days with one.
  const mixed = [['2026-12-02', null], ['2026-12-03', 480], ['2026-12-04', null], ['2026-12-05', 540], ['2026-12-06', 560]].map(([date, wake]) => ({ date, wake, weekend: ['2026-12-05', '2026-12-06'].includes(date) }))
  eq('what a guess rests on is counted from the days it used (ChatGPT, comms #52)', S.predict(mixed, '2026-12-07').find(p => p.kind === 'wake').basis, 'Based on 3 days with a first phone use recorded.')
  eq('no arrival guessed for a day off or remote', S.predict(R, tomorrow, { notIn: true }).some(p => p.kind === 'arrive'), false)
  eq('a past guess says what was recorded', [S.howItWent({ kind: 'mood', lo: 2.4, hi: 4 }, { mood: 3 }), S.howItWent({ kind: 'wake', lo: 450, hi: 510 }, {})], ['Mood: I guessed between low and okay to good. You recorded okay.', 'First phone activity: I guessed 7:30 AM to 8:30 AM. I couldn’t check this one.'])
  eq('a guess saved after its day began isn’t scored (ChatGPT, comms #54)', [at('2026-12-09', 9), at('2026-12-08', 21)].map(madeAt => S.score({ ...wake, madeAt }, { wake: wake.lo + 1 })), [null, true])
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
{ // Still up at 3 AM isn't waking up at 3 AM.
  const { dayRecords } = await import('../src/lib/study.js'), t = (h, m = 0) => new Date(2026, 11, 19, h, m).getTime(), run = (sessions) => dayRecords({ sessions, today: '2026-12-19', days: 1 })[0]?.wake
  const up = [{ app: 'A', s: t(0, 30), e: t(3, 5) }, { app: 'B', s: t(3, 6), e: t(3, 40) }, { app: 'A', s: t(10, 24), e: t(10, 30) }]
  if (run(up) !== 624) throw new Error('still up at 3 AM was taken for waking: ' + run(up))
  if (run([{ app: 'A', s: t(8), e: t(8, 5) }, { app: 'A', s: t(12), e: t(12, 5) }]) !== 480) throw new Error('the first use of a day')
}
