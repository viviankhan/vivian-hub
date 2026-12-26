// src/lib/placeAnswer.js
// ─────────────────────────────────────────────────────────────
// Questions about places, answered from where you were (lib/travels.js): which
// routes you drive most, where the time goes, and which places come with a
// mood, a symptom or an activity.
//
//   placeAnswer(question, travelIn, { now }) → { text, rows: [] } | null
//     travelIn(from, to)  travels() for those days; no days: everything read
//
// null means it isn't about places, and the rest of Ask takes it. It says what
// was recorded where, and when there is too little to compare, it says that.
//
// Pure: tests/placeAnswer.test.mjs.
// ─────────────────────────────────────────────────────────────
import { timeWindow, keywords } from './ask.js'
import { rated } from './ratingWords.js'
import { ENOUGH } from './travels.js'

export const nameOfPlace = (p) => p?.name || 'an unnamed spot'
export const longFor = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h${Math.round(m % 60) ? ` ${Math.round(m % 60)}m` : ''}`)
const times = (n) => `${n} time${n === 1 ? '' : 's'}`
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`)
const HOW = [['car', /\b(drive|drives|driving|drove|driven|car)\b/, 'drove', 'drives'], ['walk', /\b(walk|walks|walking|walked)\b/, 'walked', 'walks'], ['bus', /\bbus(es)?\b/, 'took the bus', 'bus rides'], ['bike', /\b(bike|biking|biked|cycle|cycling)\b/, 'biked', 'bike rides'], ['train', /\btrains?\b/, 'took the train', 'train rides']]
const FEEL = [['energy', /\b(energy|energi[sz]ed|energetic|tired|drained|exhausted|buzzing|lively)\b/, 'energy'], ['body', /\b(body|physical(ly)?|health|healthy|healthiest|sick|sickest|unwell)\b/, 'body'], ['mood', /\b(mood|moods|happy|happiest|sad|saddest|feel|feeling|felt|good|better|best|bad|worse|worst|low|lowest)\b/, 'mood']]
const DOWN = /\b(sad|saddest|worst|worse|bad|low|lowest|tired|drained|exhausted|sick|sickest|unwell|least)\b/

