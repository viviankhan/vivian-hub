// What tends to come with one thing you tapped on Insights: a mood, a feeling,
// your energy, how your body felt, a symptom. Vivian (2026-12-26): "click on an
// icon observation and see correlational or predictive indicators as bigger and
// less likely impacts as being smaller".
//
//   around(what, input) → { more, less, days, compared }
//     what    'mood' | 'energy' | 'body' | 'feel:<id>' | 'sym:<id>'
//     more    what came with more of it (or a better level), strongest first
//     less    what came with less of it (or a lower level)
//     days    how many days had an answer for it
//     rows      the days it looked at, for lib/why.js
//     compared  how many things had enough days on both sides to compare
//   Each: { id, driver, name, lag, size, stage, head, text, nWith, nWithout }
//     lag     1 is the day before, so it can hint at tomorrow. 0 is the same day
//     size    0 to 1: how big the difference is, and how rarely shuffled days
//             give one like it (lib/scientist.js shuffleP). Not scaled to the
//             biggest, so a page of weak ones is a page of small ones
//     stage   held | checking (a pattern Bloom wrote down) | seen (rare by
//             chance, but not checked on later days) | loose (chance gives one
//             like it often enough, and many things are looked at here)
//
// It says what goes together, never why. A pattern that didn't hold up, isn't so
// lately, or that you marked as not you, is left out.
// Pure: tests/around.test.mjs.
import { RULES, cutOf, driversOf, gapOf, isPast, pairsFor, putAway, shuffleP, symptomDriver, theoryHead, theoryText } from './scientist.js'
import { dayKey } from './study.js'
import { emotionMeta, isNeutral } from './wellness.js'
import { levelDays } from './dayInputs.js'

export const AROUND = { shuffles: 600, maxP: .2, each: 5 }
// How much was logged or ticked off in all is many unrelated things added up, so
// it isn't one of the things shown here (ChatGPT's #66 answers, 2026-12-26).
const LEFT_OUT = ['done']
const has = (v) => v != null && Number.isFinite(v)
export const NAMES = { bed: 'Late phone use', quiet: 'Longer overnight phone inactivity', wake: 'Later start', phone: 'More time on phone', video: 'More time watching video', ai: 'More time with Claude or ChatGPT', sore: 'A physical symptom', well: 'A good condition', away: 'More time away from home', planned: 'More booked than usual', songs: 'More music', slip: 'More tasks skipped or moved', sliprow: 'Tasks skipped or moved 3 days in a row', sun: 'More sun', warm: 'A warmer day', wet: 'Rain or snow', work: 'Longer at work', mood: 'Better mood', energy: 'More energy',
  moved: 'Exercise', people: 'People', done: 'More done that day', wrote: 'Journal', dose: 'A dose you didn’t get to', 'did:helping': 'Helping others', 'did:learning': 'Learning', 'did:making': 'Creative work', 'did:freedom': 'Independence', 'did:fairness': 'Fairness', 'did:achieve': 'Achieving', 'did:fun': 'Leisure', 'did:spirit': 'Faith' }
const cap = (s) => s[0].toUpperCase() + s.slice(1)
// A thing you did, wrote about or were at, and the small words over its name.
const KIND = { said: 'You wrote about', task: 'You did', at: 'You were at', goal: 'Progress on', since: '3+ days with no record of', med: 'You took', before: 'The week before', wait: 'Waiting to hear about', after: 'The week after finding out' }
export const titleOf = (key, given = '') => { if (given && String(key).startsWith('sym:')) return { over: 'You logged', name: given }; if (given && String(key).startsWith('level:')) return { over: 'Higher', name: given }; const [, k, n] = /^(\w+):(.*)$/.exec(key) || []; return KIND[k] ? { over: KIND[k], name: k === 'said' ? cap(n) : n } : { over: '', name: nameOf({ key }) } }
export const nameOf = (d) => d.name || NAMES[d.key] || (d.key.startsWith('said:') ? `Wrote about ${d.key.slice(5)}` : d.key.startsWith('since:') ? `3+ days with no record of ${d.key.slice(6)}` : d.key.startsWith('goal:') ? `Progress on ${d.key.slice(5)}` : d.key.startsWith('at:') ? `At ${d.key.slice(3)}` : null) || (/^(before|wait|after):/.test(d.key) ? `${KIND[d.key.split(':')[0]]} ${d.key.replace(/^\w+:/, '')}` : null) || cap(d.key.replace(/^(genre|meal|did|task|med|with|at|goal|since):/, ''))

