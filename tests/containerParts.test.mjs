import assert from 'node:assert/strict'
import { slideLayout, movedLayout, startPart, packContainer, packRunning, partsForDay, partsClock, containerPartKey, parsePartKey, containerLayoutMap, proposeDayLayout, partRevision, placedPartClock, resolveContainerDay } from '../src/lib/containerParts.js'
const A = { id:'a', dur:20 }, B = { id:'b', dur:35 }
const { layout } = packContainer(480, [B, A], [{ id:'f', start:540, end:560 }])
assert.deepEqual(layout, { start:480, parts:[{ id:'b', start:480, dur:35 }, {id:'a', start:515, dur:20}] })
assert.equal(partsClock(515), '08:35')
const projection = partsForDay({ '2026-12-14': { host:layout } }, '2026-12-14')
assert.equal(projection.where.a.host, 'host')
assert.equal(projection.hosts.host.end, 535)
assert.equal(partsForDay({ '2026-12-14': { host:layout } }, '2026-12-15').where.a, undefined)
assert.ok(packContainer(480, [A, B], [{ id:'f', start:530, end:540, title:'Appointment' }]).error.includes('Appointment'))
assert.ok(packContainer(480, [A], [], 490).error)
assert.ok(packContainer(1435, [A], []).error)
assert.ok(packContainer(480, [A, A], []).error)
assert.ok(packContainer(480, [{ ...A, locked:true }], []).error)
assert.equal(packContainer(480, [A], [{ id:'a', start:485, end:499 }]).layout.parts[0].start, 480)
const key = containerPartKey('2026-12-14')
assert.equal(parsePartKey(key), '2026-12-14')
const { value:day } = proposeDayLayout(null,'host',null,layout,'v1')
assert.deepEqual(containerLayoutMap({ [key]:{key,value:day} })['2026-12-14'].host,layout)
assert.deepEqual(containerLayoutMap({ unknown:null, [key]:{key,value:day} })['2026-12-14'].host,layout)
assert.equal(proposeDayLayout(day,'host','stale',layout,'v2').status,'conflict')
const reserved = packContainer(960,[A],[]).layout
// Picked for another block, a task leaves the one it was in.
const took = proposeDayLayout(day,'second',null,reserved,'v2')
assert.deepEqual(took.value.blocks.host.layout.parts.map(p => p.id), ['b'])
assert.equal(day.blocks.host.layout.parts.length, 2)
assert.equal(proposeDayLayout(day,'second',null,packContainer(490,[{ id:'z',dur:5 }],[]).layout,'v2').status,'reserved')
const disjoint = packContainer(960,[{ id:'c',dur:20 }],[]).layout
const keep = proposeDayLayout(day,'second',null,disjoint,'v2')
assert.equal(keep.status,'ready')
assert.equal(partRevision(keep.value,'host'),'v1')
const erased = proposeDayLayout(keep.value,'host','v1',{ start:480,parts:[] },'v3')
assert.equal(containerLayoutMap({[key]:{key,value:erased.value}})['2026-12-14'].host,undefined)
assert.equal(proposeDayLayout(erased.value,'host',null,layout,'v4').status,'conflict')
const source = { id:'actual',time:'10:30:00',durationMins:20 }
const placement = { id:'actual',start:480,dur:20,baseTime:'10:30' }
assert.equal(placedPartClock(source,placement),'08:00')
assert.equal(placedPartClock({ ...source,time:'11:00' },placement),null)
assert.equal(placedPartClock({ ...source,startedAt:1 },placement),null)
// No exceptions: fixed, with someone, at a place, or with no length, it goes in.
for (const x of [{ fixed:true }, { person:'Ann' }, { location:{ autoStart:true } }, { parked:true }, { during:['x'] }]) assert.equal(placedPartClock({ ...source,...x },placement),'08:00')
assert.equal(placedPartClock({ id:'actual',time:'10:30' },{ ...placement,dur:30 }),'08:00')
assert.equal(placedPartClock({ ...source,done:true },placement),'08:00')
const projectedLayout = { [key.slice(-10)]:{ host:{start:480,parts:[placement]} } }
const projectedRows = [{ id:'host',block:true,time:'08:00',durationMins:10,recurring:true },source]
assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:projectedRows }).where.actual.start,480)
// Something else landing on the block's time doesn't undo the block.
const newFixed = { id:'fixed',time:'08:05',durationMins:10,fixed:true,text:'Booked appointment' }
assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:[...projectedRows,newFixed] }).where.actual.start,480)
// Nor does the block being fixed, at a place, or started.
for (const x of [{ fixed:true }, { location:{ autoStart:true } }, { startedAt:'2026-12-14T08:05:00' }]) assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:[{ ...projectedRows[0],...x },source] }).where.actual.start,480)
// Any task can hold components, not only a time block (Vivian, 2026-12-27).
assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:[{ ...projectedRows[0], block:false }, source] }).where.actual.start,480)
// One inside another goes where that puts it, and brings its own along.
const nest = start => ({ '2026-12-14':{ inner:{ start:600, parts:[{ id:'deep', start:605, dur:10, baseTime:null }] }, outer:{ start:480, parts:[{ id:'inner', start, dur:30, baseTime:'10:00' }] } } })
const nestRows = [{ id:'outer', time:'08:00', durationMins:60 }, { id:'inner', time:'10:00', durationMins:30 }, { id:'deep', durationMins:10 }]
assert.equal(resolveContainerDay(nest(500),'2026-12-14',{ rows:nestRows }).where.deep.start, 505)
assert.equal(resolveContainerDay(nest(500),'2026-12-14',{ rows:nestRows }).hosts.inner.start, 500)
// Two that name each other don't hang it.
assert.ok(resolveContainerDay({ '2026-12-14':{ a:{ start:480, parts:[{ id:'b', start:480, dur:5 }] }, b:{ start:480, parts:[{ id:'a', start:480, dur:5 }] } } },'2026-12-14',{ rows:[{ id:'a', time:'08:00' }, { id:'b', time:'08:00' }] }))
// A component that gets components of its own keeps its place in the first.
const outerDay = proposeDayLayout(null,'outer',null,{ start:480, parts:[{ id:'inner', start:480, dur:30 }] },'v1').value
const both = proposeDayLayout(outerDay,'inner',null,{ start:480, parts:[{ id:'deep', start:480, dur:10 }] },'v2')
assert.equal(both.status,'ready')
assert.equal(both.value.blocks.outer.layout.parts[0].id,'inner')
const changedHost = { ...projectedRows[0], time:'08:05' }
// The block's start changed: what's in it comes along (Vivian, 2026-12-28).
assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:[changedHost,source] }).where.actual.start,485)
assert.equal(resolveContainerDay(projectedLayout,'2026-12-14',{ rows:projectedRows, moves:{host:485} }).where.actual.start,485)
// A block already under way: what happened stays put, the rest follow from now.
const going = packRunning(480, [{ ...A, at:485, baseTime:'08:05' }, B, { id:'c', dur:10 }], [{ id:'x', start:560, end:570, hard:true }], { min:541, until:600 })
assert.deepEqual(going.layout.parts.map(p => [p.id, p.start]), [['a',485],['b',570],['c',605]])
assert.equal(going.layout.until, 600)
assert.equal(going.layout.base, undefined)
// Never turned down for room: past what can't move, over what can.
assert.equal(packRunning(480, [B], [{ id:'x', start:560, end:640, hard:true }], { min:541, until:600 }).layout.parts[0].start, 640)
assert.equal(packRunning(480, [B], [{ id:'x', start:560, end:640 }], { min:541, until:600 }).layout.parts[0].start, 541)
// A fixed one is at its time, with the others around it.
assert.deepEqual(packRunning(480, [{ id:'doc', dur:45, at:560, fixed:true }, A, B], [], { min:530, until:700 }).layout.parts.map(p => [p.id, p.start]), [['a',530],['doc',560],['b',605]])
// Late morning: the block began at 8:20 but is scheduled for 8:00, and a task done between two parts doesn't undo them.
const late = packRunning(500, [{ id:'actual', dur:20, baseTime:'10:30' }], [], { min:541, base:480, until:600 }).layout
const lateDay = { '2026-12-14': { host:late } }
const between = { id:'done', time:'08:30', durationMins:10, done:true }
const read = resolveContainerDay(lateDay, '2026-12-14', { rows:[...projectedRows, between] })
assert.equal(read.where.actual.start, 541)
assert.equal(read.hosts.host.start, 500)
// Starting one component leaves the others in their order.
const two = { '2026-12-14': { host:{ start:480, parts:[placement, { id:'b', start:500, dur:35, baseTime:null }] } } }
const begun = resolveContainerDay(two, '2026-12-14', { rows:[projectedRows[0], { ...source, startedAt:'2026-12-14T08:02:00' }, { id:'b', durationMins:35 }] })
assert.equal(begun.where.b.start, 500)
assert.equal(begun.where.actual, undefined)
// A repeating task as a component: its place in the block is its time that day.
const rep = resolveContainerDay({ '2026-12-14':{ host:{ start:480, parts:[{ id:'r', start:485, dur:20, baseTime:'07:00' }] } } }, '2026-12-14', { rows:[projectedRows[0], { id:'r', time:'07:00', durationMins:20, recurring:true }] })
assert.deepEqual({ ...rep.partMoves }, { r:485 })
// A filled-in block slides with a late morning, once; one arranged by hand doesn't.
const filled = { start:420, auto:true, parts:[{ id:'r', host:'h', start:420, dur:30, baseTime:'07:00' }] }
assert.deepEqual(slideLayout(filled, 420, 555), { start:555, base:420, parts:[{ id:'r', start:555, dur:30, baseTime:'07:00' }] })
assert.equal(slideLayout({ ...filled, auto:false }, 420, 555), null)
// A place on it is fine (Home). Moved by hand since: it goes where you put it, the rest keep their order.
const repTwo = { '2026-12-14':{ host:{ start:480, parts:[{ id:'r', start:485, dur:20, baseTime:'07:00' }, { id:'s', start:505, dur:10, baseTime:'21:35' }] } } }
const reps = [projectedRows[0], { id:'r', time:'07:00', durationMins:20, recurring:true, location:{ name:'Home', autoStart:false } }, { id:'s', time:'21:35', durationMins:10, recurring:true }]
assert.deepEqual({ ...resolveContainerDay(repTwo, '2026-12-14', { rows:reps }).partMoves }, { r:485, s:505 })
assert.deepEqual({ ...resolveContainerDay(repTwo, '2026-12-14', { rows:reps, moves:{ s:1300 } }).partMoves }, { r:485 })
console.log('container parts: 47 checks passed')
// Focus Now on a component: it begins then, in its block, and only what it runs into moves.
{
  const plan = { start:570, parts:[{ id:'m', start:570, dur:5, host:'n' }, { id:'w', start:575, dur:20, host:'n' }, { id:'z', start:630, dur:20, host:'n' }] }
  const early = startPart(plan, 570, 'm', 556, new Set(), 650)
  assert.deepEqual(early, { start:556, parts:[{ id:'m', start:556, dur:5 }, { id:'w', start:575, dur:20 }, { id:'z', start:630, dur:20 }], until:650, base:570 })
  assert.equal(partsForDay({ d:{ n:early } }, 'd').where.m.start, 556)
  assert.deepEqual(startPart(plan, 570, 'm', 580, new Set(), 650).parts.map(p => [p.id, p.start]), [['m', 580], ['w', 585], ['z', 630]])
  assert.deepEqual(startPart(plan, 570, 'm', 580, new Set(['w']), 650).parts.map(p => [p.id, p.start]), [['w', 575], ['m', 580], ['z', 630]])
  assert.deepEqual(movedLayout(plan, 570, 556).parts.map(p => p.start), [556, 561, 616])
}
// The evening slid 4 minutes, the block and both tasks each on their own: it still holds them, at their times.
{
  const D = '2026-12-14', night = { [D]:{ n:{ start:1290, until:1370, auto:true, parts:[{ id:'m', start:1290, dur:5, baseTime:'21:20' }, { id:'w', start:1295, dur:130, baseTime:'22:00' }] } } }
  const rows = [{ id:'n', block:true, time:'21:30', durationMins:80, recurring:true }, { id:'m', time:'21:20', durationMins:5, recurring:true }, { id:'w', time:'22:00', durationMins:130, recurring:true }]
  const see = (moves = {}, over = rows, removed = []) => resolveContainerDay(night, D, { rows:over, moves, removed })
  const slid = see({ n:1294, m:1284, w:1289 })
  assert.deepEqual({ ...slid.partMoves }, { m:1284, w:1289 })
  assert.deepEqual([slid.hosts.n.start, slid.hosts.n.end, slid.hosts.n.base, slid.where.w.host], [1284, 1419, 1294, 'n'])
  assert.deepEqual({ ...slid.inactive }, {})
  // Only the block moved: they follow it, as far as midnight.
  assert.deepEqual({ ...see({ n:1300 }).partMoves }, { m:1300, w:1305 })
  assert.equal(see({ n:1400 }).where.w.start + 130, 1440)
  // One taken off the day, or moved well away, doesn't undo the block for the other.
  assert.deepEqual({ ...see({}, rows, ['m']).partMoves }, { w:1295 })
  assert.deepEqual({ ...see({ m:600 }).partMoves }, { w:1295 })
  // One made longer moves the next; one done stays where it was done.
  assert.equal(see({}, rows.map(r => r.id === 'm' ? { ...r, durationMins:20 } : r)).where.w.start, 1310)
  assert.equal(see({ n:1294 }, rows.map(r => r.id === 'm' ? { ...r, recorded:true } : r)).where.m.start, 1290)
  // What it reads can be saved again and reads the same.
  const { base, ...h } = slid.hosts.n
  assert.deepEqual({ ...resolveContainerDay({ [D]:{ n:{ ...h, base } } }, D, { rows, moves:{ n:1294, m:1284, w:1289 } }).partMoves }, { m:1284, w:1289 })
  // A one-off changed somewhere else is still in it.
  const one = { [D]:{ h:{ start:480, parts:[{ id:'x', start:480, dur:20, baseTime:null }, { id:'y', start:500, dur:10, baseTime:null }] } } }
  const moved = resolveContainerDay(one, D, { rows:[{ id:'h', time:'08:00', durationMins:60 }, { id:'x', time:'08:35', durationMins:20 }, { id:'y', durationMins:10 }] })
  assert.deepEqual([moved.where.x.start, moved.where.y.start], [515, 500])
}
