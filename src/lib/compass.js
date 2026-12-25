// src/lib/compass.js
// ─────────────────────────────────────────────────────────────
// Your goals, and where your recorded time went against them.
//
// The goals are a short ranked list (first = most important), kept in the
// synced blob `life_compass` and editable in Insights → Goals. Until you edit
// it, Bloom starts from DEFAULT_GOALS: each one says where it came from.
//
// Every time entry (a task you finished, time you logged, a Claude or
// ChatGPT sitting from lib/aiTime.js) is matched to one goal:
//   0. by the goal it names, when it names one (your hours at work);
//   1. by its DUET project, when it has one;
//   2. by the words in its title, note and subtasks, goals in rank order;
//   3. by its label (category).
// Building Bloom and DUET is a row of its own ("tools"): the tools exist to
// serve the goals, so their time counts for part of a goal's.
//
// The order on the page is by contribution: minutes × the goal's weight. The
// first goal weighs 1, each one down the list a little less (never under
// FLOOR), tools TOOLS_WEIGHT, anything unmatched nothing. The page says so.
//
// Advice comes from fixed rules (RULES below, thresholds in LIMITS). Each says
// what was recorded, then one change to try. Nothing here guesses at why, or
// says how you should feel about it.
//
//   goalsOf(blob)                → goals (DEFAULT_GOALS when none saved)
//   matchGoal(entry, goals)      → goal id | 'tools' | null
//   rankTime(entries, goals)     → { rows, matchedMins, totalMins, goalsUsed }
//   advice({ rank, sittings, goals, now, phrase }) → [{ id, said, tryThis }]
//
// Pure: tests/compass.test.mjs.
// ─────────────────────────────────────────────────────────────
import { lateNights } from './aiTime.js'

export const FLOOR = 0.4
export const STEP = 0.15
export const TOOLS_WEIGHT = 0.4

export const LIMITS = {
  minMatchedMins: 180,     // under 3 hours toward goals, the balance rules stay quiet
  topShare: 0.25,          // the first goal under a quarter of goal time is worth a word
  lateNights: 3,           // sittings past midnight on this many of the last 7 nights
  longSittingMins: 150,    // a sitting this long without a 12-minute break
  quietGoalTop: 3,         // the first N goals are checked for a week with no time
}

// Where Bloom starts. `why` is shown under each goal.
export const DEFAULT_GOALS = [
  { id: 'mbl-cll', name: 'MBL/CLL project', why: 'You said on Dec 9 that MBL/CLL is the highest priority. Your hours at work count toward it, from the check-ins at the place your Work block happens. The advice that compares goals looks at time outside work, so it starts from the next goal.', atWork: true,
    words: 'mbl, cll, dendritic, dc panel, flow, aurora, stain, thaw, gating, flowjo, lab, bone marrow',
    projects: ['mbl-cll'], cats: ['lab', 'career'] },
  { id: 'mcat', name: 'MCAT', why: 'Your MCAT 528 system runs four blocks a day.',
    words: 'mcat, khan, aamc, uworld, kaplan, cars, psych soc, bio/biochem, chem/phys, practice test, anki',
    projects: ['mcat'], cats: ['study'] },
  { id: 'apps', name: 'MD-PhD / PhD applications', why: 'A project in DUET.',
    words: 'md-phd, mdphd, phd, application, personal statement, amcas, recommendation, letter, interview prep',
    projects: ['mdphd'], cats: [] },
  { id: 'class', name: 'IMM 5100', why: 'Your class this term.',
    words: 'imm 5100, imm5100, immunology class, lecture, janeway, problem set',
    projects: ['imm5100'], cats: ['class'] },
  { id: 'body', name: 'Body: climbing, moving, eating', why: 'What Bloom looks after you for. Sleep is left out: its hours would outweigh everything else.',
    words: 'climb, climbing, roca, gym, workout, walk, run, salsa, breakfast, lunch, dinner, cook, meal',
    projects: [], cats: ['fitness', 'health'] },
  { id: 'writing', name: 'Writing', why: 'A project in DUET.',
    words: 'shiori, fic, fanfic, chapter, novel, love thy neighbor, prequel, manuscript',
    projects: ['shiori-fic', 'writing-voice'], cats: [] },
]
export const TOOLS = {
  id: 'tools', name: 'Building Bloom & DUET',
  words: 'bloom dev, bloom app, bloom development, duet, vivian hub, vivian-hub, app development, coding, hcm, seed',
  projects: ['bloom', 'duet', 'migration-queue', 'hcm-orb', 'project-killua', 'basescheduled'],
}

