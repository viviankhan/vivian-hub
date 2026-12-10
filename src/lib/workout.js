// src/lib/workout.js
// ─────────────────────────────────────────────────────────────
// What you did at a workout, kept so Bloom can ask about the next one with
// your own usual climbs and exercises already on the list.
//
// A workout is written down in the "How did it go?" note of the task it
// belongs to (the day note, lib/lifelog.js). Written in your own words, it is
// read back by `readWorkout`:
//
//   "I climbed one 5.10, up and down one 5.8, half way up 2 purple 5.10s.
//    Did at least 25 sit ups and stretched my left and right splits."
//   → climbs: 5.10 ×1 to the top, 5.8 ×1 up and down, 5.10 ×2 partway (purple)
//     moves: sit-ups 25 · stretches: left split, right split
//
// Logged from the workout sheet, the same shape is kept on the note as
// `workout`, so it needs no reading. `usualWorkout` counts every past workout
// and puts what you do most first; `workoutLine` says one back in a line.
//
// Pure: tests/workout.test.mjs.
// ─────────────────────────────────────────────────────────────

// ── Which tasks are workouts ───────────────────────────────────

// The words in a task's name that make it a workout ("Climbing at Roca",
// "Worked out at the Y", "Yoga"). Not "run": "run errands" is not a workout.
const WORKOUT_RE = /\b(climb\w*|boulder\w*|workout|work(?:ed|ing)? out|gym|exercis\w*|lift(?:ing|ed)?|weights|yoga|pilates|swim\w*|cardio|crossfit|training)\b/i
const CLIMB_RE = /\b(climb\w*|boulder\w*)\b/i

export function isWorkoutTask(task) {
  if (!task) return false
  const cats = [task.cat, ...(Array.isArray(task.cats) ? task.cats : [])].map(c => String(c || '').toLowerCase())
  return WORKOUT_RE.test(String(task.text || task.title || '')) || cats.includes('fitness')
}
export function isClimbing(task) { return CLIMB_RE.test(String(task?.text || task?.title || '')) }

// ── Grades ─────────────────────────────────────────────────────

// Rope grades on the Yosemite scale, in order, with the − and + a gym puts on
// 5.10 and up. Your own grades are chosen first for the sheet; these fill the
// rest. Any other grade (5.11a) can be typed in.
export const GRADE_LADDER = ['5.5', '5.6', '5.7', '5.8', '5.9', '5.10-', '5.10', '5.10+', '5.11-', '5.11', '5.11+', '5.12-', '5.12', '5.12+', '5.13']
const ladderAt = (g) => GRADE_LADDER.indexOf(g)

// "5.10a" and "5.10 +" are written as 5.10a and 5.10+; a, b, c, d are kept as
// written because some gyms use those.
export function normGrade(raw) {
  const m = String(raw || '').trim().toLowerCase().match(/^5\.(\d{1,2})\s*([abcd]|\+|-|−)?$/)
  if (!m) return ''
  const sign = m[2] === '−' ? '-' : (m[2] || '')
  return `5.${Number(m[1])}${sign}`
}
// Sort order for any grade: by number, then −, plain, a–d, +.
function gradeRank(g) {
  const m = String(g).match(/^5\.(\d+)(.*)$/)
  if (!m) return 999
  const sub = { '-': 0, '': 1, a: 2, b: 3, c: 4, d: 5, '+': 6 }[m[2]] ?? 1
  return Number(m[1]) * 10 + sub
}
export function byGrade(a, b) { return gradeRank(a) - gradeRank(b) }

// How a climb went. The words are the ones you used.
export const CLIMB_WAYS = [
  { id: 'top', label: 'To the top' },
  { id: 'updown', label: 'Up and down' },
  { id: 'part', label: 'Partway' },
]
const WAY_LABEL = Object.fromEntries(CLIMB_WAYS.map(w => [w.id, w.label.toLowerCase()]))

// ── Exercises ──────────────────────────────────────────────────

