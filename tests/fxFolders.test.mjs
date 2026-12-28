// Folders for conditions: filled by hand, what was logged untouched, and no bubble ever left out.
import assert from 'node:assert/strict'
import { bubblesOf, fillFolder, foldersOf, layOut, loggedDays, nameFor, putIn, renameFolder, suggestFor } from '../src/lib/fxFolders.js'
import { makeEffect } from '../src/lib/wellness.js'

// Made-up conditions, none of them anyone's.
const red = '#C97A6D', fx = (id, name, color = '#89B0AE') => ({ id, name, color, icon: 'flame', kind: 'physical' })
const list = [fx('head', 'Headache'), fx('queasy', 'Queasy'), fx('knee', 'Sore knee', red), fx('tired', 'Tired'), fx('gassy', 'Gassy'), fx('wrist', 'Stiff wrist', red), fx('hip', 'Hip cramp', red), fx('reflux', 'Reflux'), fx('should', 'Sore shoulder', '#B5838D'), fx('odd', 'Bad flare', red), fx('energ', 'Energized')]

assert.deepEqual(foldersOf(list), [], 'no folders until one is made')
assert.deepEqual(suggestFor('Joints', list).sort(), ['knee', 'wrist', 'hip', 'should', 'odd'].sort(), 'aches, joints, and what shares their color')
assert.deepEqual(suggestFor('Stomach', list), ['queasy', 'gassy', 'reflux'])
assert.deepEqual(suggestFor('Tuesday', list), [], 'a name it can’t place ticks nothing')
assert.equal(nameFor([fx('a', 'Sore knee'), fx('b', 'Hip cramp')], []), 'Aches'); assert.equal(nameFor([fx('a', 'Sore knee'), fx('b', 'Tired')], ['folder']), 'Folder 2')
let l = fillFolder(list, 'Joints', ['knee', 'wrist'])
assert.deepEqual(foldersOf(l), ['Joints'])
assert.ok(!suggestFor('Aches', l).includes('knee'), 'never one already in a folder')
l = fillFolder(l, 'Joints', ['wrist', 'should'])
assert.deepEqual(l.filter(f => f.folder).map(f => f.id), ['wrist', 'should'], 'unticked comes out')
assert.deepEqual(putIn(l, ['wrist', 'should'], null), list, 'everything out is as it was')
assert.deepEqual(foldersOf(renameFolder(putIn(l, ['queasy'], 'Gut'), 'Gut', 'joints')), ['Joints'], 'the same name is the same folder')
assert.deepEqual(renameFolder(l, 'Joints', null), list)
assert.equal(makeEffect({ name: 'x', folder: 'Joints' }).folder, 'Joints')
assert.ok(!('folder' in makeEffect({ name: 'x' })))

const at = (d, h) => new Date(2026, 11, d, h).toISOString(), ep = (effectId, d, d2 = d) => ({ id: effectId + d, effectId, start: at(d, 9), end: at(d2, 11) })
const days = loggedDays(l, [ep('wrist', 20), ep('wrist', 20), ep('wrist', 22, 24), ep('should', 24), ep('should', 25), { ...ep('head', 1), start: '2026-10-01T09:00:00Z', end: '2026-10-01T10:00:00Z' }], '2026-12-27')
assert.equal(days.get('wrist').size, 4); assert.equal(days.get('head').size, 0, 'over 28 days ago')
const b = bubblesOf(l, days, { add: true })
assert.equal(b[0].n, 5, 'a folder counts a day once'); assert.equal(b[0].size, 1); assert.equal(b.length, 1 + 9 + 1)
for (const n of [1, 5, 17, 40]) for (const w of [260, 354]) {
  const many = bubblesOf(Array.from({ length: n }, (_, i) => fx('f' + i, i % 3 ? 'Something with a long name' : 'Short')), new Map(), { add: true }), t = Date.now(), { placed, h } = layOut(many, w)
  assert.equal(placed.length, many.length, `all ${n} at ${w}`)
  assert.ok(placed.every(p => p.x - p.w / 2 >= 0 && p.x + p.w / 2 <= w && p.y + p.h / 2 <= h && p.h >= 44))
  if (process.env.SHOW) console.log(n, w, h, Date.now() - t, 'ms')
}

// Feelings are pills, with no folders. Adding or removing one keeps everything else that was saved.
import { emotionEdits, emotionMeta, registerEmotionPrefs, selectableEmotions } from '../src/lib/wellness.js'
let prefs = { custom: [{ id: 'emo-a', name: 'Dread', color: '#123456' }], hidden: ['disgust'], folders: { hope: 'A' } }
const edits = () => { registerEmotionPrefs(prefs); return emotionEdits(prefs, selectableEmotions(), p => { prefs = p }) }
edits().onAddEmotion('Panic', '#abcdef'); assert.equal(prefs.custom.length, 2)
edits().onAddEmotion('panic'); assert.equal(prefs.custom.length, 2, 'the same name is not added twice')
edits().onDeleteEmotion('anxiety'); edits(); assert.ok(!selectableEmotions().some(e => e.id === 'anxiety')); assert.equal(emotionMeta('anxiety').name, 'Anxiety', 'what was tagged still reads back')
assert.deepEqual(prefs.hidden, ['disgust', 'anxiety']); assert.deepEqual(prefs.folders, { hope: 'A' })
assert.deepEqual(emotionEdits(prefs, [], undefined), {})
console.log('fxFolders: ok')
