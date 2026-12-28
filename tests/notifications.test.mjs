// A reminder must arrive at its moment — or not at all.
//
// Bloom catches reminders up when it's reopened, so one whose moment passed
// while the app was closed isn't lost. That catch-up used to have no upper
// bound for an end-of-task alert: a task that ran 1:30–2:00 PM would pop
// "finishing now — time to wrap up" at 4:23 PM, whenever the app next opened.
// This pins the rule that replaced it: a reminder that names a moment already
// gone stays quiet, while one that still points at something ahead is kept.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = fileURLToPath(new URL('..', import.meta.url))

// ── Browser stand-ins ──────────────────────────────────────────
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
}
// Notifications this run has actually shown, newest last.
const shown = []
function FakeNotification(title, options) { shown.push({ title, body: options?.body }) }
FakeNotification.permission = 'granted'
globalThis.Notification = FakeNotification
globalThis.window = { Notification: FakeNotification, addEventListener: () => {}, dispatchEvent: () => true }
globalThis.document = { visibilityState: 'hidden', addEventListener: () => {} }
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })

// A clock we control, and timers we hold rather than run — so a "timer" can be
// made to come back late, the way a device that slept through one does.
let NOW = 0
Date.now = () => NOW
const pending = []
globalThis.setTimeout = (fn, ms) => { pending.push({ fn, at: NOW + ms }); return pending.length }
globalThis.clearTimeout = () => {}

// notifications.js is source Vite normally transforms (import.meta.env). Rewrite
// just that, and the relative import that a file in tests/ can't resolve.
const src = readFileSync(resolve(REPO, 'src/lib/notifications.js'), 'utf8')
  .replace('import.meta.env.BASE_URL', JSON.stringify('/'))
  .replace("from './sounds.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/sounds.js'))}`)
  .replace("from './medCheck.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/medCheck.js'))}`)
const shimPath = resolve(here, '.notifications.shim.mjs')
writeFileSync(shimPath, src)
const N = await import(shimPath)

let pass = 0, fail = 0
const ok = (name, cond) => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name) } }

// ── Fixtures ───────────────────────────────────────────────────
const DAY = '2026-09-11'
const at = (h, m) => new Date(2026, 8, 11, h, m, 0, 0).getTime()
const MIN = 60 * 1000

// One 30-minute task, 1:30–2:00 PM, with both an hour-before lead and an
// end-of-task alert turned on.
const task = (over = {}) => ({ id: 't1', text: 'Kay and Felix', date: DAY, time: '13:30', durationMins: 30, ...over })

function reset(leads = [60, 'end']) {
  store.clear()
  shown.length = 0
  pending.length = 0
  N.saveSettings({ enabled: true, leads })
}
const titles = () => shown.map(s => s.title)
// Run every timer that would have gone off by now, in order.
function runDueTimers() {
  const due = pending.filter(t => t.at <= NOW)
  pending.length = 0
  for (const t of due) t.fn()
}

// ── The reported bug ───────────────────────────────────────────
console.log('\n— reopening hours after a task ended —')
reset()
NOW = at(16, 23)                      // the app is opened at 4:23 PM
N.syncReminders([], [task()], [])
ok('no "finishing now" for a task that ended at 2:00', shown.length === 0)

NOW = at(16, 24)
N.syncReminders([], [task()], [])
ok('and it stays quiet on the next sync too', shown.length === 0)

console.log('\n— reopening just after it ended —')
reset()
NOW = at(14, 2)                       // two minutes past the end
N.syncReminders([], [task()], [])
ok('the end alert still catches up', titles().join('|') === 'Kay and Felix finishing now')
ok('and it says what it is for', shown[0].body === 'Time to wrap up.')

console.log('\n— on time, through a live timer —')
reset()
NOW = at(13, 45)                      // open mid-task, end still ahead
N.syncReminders([], [task()], [])
ok('nothing fires yet', shown.length === 0)
ok('the end alert is armed for 2:00', pending.some(t => t.at === at(14, 0)))
NOW = at(14, 0)
runDueTimers()
ok('and it arrives at the end', titles().join('|') === 'Kay and Felix finishing now')