// Counted exercises: id, what the button says, its icon (an <Ico> name), the
// words that mean it, and what its number counts.
export const MOVES = [
  { id: 'situps', label: 'Sit-ups', icon: 'seated', re: /\bsit[\s-]?ups?\b|\bcrunch(?:es)?\b/i, unit: '' },
  { id: 'pushups', label: 'Push-ups', icon: 'armFlex', re: /\bpush[\s-]?ups?\b|\bpress[\s-]?ups?\b/i, unit: '' },
  { id: 'pullups', label: 'Pull-ups', icon: 'handsUp', re: /\bpull[\s-]?ups?\b|\bchin[\s-]?ups?\b/i, unit: '' },
  { id: 'squats', label: 'Squats', icon: 'lifter', re: /\bsquats?\b/i, unit: '' },
  { id: 'lunges', label: 'Lunges', icon: 'walk', re: /\blunges?\b/i, unit: '' },
  { id: 'plank', label: 'Plank', icon: 'timer', re: /\bplanks?\b/i, unit: 'sec' },
  { id: 'burpees', label: 'Burpees', icon: 'runFast', re: /\bburpees?\b/i, unit: '' },
  { id: 'legraises', label: 'Leg raises', icon: 'gymnastics', re: /\bleg[\s-]?raises?\b/i, unit: '' },
]
const MOVE_BY_ID = new Map(MOVES.map(m => [m.id, m]))
export const moveMeta = (id) => MOVE_BY_ID.get(id) || null

// Stretches: named ones you can tick. Splits are left, right and middle.
export const STRETCHES = ['Left split', 'Right split', 'Middle split', 'Hamstrings', 'Hip flexors', 'Butterfly', 'Pigeon', 'Quads', 'Shoulders', 'Calves', 'Back']
const STRETCH_WORDS = [
  ['Hamstrings', /hamstring/i], ['Hip flexors', /hip[\s-]?flexor/i], ['Butterfly', /butterfly/i], ['Pigeon', /pigeon/i],
  ['Quads', /\bquad/i], ['Shoulders', /shoulder/i], ['Calves', /\bcal(f|ves)\b/i], ['Back', /\bback\b/i],
]

// ── Reading a note ─────────────────────────────────────────────

const NUM_WORDS = { a: 1, an: 1, one: 1, once: 1, two: 2, twice: 2, three: 3, thrice: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 }
const COLORS = ['purple', 'red', 'blue', 'green', 'yellow', 'orange', 'pink', 'black', 'white', 'teal', 'gray', 'grey', 'brown']
const GRADE_RE = /\b5\.(\d{1,2})\s*([abcd](?![a-z])|\+|-(?!\d)|−)?/gi

// The number just before a spot in a clause ("2 purple 5.10s", "at least 25
// sit ups", "one 5.8"), or after it ("5.8 x3", "5.8 three times").
function countNear(before, after) {
  const b = before.toLowerCase().match(/(\d{1,3}|[a-z]+)\s+(?:(?:more|extra|of|the|purple|red|blue|green|yellow|orange|pink|black|white|teal|gr[ae]y|brown)\s+)*$/)
  if (b) {
    if (/^\d+$/.test(b[1])) return Number(b[1])
    if (NUM_WORDS[b[1]]) return NUM_WORDS[b[1]]
  }
  const a = after.toLowerCase().match(/^\s*(?:s\b)?\s*(?:x|×)\s*(\d{1,2})\b|^\s*(?:s\b)?\s*(\d{1,2}|[a-z]+)\s+times\b|^\s*(?:s\b)?\s*(twice|thrice)\b/)
  if (a) {
    const w = a[1] || a[2] || a[3]
    if (/^\d+$/.test(w)) return Number(w)
    if (NUM_WORDS[w]) return NUM_WORDS[w]
  }
  return 1
}

// The pieces of a sentence that each say one thing. "left and right splits"
// stays together, so it is split on commas, semicolons and full stops only,
// and on "and" only where a grade or exercise follows it.
function clauses(text) {
  return String(text || '')
    .replace(/\b5\.(\d)/g, '5․$1')            // keep "5.10" from splitting on its dot
    .split(/[,;\n]|\.(?=\s|$)|\s+(?:and|then|plus)\s+(?=(?:\d|one|two|three|a\s|did|up|half|part))/i)
    .map(s => s.replace(/․/g, '.').trim())
    .filter(Boolean)
}