// The days again, with the feeling tapped and each symptom as columns. A symptom
// is 1 on a day it was logged, and 0 only when something else was that day.
export function daysWith(table, { feeling = null, checkins = [], episodes = [] }) {
  const felt = new Map(), sym = new Map()
  for (const c of feeling ? checkins || [] : []) { const at = Date.parse(c?.ts); if (Number.isFinite(at)) felt.set(dayKey(at), felt.get(dayKey(at)) || (c.emotions || []).includes(feeling)) }
  for (const e of episodes || []) { const at = Date.parse(e?.start); if (e?.effectId && Number.isFinite(at)) sym.set(e.effectId, (sym.get(e.effectId) || new Set()).add(dayKey(at))) }
  return table.map(r => ({ ...r, ...(feeling ? { ['feel:' + feeling]: felt.has(r.date) ? +felt.get(r.date) : null } : {}),
    ...Object.fromEntries([...sym].map(([id, on]) => ['sym:' + id, on.has(r.date) ? 1 : has(r.mood) || has(r.done) || has(r.energy) || [...sym.values()].some(s => s.has(r.date)) ? 0 : null])) }))
}

//   only  (driver key) → whether to look at it, for a question about people or one thing (lib/ask.js affectAnswer)
export function around(what, { table = [], checkins = [], episodes = [], effects = [], theories = [], feedback = {}, today, only = null }) {
  const feeling = what.startsWith('feel:') ? what.slice(5) : null, called = (id) => (effects || []).find(f => f.id === id)?.name || 'that'
  // A neutral one is looked at by what it was rated, not by whether it was logged.
  const neutral = new Set((effects || []).filter(isNeutral).map(f => f.id)), level = what.startsWith('sym:') && neutral.has(what.slice(4)) ? what.slice(4) : null, rows = daysWith(table, { feeling, checkins, episodes })
  if (level) { const own = called(level).trim().toLowerCase(), l = levelDays({ episodes, effects }), id = Object.keys(l.each).find(k => l.names[k].toLowerCase() === own) || level; what = 'level:' + id; for (const r of rows) r[what] = l.each[id]?.[r.date] ?? null }
  const days = rows.filter(r => r.date < today && has(r[what])).length
  const drivers = [...driversOf(table).filter(d => !d.key.startsWith('sym:')), ...new Set((episodes || []).map(e => e?.effectId).filter(id => !neutral.has(id) && (effects || []).some(f => f.id === id)))].map(d => (typeof d === 'string' ? { ...symptomDriver('sym:' + d, called(d)), name: called(d) } : d)).filter(d => d.key !== what && !LEFT_OUT.includes(d.key) && (!only || only(d.key, nameOf(d))))
  const outcomeName = feeling ? emotionMeta(feeling)?.name : level ? called(level).trim() : what.startsWith('sym:') ? called(what.slice(4)) : null, found = []
  let compared = 0
  for (const d of drivers) {
    let best = null
    // One that didn't hold up, or isn't so lately, isn't brought back by looking at the other day.
    if (theories.some(t => t.driver === d.key && t.outcome === what && (t.verdict === 'dropped' || isPast(t)))) continue
    const values = rows.filter(r => r.date < today).map(r => r[d.key]).filter(has)
    if (values.length < RULES.minSide * 2) continue
    for (const lag of d.lags) {
      const id = `t:${d.key}>${what}:${lag}${d.key === 'work' ? ':v2' : ''}`, known = theories.find(t => t.id === id)
      if (putAway(feedback, id)) continue
      const t = { id, driver: d.key, driverName: d.name, outcome: what, outcomeName, lag, cut: known ? known.cut : d.cut ? cutOf(values) : null }
      const ps = pairsFor(rows, t, { before: today }), g = gapOf(ps)
      if (!g || g.nWith < RULES.minSide || g.nWithout < RULES.minSide ) continue
      compared++
      if (!g.gap) continue
      const p = shuffleP(ps, AROUND.shuffles)
      if (p > AROUND.maxP) continue
      const m = ps.reduce((n, x) => n + x.y, 0) / ps.length, sd = Math.sqrt(ps.reduce((n, x) => n + (x.y - m) ** 2, 0) / ps.length)
      const size = Math.sqrt(Math.min(1, -Math.log10(p) / 2.7) * Math.min(1, Math.abs(g.gap) / sd / 1.2))
      const full = { ...t, ...g }, stage = known ? (known.verdict === 'held' ? 'held' : 'checking') : p <= RULES.hunchP ? 'seen' : 'loose'
      if (!best || size > best.size) best = { id, driver: d.key, name: nameOf(d), lag, size, stage, p, gap: g.gap, nWith: g.nWith, nWithout: g.nWithout, t: full, head: theoryHead(full), text: theoryText(full) }
    }
    if (best) found.push(best)
  }
  found.sort((a, b) => b.size - a.size || a.id.localeCompare(b.id))
  return { days, compared, rows: Object.assign(rows, { things: table.things, covered: table.covered, genres: table.genres, names: table.names }), more: found.filter(f => f.gap > 0).slice(0, AROUND.each), less: found.filter(f => f.gap < 0).slice(0, AROUND.each) }
}