console.log('\n— a timer the device slept through —')
reset()
NOW = at(13, 45)
N.syncReminders([], [task()], [])
NOW = at(16, 23)                      // the timer comes back hours late
runDueTimers()
ok('a drifted timer delivers nothing', shown.length === 0)

// ── What catch-up is for, and must keep doing ──────────────────
console.log('\n— a lead reminder for something still ahead —')
reset([60])
NOW = at(13, 10)                      // the 12:30 "1 hour before" moment is past
N.syncReminders([], [task()], [])
ok('it still fires, re-worded for the real gap', titles().join('|') === 'Kay and Felix in 20 min')

console.log('\n— a lead reminder for something already started —')
reset([60])
NOW = at(13, 45)
N.syncReminders([], [task()], [])
ok('nothing, the task is underway', shown.length === 0)

// ── An item that leaves the schedule and comes back ────────────
console.log('\n— un-checking a task whose alert already fired —')
reset([60])
NOW = at(13, 10)
N.syncReminders([], [task()], [])
ok('the lead reminder fires once', shown.length === 1)
NOW = at(13, 12)
N.syncReminders([], [task({ done: true })], [])   // checked off: drops out
NOW = at(13, 14)
N.syncReminders([], [task()], [])                 // un-checked: back again
ok('it does not fire a second time on its return', shown.length === 1)

// ── Nothing fires when reminders are off ───────────────────────
console.log('\n— reminders turned off —')
reset()
N.saveSettings({ enabled: false })
NOW = at(14, 2)
N.syncReminders([], [task()], [])
ok('silent', shown.length === 0)

// ── The cloud queue only carries what is still ahead ───────────
console.log('\n— the background push queue —')
reset()
NOW = at(13, 45)
const queued = N.buildScheduledPushes([], [task()], [])
ok('the end alert is queued for its moment', queued.some(q => q.tag === 't1:end' && new Date(q.at).getTime() === at(14, 0)))
NOW = at(16, 23)
ok('and nothing past is queued at all', N.buildScheduledPushes([], [task()], []).length === 0)

// A med with no answer gets "Did you take it?" 30 min after its time; once
// answered (App stops flagging it) the follow-up is gone.
console.log('\n— did you take your meds? —')
reset()
NOW = at(7, 0)
const med = (medCheck) => ({ id: 'rec:r-med@D', leadId: 'r-med', date: DAY, time: '08:00', text: 'Morning meds', medCheck })
const mq = N.buildScheduledPushes([], [], [med(true)])
const check = mq.find(q => q.tag === 'rec:r-med@D:medcheck')
ok('a follow-up is queued for 30 min after the dose', !!check && new Date(check.at).getTime() === at(8, 30))
ok('it asks the question', check && check.title === 'Did you take Morning meds?')
ok('answered: no follow-up', !N.buildScheduledPushes([], [], [med(false)]).some(q => q.tag.endsWith(':medcheck')))
ok('ordinary tasks get none', !N.buildScheduledPushes([], [], [{ ...med(undefined), id: 'rec:r-x@D', leadId: 'r-x' }]).some(q => q.tag.endsWith(':medcheck')))

// "Remind me when I get home, or at 8 PM if I'm already home": no lead alerts,
// two linked rows for the cloud — one at 8 PM that needs you home, one that
// waits for you to get home until the day ends.
console.log('\n— reminded on arrival —')
reset()
NOW = at(7, 0)
const HOME = { name: 'Home, Rochester', lat: 45.4217, lng: -87.8744, radius: null }
const mtx = (extra = {}) => ({ id: 'rec:r-mtx@D', leadId: 'r-mtx', date: DAY, time: '20:00', text: 'Zentrol', arrive: { place: HOME, notBefore: null }, ...extra })
const aq = N.buildScheduledPushes([], [], [mtx()])
const atRow = aq.find(q => q.tag === 'rec:r-mtx@D:at'), arrRow = aq.find(q => q.tag === 'rec:r-mtx@D:arrive')
ok('no 15/5-minute alerts', !aq.some(q => /in \d+ min|starting now/.test(q.title)))
ok('a row at 8 PM that needs you home', atRow && atRow.kind === 'time' && new Date(atRow.at).getTime() === at(20, 0) && atRow.place?.lat === 45.4217)
ok('a row waiting for you to get home, from 8 PM to midnight', arrRow && arrRow.kind === 'arrive' && new Date(arrRow.at).getTime() === at(20, 0) && new Date(arrRow.until).getTime() === at(23, 59) + 59000)
ok('the two are a pair', atRow && arrRow && atRow.grp === arrRow.grp && atRow.grp === 'rec:r-mtx@D')
ok('they say where', arrRow && arrRow.title === 'Zentrol' && arrRow.body === 'You just got to Home.')
NOW = at(4, 0)
const clock = N.buildScheduledPushes([], [], [mtx({ id: 'rec:r-clock@D', text: 'Clock In', time: '09:30', arrive: { place: { name: 'Harborview Building', lat: 45.3936, lng: -87.8486 }, notBefore: '05:00' } })])
ok('"not before" opens the wait earlier (clock in on arrival at 8:30)', new Date(clock.find(q => q.kind === 'arrive').at).getTime() === at(5, 0))
ok('ordinary rows say they are time rows', N.buildScheduledPushes([], [task({ time: '13:30' })], []).every(q => q.kind === 'time' && q.place === null))