// Read what a note says was done. → { climbs, moves, stretches } (empty lists
// and {} when it says nothing a workout would).
export function readWorkout(text) {
  const climbs = []
  const moves = {}
  const stretches = []
  for (const c of clauses(text)) {
    const updown = /\bup\s*(?:and|&|n)\s*down\b|\bdown[\s-]?climb/i.test(c)
    const part = /\b(?:half|part)[\s-]?way\b|\bnot all the way\b|\bdidn'?t (?:top|finish)\b|\bfell\b/i.test(c)
    const way = updown ? 'updown' : part ? 'part' : 'top'
    const color = COLORS.find(k => new RegExp(`\\b${k}\\b`, 'i').test(c)) || ''
    let m
    GRADE_RE.lastIndex = 0
    while ((m = GRADE_RE.exec(c))) {
      const grade = normGrade(`5.${m[1]}${m[2] || ''}`)
      if (!grade) continue
      const n = countNear(c.slice(0, m.index), c.slice(m.index + m[0].length))
      climbs.push({ grade, way, n, ...(color ? { color: color === 'grey' ? 'gray' : color } : {}) })
    }
    for (const mv of MOVES) {
      const hit = c.match(mv.re)
      if (!hit) continue
      let n = countNear(c.slice(0, hit.index), c.slice(hit.index + hit[0].length))
      // A plank is held for a time: "plank for 60 seconds", "2 minute plank".
      if (mv.unit === 'sec') {
        const t = c.match(/(\d{1,3})\s*(s|sec|secs|seconds|m|min|mins|minutes)\b/i)
        n = t ? Number(t[1]) * (/^m/i.test(t[2]) ? 60 : 1) : 0
      }
      moves[mv.id] = (moves[mv.id] || 0) + n
    }
    if (/\bstretch|\bsplits?\b/i.test(c)) {
      if (/\bsplits?\b/i.test(c)) {
        const sides = [['left', 'Left split'], ['right', 'Right split'], ['middle|center|centre|straddle', 'Middle split']]
        let any = false
        for (const [w, name] of sides) if (new RegExp(`\\b(?:${w})\\b`, 'i').test(c)) { stretches.push(name); any = true }
        if (!any) stretches.push('Left split', 'Right split')
      }
      for (const [name, re] of STRETCH_WORDS) if (re.test(c)) stretches.push(name)
      if (!/\bsplits?\b/i.test(c) && !STRETCH_WORDS.some(([, re]) => re.test(c))) stretches.push('Stretched')
    }
  }
  return { climbs: mergeClimbs(climbs), moves, stretches: [...new Set(stretches)] }
}

function mergeClimbs(list) {
  const out = []
  for (const c of list) {
    const same = out.find(o => o.grade === c.grade && o.way === c.way && (o.color || '') === (c.color || ''))
    if (same) same.n += c.n
    else out.push({ ...c })
  }
  return out
}

export function isEmptyWorkout(w) {
  return !w || (!(w.climbs || []).some(c => c.n > 0) && !Object.values(w.moves || {}).some(n => n > 0) && !(w.stretches || []).length)
}

// What a day note says was done: the sheet's own record if there is one,
// else what its words say.
export function workoutOfNote(note) {
  if (!note) return null
  if (note.workout && !isEmptyWorkout(note.workout)) return note.workout
  const read = readWorkout(note.text)
  return isEmptyWorkout(read) ? null : read
}

// ── Learning what you usually do ───────────────────────────────

