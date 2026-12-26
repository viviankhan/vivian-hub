// Days with no mood logged, worked out from the rest (lib/filled.js). Made-up records only.
import assert from 'node:assert/strict'
import { dayStory, fillDay, levelIn } from '../src/lib/filled.js'
let n = 0; const ok = (name, c) => { assert.ok(c, name); n++; console.log('  ok  ', name) }
const day = (i) => { const d = new Date(2026, 11, 20 - i, 12); return d.toLocaleDateString('en-CA') }, at = (i, h = 20) => new Date(2026, 11, 20 - i, h).getTime(), today = day(0)
// Moods come in runs, and go with the phone and what gets done.
const low = (i) => Math.floor(i / 6) % 2 === 1
const table = Array.from({ length: 60 }, (_, k) => 60 - k).map(i => ({ date: day(i), weekend: false, phone: low(i) ? 300 : 90, wake: low(i) ? 640 : 480, quiet: 480, video: low(i) ? 100 : 10, done: low(i) ? null : 5, mood: low(i) ? 2 : 4, energy: null }))
const without = (i, keep = {}) => table.map(r => r.date === day(i) ? { ...r, mood: null, ...keep } : r)
const t = (i, text, h) => ({ at: at(i, h), text })

ok('what the next check-in says about yesterday', fillDay(day(4), 'mood', { table: [], today, texts: [t(3, 'Doing better. Yesterday was awful, I couldn’t focus.')] })?.v === 1)
ok('with the words it came from', fillDay(day(4), 'mood', { table: [], today, texts: [t(3, 'Doing better. Yesterday was awful.')] }).clues[0].text === 'Yesterday was awful.')
ok('the sentence after it is still about yesterday', fillDay(day(4), 'mood', { table: [], today, texts: [t(3, 'So yesterday happened. I cried a lot.')] })?.v === 2)
ok('until it turns to today', fillDay(day(4), 'mood', { table: [], today, texts: [t(3, 'Yesterday I had class. Today I feel awful.')] }) === null)
ok('the last few days', [4, 5, 6].every(i => fillDay(day(i), 'mood', { table: [], today, texts: [t(3, 'I have felt depressed the last few days.')] })?.v === 2))
ok('a weekday by name', fillDay('2026-12-16', 'mood', { table: [], today, texts: [t(2, 'Wednesday was a great day.')] })?.v === 5)
ok('not a day still to come', fillDay('2026-12-16', 'mood', { table: [], today, texts: [t(2, 'I will have a great day next Wednesday.')] }) === null)
ok('what was written that same day', fillDay(day(4), 'mood', { table: [], today, texts: [t(4, 'I feel so sad.')] })?.v === 2)
ok('“not great” isn’t great, and “not bad” isn’t bad', levelIn('My day was not great') === 2 && levelIn('It was not a bad day') === 3)
ok('someone else’s mood isn’t yours', levelIn('She was sad about my exam') === null && levelIn('The soup was good') === null)
ok('good and awful at once says neither', levelIn('A good day and an awful day') === null)
ok('energy has its own words', fillDay(day(4), 'energy', { table: [], today, texts: [t(3, 'I was exhausted yesterday')] })?.v === 1 && levelIn('I was exhausted', 'mood') === null)
const f = fillDay(day(9), 'mood', { table: without(9), today, texts: [] })
ok('with no words: days like it and the days either side, when both agree', f && Math.round(f.v) === 2 && f.clues.map(c => c.kind).sort().join() === 'like,near')
ok('not when they disagree', fillDay(day(9), 'mood', { table: without(9, { phone: 90, wake: 480, video: 10, done: 5 }), today, texts: [] }) === null)
let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
ok('and not when they wouldn’t have been right before', fillDay(day(9), 'mood', { table: without(9).map(x => x.mood == null ? x : { ...x, mood: 1 + Math.floor(r() * 5) }), today, texts: [] }) === null)
ok('a day you logged is left as you logged it, and today is left open', fillDay(day(9), 'mood', { table, today, texts: [] }) === null && fillDay(today, 'mood', { table, today, texts: [t(0, 'I feel awful')] }) === null)
ok('nothing to go on leaves it empty', fillDay(day(9), 'mood', { table: [], today, texts: [] }) === null)
const d = dayStory(day(9), { table, texts: [t(9, 'A made-up thought')], entries: [{ date: day(9), title: 'Lunch', people: ['Mara'] }, { date: day(8), title: 'Other' }], episodes: [{ effectId: 'm', start: new Date(at(9)).toISOString() }], effects: [{ id: 'm', name: 'Migraine' }] })
ok('a day tells what was recorded, by name', d.did.join() === 'Lunch' && d.people.join() === 'Mara' && d.felt[0].name === 'Migraine' && d.wrote[0].text === 'A made-up thought' && d.phone.way === 'more')
ok('phone time is left out on an ordinary day', dayStory(day(2), { table: table.map(x => ({ ...x, phone: 100 })) }).phone === null)
console.log(`${n} passed`)