console.log('\n— the installed worker receives an older Good morning push —')
const listeners = {}
const workerShown = []
const workerMessages = []
const workerOpened = []
let workerWindow = null
runInNewContext(readFileSync(resolve(REPO, 'public/sw.js'), 'utf8'), {
  URL,
  self: {
    location: 'https://fixture.example/bloom/sw.js',
    addEventListener: (name, listener) => { listeners[name] = listener },
    registration: { showNotification: async (title, options) => { workerShown.push({ title, options }) } },
    clients: {
      matchAll: async () => workerWindow ? [workerWindow] : [],
      openWindow: async url => { workerOpened.push(url) },
    },
  },
})
const workerEvent = async (kind, event) => {
  let pending
  listeners[kind]({ ...event, waitUntil: p => { pending = p } })
  await pending
}
const legacyMorning = {
  title: 'Good morning',
  body: 'Ten quiet minutes with your mantra, whenever you’re ready.',
  tag: 'bloom-morning',
  url: './?morning=1',
}
await workerEvent('push', { data: { json: () => legacyMorning } })
const greeting = workerShown.at(-1)
ok('legacy Good morning push says what opens now and preserves the tag and URL',
  greeting.title === 'Good morning' && greeting.options.body === 'Today’s weather and plan are ready.' &&
  greeting.options.tag === legacyMorning.tag && greeting.options.data.url === legacyMorning.url)
await workerEvent('push', { data: { json: () => ({ ...legacyMorning, body:'New affirmation' }) } })
ok('new morning text is not overwritten', workerShown.at(-1).options.body === 'New affirmation')
await workerEvent('push', { data: { json: () => ({ ...legacyMorning, tag:'another-reminder' }) } })
ok('same text in a different reminder is preserved', workerShown.at(-1).options.body === legacyMorning.body)
await workerEvent('push', { data: { json: () => ({ ...legacyMorning, url:'./?checkin=1' }) } })
ok('an unrelated deep link does not trigger the rewrite', workerShown.at(-1).options.body === legacyMorning.body)
let focused = false
workerWindow = { postMessage: x => workerMessages.push(x), focus: () => { focused = true } }
await workerEvent('notificationclick', { notification: { data:greeting.options.data, close() {} } })
ok('a tap focuses the open app and forwards its original link',
  focused && workerMessages[0]?.type === 'notification-click' && workerMessages[0]?.url === legacyMorning.url)
workerWindow = null
await workerEvent('notificationclick', { notification: { data:greeting.options.data, close() {} } })
ok('a tap opens the original link if the app is closed', workerOpened[0] === legacyMorning.url)

// A repeating task has an end too. App.jsx once left its length out, so "at the
// end" never came for any of them (Vivian, 2026-12-26).
NOW = at(12, 0)
localStorage.setItem('bloom_default_alerts', JSON.stringify([15, 5, 0, 'end']))
const rep = { id: `rec:r-1@${DAY}`, leadId: 'r-1', date: DAY, time: '21:52', text: 'Wind down', durationMins: 30, arrive: null }
const repQueued = N.buildScheduledPushes([], [], [rep])
ok('a repeating task queues its start alerts and its end', repQueued.length === 4 &&
  Date.parse(repQueued.find(q => q.tag.endsWith(':end'))?.at) === at(22, 22))