// Every past workout → your grades, exercises and stretches, most done first.
//   grades:    `show` grades, easiest first: the ones you've climbed most,
//              then the grades around them on the ladder
//   moves:     every exercise, the ones you've done first (most first)
//   stretches: the named stretches, the ones you've done first
//   last:      for each exercise, the number you did last time
export function usualWorkout(workouts = [], { show = 6 } = {}) {
  const gradeCount = new Map(), moveCount = new Map(), stretchCount = new Map(), last = {}
  for (const w of workouts) {
    if (!w) continue
    for (const c of w.climbs || []) gradeCount.set(c.grade, (gradeCount.get(c.grade) || 0) + (c.n || 1))
    for (const [id, n] of Object.entries(w.moves || {})) { if (n > 0) { moveCount.set(id, (moveCount.get(id) || 0) + 1); last[id] = n } }
    for (const s of w.stretches || []) stretchCount.set(s, (stretchCount.get(s) || 0) + 1)
  }
  const most = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
  const grades = most(gradeCount).slice(0, show)
  // Fill with the grades around yours: alternately one up and one down from
  // the middle of what you climb. With nothing logged yet, 5.7 to 5.10+.
  const mine = grades.map(ladderAt).filter(i => i >= 0)
  const mid = mine.length ? Math.round(mine.reduce((a, b) => a + b, 0) / mine.length) : ladderAt('5.10-')
  for (let step = 0; grades.length < show && step < GRADE_LADDER.length * 2; step++) {
    const off = step % 2 ? -Math.ceil(step / 2) : Math.ceil(step / 2)
    const g = GRADE_LADDER[mid + off]
    if (g && !grades.includes(g)) grades.push(g)
  }
  grades.sort(byGrade)
  const usedMoves = most(moveCount).filter(id => MOVE_BY_ID.has(id))
  const moves = [...usedMoves, ...MOVES.map(m => m.id).filter(id => !usedMoves.includes(id))]
  const usedStretches = most(stretchCount).filter(s => s !== 'Stretched')
  const stretches = [...usedStretches, ...STRETCHES.filter(s => !usedStretches.includes(s))]
  return { grades, moves, stretches, last, logged: workouts.filter(Boolean).length }
}

// ── Saying it back ─────────────────────────────────────────────

// One line for what was done, in the order it was logged:
//   "5.10 to the top · 5.8 up and down · 2× 5.10 partway (purple) · 25 sit-ups · Stretched: left split, right split"
export function workoutLine(w) {
  if (isEmptyWorkout(w)) return ''
  const parts = []
  for (const c of (w.climbs || []).filter(c => c.n > 0)) {
    parts.push(`${c.n > 1 ? `${c.n}× ` : ''}${c.grade} ${WAY_LABEL[c.way] || WAY_LABEL.top}${c.color ? ` (${c.color})` : ''}`)
  }
  for (const [id, n] of Object.entries(w.moves || {})) {
    const m = moveMeta(id)
    if (!m || !(n > 0)) continue
    parts.push(m.unit === 'sec' ? `${m.label.toLowerCase()} ${n >= 60 && n % 60 === 0 ? `${n / 60} min` : `${n} s`}` : `${n} ${m.label.toLowerCase()}`)
  }
  const st = (w.stretches || []).filter(s => s !== 'Stretched')
  if (st.length) parts.push(`Stretched: ${st.map(s => s.toLowerCase()).join(', ')}`)
  else if ((w.stretches || []).includes('Stretched')) parts.push('Stretched')
  return parts.join(' · ')
}

// ── Which workout to ask about ─────────────────────────────────

// The workout to ask about when the app opens: a workout task from the last
// `withinHours` that has ended, isn't logged (no record and no words that read
// as one) and wasn't skipped or put off. Newest first.
//   tasks: [{ id, text, date, time, durationMins, done, cat, cats }]
//   notes: the day notes, keyed `${date}_${id}`
//   answered: { [noteKey]: true } — logged or skipped
//   later: { [noteKey]: ms } — "Later" until then
export function workoutToAsk({ tasks = [], notes = {}, answered = {}, later = {}, now = Date.now(), withinHours = 18 } = {}) {
  const out = []
  for (const t of tasks) {
    if (!t || !t.date || !t.time || !isWorkoutTask(t)) continue
    const [y, mo, d] = t.date.split('-').map(Number)
    const [h, mi] = String(t.time).split(':').map(Number)
    const startMs = new Date(y, mo - 1, d, h, mi || 0).getTime()
    const endMs = startMs + (t.durationMins || 60) * 60000
    if (!(endMs <= now || t.done) || now - endMs > withinHours * 3600000) continue
    const key = `${t.date}_${t.id}`
    if (answered[key] || (later[key] && later[key] > now)) continue
    if (workoutOfNote(notes[key])) continue
    out.push({ key, id: t.id, date: t.date, title: t.text || t.title || 'Workout', startMs, endMs, climbing: isClimbing(t) })
  }
  return out.sort((a, b) => b.endMs - a.endMs)[0] || null
}

// Where a workout was, from a task's name: "Climbing at Roca Climbing &
// Fitness" → "Roca Climbing & Fitness". '' when the name doesn't say.
export function workoutPlace(title) {
  const m = String(title || '').match(/\b(?:at|@)\s+(.+)$/i)
  return m ? m[1].trim() : ''
}
