// The check-in when you're on your phone and it's time for a shower (lib/drift.js),
// and the rule for "on your phone" (lib/usage.js drifting), which send-reminders copies.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { drifting } from '../src/lib/usage.js'
import { LOOK_AT, driftReminders, driftWords, offPhone, notYet, nudgeWords, laterReminder, lateNow } from '../src/lib/drift.js'
const T = Date.parse('2026-12-26T21:58:00'), MIN = 60000
const rows = (...xs) => xs.map(([task_id, m]) => ({ task_id, at: new Date(T + m * MIN).toISOString() }))
const on = (mins, ...xs) => drifting(rows(...xs), T, T + mins * MIN)

// The evening it was asked for: one app after another from the last step on.
assert.equal(on(8, ['open:Crunchyroll', .4], ['close:Crunchyroll', .8], ['open:Netflix', 1.5], ['close:Netflix', 2.2], ['open:Firefox', 4], ['open:Firefox', 7.8]), true)
assert.equal(on(8, ['open:Firefox', 1]), true, 'one app, still in it')
assert.equal(on(8, ['open:Firefox', 1], ['close:Firefox', 2]), false, 'looked once and put it down')
assert.equal(on(18, ['open:Firefox', 1], ['close:Firefox', 2], ['open:Gmail', 3], ['close:Gmail', 4]), false, 'quiet since: probably in the shower')
assert.equal(on(8, ['open:Netflix', 1]), false, 'a show on while you do it')
assert.equal(on(8, ['open:Spotify', 1], ['open:Podcasts', 2], ['open:Spotify', 3]), false, 'music')
assert.equal(on(8, ['open:Firefox', -20]), false, 'only from before it was time')
assert.equal(on(8, ['open:Firefox', 1], ['open:Gmail', 2], ['open:Claude', 3], ['asleep', 4]), false, 'asleep')
assert.equal(on(8, ['open:Crunchyroll', 1], ['close:Crunchyroll', 2], ['open:Netflix', 3], ['open:Firefox', 3.01]), false, 'picked a show and let it play')
assert.equal(on(28, ['open:Firefox', 1], ['open:Netflix', 3]), 'Netflix', 'still on much later: asks, and says so')
assert.equal(on(28, ['open:Netflix', -30]), 'Netflix', 'on from before')
assert.equal(on(28, ['open:Netflix', 3], ['close:Netflix', 9]), false, 'turned it off')
assert.equal(on(8), false)

for (const t of ['Shower', 'Wash face', 'Dental Hygiene', 'Laundry', 'Work out']) assert.equal(offPhone(t), true, t)
for (const t of ['MCAT', 'Clean up inbox', 'Order shampoo online', 'Book gym class', 'Wind down', '', undefined]) assert.equal(offPhone(t), false, String(t))
assert.equal(driftWords('Shower'), 'Are you showering right now?')
assert.equal(driftWords('Wash face'), 'Are you washing your face right now?')
assert.equal(driftWords('Dental Hygiene'), 'Are you doing Dental Hygiene right now?')

const it = { key: 'd/wd', title: 'Wind down', step: 'Shower', stepKey: 'd/wd/s2', startMs: T - 6 * MIN, endMs: T + 24 * MIN, since: T }
const q = (x = {}, o = {}) => driftReminders({ items: [{ ...it, ...x }], now: T + MIN, nick: 'Viv', ...o })
assert.deepEqual(q().map(r => (r.at - T) / MIN), LOOK_AT)
assert.equal(q()[0].name, 'Hey, Viv')
assert.equal(q()[0].id, `drift:${T}:0:d/wd/s2`)
assert.ok(q().every(r => r.trigger), 'never fired by the open app, which can’t tell')
assert.deepEqual(q({}, { now: T + 10 * MIN }).map(r => r.id), q().slice(1).map(r => r.id), 'the same ones when queued again')
assert.equal(new URL(q()[0].url, 'https://x.y').searchParams.get('doing'), 'd/wd/s2')
assert.equal(q({ dose: true }).length + q({ paused: true }).length + q({ step: 'MCAT' }).length, 0)
assert.equal(q({ title: 'Shower', step: 'Shampoo' })[0].id.endsWith(':d/wd'), true)

