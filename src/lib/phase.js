// src/lib/phase.js
// ─────────────────────────────────────────────────────────────
// Bloom's read on where you are: manic, depressive, mixed (both at once), or
// stable.
//
// It is a pattern read from what the app can see — sleep, mood check-ins and
// the feelings tagged on them, what you answered after a late night, how much
// got done, what got missed, whether you opened the app at all — and it is
// NOT a diagnosis. The weights below are plain rules of thumb, written to be
// read: every point a day scores comes with the sentence that earned it, so
// the card can show its working and you can tell it when it's wrong. What you
// say a day was always wins over what Bloom guessed.
//
// Each day scores two things separately, "up" and "down", because a mixed
// state is exactly both being high on the same days.
//
// Pure: tests/phase.test.mjs.
// ─────────────────────────────────────────────────────────────

export const STATES = ['manic', 'depressive', 'mixed', 'apathetic', 'stable']
export const STATE_META = {
  manic:      { label: 'Manic',      short: 'manic',      color: '#E8A04C', blurb: 'running high' },
  depressive: { label: 'Depressive', short: 'depressive', color: '#7E92C2', blurb: 'running low' },
  mixed:      { label: 'Mixed',      short: 'mixed',      color: '#B07CC6', blurb: 'high and low at once' },
  apathetic:  { label: 'Apathetic',  short: 'apathetic',  color: '#9AA5A0', blurb: 'flat, not caring' },
  stable:     { label: 'Stable',     short: 'stable',     color: '#7BB79A', blurb: 'steady' },
  unclear:    { label: 'Unclear',    short: 'unclear',    color: '#C9CED6', blurb: 'a few signs, nothing settled' },
  unknown:    { label: 'No read',    short: 'no read',    color: '#E6E8EC', blurb: 'not enough to go on' },
}
// A day needs this many points on a side before it counts as that side.
export const DAY_THRESHOLD = 3
// Days of phone data needed before a day's phone use is compared with your usual.
export const PHONE_BASE_DAYS = 4

// What kept you up, as asked after a late night (LateNightSheet).
export const NIGHT_REASONS = [
  { id: 'energy',  label: 'Not tired — lots of energy', up: 2 },
  { id: 'racing',  label: 'Racing thoughts',            up: 1 },
  { id: 'project', label: 'Caught up in a project or idea', up: 1 },
  { id: 'cant',    label: 'Tired but couldn’t sleep',   down: 1 },
  { id: 'worry',   label: 'Worry or feeling low',       down: 1 },
  { id: 'work',    label: 'Work or studying' },
  { id: 'social',  label: 'Out or with people' },
  { id: 'screen',  label: 'Phone or shows' },
  { id: 'other',   label: 'Something else' },
]
// How you feel on the sleep you got.
export const RESTED = [
  { id: 'fine',  label: 'Fine — don’t need more', up: 2 },
  { id: 'ok',    label: 'Okay' },
  { id: 'wiped', label: 'Wiped out', down: 1 },
]

