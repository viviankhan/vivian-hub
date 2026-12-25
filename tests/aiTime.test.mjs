// Time with Claude and ChatGPT (src/lib/aiTime.js) and how it stacks up
// against your goals (src/lib/compass.js).
import assert from 'node:assert/strict'
import { aiSessions, nameSessions, aiEntries, lateNights, aiTool, MIN_MINS } from '../src/lib/aiTime.js'
import { GOALS } from './_goals.mjs'
import { goalsOf, matchGoal, rankTime, advice, DEFAULT_GOALS, weightOf, LIMITS } from '../src/lib/compass.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const iso = (ms) => new Date(ms).toISOString()
const D = '2026-12-09', N = '2026-12-10'

// Names.
assert.equal(aiTool('Claude'), 'Claude')
assert.equal(aiTool('ChatGPT'), 'ChatGPT')
assert.equal(aiTool('Spotify'), null)

// Phone opens and the laptop's DNS stretches join into sittings.
{
  const appUse = [
    { app: 'Claude', s: at(D, 23, 40), e: at(D, 23, 50) },
    { app: 'ChatGPT', s: at(D, 23, 55), e: at(N, 0, 20) },   // 5 minutes later: same sitting
    { app: 'Spotify', s: at(N, 0, 0), e: at(N, 0, 30) },     // not AI
    { app: 'Claude', s: at(N, 2, 0), e: at(N, 2, 3) },        // a glance, alone: left out
  ]
  // The laptop at it: DNS stretches back to back from 21:00 to 21:25.
  const webRows = [
    { bucket: iso(at(D, 21, 0)), root: 'claude.ai', n: 3, device: 'Laptop' },
    { bucket: iso(at(D, 21, 5)), root: 'claude.ai', n: 2, device: 'Laptop' },
    { bucket: iso(at(D, 21, 10)), root: 'claudeusercontent.com', n: 1, device: 'Laptop' },
    { bucket: iso(at(D, 21, 15)), root: 'chatgpt.com', n: 1, device: 'Laptop' },
    { bucket: iso(at(D, 21, 20)), root: 'chatgpt.com', n: 2, device: 'Laptop' },
    { bucket: iso(at(D, 21, 20)), root: 'youtube.com', n: 9, device: 'Laptop' },
  ]
  const s = aiSessions({ appUse, webRows, now: at(N, 3) })
  assert.equal(s.length, 2, 'two sittings; the glance is dropped')
  assert.equal(s[0].s, at(D, 21, 0)); assert.equal(s[0].e, at(D, 21, 25)); assert.equal(s[0].mins, 25)
  assert.deepEqual(s[0].tools, ['Claude', 'ChatGPT'])
  assert.deepEqual(s[0].devices, ['Laptop'])
  assert.equal(s[1].s, at(D, 23, 40)); assert.equal(s[1].e, at(N, 0, 20)); assert.equal(s[1].mins, 40)
  assert.deepEqual(s[1].devices, ['iPhone app'])
  assert.ok(s.every(x => x.mins >= MIN_MINS))

  // Naming: your own block first, then DUET's project.
  const named = nameSessions(s, {
    named: [{ title: 'Duet Development', s: at(D, 20, 55), e: at(D, 21, 20) }],
    duet: [{ at: at(N, 0, 5), project: 'harbor' }, { at: at(N, 0, 6), project: 'harbor' }, { at: at(N, 0, 7), project: 'duet' }],
    projects: { 'harbor': 'Tides across the harbor' },
  })
  assert.equal(named[0].by, 'you'); assert.equal(named[0].title, 'Duet Development')
  assert.equal(named[0].extraMins, 5, 'only what ran past your block is new')
  assert.equal(named[1].by, 'duet'); assert.equal(named[1].title, 'DUET · Tides across the harbor'); assert.equal(named[1].project, 'harbor')
  assert.equal(named[1].extraMins, 40)

  const entries = aiEntries(named)
  assert.equal(entries.length, 2)
  assert.equal(entries[1].date, D, 'a sitting belongs to the day it started')
  assert.equal(entries[1].kind, 'ai')

  // Past midnight: the night of the 9th.
  const nights = lateNights(s)
  assert.deepEqual(nights.map(n => n.night), [D])
}

// Nothing named: just the two tools.
{
  const s = aiSessions({ appUse: [{ app: 'ChatGPT', s: at(D, 14), e: at(D, 14, 30) }] })
  assert.equal(nameSessions(s)[0].title, 'Claude & ChatGPT')
  // A block that says nothing about the work doesn't name it, but its minutes still aren't counted twice.
  const seminar = nameSessions(s, { named: [{ title: 'Immunology seminar', s: at(D, 14), e: at(D, 15) }], nameable: t => !/seminar/i.test(t) })[0]
  assert.equal(seminar.title, 'Claude & ChatGPT'); assert.equal(seminar.extraMins, 0)
}