// "Not yet", answered from what was logged.
const use = (...xs) => xs.map(([app, a, b]) => ({ app, s: T + a * MIN, e: T + b * MIN }))
const say = (sessions, o = {}) => notYet({ text: 'Shower', sessions, since: T, now: T + 16 * MIN, ...o })
const tired = { checkins: [{ ts: new Date(T - 30 * MIN).toISOString(), energy: 2, energyPicked: true }] }
const night = say(use(['Crunchyroll', 0, 2], ['Netflix', 2, 5], ['Firefox', 5, 9], ['Gmail', 9, 10], ['Bloom', 15, 16]), tired)
assert.equal(night.say, 'Time to put the phone down and shower.')
assert.match(night.seen[0], /^Crunchyroll, Netflix, Firefox and Gmail since /)
assert.match(night.seen[1], /^You logged low energy at /)
assert.equal(night.seen[2], 'Keep it quick.')
assert.equal(say(use(['Netflix', 1, 15])).say, 'Time to shower. Netflix can come with you.')
assert.equal(say(use(['Claude', 1, 15])).say, 'Time to exit Claude and shower.')
assert.deepEqual(say(use(['Spotify', 1, 15], ['Firefox', -9, -1])), { seen: [], say: 'Time to shower.', more: true }, 'claims nothing it has no record of')
const again = say(use(['Netflix', 1, 15]), { putOff: T + 2 * MIN })
assert.deepEqual([again.say, again.more, /^You said 10 more minutes at /.test(again.seen[0])], ['Time to exit Netflix and shower.', false, true], 'ten more minutes is offered once')
assert.deepEqual([nudgeWords('Wash face'), nudgeWords('Dental'), nudgeWords('Dental', 'exit TikTok')], ['Time to wash your face.', 'Time for Dental.', 'Time to exit TikTok. Dental is next.'])
assert.equal(laterReminder({ key: 'k', at: T }, { text: 'Shower' }).body, 'That’s 10 minutes. Time to shower.')
const ep = (h, end = null) => ({ episodes: [{ effectId: 'fx-nausea', start: new Date(T - h * 60 * MIN).toISOString(), end }], effects: [{ id: 'fx-nausea', name: 'Nauseous' }] })
assert.deepEqual(say([], ep(3)).seen, ['Still going: Nauseous.', 'Keep it quick.'])
assert.equal(say([], ep(3, 'x')).seen.length + say([], ep(40)).seen.length, 0, 'ended, or long forgotten')
assert.equal(say([], { checkins: [{ ts: new Date(T).toISOString(), energy: 3 }] }).seen.length, 0)

// Late: only about bed, never that she's tired.
assert.deepEqual([say(use(['Netflix', 1, 15]), { ...tired, late: true })].map(r => [r.seen.length, r.bed, r.more, /Bed first\.$/.test(r.say)]), [[0, true, false, true]])
const h = (n, m = 0) => new Date(2026, 5, 2, n, m).getTime()
assert.equal(lateNow({ now: h(4, 10) }), true, 'no bedtime known')
assert.equal(lateNow({ now: h(21), bedAt: h(23), firstStart: h(31) }), false)
assert.equal(lateNow({ now: h(22, 51), bedAt: h(23), firstStart: h(31) }), true, 'ten more minutes would be bedtime')
assert.equal(lateNow({ now: h(28), bedAt: h(23), firstStart: h(31) }), true)
assert.equal(lateNow({ now: h(4, 10), bedAt: h(23), firstStart: h(31) }), true, 'the bedtime known is tonight’s')
assert.equal(lateNow({ now: h(28, 10), bedAt: h(23), firstStart: h(28, 8) }), true, 'a wind down after midnight isn’t the morning')
assert.equal(lateNow({ now: h(30, 30), bedAt: h(23), firstStart: h(31) }), false, 'up for the day')
assert.equal(driftReminders({ items: [{ ...it, startMs: h(1), since: h(1), endMs: h(2) }], now: h(1) }).length, 0, 'never asked in the small hours')

const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const cut = (f) => { const t = src(f); return t.slice(t.indexOf('// <drifting>'), t.indexOf('// </drifting>')).replace(/: (any\[\]|any|number)(?=[,)\s])/g, '').replace('export ', '').replace(/\s+/g, ' ') }
assert.equal(cut('supabase/functions/send-reminders/index.ts'), cut('src/lib/usage.js'), 'send-reminders carries the same rule')
console.log('drift: ok')
