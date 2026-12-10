// How long a task waited in the Inbox, and the celebration for one that waited
// a while (src/lib/inboxWait.js); the assistant putting tasks in the Inbox
// when asked (src/lib/parseEvent.js: markInboxAsks).
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { inboxSinceOnChange, inboxDaysWaited, inboxCheer, INBOX_CHEER_DAYS } from '../src/lib/inboxWait.js'

const now = Date.parse('2026-12-09T17:00:00Z')
const nowIso = new Date(now).toISOString()

// When the wait starts and how it is kept.
assert.deepEqual(inboxSinceOnChange({ date: null, createdAt: '2026-12-01T10:00:00Z' }, {}, { date: '2026-12-09' }, nowIso), { inboxSince: '2026-12-01T10:00:00Z', inboxLeft: nowIso }, 'scheduled from the Inbox: keeps when it was made, and when it left')
assert.deepEqual(inboxSinceOnChange({ date: null, createdAt: '2026-12-01T10:00:00Z' }, { inboxSince: '2026-11-20T00:00:00Z' }, { date: '2026-12-09' }, nowIso), { inboxSince: '2026-11-20T00:00:00Z', inboxLeft: nowIso }, 'an earlier start in meta wins')
assert.deepEqual(inboxSinceOnChange({ date: '2026-12-09' }, { inboxSince: '2026-11-20T00:00:00Z', inboxLeft: '2026-11-21T00:00:00Z' }, { date: null }, nowIso), { inboxSince: nowIso, inboxLeft: null }, 'taken off its day: a new wait starts now')
assert.equal(inboxSinceOnChange({ date: '2026-12-09' }, {}, { date: '2026-12-10' }, nowIso), undefined, 'moved day to day: no change')
assert.equal(inboxSinceOnChange({ date: null }, {}, { text: 'x' }, nowIso), undefined, 'no date in the change: no change')

// Days waited.
assert.equal(inboxDaysWaited({ date: null, createdAt: '2026-12-01T17:00:00Z' }, {}, now), 8, 'still in the Inbox: up to now')
assert.equal(inboxDaysWaited({ date: '2026-12-09', createdAt: '2026-12-01T17:00:00Z' }, {}, now), null, 'a task made with a day never waited')
assert.equal(inboxDaysWaited({ date: '2026-12-09' }, { inboxSince: '2026-12-02T17:00:00Z', inboxLeft: '2026-12-08T17:00:00Z' }, now), 6, 'scheduled later: counts up to when it was scheduled')
assert.equal(inboxDaysWaited({ date: '2026-12-09' }, { inboxSince: '2026-12-02T17:00:00Z' }, now), null, 'when it left is not known: no count rather than a guess')
assert.equal(inboxDaysWaited(null, {}, now), null)
// ChatGPT's case (#20): in the Inbox 9 to 10 AM, scheduled, checked off eight days later.
{
  const made = '2026-12-01T09:00:00Z', left = '2026-12-01T10:00:00Z'
  const patch = inboxSinceOnChange({ date: null, createdAt: made }, {}, { date: '2026-12-09' }, left)
  assert.equal(inboxDaysWaited({ date: '2026-12-09', createdAt: made }, patch, now), 0, 'an hour in the Inbox is not eight days')
  assert.equal(inboxCheer({ text: 'File notes', date: '2026-12-09', createdAt: made }, patch, now), null)
  // Back in the Inbox later: the new wait starts then.
  const back = inboxSinceOnChange({ date: '2026-12-09' }, patch, { date: null }, '2026-12-05T17:00:00Z')
  assert.equal(inboxDaysWaited({ date: null, createdAt: made }, { ...patch, ...back }, now), 4, 'counts from when it went back')
}

// The celebration.
assert.equal(inboxCheer({ text: 'Refill LN2', date: null, createdAt: '2026-12-08T17:00:00Z' }, {}, now), null, 'one day is not a while')
const c = inboxCheer({ text: 'Refill LN2', date: null, createdAt: new Date(now - INBOX_CHEER_DAYS * 86400000).toISOString() }, {}, now)
assert.deepEqual(c, { title: 'Refill LN2', days: INBOX_CHEER_DAYS, line: `Done after ${INBOX_CHEER_DAYS} days in your Inbox.` })

