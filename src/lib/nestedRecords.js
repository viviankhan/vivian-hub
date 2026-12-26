// src/lib/nestedRecords.js
// Steps inside a step (Floss under Brush teeth), as records of their own, for
// search and the question box. They live in step_times.subs, apart from the
// task, so reading only a task's own steps misses them.
//
//   nestedRecords({ commitments, recurring, completions, stepTimes })
//     → [{ id, taskId, stepId, text, note, date, done, within }]
//
// One row per day it was ticked, on that day. One never ticked gets a single
// row, on the day of its one-off task or its own day, else with no date.
// `within` is what it sits inside, outermost first. It is kept apart from the
// words so a search for the task doesn't count its steps as well, and no
// minutes are given, because the task's own time already covers them.
// Any depth is followed: a step's id can hold steps of its own.
//
// Pure: tests/searchIndex.test.mjs.
import { seriesOf } from './stepTimer.js'

const TICK = /^(\d{4}-\d{2}-\d{2})_(.+)~([^~/]+)\/([^/]+)$/
const words = (v) => (typeof v === 'string' ? v.trim() : '')
const norm = (s) => words(s).toLowerCase().replace(/\s+/g, ' ')
const noteOf = (c) => [...new Set([words(c?.note), words(c?.description)].filter(Boolean))].join(' · ')

export function nestedRecords({ commitments = [], recurring = [], completions = {}, stepTimes = {} } = {}) {
  // A repeating task and its one-day copies are one family (lib/nestedSteps.js).
  const hosts = new Map(), kids = new Map(), ticks = new Map()
  const put = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key) }
  for (const t of [...(recurring || []), ...(commitments || [])]) if (t?.id != null) put(hosts, seriesOf(t.id), () => []).push(t)
  for (const [taskId, steps] of Object.entries(stepTimes?.subs || {})) {
    const fam = put(kids, seriesOf(taskId), () => new Map())
    for (const [stepId, list] of Object.entries(steps || {})) for (const c of Array.isArray(list) ? list : []) {
      if (c && words(c.text)) put(fam, stepId, () => []).push({ c, taskId })
    }
  }
  for (const [key, on] of Object.entries(completions || {})) {
    const m = on ? TICK.exec(key) : null
    if (m) put(ticks, `${seriesOf(m[2])}~${m[3]}/${m[4]}`, () => []).push({ date: m[1], taskId: m[2] })
  }

  const out = []
  for (const [fam, byStep] of kids) {
    const mine = hosts.get(fam) || []
    const title = words(mine[0]?.text || mine[0]?.title || mine[0]?.label)
    const nameOf = new Map(mine.flatMap(t => (Array.isArray(t.subtasks) ? t.subtasks : []).map(s => [s?.id, words(s?.text)])))
    const parentOf = new Map()
    for (const [stepId, list] of byStep) for (const { c } of list) { if (!nameOf.has(c.id)) nameOf.set(c.id, words(c.text)); if (!parentOf.has(c.id)) parentOf.set(c.id, stepId) }
    const within = (stepId) => {
      const up = [], seen = new Set()
      for (let at = stepId; at != null && !seen.has(at); at = parentOf.get(at)) { seen.add(at); if (nameOf.get(at)) up.unshift(nameOf.get(at)) }
      return title ? [title, ...up] : up
    }
    for (const [stepId, list] of byStep) {
      // The same step can be saved on the series and on a copy: same id or same
      // words under the same step is one step, as the day shows it.
      const same = []
      for (const x of list) {
        const g = same.find(g => g.some(y => y.c.id === x.c.id || norm(y.c.text) === norm(x.c.text)))
        g ? g.push(x) : same.push([x])
      }
      for (const g of same) {
        const row = (x, taskId, date, done) => out.push({ id: x.c.id, taskId, stepId, text: words(x.c.text), note: noteOf(x.c), date, done, within: within(stepId) })
        const days = new Map()
        for (const x of g) for (const t of ticks.get(`${fam}~${stepId}/${x.c.id}`) || []) if (!days.has(t.date)) days.set(t.date, { x, taskId: t.taskId })
        if (days.size) { for (const [date, d] of [...days].sort((a, b) => a[0].localeCompare(b[0]))) row(d.x, d.taskId, date, true); continue }
        // Never ticked: shown only while it and its task are still there.
        const x = g.find(y => !y.c.gone), host = x && (mine.find(t => t.id === x.taskId) || mine[0])
        if (host) row(x, x.taskId, words(host.date) || (x.c.reuse === 'once' ? words(x.c.day) : ''), false)
      }
    }
  }
  return out
}
