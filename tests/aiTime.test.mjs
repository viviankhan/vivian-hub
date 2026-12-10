// Time with Claude and ChatGPT (src/lib/aiTime.js) and how it stacks up
// against your goals (src/lib/compass.js).
import assert from 'node:assert/strict'
import { aiSessions, nameSessions, aiEntries, lateNights, aiTool, MIN_MINS } from '../src/lib/aiTime.js'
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
  const webRows = [
    { bucket: iso(at(D, 21, 0)), root: 'claude.ai', n: 3, device: 'Laptop' },
    { bucket: iso(at(D, 21, 10)), root: 'claudeusercontent.com', n: 1, device: 'Laptop' },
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
    duet: [{ at: at(N, 0, 5), project: 'mbl-cll' }, { at: at(N, 0, 6), project: 'mbl-cll' }, { at: at(N, 0, 7), project: 'duet' }],
    projects: { 'mbl-cll': 'DCs across MBL to CLL' },
  })
  assert.equal(named[0].by, 'you'); assert.equal(named[0].title, 'Duet Development')
  assert.equal(named[0].extraMins, 5, 'only what ran past your block is new')
  assert.equal(named[1].by, 'duet'); assert.equal(named[1].title, 'DUET · DCs across MBL to CLL'); assert.equal(named[1].project, 'mbl-cll')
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

// ── Goals ─────────────────────────────────────────────────────
{
  const goals = goalsOf(null)
  assert.equal(goals.length, DEFAULT_GOALS.length, 'no saved list: the defaults')
  assert.equal(goals[0].id, 'mbl-cll')
  assert.equal(goalsOf({ goals: [{ id: 'x', name: 'Only this' }] }).length, 1, 'a saved list replaces the defaults')
  assert.equal(weightOf(0), 1)
  assert.ok(weightOf(10) >= 0.4)

  // Matching: project, then words, then label.
  assert.equal(matchGoal({ title: 'DUET · DCs across MBL to CLL', project: 'mbl-cll' }, goals), 'mbl-cll')
  assert.equal(matchGoal({ title: 'Duet development and bloom development' }, goals), 'tools')
  assert.equal(matchGoal({ title: 'Bloom dev' }, goals), 'tools')
  assert.equal(matchGoal({ title: 'Aurora run' }, goals), 'mbl-cll')
  assert.equal(matchGoal({ title: 'Khan reading' }, goals), 'mcat')
  assert.equal(matchGoal({ title: 'Climbing at Roca Climbing & Fitness' }, goals), 'body')
  assert.equal(matchGoal({ title: 'Workflow cleanup' }, goals), null, '"flow" is a whole word, not part of "workflow"')
  assert.equal(matchGoal({ title: 'Read', cat: 'class' }, goals), 'class')
  assert.equal(matchGoal({ title: 'Car ride' }, goals), null)

  const rank = rankTime([
    { title: 'Duet Development', mins: 300, kind: 'ai' },
    { title: 'Aurora run', mins: 40 },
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
  // MBL/CLL lives in the work day, so the comparisons start from MCAT.
  const week = rankTime([
    { title: 'Duet Development', mins: 300, kind: 'ai' },
    { title: 'Aurora run', mins: 400 },
    { title: 'Khan reading', mins: 40 },
    { title: 'Climbing at Roca', mins: 200 },
  ], goals)
  const tips = advice({ rank: week, goals, sittings, now, phrase: 'in the last 7 days', from: at('2026-12-03', 0), to: now })
  const ids = tips.map(t => t.id)
  assert.ok(ids.includes('top-low'), 'MCAT under a quarter of goal time outside work')
  assert.match(tips.find(t => t.id === 'top-low').said, /^MCAT got 40 min of the 4h recorded toward your goals outside work/)
  assert.ok(ids.includes('tools-over'), 'building took more than the first goal outside work')
  assert.ok(!tips.some(t => /MBL\/CLL/.test(t.said + t.tryThis)), 'work-day goals are not compared')
  assert.ok(ids.includes('late'), 'three nights past midnight')
  assert.ok(ids.includes('long'), 'a 280-minute sitting')
  assert.ok(ids.includes('quiet-apps'), 'nothing toward applications')
  for (const t of tips) {
    assert.ok(t.said && t.tryThis, 'each says what was recorded and one thing to try')
    assert.doesNotMatch(`${t.said} ${t.tryThis}`, /\b(proud|should feel|allowed to|deserve|great job)\b/i)
  }
  assert.match(tips.find(t => t.id === 'late').said, /3 of the last 7 nights.*1:40 AM/)

  // Quiet when there is little to go on.
  const little = rankTime([{ title: 'Aurora run', mins: 60 }], goals)
  const fewTips = advice({ rank: little, goals, sittings: [], now, phrase: 'today' }).map(t => t.id)
  assert.ok(!fewTips.includes('top-low') && !fewTips.includes('late'))
  assert.equal(LIMITS.lateNights, 3)
}

console.log('aiTime + compass: ok')