// The assistant: "make it an inbox/saved task".
const here = dirname(fileURLToPath(import.meta.url))
const shim = resolve(here, '.parseEvent.inbox.shim.mjs')
writeFileSync(shim, readFileSync(resolve(here, '../src/lib/parseEvent.js'), 'utf8')
  .replace(/import\.meta\.env\.VITE_SUPABASE_URL/g, '""')
  .replace(/import\.meta\.env\.VITE_SUPABASE_ANON_KEY/g, '""'))
const P = await import(shim)
const ask = 'I need to refill LN2 and flush eyes washes tomorrow. No time yet but make it a 20 minute inbox/saved task.'
const planned = [
  { kind: 'create', title: 'Refill LN2', date: '2026-12-10', time: '', durationMins: 20, description: '' },
  { kind: 'create', title: 'Flush eyewashes', date: '2026-12-10', time: '', durationMins: 20, description: 'Both stations' },
]
const out = P.readPlan(200, { summary: 's', actions: planned }, { command: ask, day: '2026-12-09' }).actions
assert.deepEqual(out.map(a => [a.inbox, a.date, a.time, a.durationMins]), [[true, '', '', 20], [true, '', '', 20]], 'both go to the Inbox, 20 minutes each')
assert.equal(out[0].description, 'For Thu, Dec 10.', 'the day she named is kept in the notes')
assert.equal(out[0].forDate, '2026-12-10', 'and kept with its year, for scheduling it')
assert.equal(out[1].description, 'For Thu, Dec 10. Both stations')
assert.ok(out.every(a => !a.needsDate), 'nothing is flagged as missing a date')

// Already marked by the function: left in the Inbox, notes not doubled.
const fromFn = P.readPlan(200, { actions: [{ kind: 'create', title: 'Refill LN2', inbox: true, date: '', time: '', durationMins: 20, description: 'For Thu, Dec 10.' }] }, { command: 'add refill LN2', day: '2026-12-09' }).actions
assert.equal(fromFn[0].inbox, true); assert.equal(fromFn[0].description, 'For Thu, Dec 10.')

// Not asked for: a day with no time stays on that day.
const plain = P.readPlan(200, { actions: [planned[0]] }, { command: 'refill LN2 tomorrow, no time yet', day: '2026-12-09' }).actions
assert.equal(plain[0].inbox, undefined); assert.equal(plain[0].date, '2026-12-10')
// Asked, but something with a time or a repeat stays where it was planned.
const timed = P.markInboxAsks([{ kind: 'create', title: 'Seminar', date: '2026-12-10', time: '12:00' }, { kind: 'create', title: 'Gym', date: '2026-12-10', repeat: { freq: 'weekly' } }], 'put the LN2 refill in my inbox')
assert.deepEqual(timed.map(a => a.inbox), [undefined, undefined])
assert.equal(P.INBOX_WORDS.test('put it into the inbox'), true)
assert.equal(P.INBOX_WORDS.test('no day yet'), true)
assert.equal(P.INBOX_WORDS.test('what is in my email'), false)

console.log('inboxWait: ok')

// Decided task by task (ChatGPT, #20).
{
  const two = [
    { kind: 'create', title: 'File notes', date: '', time: '', durationMins: 15 },
    { kind: 'create', title: 'Read chapter', date: '2026-12-10', time: '', durationMins: 30 },
  ]
  const r = P.markInboxAsks(two, 'Put File notes in my inbox, and add Read chapter to tomorrow without a time')
  assert.deepEqual(r.map(a => [a.title, !!a.inbox, a.date]), [['File notes', true, ''], ['Read chapter', false, '2026-12-10']], 'only File notes goes to the Inbox; Read chapter stays on tomorrow')
  // The function marked an Inbox task that has a time she gave: the time is kept.
  const t = P.markInboxAsks([{ kind: 'create', title: 'Call lab', inbox: true, date: '2026-12-10', time: '14:00' }], 'call lab tomorrow at 2, inbox it')
  assert.deepEqual([t[0].inbox, t[0].date, t[0].time], [undefined, '2026-12-10', '14:00'], 'an explicit time is never erased')
  // Can't tell which task the Inbox part is about: the review asks.
  const u = P.markInboxAsks([
    { kind: 'create', title: 'Refill LN2', date: '2026-12-10', time: '' },
    { kind: 'create', title: 'Order gloves', date: '2026-12-10', time: '' },
  ], 'Refill LN2 inbox task, and the tips tomorrow')
  assert.deepEqual(u.map(a => [!!a.inbox, !!a.inboxUnsure]), [[true, false], [false, true]], 'a task no part names is asked about, not moved')
}