const app = readFileSync(resolve(REPO, 'src/App.jsx'), 'utf8')
const list = app.slice(app.indexOf('const recurringReminderItems'), app.indexOf('"Did you take your meds?"'))
ok('App hands over the length, and follows the block it is in', /durationMins:/.test(list) && /partDays, containerDayFor\]/.test(list))

// ── You're in the middle of something (Dec 28) ─────────────────
// Rise and Shine 7:04 for 22 min, Walk Prince 7:19, Lab meeting 8:30 (pinned).
// Focus is timing Rise and Shine. "Walk Prince in 15 min", "in 5 min",
// "starting now" and "Rise and Shine finishing now" all went out while she was
// on Dental hygiene with four steps to go.
console.log('\n— in the middle of Rise and Shine —')
reset([15, 5, 0, 'end'])
const rise = (time = '07:04') => ({ id: `rec:r-rise@${DAY}`, leadId: 'r-rise', date: DAY, time, text: 'Rise and Shine', durationMins: 22, arrive: null, fixed: false })
const walk = (time = '07:19') => ({ id: `rec:r-walk@${DAY}`, leadId: 'r-walk', date: DAY, time, text: 'Walk Prince', durationMins: 30, arrive: null, fixed: false })
const lab = { id: `rec:r-lab@${DAY}`, leadId: 'r-lab', date: DAY, time: '08:30', text: 'Lab meeting', durationMins: 60, arrive: null, fixed: true }
const coffee = { id: 'c-coffee', text: 'Coffee with Ann', date: DAY, time: '07:30', durationMins: 30, fixed: false }
// Today says it's under way when Focus starts, and again every few minutes.
const stillOnIt = () => N.setUnderWay({ id: 'r-rise', date: DAY, start: 7 * 60 + 4 })
NOW = at(7, 5)
stillOnIt()
N.syncReminders([], [coffee], [rise(), walk(), lab])
for (const [h, m] of [[7, 10], [7, 15], [7, 19], [7, 20], [7, 25], [7, 26]]) {
  NOW = at(h, m)
  if (m % 5 === 0) stillOnIt()
  runDueTimers()
  N.syncReminders([], [coffee], [rise(), walk(), lab])
}
ok('nothing about Walk Prince or the routine ending while Focus is timing it', shown.length === 0)
const heldQueue = N.buildScheduledPushes([], [coffee], [rise(), walk(), lab])
ok('the cloud queue has nothing for them either, nor for coffee after it', !heldQueue.some(q => /r-walk|r-rise|c-coffee/.test(q.tag)))
ok('the lab meeting keeps its time, so its alerts still go', heldQueue.some(q => q.tag === `rec:r-lab@${DAY}:m15`))

console.log('\n— the routine is done at 7:41, with Walk Prince moved to 7:45 behind it —')
NOW = at(7, 41)
N.setUnderWay(null)
N.syncReminders([], [], [walk('07:45'), lab])
ok('one word, not two: "Walk Prince in 4 min"', titles().join('|') === 'Walk Prince in 4 min')
NOW = at(7, 45)
runDueTimers()
ok('and "starting now" at 7:45', titles().join('|') === 'Walk Prince in 4 min|Walk Prince starting now')

console.log('\n— Bloom put away mid-routine: the hold lapses on its own —')
reset([0])
NOW = at(7, 5)
N.setUnderWay({ id: 'r-rise', date: DAY, start: 7 * 60 + 4 })
ok('held at first', N.buildScheduledPushes([], [], [walk('08:00')]).length === 0)
NOW = at(7, 5) + N.HOLD_FOR_MS
ok('a quarter of an hour with no word from Today: the plan speaks again', N.buildScheduledPushes([], [], [walk('08:00')]).length === 1)
N.setUnderWay(null)

