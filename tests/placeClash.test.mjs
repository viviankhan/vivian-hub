// Two things in different places: they can't overlap, and getting from one to
// the other takes time. A lab step you start and leave running only needs you
// at its start and end.
const P = await import('../src/lib/placeClash.js')
const C = await import('../src/lib/clashes.js')
const A = await import('../src/lib/autoBlocks.js')
let pass = 0, fail = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(ok ? '  ok  ' : '  FAIL', n, ok ? '' : `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`) }
const key = (t) => (P.placeOf(t) || {}).key || null

console.log('— where things happen —')
eq('lab steps are at the lab', ['Thaw', 'Blocking', 'Stain', 'Comps', 'Refill LN2', 'Flush eyewashes', 'Run flow, round 1', 'Thaw and Count Samples'].map(title => key({ title, cat: 'career' })), Array(8).fill('lab'))
eq('coffee with someone is out', key({ title: 'Coffee with Rosa Hale', cat: 'social' }), 'out:coffee with rosa hale')
eq('"at Bravo" names the place', [key({ title: 'Coffee at Bravo' }), P.placeOf({ title: 'Coffee at Bravo' }).name], ['loc:bravo', 'Bravo'])
eq('"at the Irish pub, with Kay" names the pub', key({ title: "Kay's happy hour at the Irish pub, with Kay" }), 'loc:irish pub')
eq('"at 9" is a time, not a place', key({ title: 'Call Mom at 9' }), null)
eq('a Location line in the note wins', key({ title: 'CLL lab meeting', cat: 'meeting', note: 'Location: Cedar 6-62 Conference Room\nZoom…' }), 'loc:cedar 6 62 conference room')
eq('a place set on the task wins over everything', key({ title: 'Thaw', location: { name: 'Birch 4', lat: 45.3929, lng: -87.8417 } }), 'loc:birch 4')
eq('a class with a lab word in its name is not at the bench', key({ title: 'Flow Class', cat: 'class' }), null)
eq('everyday things have no known place', ['Breakfast', 'Walk Prince', 'Check email', 'Harlan chat!', 'Study block', 'Wash dishes', 'Spin class', 'Bench press'].map(title => key({ title })), Array(8).fill(null))
eq('timer steps: thaw, start …, incubate, spin down', ['Thaw', 'Start thawing', 'Incubate cells', 'Spin down samples', 'Stain', 'Blocking'].map(title => P.isTimerStep({ title })), [true, true, true, true, false, false])

const lab = { key: 'lab', kind: 'lab', name: 'the lab' }
const coffee = { key: 'out:coffee with rosa hale', kind: 'out', name: 'Coffee with Rosa Hale' }
const it = (id, mins, dur, place, extra = {}) => ({ id, mins, dur, place, title: id, ...extra })

console.log('— clashes —')
// Thursday as she saw it: coffee 9–10, then Thaw at the lab at 9:50.
const thu = [it('coffee', 540, 60, coffee, { fixed: true }), it('thaw', 590, 60, lab), it('blocking', 660, 60, lab), it('stain', 720, 60, lab)]
const found = P.findPlaceClashes(thu)
eq('Thaw at 9:50 runs into coffee until 10', [...found].map(([k, v]) => [k, v.withId, v.kind]), [['thaw', 'coffee', 'overlap']])
eq('even as a timer step, its start is during coffee', [...P.findPlaceClashes(thu.map(x => x.id === 'thaw' ? { ...x, timer: true } : x))].map(([k, v]) => [k, v.kind, v.timerOnly]), [['thaw', 'overlap', true]])
eq('lab steps one after another are fine', [...P.findPlaceClashes(thu.filter(x => x.id !== 'coffee'))], [])
eq('Stain until 8:55, coffee at 9: 5 min to get there', [...P.findPlaceClashes([it('stain', 475, 60, lab), it('coffee', 540, 60, coffee)])].map(([k, v]) => [k, v.kind, v.gap, v.travel]), [['coffee', 'travel', 5, 15]])
eq('15 min between them is enough', [...P.findPlaceClashes([it('stain', 465, 60, lab), it('coffee', 540, 60, coffee)])], [])
eq('two things at the same place need no trip', [...P.findPlaceClashes([it('a', 480, 60, lab), it('b', 540, 60, lab)])], [])
eq('unknown places are never flagged', [...P.findPlaceClashes([it('a', 480, 60, null), it('b', 500, 60, coffee)])], [])
const near = { key: 'loc:a', kind: 'set', name: 'A', lat: 45.3954, lng: -87.8485 }, far = { key: 'loc:b', kind: 'set', name: 'B', lat: 45.4354, lng: -87.8485 }
eq('with both places set, the trip comes from the distance (4.4 km → 15 min)', P.travelBetween(near, far), 15)

console.log('— timer steps —')
// Start thawing at 8:30, leave it, coffee 9:00–9:35, back by 10:00 to finish.
const tThaw = it('thaw', 510, 90, lab, { timer: true })
eq('thaw 8:30–10:00 around coffee 9:00–9:35: fine', P.canShareTime(tThaw, it('coffee', 540, 35, coffee)), true)
eq('…and not flagged', [...P.findPlaceClashes([tThaw, it('coffee', 540, 35, coffee)])], [])
eq('coffee until 9:45 leaves 5 min to get back', [...P.findPlaceClashes([tThaw, it('coffee', 540, 45, coffee)])].map(([k, v]) => [k, v.kind, v.gap]), [['coffee', 'travel', 5]])
eq('coffee until 9:50 leaves no time to get back by 9:50', [...P.findPlaceClashes([tThaw, it('coffee', 540, 50, coffee)])].map(([k, v]) => [k, v.kind, v.gap]), [['coffee', 'travel', 0]])
eq('a step you stay with can’t share time', P.canShareTime(it('stain', 510, 90, lab), it('coffee', 540, 45, coffee)), false)

console.log('— the fix leaves time for the trip —')
const fix = C.planClashFix(thu, 'thaw', 'coffee', { gap: 15 })
eq('Thaw moves to 10:15 and the lab steps after it move along', fix && fix.moves, [
  { id: 'thaw', from: 590, to: 615 }, { id: 'blocking', from: 660, to: 675 }, { id: 'stain', from: 720, to: 735 },
])
const fix2 = C.planClashFix([it('stain', 475, 60, lab), it('coffee', 540, 60, coffee, { fixed: true })], 'coffee', 'stain', { gap: 15 })
eq('coffee keeps its time, so Stain ends at 8:45 instead', fix2 && fix2.moves, [{ id: 'stain', from: 475, to: 465 }])
eq('no gap: the old behavior', C.planClashFix(thu, 'thaw', 'coffee').moves[0], { id: 'thaw', from: 590, to: 600 })

console.log('— an outing never holds a lab step —')
const day = [
  { id: 'coffee', start: 540, dur: 60, place: coffee.key },
  { id: 'bfast', start: 545, dur: 15, place: null },
  { id: 'thaw', start: 560, dur: 30, place: 'lab' },
]
eq('coffee holds breakfast, but not the thaw', [...A.autoBlockIds(day)], ['coffee'])
eq('with only the thaw inside, coffee stays a plain event', [...A.autoBlockIds(day.filter(x => x.id !== 'bfast'))], [])

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