export function placeAnswer(question, travelIn, { now = Date.now() } = {}) {
  const low = ` ${String(question || '').toLowerCase().replace(/[?!.,]/g, ' ')} `
  const win = timeWindow(question, now), say = (text) => ({ text, rows: [] })
  const asksRoute = /\b(routes?|trips?|commutes?)\b/.test(low) || (/\b(drive|drove|driving|walk|bike|travel)\b/.test(low) && /\b(where|which|most)\b/.test(low) && /\b(most|often|usually)\b/.test(low))
  const asksWhere = /\bwhere\b/.test(low) || /\b(places?|locations?|spots?)\b/.test(low)
  const all = travelIn(win.from, win.to), named = all.places.filter(p => p.name)
  const one = named.filter(p => p.name.length > 2 && low.includes(` ${p.name.toLowerCase()} `)).sort((a, b) => b.name.length - a.name.length)[0]
  const asksAbout = !!one && /\bat\b|\babout\b/.test(low) && (FEEL.some(f => f[1].test(low)) || /\bwhat do i (do|usually do)\b|\bwhat (have|did) i do\b|\bhow (long|much time|often)\b/.test(low))
  // "Where did I put my keys" and "last time I was at" are the rest of Ask's.
  if (!asksRoute && !asksAbout && !(asksWhere && /\b(most|least|often|usually|associated|linked|go with|goes with|come with|comes with|spend|best|worst|better|worse|happiest|saddest|high|highest|low|lowest|feel|do i|am i|get|start)\b/.test(low))) return null
  const when = win.label ? ` ${win.label}` : ' in the last 28 days'
  if (!all.places.length) return say(`No places are recorded${when}.`)

  if (asksRoute) {
    const how = HOW.find(h => h[1].test(low)), rows = how ? all.routes.filter(r => r.modes[how[0]]).map(r => ({ ...r, n: r.modes[how[0]] })).sort((a, b) => b.n - a.n) : all.routes
    const line = (r) => `between ${nameOfPlace(r.a)} and ${nameOfPlace(r.b)}, ${times(r.n)}${r.mins ? `, usually about ${longFor(r.mins)}` : ''}`
    if (!rows.length) return say(how && all.routes.length ? `None of your trips${when} read as ${how[3]}. The route you made most, however you went: ${line(all.routes[0])}.` : `No trips between two places are recorded${when}.`)
    return say(`The route you ${how ? how[2] : 'made'} most${when}: ${line(rows[0])}.${rows.length > 1 ? ` Then ${rows.slice(1, 4).map(line).join('; ')}.` : ''}`)
  }

  const feel = FEEL.find(f => f[1].test(low))
  if (asksAbout) {
    // "How do I feel there" is all three; a word like energy or sick is that one.
    const only = feel && !/\b(feel|feeling|felt)\b/.test(low.replace(/\bmood\b/, '')) || (feel && feel[0] !== 'mood') ? feel[0] : null
    const bits = [`${longFor(one.mins)} over ${one.visits} visit${one.visits === 1 ? '' : 's'}`]
    for (const [key, , word] of FEEL) if (one[key] && (!only || only === key)) bits.push(`${word} ${rated(one[key].avg, key)} (${one[key].n} check-in${one[key].n === 1 ? '' : 's'}${one[key].elsewhere != null ? `; ${rated(one[key].elsewhere, key)} elsewhere` : ''})`)
    if (one.doing.length && !feel) bits.push(`what you did there: ${list(one.doing.slice(0, 4).map(d => `${d.what} (${d.n})`))}`)
    if (one.symptoms.length && (!only || only === 'body')) bits.push(`started there: ${list(one.symptoms.slice(0, 3).map(d => `${d.what} (${d.n})`))}`)
    return say(`${one.name}${when}: ${bits.join('; ')}.`)
  }

  // A symptom or an activity, by name.
  const words = keywords(win.rest).filter(w => !/^(where|place|places|location|locations|spot|spots|associated|linked|most|least|often|usually|come|comes|go|goes|start|starts|get|feel|spend|time)$/.test(w))
  const fits = (what) => words.some(w => { const s = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w; return s.length > 2 && what.toLowerCase().split(/[^a-z0-9]+/).some(x => x === w || x === s || (s.length > 4 && x.startsWith(s))) })
  for (const [field, verb] of [['symptoms', 'started'], ['doing', 'was done']]) {
    const got = all.places.map(p => { const f = p[field].filter(x => fits(x.what)); return { p, n: f.reduce((a, x) => a + x.n, 0), what: f[0]?.what } }).filter(x => x.n).sort((a, b) => b.n - a.n)
    if (!got.length) continue
    const top = got[0]
    return say(`${top.what} ${verb} most often at ${nameOfPlace(top.p)} (${times(top.n)})${got.length > 1 ? `, then ${list(got.slice(1, 4).map(x => `${nameOfPlace(x.p)} (${x.n})`))}` : ''}${when}.${field === 'symptoms' && top.p === all.places[0] ? ' That is also where you spent the most time, which could be all it is.' : ''}`)
  }

  if (feel) {
    const [key, , word] = feel, got = all.places.filter(p => p[key]?.n >= ENOUGH).sort((a, b) => b[key].avg - a[key].avg), show = (p) => `${nameOfPlace(p)} (${rated(p[key].avg, key)}, ${p[key].n} check-ins)`
    if (got.length < 2) return say(`There isn’t enough to compare yet. It takes ${ENOUGH} check-ins at each of two places${got.length ? `; ${show(got[0])} is the only one so far` : ''}.`)
    if (got[0][key].avg - got.at(-1)[key].avg < .3) return say(`Your ${word} was about the same everywhere with enough check-ins${when}: ${list(got.slice(0, 4).map(show))}.`)
    const down = DOWN.test(low), a = down ? got.at(-1) : got[0], b = down ? got[0] : got.at(-1)
    return say(`Your ${word} was ${down ? 'lowest' : 'highest'} at ${show(a)} and ${down ? 'highest' : 'lowest'} at ${show(b)}${when}. That is what you logged there, not proof the place did it.`)
  }
  if (!/\b(most|spend|time|often)\b/.test(low)) return null
  const rows = /\boften\b/.test(low) ? [...all.places].sort((a, b) => b.visits - a.visits) : all.places
  return say(`${/\boften\b/.test(low) ? 'You went most often to' : 'You spent the most time at'} ${nameOfPlace(rows[0])}${when}: ${longFor(rows[0].mins)} over ${rows[0].visits} visit${rows[0].visits === 1 ? '' : 's'}.${rows.length > 1 ? ` Then ${list(rows.slice(1, 4).map(p => `${nameOfPlace(p)} (${longFor(p.mins)})`))}.` : ''}`)
}