const clean = (g, i) => ({
  id: String(g?.id || `g-${i}`), name: String(g?.name || '').trim() || 'Goal', why: String(g?.why || ''),
  words: String(g?.words || ''), projects: Array.isArray(g?.projects) ? g.projects.map(String) : [], cats: Array.isArray(g?.cats) ? g.cats.map(String) : [],
  // The goal your work day is for. Your hours at work count toward it
  // (lib/workHours.js); the rules below compare time outside work, so they
  // skip it.
  atWork: !!g?.atWork,
})
export function goalsOf(blob) {
  const list = Array.isArray(blob?.goals) ? blob.goals.filter(g => g && g.name) : null
  return (list && list.length ? list : DEFAULT_GOALS).map(clean)
}
// Whether the goals Bloom starts from are really this person's: their own tasks
// are about at least two of them. Someone else's account keeps nothing.
export function startingGoalsFit(tasks, goals = DEFAULT_GOALS) {
  const hit = new Set()
  for (const t of tasks || []) {
    const text = `${t?.text || ''} ${t?.description || ''}`
    for (const g of goals) if (!hit.has(g.id) && wordRes(g.words).some(re => re.test(text))) hit.add(g.id)
    if (hit.size >= 2) return true
  }
  return false
}
export const weightOf = (i) => Math.max(FLOOR, 1 - STEP * i)

// "dc panel, flow" → regexes that match whole words or phrases.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const wordRes = (words) => String(words || '').split(/[,\n]/).map(w => w.trim().toLowerCase()).filter(Boolean)
  .map(w => new RegExp(`(^|[^a-z0-9])${esc(w)}($|[^a-z0-9])`, 'i'))
const textOf = (e) => `${e?.title || ''} ${e?.desc || ''} ${e?.subs || ''}`

export function matchGoal(entry, goals) {
  const all = [...(goals || []), TOOLS]
  // An entry that says which goal it is for (your hours at work).
  if (entry?.goal && all.some(x => x.id === entry.goal)) return entry.goal
  if (entry?.project) {
    const g = all.find(x => (x.projects || []).includes(entry.project))
    if (g) return g.id
  }
  const text = textOf(entry)
  for (const g of all) if (wordRes(g.words).some(re => re.test(text))) return g.id
  if (entry?.cat) {
    const g = (goals || []).find(x => (x.cats || []).includes(entry.cat))
    if (g) return g.id
  }
  return null
}

export function rankTime(entries, goals) {
  const rows = new Map()
  const row = (id, name, kind, weight, rank) => rows.get(id) || rows.set(id, { id, name, kind, weight, rank, mins: 0, aiMins: 0, n: 0, entries: [] }).get(id)
  ;(goals || []).forEach((g, i) => row(g.id, g.name, 'goal', weightOf(i), i + 1))
  for (const e of entries || []) {
    const mins = Number(e?.mins) || 0
    if (mins <= 0) continue
    const id = matchGoal(e, goals)
    const r = id === 'tools' ? row('tools', TOOLS.name, 'tools', TOOLS_WEIGHT, null)
      : id ? rows.get(id) : row('other', 'Not matched to a goal', 'other', 0, null)
    r.mins += mins; r.n++; r.entries.push(e)
    if (e.kind === 'ai') r.aiMins += mins
  }
  const list = [...rows.values()].map(r => ({ ...r, score: r.mins * r.weight }))
  const totalMins = list.reduce((a, r) => a + r.mins, 0)
  const matchedMins = list.filter(r => r.kind === 'goal').reduce((a, r) => a + r.mins, 0)
  list.sort((a, b) => (a.kind === 'other') - (b.kind === 'other') || b.score - a.score || (a.rank ?? 99) - (b.rank ?? 99))
  return { rows: list.map(r => ({ ...r, share: totalMins ? r.mins / totalMins : 0 })), totalMins, matchedMins, goalsUsed: goals || [] }
}

