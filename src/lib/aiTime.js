// src/lib/aiTime.js
// ─────────────────────────────────────────────────────────────
// Time spent working with Claude and ChatGPT, recorded without you doing
// anything. Three things Bloom already receives are read together:
//
//   • the phone's own "opened / closed" signals for the Claude and ChatGPT
//     apps (lib/usage.js appSessions), exact to the second;
//   • the DNS log (lib/web.js), which shows the laptop or phone talking to
//     claude.ai or chatgpt.com in five-minute stretches;
//   • DUET's messages (duet_messages), which say which project the work was on.
//
// The two kinds of record are not equally sure:
//   • an app being open is sure: it has a real start and end;
//   • a DNS lookup is not: a tab left open, or the phone refreshing in the
//     background, looks up claude.ai or chatgpt.com now and then with nobody
//     at it. One lookup alone says little.
// So:
//   • app use, and runs of DNS stretches back to back (WEB_DENSE_BUCKETS or
//     more in a row, which is someone actually at it), make sittings; those
//     less than GAP_MIN apart are one sitting: the minutes between messages,
//     reading an answer or thinking, are part of the work;
//   • a few scattered DNS stretches make no sitting of their own. They only
//     add to a sitting they touch (within WEB_TOUCH_MIN), and never join two
//     sittings together, so stray lookups can't chain into hours.
// A sitting shorter than MIN_MINS is left out (a glance is not a session).
//
// Each sitting is named, in this order:
//   1. by a block you named yourself that covers most of it ("Duet
//      Development", from Bloom asking you to name a long app session);
//   2. by the DUET project most of its messages were about;
//   3. otherwise just "Claude & ChatGPT".
// A sitting named by you is already counted as your own block, so only the
// minutes outside your named blocks are added anywhere else (`extraMins`).
//
//   aiSessions({ appUse, webRows, now }) → [{ s, e, mins, tools: [..], devices: [..] }]
//   nameSessions(sessions, { named, duet, projects, nameable }) → same, plus
//        { title, project, by: 'you' | 'duet' | 'none', yours, extraMins }
//   aiEntries(named) → time entries (lib/insights.js shape) for the minutes not
//        already in one of your own blocks
//
// Pure: tests/aiTime.test.mjs.
// ─────────────────────────────────────────────────────────────
import { siteName } from './web.js'
import { dayKeyOf } from './sleep.js'

const MIN = 60000
export const GAP_MIN = 12          // sure stretches this close together are one sitting
export const MIN_MINS = 8          // shorter sittings are left out
const BUCKET_MIN = 5               // one DNS stretch is five minutes
export const WEB_DENSE_BUCKETS = 3 // DNS stretches back to back, this many or more, count as being at it
const WEB_RUN_GAP_MIN = 1          // DNS stretches at most this far apart are back to back
export const WEB_TOUCH_MIN = 5     // a few stray DNS stretches this close to a sitting are part of it

export const AI_TOOLS = ['Claude', 'ChatGPT']
// What the phone calls each app, and what the DNS log calls each service.
export function aiTool(name) {
  const n = String(name || '')
  if (/^claude\b/i.test(n)) return 'Claude'
  if (/^chatgpt\b/i.test(n) || /^openai\b/i.test(n)) return 'ChatGPT'
  return null
}

//   appUse:  [{ app, s, e }]
//   webRows: [{ bucket (ISO), root, n, device }]
export function aiSessions({ appUse = [], webRows = [], now = Date.now() } = {}) {
  // Sure: the app open, from when it opened to when it closed.
  const sure = []
  for (const x of appUse || []) {
    const tool = aiTool(x?.app)
    if (!tool || !Number.isFinite(x.s) || !Number.isFinite(x.e)) continue
    sure.push({ s: x.s, e: Math.max(x.e, x.s + MIN), tools: new Set([tool]), devices: new Set(['iPhone app']) })
  }
  // DNS stretches, joined into runs of stretches back to back.
  const web = []
  for (const r of webRows || []) {
    const tool = aiTool(siteName(r?.root))
    const t = Date.parse(r?.bucket)
    if (!tool || !Number.isFinite(t)) continue
    web.push({ s: t, e: Math.max(t + MIN, Math.min(t + BUCKET_MIN * MIN, now)), tool, device: String(r.device || '').trim() || 'A device' })
  }
  web.sort((a, b) => a.s - b.s)
  const runs = []
  let run = null
  for (const b of web) {
    if (run && b.s <= run.e + WEB_RUN_GAP_MIN * MIN) {
      run.e = Math.max(run.e, b.e)
    } else {
      run = { s: b.s, e: b.e, starts: new Set(), tools: new Set(), devices: new Set() }
      runs.push(run)
    }
    run.starts.add(b.s); run.tools.add(b.tool); run.devices.add(b.device)
  }
  // A long enough run is someone at it, as sure as the app; a shorter one is a stray.
  const stray = []
  for (const r of runs) (r.starts.size >= WEB_DENSE_BUCKETS ? sure : stray).push(r)

  // Sittings from the sure stretches alone.
  sure.sort((a, b) => a.s - b.s)
  const out = []
  let cur = null
  for (const b of sure) {
    if (cur && b.s <= cur.e + GAP_MIN * MIN) {
      cur.e = Math.max(cur.e, b.e)
      for (const t of b.tools) cur.tools.add(t)
      for (const d of b.devices) cur.devices.add(d)
    } else {
      cur = { s: b.s, e: b.e, tools: new Set(b.tools), devices: new Set(b.devices) }
      out.push(cur)
    }
  }
  // Strays join the nearest sitting they touch. Distances are to each
  // sitting as the sure stretches left it, so one stray can't reach out to
  // the next and stretch a sitting on and on.
  const bounds = out.map(x => ({ s: x.s, e: x.e }))
  for (const r of stray) {
    let best = -1, bestGap = Infinity
    bounds.forEach((x, i) => {
      const gap = Math.max(0, r.s - x.e, x.s - r.e)
      if (gap <= WEB_TOUCH_MIN * MIN && gap < bestGap) { best = i; bestGap = gap }
    })
    if (best < 0) continue
    const x = out[best]
    x.s = Math.min(x.s, r.s); x.e = Math.max(x.e, r.e)
    for (const t of r.tools) x.tools.add(t)
    for (const d of r.devices) x.devices.add(d)
  }
  // Two sittings a stray pushed into each other are one.
  out.sort((a, b) => a.s - b.s)
  const joined = []
  for (const x of out) {
    const last = joined[joined.length - 1]
    if (last && x.s <= last.e) {
      last.e = Math.max(last.e, x.e)
      for (const t of x.tools) last.tools.add(t)
      for (const d of x.devices) last.devices.add(d)
    } else joined.push(x)
  }
  return joined
    .map(x => ({ s: x.s, e: x.e, mins: Math.round((x.e - x.s) / MIN), tools: AI_TOOLS.filter(t => x.tools.has(t)), devices: [...x.devices].sort() }))
    .filter(x => x.mins >= MIN_MINS)
}

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))