// ── How sure each record is ──────────────────────────────────
// Stray DNS lookups (a tab left open, the phone in the background) are not
// someone at work; the app open, or lookups back to back, is.
{
  const T = '2026-12-12'
  const now = at(T, 23)

  // 30 stray lookups over 7 hours, 10 to 15 minutes apart: no sitting at all.
  // (This is what once showed as one 423-minute sitting.)
  const stray = []
  let t = at(T, 9)
  for (let i = 0; i < 30; i++) {
    stray.push({ bucket: iso(t), root: i % 2 ? 'chatgpt.com' : 'claude.ai', n: 1, device: 'Laptop' })
    t += (i % 3 ? 15 : 10) * 60000
  }
  assert.ok(t - at(T, 9) >= 6.5 * 3600000 && t - at(T, 9) <= 7.5 * 3600000, `the strays spread over about 7 hours (${(t - at(T, 9)) / 60000} min)`)
  const s1 = aiSessions({ webRows: stray, now })
  assert.equal(s1.length, 0, 'stray lookups alone make no sitting')
  assert.ok(s1.every(x => x.mins < 60))

  // One 45-minute session in the app: 45 minutes.
  const app = [{ app: 'Claude', s: at(T, 14, 0), e: at(T, 14, 45) }]
  const s2 = aiSessions({ appUse: app, now })
  assert.equal(s2.length, 1); assert.equal(s2[0].mins, 45); assert.deepEqual(s2[0].devices, ['iPhone app'])

  // The same app session among the strays: the strays far from it add nothing,
  // and it is still about 45 minutes, not hours.
  const s2b = aiSessions({ appUse: app, webRows: stray, now })
  assert.equal(s2b.length, 1)
  assert.ok(s2b[0].mins >= 45 && s2b[0].mins <= 60, `about 45 minutes, got ${s2b[0].mins}`)

  // Lookups every five minutes for 40 minutes on the laptop: someone at it.
  const dense = []
  for (let m = 0; m < 40; m += 5) dense.push({ bucket: iso(at(T, 16, m)), root: 'chatgpt.com', n: 4, device: 'Laptop' })
  const s3 = aiSessions({ webRows: dense, now })
  assert.equal(s3.length, 1); assert.equal(s3[0].mins, 40); assert.deepEqual(s3[0].tools, ['ChatGPT'])
  // Two lookups back to back are still too few to count by themselves.
  assert.equal(aiSessions({ webRows: dense.slice(0, 2), now }).length, 0)

  // The app, then the laptop for a few minutes right after: one sitting.
  // A stray between two app sessions 20 minutes apart joins the nearer one
  // and does not make them one sitting.
  const s4 = aiSessions({
    appUse: [
      { app: 'Claude', s: at(T, 19, 0), e: at(T, 19, 30) },
      { app: 'ChatGPT', s: at(T, 19, 50), e: at(T, 20, 10) },
    ],
    webRows: [
      { bucket: iso(at(T, 19, 30)), root: 'claude.ai', n: 2, device: 'Laptop' },   // right after the first
      { bucket: iso(at(T, 19, 10)), root: 'claude.ai', n: 2, device: 'iPhone' },   // inside the first
      { bucket: iso(at(T, 20, 40)), root: 'chatgpt.com', n: 1, device: 'Laptop' }, // 30 minutes after: stray
    ],
    now,
  })
  assert.equal(s4.length, 2, 'the stray in the gap does not join the two')
  assert.equal(s4[0].s, at(T, 19, 0)); assert.equal(s4[0].e, at(T, 19, 35)); assert.equal(s4[0].mins, 35)
  assert.deepEqual(s4[0].devices, ['Laptop', 'iPhone', 'iPhone app'])
  assert.equal(s4[1].s, at(T, 19, 50)); assert.equal(s4[1].e, at(T, 20, 10)); assert.equal(s4[1].mins, 20)
  assert.deepEqual(s4[1].devices, ['iPhone app'], 'the stray 30 minutes later is left out')

  // Strays one after another can't stretch a sitting on and on.
  const s5 = aiSessions({
    appUse: [{ app: 'Claude', s: at(T, 21, 0), e: at(T, 21, 20) }],
    webRows: [0, 1, 2, 3, 4].map(i => ({ bucket: iso(at(T, 21, 25) + i * 10 * 60000), root: 'claude.ai', n: 1, device: 'Laptop' })),
    now,
  })
  assert.equal(s5.length, 1); assert.equal(s5[0].e, at(T, 21, 30), 'only the first stray, 5 minutes after, joins')

  // Dense laptop time and the app 10 minutes apart are one sitting.
  const s6 = aiSessions({ appUse: [{ app: 'Claude', s: at(T, 10, 50), e: at(T, 11, 5) }], webRows: dense.map(r => ({ ...r, bucket: iso(Date.parse(r.bucket) - 5 * 3600000 + 15 * 60000) })), now })
  assert.equal(s6.length, 1); assert.equal(s6[0].s, at(T, 10, 50)); assert.equal(s6[0].e, at(T, 11, 55))
  assert.deepEqual(s6[0].tools, ['Claude', 'ChatGPT'])
}