const UP_FEELINGS = /excite|euphor|elat|wired|restless|invincib|unstoppab|irritab|agitat|impuls|grandio|manic|hyper/i
const DOWN_FEELINGS = /sad|lonel|regret|hopeless|numb|empty|worthless|guilt|despair|depress|overwhelm|flat|heavy/i
const ANGER = /anger|angry|rage|irritab/i
const UP_CONDITION = /mani[ac]|hypomani|elevated/i
const DOWN_CONDITION = /depress|low mood/i
const MIXED_CONDITION = /mixed/i

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
export function median(xs) {
  const s = (xs || []).filter(Number.isFinite).slice().sort((a, b) => a - b)
  if (!s.length) return null
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const hm = (mins) => (mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)}h`)

// One day's score.
//   f: {
//     date,
//     night:      { late, noSleep, sleepMins, bedText } | null   the night that began this evening
//     nightAnswer:{ reasons: [id], rested: id } | null            what you said about it
//     moods:      [1..5]            check-ins that day
//     feels:      [{ mood, health }] how healthy each mood felt, where you said (1 unhealthy – 5 healthy)
//     feelings:   [name]            feelings tagged on them
//     conditions: [name]            conditions active that day
//     tasksDone, tasksUsual         finished that day / your median day
//     scheduled, missed             timed things planned / not done
//     missedStudy: [title]          study you skipped (MCAT…)
//     seen:       true|false|null   did you open Bloom at all (null = today / unknown)
//     phone:      { opens, videoMins, usualOpens, usualVideo, baseDays } | null   app use that day vs your usual
//     songs:      { manic, depressive, mixed, apathetic, examples } | null   plays of songs you tied to a state
//     self:       'manic'|'depressive'|'mixed'|'apathetic'|'stable'|null   what YOU said it was
//   }
// → { date, up, down, state, why: { up: [text], down: [text] }, hasData, confirmed }
export function scoreDay(f) {
  const up = [], down = []
  const add = (list, pts, text) => list.push({ pts, text })
  const night = f.night || null
  const ans = f.nightAnswer || null
  const moods = (f.moods || []).filter(Number.isFinite)
  const mood = avg(moods)
  let hasData = moods.length > 0 || !!night || !!ans || (f.conditions || []).length > 0

  if (night) {
    if (night.noSleep) add(up, 2, 'No sleep that night')
    else if (night.late && Number.isFinite(night.sleepMins) && night.sleepMins < 6 * 60) add(up, 1, `Up until ${night.bedText || 'late'} on ${hm(night.sleepMins)} of sleep`)
    else if (night.late) add(up, 1, `Up until ${night.bedText || 'late'}`)
    if (!night.noSleep && Number.isFinite(night.sleepMins) && night.sleepMins >= 10.5 * 60) add(down, 1, `About ${hm(night.sleepMins)} in bed`)
  }
  if (ans) {
    for (const id of ans.reasons || []) {
      const r = NIGHT_REASONS.find(x => x.id === id)
      if (r?.up) add(up, r.up, `Up late: ${r.label.toLowerCase()}`)
      if (r?.down) add(down, r.down, `Up late: ${r.label.toLowerCase()}`)
    }
    const rest = RESTED.find(x => x.id === ans.rested)
    if (rest?.up) add(up, rest.up, 'Felt fine on little sleep')
    if (rest?.down) add(down, rest.down, 'Wiped out after the night')
  }

  if (mood != null) {
    if (mood >= 4.5) add(up, 1, `Mood very high (${mood.toFixed(1)} of 5)`)
    if (mood <= 2) add(down, 2, `Mood very low (${mood.toFixed(1)} of 5)`)
    else if (mood <= 2.6) add(down, 1, `Mood low (${mood.toFixed(1)} of 5)`)
    if (moods.length >= 2 && Math.max(...moods) - Math.min(...moods) >= 3) { add(up, 1, 'Mood swung a long way in one day'); add(down, 1, 'Mood swung a long way in one day') }
  }
  // How healthy each mood felt (the second slider). A high that feels unwell
  // is the clearest sign of running high there is here; a low that feels
  // unwell counts toward low; both on one day is a mixed day.
  const feels = (f.feels || []).filter(x => Number.isFinite(x.mood) && Number.isFinite(x.health))
  const sickHigh = feels.some(x => x.mood >= 3.8 && x.health <= 2.5), sickLow = feels.some(x => x.mood <= 2.4 && x.health <= 2.5)
  if (sickHigh) add(up, 2, 'Felt high but unhealthy')
  if (sickLow) add(down, 1, 'Felt low and unhealthy')
  if (sickHigh && sickLow) { add(up, 1, 'High and low, both unwell, in one day'); add(down, 2, 'High and low, both unwell, in one day') }
  const feelings = [...new Set(f.feelings || [])]
  const upF = feelings.filter(n => UP_FEELINGS.test(n))
  const downF = feelings.filter(n => DOWN_FEELINGS.test(n))
  if (upF.length) add(up, 1, `Felt ${upF.join(', ').toLowerCase()}`)
  if (downF.length) add(down, 1, `Felt ${downF.join(', ').toLowerCase()}`)
  // Anger on its own says little; alongside a high it is irritability.
  if (feelings.some(n => ANGER.test(n)) && mood != null && mood >= 3.5 && !upF.some(n => ANGER.test(n))) add(up, 1, 'Anger on a high-mood day')

  for (const name of f.conditions || []) {
    if (MIXED_CONDITION.test(name)) { add(up, 3, `You logged “${name}”`); add(down, 3, `You logged “${name}”`) }
    else if (UP_CONDITION.test(name)) add(up, 3, `You logged “${name}”`)
    else if (DOWN_CONDITION.test(name)) add(down, 2, `You logged “${name}”`)
  }

  // Songs you've tied to a state (lib/music.js): three plays count double.
  let flat = 0
  const songs = f.songs || null
  if (songs) {
    const pts = (n) => (n >= 3 ? 2 : n >= 1 ? 1 : 0)
    const say = (s, n) => `Played ${n} ${s} song${n === 1 ? '' : 's'}${songs.examples?.[s] ? ` (${songs.examples[s]})` : ''}`
    if (songs.manic) add(up, pts(songs.manic), say('manic', songs.manic))
    if (songs.depressive) add(down, pts(songs.depressive), say('depressive', songs.depressive))
    if (songs.mixed) { add(up, pts(songs.mixed), say('mixed', songs.mixed)); add(down, pts(songs.mixed), say('mixed', songs.mixed)) }
    if (songs.apathetic) { flat = pts(songs.apathetic); add(down, 1, say('apathetic', songs.apathetic)) }
    if (songs.manic || songs.depressive || songs.mixed || songs.apathetic) hasData = true
  }

  // Phone use against your own usual (lib/usage.js). Rules of thumb, and only
  // once there are a few days to compare with: darting between apps far more
  // than usual leans up; hours of video leans down.
  const ph = f.phone || null
  if (ph && ph.baseDays >= PHONE_BASE_DAYS) {
    if (Number.isFinite(ph.usualOpens) && ph.opens >= ph.usualOpens * 1.6 && ph.opens >= ph.usualOpens + 25) { add(up, 1, `Jumping between apps: ${ph.opens} opens (you usually have about ${Math.round(ph.usualOpens)})`); hasData = true }
    if (ph.videoMins >= 180 && ph.videoMins >= (ph.usualVideo || 0) * 1.5) { add(down, 1, `${hm(ph.videoMins)} of video`); hasData = true }
  }

  const usual = Number.isFinite(f.tasksUsual) ? f.tasksUsual : null
  if (usual != null && usual >= 3 && Number.isFinite(f.tasksDone)) {
    if (f.tasksDone >= usual * 1.6 && f.tasksDone >= usual + 3) { add(up, 1, `Finished ${f.tasksDone} things (you usually finish about ${Math.round(usual)})`); hasData = true }
    if (f.seen !== null && f.tasksDone <= usual * 0.35) { add(down, 1, `Finished ${f.tasksDone} thing${f.tasksDone === 1 ? '' : 's'} (you usually finish about ${Math.round(usual)})`); hasData = true }
  }
  if (Number.isFinite(f.scheduled) && f.scheduled >= 3 && Number.isFinite(f.missed) && f.missed / f.scheduled >= 0.5) {
    add(down, 1, `Missed ${f.missed} of ${f.scheduled} planned things`); hasData = true
  }
  if ((f.missedStudy || []).length) { add(down, 1, `Skipped ${f.missedStudy.slice(0, 2).join(', ')}`); hasData = true }
  if (f.seen === false) { add(down, 1, 'Didn’t open Bloom all day'); hasData = true }
  if (f.seen === true) hasData = true

  const upPts = up.reduce((a, r) => a + r.pts, 0), downPts = down.reduce((a, r) => a + r.pts, 0)
  let state = 'unknown'
  if (hasData) {
    // Mixed is a strong word: a day only reads as mixed when the highs and the
    // lows both came from what you said about your mood (a high and a low that
    // each felt unwell, a long swing, a song you tied to mixed, your own word
    // for it), not from a late night on one side and a low check-in on the other.
    // Otherwise the stronger side is the read.
    const saidBoth = (sickHigh && sickLow) || (moods.length >= 2 && Math.max(...moods) - Math.min(...moods) >= 3) || !!(f.songs && f.songs.mixed)
    if (upPts >= DAY_THRESHOLD && downPts >= DAY_THRESHOLD) state = saidBoth ? 'mixed' : (downPts >= upPts ? 'depressive' : 'manic')
    else if (upPts >= DAY_THRESHOLD) state = 'manic'
    else if (downPts >= DAY_THRESHOLD) state = 'depressive'
    else if (flat >= 2) state = 'apathetic'
    else if (upPts >= 2 || downPts >= 2) state = 'unclear'
    // "Stable" is a claim about how you were, so it needs something that says
    // so: a mood you logged, a night Bloom saw, an answer you gave. Opening
    // the app or ticking tasks is not that; such a day stays "no read".
    else state = (moods.length > 0 || !!night || !!ans) ? 'stable' : 'unknown'
  }
  const confirmed = STATES.includes(f.self)
  return {
    date: f.date, up: upPts, down: downPts,
    guess: state, state: confirmed ? f.self : state, confirmed, hasData: hasData || confirmed,
    why: { up: up.map(r => r.text), down: down.map(r => r.text) },
  }
}

// The read over the last few days. A single odd day is noise; a state has to
// hold across days before Bloom names it.
//   days: scoreDay() results, oldest first, ending today.
// → { state, days, since, why: [text], enough, confirmed }
export function currentRead(days, { window = 5 } = {}) {
  const recent = (days || []).slice(-window)
  const known = recent.filter(d => d.state !== 'unknown')
  const count = (s) => known.filter(d => d.state === s).length
  // What you said most recently is the read, as long as it's in the window.
  const lastSaid = [...recent].reverse().find(d => d.confirmed)
  const newest = recent[recent.length - 1]
  let state = 'unknown'
  // …for the day you said it. Yesterday's word is yesterday's: it counts as
  // one day of that state below, but today is read fresh.
  if (lastSaid && lastSaid === newest) state = lastSaid.state
  else if (known.length < 2) state = 'unknown'
  else if (count('mixed') >= 2) state = 'mixed'
  else if (count('manic') + count('mixed') >= 2 && count('manic') >= count('depressive')) state = 'manic'
  else if (count('depressive') + count('mixed') >= 2) state = 'depressive'
  else if (count('apathetic') >= 2) state = 'apathetic'
  else if (count('stable') >= Math.max(2, Math.ceil(known.length / 2))) state = 'stable'
  else state = 'unclear'

  // How long it has held: back from today while days agree (unknown days don't
  // break a run; any other state does).
  let run = 0, since = null
  if (STATES.includes(state)) {
    const all = days || []
    for (let i = all.length - 1; i >= 0; i--) {
      const d = all[i]
      if (d.state === 'unknown' || d.state === 'unclear') { if (run === 0 && i < all.length - 3) break; continue }
      const same = d.state === state || (state === 'mixed' && (d.state === 'manic' || d.state === 'depressive')) || (d.state === 'mixed' && state !== 'stable' && state !== 'apathetic')
      if (!same) break
      run++; since = d.date
    }
  }
  const sides = state === 'manic' ? ['up'] : (state === 'depressive' || state === 'apathetic') ? ['down'] : state === 'stable' ? [] : ['up', 'down']
  const why = []
  for (const d of [...recent].reverse()) for (const side of sides) for (const t of d.why[side]) if (!why.includes(t)) why.push(t)
  return { state, days: run, since, why: why.slice(0, 6), enough: known.length >= 2, confirmed: !!lastSaid && lastSaid === newest && state === lastSaid.state }
}

export function readLine(read) {
  const m = STATE_META[read?.state] || STATE_META.unknown
  if (!read || read.state === 'unknown') return 'Not enough yet to say how you’re running.'
  if (read.state === 'unclear') return 'A few signs, nothing that’s held for more than a day.'
  const span = read.days > 1 ? ` · ${read.days} days` : ''
  if (read.confirmed) return `${m.label}, by your own word${span}`
  if (read.state === 'stable') return `Looks stable${span}`
  return `Signs of a ${m.short} stretch${span}`
}
