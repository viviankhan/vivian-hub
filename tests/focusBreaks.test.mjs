// Pauses in Focus, on made-up records.
import assert from 'node:assert/strict'
import { mergeRun, breaksIn, workedMins, siteOfTask, focusFacts } from '../src/lib/focusBreaks.js'
import { computeEntries } from '../src/lib/insights.js'
const T = (h, m, d = 27) => new Date(2026, 11, d, h, m).getTime(), iso = (t) => new Date(t).toISOString(), now = T(23, 0)
const run = { startedAt: T(20, 31), endedAt: T(21, 34), pauses: [{ from: T(20, 55), to: T(21, 5) }, { from: T(21, 28), to: T(21, 33) }] }
// Worked time, and pauses only inside the stretch asked about.
assert.equal(workedMins(run, T(20, 31), T(21, 34)), 48)
assert.equal(workedMins(run, T(20, 31), T(21, 0)), 24, 'a pause that runs past the end counts up to it')
assert.equal(workedMins(null, T(20, 31), T(21, 34)), 63)
assert.equal(breaksIn({ pauses: [{ from: 0, to: 9000 }, { from: 5, to: null }, null] }).length, 0, 'a slip of the finger, or one never ended, is no break')
// Nothing kept is lost by a later save, from here or another device.
const m = mergeRun(run, { startedAt: T(21, 40), pauses: [{ from: T(21, 50), to: T(21, 55) }] })
assert.deepEqual([m.pauses.length, m.startedAt, m.endedAt], [3, T(20, 31), T(21, 34)])
assert.deepEqual(mergeRun(run, run), mergeRun(null, run), 'the same again changes nothing')
// Which site a task is named for.
assert.equal(siteOfTask('Khan Academy MCAT Prep'), 'Khan Academy')
for (const t of ['MCAT study', 'Dinner with Max', 'Bloom dev', 'x', '']) assert.equal(siteOfTask(t), null, t)
// Insights counts what was worked, and a double check-off once.
const c = { id: 'k', date: '2026-12-27', time: '20:31', durationMins: 63, text: 'Khan Academy MCAT Prep', cat: 'study' }
const rep = { id: 'r', title: 'Reading', durationMins: 30, time: '09:00' }
const log = [{ storageKey: 'k', date: '2026-12-27', label: 'Khan Academy MCAT Prep', ts: iso(T(21, 34)) }, { storageKey: 'k', date: '2026-12-27', label: 'Khan Academy MCAT Prep', ts: iso(T(21, 34)) }, { storageKey: '2026-12-26_r', date: '2026-12-26', label: 'Reading', ts: iso(T(9, 45, 26)) }, { storageKey: '2026-12-27_r', date: '2026-12-27', label: 'Reading', ts: iso(T(9, 45)) }]
const runs = { '2026-12-27:k': run, '2026-12-26:r': { startedAt: T(9, 0, 26), endedAt: T(9, 45, 26), mins: 45, pauses: [{ from: T(9, 10, 26), to: T(9, 20, 26) }] } }
const entries = computeEntries({ log, commitments: [c], recurringTasks: [rep], focusRuns: runs })
assert.deepEqual(entries.map(e => [e.title, e.mins]), [['Khan Academy MCAT Prep', 48], ['Reading', 35], ['Reading', 30]])
assert.deepEqual(computeEntries({ log, commitments: [c], recurringTasks: [rep] }).map(e => e.mins), [63, 30, 30], 'with no pauses kept, as before')
// The site through the task, and what was on around the pauses. Spotify is always on, so it isn't said.
const webRows = []
const put = (h, mi, ...roots) => roots.forEach(root => webRows.push({ bucket: iso(T(h, mi)), root, n: 1, device: 'Laptop' }))
for (let i = 0; i < 13; i++) put(20, 30 + i * 5, 'spotify.com', ...(i % 2 ? ['kastatic.org'] : i === 4 ? ['youtube-nocookie.com', 'youtube.com'] : ['youtube-nocookie.com', 'googlevideo.com']))
put(20, 55, 'chatgpt.com', 'youtube.com'); put(21, 25, 'youtube.com'); put(21, 0, 'chatgpt.com', 'attn.tv', 'facebook.com', 'facebook.net'); put(21, 30, 'chatgpt.com', 'facebook.com', 'facebook.net')
const f = focusFacts({ runs, entries, webRows, now })
assert.match(f.site.head, /^Khan Academy was on your laptop for about 60 of the 63 minutes of Khan Academy MCAT Prep\.$/)
assert.match(f.site.sub, /likely but not certain/)
assert.match(f.breaks.head, /^You paused 3 times across 2 tasks in Focus, about 8 minutes each\.$/)
assert.match(f.breaks.also, /ChatGPT \(2 of 3\)/); assert.doesNotMatch(f.breaks.also, /Spotify|Facebook|attn|YouTube/)
assert.deepEqual(focusFacts({ runs: { a: { pauses: [{ from: T(9, 0), to: T(9, 9) }] } }, entries: [], now }), {}, 'too few to say anything')
assert.equal(focusFacts({ entries, webRows: webRows.filter(r => !/kastatic/.test(r.root)), now }).site, undefined, 'video alone is never taken for Khan Academy')
console.log('Focus breaks: all passed')