// Titles that share words are told apart (ChatGPT, #22).
{
  const two = [
    { kind: 'create', title: 'Read chapter 1', date: '2026-12-10', time: '' },
    { kind: 'create', title: 'Read chapter 2', date: '2026-12-10', time: '' },
  ]
  const r = P.markInboxAsks(two, 'Put Read chapter 1 in my inbox, and add Read chapter 2 to tomorrow')
  assert.deepEqual(r.map(a => [a.title, !!a.inbox, a.date, !!a.inboxUnsure]), [['Read chapter 1', true, '', false], ['Read chapter 2', false, '2026-12-10', false]], 'only chapter 1 goes to the Inbox')
  const tie = P.markInboxAsks(two, 'Put read chapter in my inbox')
  assert.deepEqual(tie.map(a => [!!a.inbox, !!a.inboxUnsure]), [[false, true], [false, true]], 'a part that matches both equally: ask about each')
}

// "Saved task" alone may mean a reusable copy: it asks instead (ChatGPT, #22).
{
  const r = P.markInboxAsks([{ kind: 'create', title: 'Bus ride', date: '2026-12-10', time: '' }], 'make bus ride a saved task')
  assert.deepEqual([!!r[0].inbox, !!r[0].inboxUnsure, r[0].date], [false, true, '2026-12-10'], 'asks, and keeps the day it proposed')
}

// What the deployed function sends (Codex, on af05b41): inbox:true, date "",
// the day only in the notes. The day is read back with its year, against the
// day of the request.
{
  const server = (cmd, extra = {}) => P.readPlan(200, { actions: [{ kind: 'create', title: 'Refill LN2', inbox: true, date: '', time: '', durationMins: 20, description: 'For Thu, Dec 10.', ...extra }] }, { command: cmd, day: '2026-12-09' }).actions[0]
  const a = server('make refill LN2 an inbox task for tomorrow')
  assert.deepEqual([a.inbox, a.date, a.forDate, a.description], [true, '', '2026-12-10', 'For Thu, Dec 10.'], 'the day asked for is kept, with its year')
  const nye = P.readPlan(200, { actions: [{ kind: 'create', title: 'Toast', inbox: true, date: '', time: '', description: 'For Fri, Jan 1.' }] }, { command: 'inbox task for new year', day: '2026-12-30' }).actions[0]
  assert.equal(nye.forDate, '2027-01-01', 'across the new year')
  // A newer function sends forDate itself.
  assert.equal(server('inbox task tomorrow', { forDate: '2026-12-10', description: 'For Thu, Dec 10.' }).forDate, '2026-12-10')
  // Flagged by the function, but only "saved task" was said: ask, offering the day.
  const b = server('make refill LN2 a saved task for tomorrow')
  assert.deepEqual([!!b.inbox, !!b.inboxUnsure, b.date], [false, true, '2026-12-10'], 'asks instead of moving it, with the day on "Add to schedule"')
  // "inbox/saved" is sure.
  assert.equal(server('make it a 20 minute inbox/saved task').inbox, true)
}

// Both marked by the function, one asked for clearly, one only as a "saved task" (Codex).
{
  const r = P.readPlan(200, { actions: [
    { kind: 'create', title: 'File notes', inbox: true, date: '', time: '', description: '' },
    { kind: 'create', title: 'Bus ride', inbox: true, date: '', time: '', description: '' },
  ] }, { command: 'Put File notes in my inbox, and make Bus ride a saved task', day: '2026-12-09' }).actions
  assert.deepEqual(r.map(a => [a.title, !!a.inbox, !!a.inboxUnsure]), [['File notes', true, false], ['Bus ride', false, true]], 'each by its own part')
}