// ── The phone is in Rise and Shine; the computer hears it (Dec 28) ──
// Without this, the computer reads the plan as it stands and, when the morning
// moves, puts Walk Prince's alerts back on the phone's queue.
console.log('\n— the hold heard from another device —')
reset([0])
NOW = at(7, 5)
N.setUnderWayAfar({ id: 'r-rise', date: DAY, start: 7 * 60 + 4, at: at(7, 4) })
ok('held here too', N.buildScheduledPushes([], [], [walk('08:00')]).length === 0)
NOW = at(7, 4) + N.HOLD_FOR_MS
ok('and it lapses by that device\'s own stamp', N.buildScheduledPushes([], [], [walk('08:00')]).length === 1)
N.setUnderWayAfar(null)
const today = readFileSync(resolve(REPO, 'src/components/Today.jsx'), 'utf8')
ok('Today shares the hold with the other devices, and App listens for theirs every minute', /shareUnderWay\(/.test(today) && !/\bsetUnderWay\(/.test(today) && /pullUnderWay\(\)/.test(app) && /setInterval\(\(\) => \{ if \(document\.visibilityState === 'visible'\) pull\(\) \}/.test(app))

// ── What a change here sends to the other devices (Dec 28) ──────
// "Process last week's flow data" was moved from 9:34 to 11:34 on the computer
// at 9:29; the phone said "starting now" at 9:34 ("Not synced with computer bloom").
console.log('\n— what a move on the computer sends to the phone —')
NOW = at(9, 0)
const row = (tag, h, m, over = {}) => ({ tag, at: new Date(at(h, m)).toISOString(), title: 'Flow data', body: 'at 9:34 AM', url: '/', kind: 'time', until: null, place: null, grp: null, ...over })
const before = [row('flow:m15', 9, 19), row('flow:m0', 9, 34), row('walk:m0', 8, 50), row('clock:m0', 9, 34)]
const after = [row('flow:m15', 11, 19), row('flow:m0', 11, 34), row('clock:m0', 9, 34)]
const diff = N.queueChanges(before, after, NOW)
ok('the moved task\'s rows go over, at their new times', diff.changed.map(r => r.tag).sort().join('|') === 'flow:m0|flow:m15' && diff.changed.every(r => Date.parse(r.at) >= at(11, 19)))
ok('a row whose moment simply went by is not a change', !diff.removed.includes('walk:m0'))
ok('what stayed is left alone', diff.removed.length === 0 && !diff.changed.some(r => r.tag === 'clock:m0'))
const gone = N.queueChanges(after, [row('clock:m0', 9, 34)], NOW)
ok('checked off: its rows ahead are taken off the other devices', gone.removed.sort().join('|') === 'flow:m0|flow:m15' && gone.changed.length === 0)
ok('new words or a new length count as a change too', N.queueChanges(after, after.map(r => r.tag === 'flow:m0' ? { ...r, body: 'at 11:34 AM' } : r), NOW).changed.length === 1)
ok('nothing changed, nothing sent', N.queueChanges(after, after, NOW).changed.length === 0 && N.queueChanges(after, after, NOW).removed.length === 0)
const push = readFileSync(resolve(REPO, 'src/lib/push.js'), 'utf8')
ok('push.js sends the change to every other push device of the account', /pushDevices\(\)\)\.filter\(d => d !== mine\)/.test(push) && /queueChanges\(lastRows, rows, now\)/.test(push))
ok('and writes a pending queue when Bloom goes to the back', /visibilityState === 'hidden'\) flushScheduledPushes\(\)/.test(push) && /'pagehide', flushScheduledPushes/.test(push))

// ── Push on: the cloud says it, Bloom's own timers don't (Dec 28) ──
// "Process last week's flow data starting now" came twice at 9:34: once from
// the phone's own timer while Bloom was open, once as the push.
console.log('\n— with background push on, nothing is said twice —')
reset([60, 'end'])
localStorage.setItem(N.BG_PUSH_KEY, '1')
NOW = at(12, 0)
N.syncReminders([], [task()], [])
ok('no timer is armed for the push to double', pending.length === 0)
NOW = at(13, 10)
N.syncReminders([], [task()], [])
ok('and nothing is caught up by hand either', shown.length === 0)
ok('the cloud queue still carries it', N.buildScheduledPushes([], [task()], []).some(q => q.tag === 't1:end'))
reset([60, 'end'])
NOW = at(13, 10)
N.syncReminders([], [task()], [])
ok('push off: the catch-up speaks, once, as before', titles().join('|') === 'Kay and Felix in 20 min')

unlinkSync(shimPath)
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