// ── Goals ─────────────────────────────────────────────────────
{
  const goals = goalsOf(GOALS)
  assert.equal(goalsOf(null).length, DEFAULT_GOALS.length, 'no saved list: the starting ones')
  assert.equal(goals[0].id, 'harbor')
  assert.equal(goalsOf({ goals: [{ id: 'x', name: 'Only this' }] }).length, 1, 'a saved list replaces the defaults')
  assert.equal(weightOf(0), 1)
  assert.ok(weightOf(10) >= 0.4)

  // Matching: project, then words, then label.
  assert.equal(matchGoal({ title: 'DUET · Tides across the harbor', project: 'harbor' }, goals), 'harbor')
  assert.equal(matchGoal({ title: 'Duet development and bloom development' }, goals), 'tools')
  assert.equal(matchGoal({ title: 'Bloom dev' }, goals), 'tools')
  assert.equal(matchGoal({ title: 'Pier survey' }, goals), 'harbor')
  assert.equal(matchGoal({ title: 'Khan reading' }, goals), 'mcat')
  assert.equal(matchGoal({ title: 'Climbing at Boulder Hall' }, goals), 'body')
  assert.equal(matchGoal({ title: 'Workflow cleanup' }, goals), null, '"flow" is a whole word, not part of "workflow"')
  assert.equal(matchGoal({ title: 'Read', cat: 'class' }, goals), 'class')
  assert.equal(matchGoal({ title: 'Car ride' }, goals), null)

  const rank = rankTime([
    { title: 'Duet Development', mins: 300, kind: 'ai' },
    { title: 'Pier survey', mins: 40 },
    { title: 'Khan reading', mins: 150 },
    { title: 'Car ride', mins: 20 },
  ], goals)
  assert.equal(rank.totalMins, 510)
  assert.equal(rank.matchedMins, 190, 'tools and unmatched time are not goal time')
  assert.equal(rank.rows[0].id, 'mcat', 'by contribution: 150 × 0.85 beats 300 × 0.4 and 40 × 1')
  assert.equal(rank.rows.at(-1).id, 'other', 'unmatched time is listed last')
  assert.equal(rank.rows.find(r => r.id === 'tools').aiMins, 300)

  // Advice.
  const now = at(N, 9)
  const sittings = [
    { s: at('2026-12-06', 22), e: at('2026-12-07', 1), mins: 180 },
    { s: at('2026-12-07', 23), e: at('2026-12-08', 0, 30), mins: 90 },
    { s: at(D, 21), e: at(N, 1, 40), mins: 280 },
  ]
  // Harbor project lives in the work day, so the comparisons start from MCAT.
  const week = rankTime([
    { title: 'Duet Development', mins: 300, kind: 'ai' },
    { title: 'Pier survey', mins: 400 },
    { title: 'Khan reading', mins: 40 },
    { title: 'Climbing at Boulder Hall', mins: 200 },
  ], goals)
  const tips = advice({ rank: week, goals, sittings, now, phrase: 'in the last 7 days', from: at('2026-12-03', 0), to: now })
  const ids = tips.map(t => t.id)
  assert.ok(ids.includes('top-low'), 'MCAT under a quarter of goal time outside work')
  assert.match(tips.find(t => t.id === 'top-low').said, /^MCAT got 40 min of the 4h recorded toward your goals outside work/)
  assert.ok(ids.includes('tools-over'), 'building took more than the first goal outside work')
  assert.ok(!tips.some(t => /Harbor project/.test(t.said + t.tryThis)), 'work-day goals are not compared')
  assert.ok(ids.includes('late'), 'three nights past midnight')
  assert.ok(ids.includes('long'), 'a 280-minute sitting')
  assert.ok(ids.includes('quiet-apps'), 'nothing toward applications')
  for (const t of tips) {
    assert.ok(t.said && t.tryThis, 'each says what was recorded and one thing to try')
    assert.doesNotMatch(`${t.said} ${t.tryThis}`, /\b(proud|should feel|allowed to|deserve|great job)\b/i)
  }
  assert.match(tips.find(t => t.id === 'late').said, /3 of the last 7 nights.*1:40 AM/)

  // Quiet when there is little to go on.
  const little = rankTime([{ title: 'Pier survey', mins: 60 }], goals)
  const fewTips = advice({ rank: little, goals, sittings: [], now, phrase: 'today' }).map(t => t.id)
  assert.ok(!fewTips.includes('top-low') && !fewTips.includes('late'))
  assert.equal(LIMITS.lateNights, 3)
}

console.log('aiTime + compass: ok')
