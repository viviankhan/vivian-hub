// src/lib/focusBreaks.js
// What the pauses in Focus say: how long you really worked on a task, and what
// else was on around the pauses. Vivian (2026-12-27): "did it catch how often I
// paused?", "Did it realize that the task I logged is the same as the site I
// visited?", "Did it notice the other sites I visited when I paused".
//
//   a run: { startedAt, endedAt, mins, pauses: [{ from, to }] }, times in ms, kept by
//   "<date>:<task id>" (lib/focusRuns.js). `mins` is the length it was given when finished.
//
//   mergeRun(old, rec)            a run with what is new in it; no pause is ever lost
//   breaksIn(run, s, e)           its pauses inside a stretch, half a minute or longer
//   workedMins(run, s, e)         minutes in the stretch that weren't a pause
//   siteOfTask(title)             the site a task is named for, or null
//   focusFacts({ runs, entries, webRows, sessions, now })   what Insights says of it
//
// The site log is in five-minute pieces and has tabs open in the background in it,
// so nothing here says you were looking at something, only that it was on around then.
// Pure: tests/focusBreaks.test.mjs.
import { knownSite, siteNames, deviceLabel } from './web.js'

const MIN = 60000, FIVE = 5 * MIN, DAY = 86400000
const ok = (p) => p && Number.isFinite(p.from) && Number.isFinite(p.to) && p.to > p.from

// Pauses in order, with any that touch made one.
function joined(list) {
  const out = []
  for (const p of (list || []).filter(ok).map(({ from, to }) => ({ from, to })).sort((a, b) => a.from - b.from)) {
    const last = out.at(-1)
    if (last && p.from <= last.to) last.to = Math.max(last.to, p.to); else out.push(p)
  }
  return out
}

export function mergeRun(old, rec) {
  const starts = [old?.startedAt, rec?.startedAt].filter(Number.isFinite)
  const out = { pauses: joined([...(old?.pauses || []), ...(rec?.pauses || [])]) }
  if (starts.length) out.startedAt = Math.min(...starts)
  for (const k of ['endedAt', 'mins']) { const v = rec?.[k] ?? old?.[k]; if (Number.isFinite(v)) out[k] = v }
  return out
}

export const breaksIn = (run, s = -Infinity, e = Infinity) => joined(run?.pauses)
  .map(p => ({ from: Math.max(p.from, s), to: Math.min(p.to, e) })).filter(p => p.to - p.from >= MIN / 2)
export const breakMins = (run, s, e) => Math.round(breaksIn(run, s, e).reduce((a, p) => a + p.to - p.from, 0) / MIN)
export const workedMins = (run, s, e) => Math.max(0, Math.round((e - s) / MIN) - breakMins(run, s, e))

// ── The site a task is named for ───────────────────────────────
// Every word of the site's name is in the title. A name of one short word
// ("X", "Max") could be anything, so it doesn't count.
const words = (t) => String(t || '').toLowerCase().match(/[a-z0-9]+/g) || []
export function siteOfTask(title) {
  const has = new Set(words(title))
  return siteNames.filter(n => n !== 'Bloom' && n !== 'Google' && n.length >= 4 && words(n).every(w => has.has(w))).sort((a, b) => b.length - a.length)[0] || null
}
// Sites whose lessons are YouTube videos playing inside their own page.
const PLAYS_YOUTUBE = new Set(['Khan Academy'])

// What was on in each five minutes: sites from the log, and apps on the phone.
//   → Map(bucket ms → { names: Map(name → Set(device)), embedded: Set(device) })
function pieces(webRows, sessions = []) {
  const roots = new Map(), out = new Map()
  for (const r of webRows || []) {
    const t = Date.parse(r?.bucket)
    if (!Number.isFinite(t) || !r.root) continue
    if (!roots.has(t)) roots.set(t, [])
    roots.get(t).push([String(r.root).toLowerCase(), deviceLabel(String(r.device || '').trim())])
  }
  const at = (t) => { if (!out.has(t)) out.set(t, { names: new Map(), embedded: new Set() }); return out.get(t) }
  const put = (t, name, device) => { const m = at(t).names; m.set(name, (m.get(name) || new Set()).add(device)) }
  for (const [t, list] of roots) {
    const seen = new Set(list.map(x => x[0]))
    for (const [root, device] of list) {
      const inPage = root === 'youtube-nocookie.com'
      if (inPage && !seen.has('youtube.com')) at(t).embedded.add(device)
      // Facebook's own tracker on another site's page isn't you on Facebook.
      const name = inPage || /^(googlevideo|ytimg)\.com$/.test(root) ? null : knownSite(root)
      if (name && !(name === 'Facebook' && seen.has('facebook.net'))) put(t, name, device)
    }
  }
  for (const x of sessions || []) if (x?.app && Number.isFinite(x.s) && x.e > x.s) for (let t = Math.floor(x.s / FIVE) * FIVE; t < x.e; t += FIVE) put(t, x.app, 'iPhone')
  return out
}
const on = (devices) => (devices.size === 1 ? `your ${{ Laptop: 'laptop', iPhone: 'phone', iPad: 'iPad' }[[...devices][0]] || 'devices'}` : 'your devices')
const overlap = (t, s, e) => Math.min(t + FIVE, e) - Math.max(t, s)
const list = (a) => new Intl.ListFormat('en-US').format(a)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// Minutes a site was on through a stretch, about. → { mins, devices, embedded }
export function siteThrough(site, s, e, log) {
  let ms = 0, embedded = false; const devices = new Set()
  for (let t = Math.floor(s / FIVE) * FIVE; t < e; t += FIVE) {
    const p = log.get(t), own = p?.names.get(site), inPage = !own && PLAYS_YOUTUBE.has(site) && p?.embedded.size ? p.embedded : null
    if (!own && !inPage) continue
    ms += Math.max(0, overlap(t, s, e)); if (inPage) embedded = true
    for (const d of own || inPage) devices.add(d)
  }
  // A video inside a page is only taken for the site's when the site itself was there too.
  if (![...log].some(([t, p]) => t < e && t + FIVE > s && p.names.has(site))) return null
  return { mins: Math.round(ms / MIN), devices, embedded }
}

