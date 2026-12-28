// Folders for conditions: filled by hand, what was logged untouched, and no bubble ever left out.
import assert from 'node:assert/strict'
import { bubblesOf, fillFolder, foldersBack, foldersOf, layOut, loggedDays, nameFor, putIn, renameFolder, suggestFor } from '../src/lib/fxFolders.js'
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

// Feelings use the same folders, kept beside the list so nothing tagged changes.
import { FEELING_KINDS, feelingDays } from '../src/lib/fxFolders.js'
import { emotionEdits, emotionMeta, registerEmotionPrefs, selectableEmotions } from '../src/lib/wellness.js'
import { merge3 } from '../src/lib/merge3.js'
let prefs = { custom: [{ id: 'emo-a', name: 'Dread', color: '#123456' }], hidden: ['disgust'] }
const edits = () => { registerEmotionPrefs(prefs); return emotionEdits(prefs, selectableEmotions(), p => { prefs = p; registerEmotionPrefs(p) }) }, ids = n => selectableEmotions().filter(e => e.folder === n).map(e => e.id)
edits(); const worry = suggestFor('Worries', selectableEmotions(), FEELING_KINDS)
assert.deepEqual(worry.sort(), ['anxiety', 'emo-a', 'overwhelm'])
assert.equal(nameFor(selectableEmotions().filter(e => ['hope', 'pride'].includes(e.id)), [], FEELING_KINDS), 'Good')
edits().onEditEmotions(l => fillFolder(l, 'Worries', worry))
assert.deepEqual(ids('Worries').sort(), worry); assert.deepEqual(prefs.hidden, ['disgust']); assert.ok(!('folder' in prefs.custom[0]))
edits().onAddEmotion('Panic', '#abcdef', 'Worries'); assert.equal(ids('Worries').length, 4)
edits().onAddEmotion('panic'); assert.equal(prefs.custom.length, 2, 'the same name is not added twice')
edits().onDeleteEmotion('anxiety'); assert.ok(!ids('Worries').includes('anxiety')); assert.equal(emotionMeta('anxiety').name, 'Anxiety', 'what was tagged still reads back')
edits().onEditEmotions(l => renameFolder(l, 'Worries', null)); assert.deepEqual(ids('Worries'), []); assert.equal(prefs.custom.length, 2)
assert.deepEqual(emotionEdits(prefs, [], undefined), {})
assert.deepEqual(merge3({ custom: [], hidden: [] }, { custom: [], hidden: [], folders: { hope: 'A' } }, { custom: [], hidden: ['x'] }), { custom: [], hidden: ['x'], folders: { hope: 'A' } }, 'another device’s change is kept')
const fd = feelingDays([{ id: 'hope' }, { id: 'anger' }], [{ date: '2026-12-26', mood: 5, emotions: ['hope'] }, { date: '2026-12-26', mood: 4, emotions: ['hope'] }, { date: '2026-12-20', mood: 3, emotions: ['hope', 'gone'] }, { date: '2026-10-01', mood: 1, emotions: ['anger'] }], '2026-12-27')
assert.equal(fd.get('hope').size, 2); assert.equal(fd.get('anger').size, 0)
console.log('fxFolders: ok')

// Feelings' folders that were lost come back from earlier copies, and what was grouped since wins.
const lost = [{ folders: {} }, { folders: { a: 'Low', b: 'Low', c: 'Low', d: 'Worry', gone: 'Low' } }, { folders: { a: 'Old', e: 'Bright' } }, null]
assert.deepEqual(foldersBack({ folders: {}, hidden: ['gone'] }, lost), { a: 'Low', b: 'Low', c: 'Low', d: 'Worry', e: 'Bright' })
assert.deepEqual(foldersBack({ folders: { a: 'Gloomy', b: 'Gloomy' }, hidden: ['gone'] }, lost), { c: 'Gloomy', d: 'Worry', e: 'Bright' }, 'a folder remade under a new name')
assert.deepEqual(foldersBack({ folders: { a: 'x' } }, []), {})