export const hrs = (mins) => { const m = Math.round(mins); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h` }
const clockOf = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayOf = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long' })

// The most important goal that happens outside the work day, and the minutes
// recorded toward all such goals.
const firstOffWork = (goals) => (goals || []).find(g => !g.atWork) || null
const offWorkMins = (rank, goals) => (goals || []).filter(g => !g.atWork).reduce((a, g) => a + (rank.rows.find(r => r.id === g.id)?.mins || 0), 0)

// One rule each. A rule returns null when it has nothing to say.
export const RULES = [
  // The first goal getting a small share of goal time.
  function topLow({ rank, goals, phrase }) {
    const top = firstOffWork(goals)
    if (!top) return null
    const pool = offWorkMins(rank, goals)
    if (pool < LIMITS.minMatchedMins) return null
    const mins = rank.rows.find(x => x.id === top.id)?.mins || 0
    if (mins >= pool * LIMITS.topShare) return null
    return { id: 'top-low', said: `${top.name} got ${hrs(mins)} of the ${hrs(pool)} recorded toward your goals outside work ${phrase}.`,
      tryThis: `Put your first free block of each day on ${top.name}, before anything else on the list.` }
  },
  // Building the tools taking more time than the first goal outside work.
  function toolsOver({ rank, goals }) {
    const top = firstOffWork(goals)
    const tools = rank.rows.find(x => x.id === 'tools')
    if (!top || !tools || tools.mins < LIMITS.minMatchedMins) return null
    const topMins = rank.rows.find(x => x.id === top.id)?.mins || 0
    if (tools.mins <= topMins) return null
    return { id: 'tools-over', said: `Building Bloom and DUET: ${hrs(tools.mins)}. ${top.name}: ${hrs(topMins)}.`,
      tryThis: `Keep app building to one set stretch a day, after the ${top.name} block.` }
  },
  // Sittings with Claude or ChatGPT that ran past midnight.
  function late({ sittings, now }) {
    const nights = lateNights(sittings, { from: now - 7 * 86400000, to: now })
    if (nights.length < LIMITS.lateNights) return null
    const last = nights.reduce((a, b) => (b.endMs > a.endMs ? b : a))
    return { id: 'late', said: `Claude or ChatGPT sittings ran past midnight on ${nights.length} of the last 7 nights. The latest ended at ${clockOf(last.endMs)} (${dayOf(last.endMs)}).`,
      tryThis: 'Pick a last-message time, such as 11 PM, and leave what is unfinished for DUET to carry overnight.' }
  },
  // One very long sitting with no break.
  function long({ sittings, phrase, from = 0, to = Infinity }) {
    const inRange = (sittings || []).filter(x => x.s >= from && x.s <= to)
    const top = inRange.reduce((a, b) => (!a || b.mins > a.mins ? b : a), null)
    if (!top || top.mins < LIMITS.longSittingMins) return null
    return { id: 'long', said: `The longest sitting ${phrase} ran ${hrs(top.mins)} with no 12-minute break (${dayOf(top.s)}, from ${clockOf(top.s)}).`,
      tryThis: 'Stand up and step away for five minutes every 90 minutes.' }
  },
  // A goal near the top with no recorded time.
  function quiet({ rank, goals, phrase }) {
    if (!rank.totalMins) return null
    const g = (goals || []).slice(0, LIMITS.quietGoalTop).find(x => !x.atWork && !(rank.rows.find(r => r.id === x.id)?.mins))
    if (!g) return null
    return { id: `quiet-${g.id}`, said: `No time recorded toward ${g.name} ${phrase}.`,
      tryThis: `One 30-minute block this week keeps ${g.name} moving. If it is on hold, taking it off the list keeps this page accurate.` }
  },
]

export function advice(input) {
  const out = []
  for (const rule of RULES) {
    try { const a = rule(input); if (a) out.push(a) } catch { /* a rule that breaks says nothing */ }
  }
  return out
}