//   named:    [{ title, s, e }]   blocks you named yourself (tasks with a time, or app time you named)
//   duet:     [{ at (ms), project }]   DUET messages
//   projects: { id: name }
export function nameSessions(sessions, { named = [], duet = [], projects = {}, nameable = () => true, counted = [] } = {}) {
  const ok = (b) => b && Number.isFinite(b.s) && Number.isFinite(b.e) && b.e > b.s
  const blocks = (named || []).filter(b => ok(b) && b.title)
  // Stretches already counted another way (your hours at work, lib/workHours.js):
  // their minutes aren't added again, but they don't name the sitting.
  const other = (counted || []).filter(ok)
  return (sessions || []).map(x => {
    const len = x.e - x.s
    // Minutes inside your own blocks, counted once even where blocks overlap.
    const mine = blocks.map(b => ({ b, ms: overlap(x.s, x.e, b.s, b.e) })).filter(o => o.ms > 0).sort((p, q) => q.ms - p.ms)
    let covered = 0, edge = x.s
    for (const b of [...mine.map(o => o.b), ...other].sort((p, q) => p.s - q.s)) {
      const s = Math.max(b.s, edge, x.s), e = Math.min(b.e, x.e)
      if (e > s) { covered += e - s; edge = e }
    }
    const extraMins = Math.max(0, Math.round((len - covered) / MIN))
    const counts = new Map()
    for (const m of duet || []) if (m && m.project && m.at >= x.s - 5 * MIN && m.at <= x.e + 5 * MIN) counts.set(m.project, (counts.get(m.project) || 0) + 1)
    const top = [...counts].sort((a, b) => b[1] - a[1])[0]
    const project = top ? top[0] : null
    // A block only names the sitting when its title says what the work was
    // (a seminar or the morning routine you were on your phone during doesn't).
    if (mine.length && mine[0].ms >= len / 2 && nameable(mine[0].b.title)) return { ...x, title: mine[0].b.title, project, by: 'you', yours: mine.map(o => o.b.title), extraMins }
    if (project) return { ...x, title: `DUET · ${projects[project] || project}`, project, by: 'duet', yours: mine.map(o => o.b.title), extraMins }
    return { ...x, title: 'Claude & ChatGPT', project: null, by: 'none', yours: mine.map(o => o.b.title), extraMins }
  })
}

// The minutes Bloom had no record of, as time entries for the rest of
// Insights. A sitting mostly inside your own block adds only what ran past it.
export function aiEntries(named) {
  return (named || []).filter(x => x.extraMins > 0).map(x => ({
    date: dayKeyOf(x.s), mins: x.extraMins, cat: '', title: x.title,
    desc: `${x.tools.join(' and ')} · ${x.devices.join(', ')}`, project: x.project, kind: 'ai', startMs: x.s, endMs: x.e,
  }))
}

// Sittings that ran past midnight, by the night they started on.
export function lateNights(sessions, { from = 0, to = Infinity } = {}) {
  const nights = new Map()
  for (const x of sessions || []) {
    if (x.e < from || x.s > to) continue
    const end = new Date(x.e)
    const h = end.getHours()
    if (h >= 5) continue                               // ended before midnight or in the day
    const night = dayKeyOf(x.e - 6 * 3600000)          // 1 AM on the 10th is the night of the 9th
    const cur = nights.get(night)
    if (!cur || x.e > cur.endMs) nights.set(night, { night, endMs: x.e })
  }
  return [...nights.values()].sort((a, b) => a.night.localeCompare(b.night))
}
