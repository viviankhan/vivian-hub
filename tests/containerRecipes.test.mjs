// Components of a repeating block come back on the days after.
import assert from 'node:assert/strict'
import { partKeyOf, recipePart, makeRecipe, withRecipe, recipeFill, recipeTaskId } from '../src/lib/containerRecipes.js'
import { resolveContainerDay, proposeDayLayout, containerLayoutMap, containerPartKey } from '../src/lib/containerParts.js'

// Keys: a copied saved task keeps its saved task's key; a day-only task is keyed by its id.
assert.equal(partKeyOf('cp:u1:2026-12-17:' + encodeURIComponent('tmpl:brush teeth')), 'tmpl:brush teeth')
assert.equal(partKeyOf('c-123'), 'copy:c-123')
assert.equal(recipeTaskId('u1', '2026-12-18', 'tmpl:brush teeth'), 'cp:u1:2026-12-18:' + encodeURIComponent('tmpl:brush teeth'))

// A recipe from Dec 17: Brush teeth (with its list), then Walk Prince.
const brush = recipePart('t-brush', { text:'Brush teeth', durationMins:10, subtasks:[{ text:'Floss', done:true }, { text:'Mouthwash' }], color:'#aaf' })
const walk = recipePart('copy:c-walk', { text:'Walk Prince', durationMins:30 })
assert.deepEqual(brush.subtasks, [{ text:'Floss' }, { text:'Mouthwash' }], 'ticks are not carried over')
assert.equal(recipePart('x', { text:'No length' }), null)
const recipe = makeRecipe('2026-12-17', [brush, walk])
assert.equal(makeRecipe('2026-12-17', []), null)
const recipes = withRecipe({}, 'r-morning', recipe)
assert.deepEqual(Object.keys(recipes), ['r-morning'])
assert.deepEqual(withRecipe(recipes, 'r-morning', null), {}, 'removing every component stops them coming back')

// Dec 18: the block is on at 7:50 and nothing is saved for it yet.
const fill = recipeFill({ uid:'u1', date:'2026-12-18', hostId:'r-morning', recipe, hostStart:470 })
assert.equal(fill.adds.length, 2)
assert.equal(fill.adds[0].id, recipeTaskId('u1', '2026-12-18', 't-brush'))
assert.equal(fill.adds[0].time, null)
assert.deepEqual(fill.adds[0].subtasks.map(s => [s.text, s.done]), [['Floss', false], ['Mouthwash', false]])
assert.deepEqual(fill.layout.parts.map(p => [p.start, p.dur]), [[470, 10], [480, 30]])

// Not before the day it was set up, and not on a day already arranged or cleared.
assert.equal(recipeFill({ uid:'u1', date:'2026-12-16', hostId:'r-morning', recipe, hostStart:470 }), null)
assert.equal(recipeFill({ uid:'u1', date:'2026-12-18', hostId:'r-morning', recipe, hostStart:470, dayEntry:{ rev:'x', layout:null } }), null)
assert.equal(recipeFill({ uid:'u1', date:'2026-12-18', hostId:'r-morning', recipe, hostStart:null }), null)

// A copy already made on another phone is reused, not added twice.
const made = new Map([[fill.adds[0].id, fill.adds[0]]])
const again = recipeFill({ uid:'u1', date:'2026-12-18', hostId:'r-morning', recipe, hostStart:470, existing:made })
assert.equal(again.adds.length, 1)
assert.equal(again.adds[0].text, 'Walk Prince')
// A copy you already ticked or gave a time means the day is yours: left alone.
const ticked = new Map([[fill.adds[0].id, { ...fill.adds[0], done:true }]])
assert.equal(recipeFill({ uid:'u1', date:'2026-12-18', hostId:'r-morning', recipe, hostStart:470, existing:ticked }), null)

// The filled day reads the same way as a day arranged by hand.
const { value } = proposeDayLayout(null, 'r-morning', null, fill.layout, 'v1')
const key = containerPartKey('2026-12-18')
const layouts = containerLayoutMap({ [key]:{ key, value } })
const rows = [
  { id:'r-morning', recurring:true, block:true, time:'07:50', durationMins:60 },
  ...fill.adds.map(c => ({ ...c })),
]
const day = resolveContainerDay(layouts, '2026-12-18', { rows })
assert.deepEqual(Object.keys(day.hosts), ['r-morning'])
assert.equal(day.where[fill.adds[1].id].start, 480)
// A fixed meeting in the way doesn't undo the block, and isn't moved.
const clash = resolveContainerDay(layouts, '2026-12-18', { rows:[...rows, { id:'m', time:'08:00', durationMins:30, fixed:true }] })
assert.deepEqual(Object.keys(clash.hosts), ['r-morning'])
assert.equal(clash.where.m, undefined)

console.log('containerRecipes: all checks pass')
// A repeating task in a repeating block: it is there as itself, never copied,
// and left out on a day it isn't on.
{
  const { recurringPartKey, recipePart, makeRecipe, recipeFill } = await import('../src/lib/containerRecipes.js')
  const { default: assert } = await import('node:assert/strict')
  const recipe = makeRecipe('2026-12-26', [recipePart(recurringPartKey('r-rise'), { text:'Rise and Shine', durationMins:30 })])
  const day = { uid:'u', date:'2026-12-27', hostId:'h', recipe, hostStart:420 }
  const plan = recipeFill({ ...day, repeats:new Map([['r-rise', { id:'r-rise', time:'07:05', durationMins:30 }]]) })
  assert.deepEqual(plan, { adds:[], layout:{ start:420, parts:[{ id:'r-rise', start:420, dur:30, baseTime:'07:05' }], auto:true } })
  assert.equal(recipeFill(day), null)
}

// Later days look like the one you arranged: Wind down keeps 10:00, not right after the meds.
{
  const { recurringPartKey, recipePart, makeRecipe, recipeFill, sameRecipe } = await import('../src/lib/containerRecipes.js')
  const { default: assert } = await import('node:assert/strict')
  const part = (id, dur, off) => recipePart(recurringPartKey(id), { text:id, durationMins:dur, off })
  const recipe = makeRecipe('2026-12-27', [part('meds', 5, 0), part('wind', 30, 30)])
  const fill = (medsLen, hostStart = 1290) => recipeFill({ uid:'u', date:'2026-12-28', hostId:'h', recipe, hostStart, hostLen:80,
    repeats:new Map([['meds', { id:'meds', time:'21:20', durationMins:medsLen }], ['wind', { id:'wind', time:'22:00', durationMins:30 }]]) }).layout.parts.map(p => [p.id, p.start])
  assert.deepEqual(fill(5), [['meds', 1290], ['wind', 1320]])
  assert.deepEqual(fill(5, 1300), [['meds', 1300], ['wind', 1330]], 'they move with the block')
  assert.deepEqual(fill(45), [['meds', 1290], ['wind', 1335]], 'one that grew never overlaps the next')
  assert.ok(sameRecipe(recipe, makeRecipe('2026-12-29', recipe.parts)) && !sameRecipe(recipe, null) && sameRecipe(null, undefined))
}