export const FACTS = { days: 28, breaks: 3, seen: 2, more: 1.5, mins: 20 }
export function focusFacts({ runs = {}, entries = [], webRows = [], sessions = [], now = Date.now() } = {}) {
  const from = now - FACTS.days * DAY, log = pieces(webRows, sessions), out = {}

  // Pauses, and what was on around them more than while you worked.
  const mine = Object.values(runs || {}).map(r => ({ r, b: breaksIn(r) })).filter(x => x.b.length && x.b[0].from >= from && x.b[0].from <= now)
  const all = mine.flatMap(x => x.b)
  if (all.length >= FACTS.breaks) {
    const each = Math.max(1, Math.round(all.reduce((a, p) => a + p.to - p.from, 0) / all.length / MIN))
    const seen = new Map(), work = new Map(); let workN = 0, breakN = 0
    const add = (m, n, k) => m.set(n, (m.get(n) || new Set()).add(k))
    for (const { r, b } of mine) {
      const s = r.startedAt ?? b[0].from, e = Math.max(r.endedAt ?? 0, b.at(-1).to)
      // With a site open whose lessons are on YouTube, YouTube may be the lesson.
      const lesson = [...log].some(([t, p]) => t < e && t + FIVE > s && [...p.names.keys()].some(n => PLAYS_YOUTUBE.has(n)))
      for (let t = Math.floor(s / FIVE) * FIVE; t < e; t += FIVE) {
        const p = b.find(x => overlap(t, x.from, x.to) >= Math.min(MIN, x.to - x.from)), names = [...(log.get(t)?.names.keys() || [])].filter(n => !lesson || (n !== 'YouTube' && !PLAYS_YOUTUBE.has(n)))
        if (p) breakN++; else workN++
        for (const n of names) if (p) { add(seen, n, t); add(seen, n + '\n', p.from) } else add(work, n, t)
      }
    }
    const around = [...seen].filter(([n]) => !n.endsWith('\n') && n !== 'Bloom' && n !== 'Google').map(([name, at]) => ({ name, times: seen.get(name + '\n').size, rate: at.size / breakN, usual: workN ? (work.get(name)?.size || 0) / workN : 0 }))
      .filter(x => workN && x.times >= FACTS.seen && x.rate >= FACTS.more * x.usual).sort((a, b) => b.times - a.times || b.rate - a.rate).slice(0, 3)
    const said = around.length ? `Around then, more than while you worked: ${list(around.map(x => `${x.name} (${x.times} of ${all.length})`))}.` : ''
    out.breaks = {
      head: `You paused ${plural(all.length, 'time')} across ${plural(mine.length, 'task')} in Focus, about ${plural(each, 'minute')} each.`,
      also: said || undefined,
      sub: [said, 'In the last 28 days.', around.length && 'Sites are known to about 5 minutes, and can be a tab open in the background.'].filter(Boolean).join(' '),
    }
  }

  // A task named for a site, and how much of it the site was on for.
  const by = new Map()
  for (const e of entries || []) {
    const len = e?.span || e?.mins, site = Number.isFinite(e?.start) && len > 0 && e.start >= from && e.start <= now ? siteOfTask(e.title) : null
    const got = site && siteThrough(site, e.start, e.start + len * MIN, log)
    if (!got) continue
    const x = by.get(e.title) || { site, title: e.title, mins: 0, of: 0, n: 0, devices: new Set(), embedded: false }
    x.mins += got.mins; x.of += len; x.n++; x.embedded ||= got.embedded; got.devices.forEach(d => x.devices.add(d)); by.set(e.title, x)
  }
  const top = [...by.values()].sort((a, b) => b.mins - a.mins)[0]
  if (top?.mins >= FACTS.mins) out.site = {
    head: `${top.site} was on ${on(top.devices)} for about ${Math.min(top.of, Math.round(top.mins / 5) * 5)} of the ${top.of} minutes of ${top.title}.`,
    sub: ['Matched by name, in the last 28 days, from a log that goes by 5 minutes.', top.embedded && `Videos playing inside a page are counted as ${top.site}, which is likely but not certain.`].filter(Boolean).join(' '),
  }
  return out
}
