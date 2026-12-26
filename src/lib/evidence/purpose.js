// What something was for, and who for. Read from the records, never from a
// list of names in the code. The first of these that settles it wins:
//
//   1. your own correction
//   2. the goal the record itself names
//   3. a goal's name, or its words, in the title, note or steps. When two goals
//      match it stays unsorted, unless one's words are inside the other's
//   4. what's inside it, unless it's only a heading
//   5. its label, when only one goal has that label
//   6. whatever the thing it's inside is for
//
// Anything else has no purpose. `why` says which of these it was.
//
// A person is "with" when they're in the task's own With field. "for" needs the
// words to say so ("for Ann", "send Ann the draft"). A role is only ever one
// typed on a record. A first name that two people share is left out.
//
//   sortOut(episodes, { goals, people, corrections }) → the same, with purpose, unsure and who
import { peopleIn } from '../people.js'

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const clean = (s) => String(s || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim()
const word = (w, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, flags)

// What counts as one thing done: a task, or, when the task is only a heading
// (lib/evidence/tree.js), each thing under it. A step of something done is part
// of it, and is never counted beside it.
export const isAct = (e) => (e.kind === 'task' && e.role?.is !== 'container') || (e.kind === 'step' && !!e.act)

export function goalFor(text, cats, goals) {
  const all = goals.map(g => ({ g, words: g.res.filter(([, re]) => re.test(text)).map(([w]) => w.toLowerCase()) })).filter(h => h.words.length)
  const hits = all.filter(h => !all.some(o => o !== h && h.words.every(w => o.words.some(x => x !== w && x.includes(w))))).map(h => h.g)
  if (hits.length === 1) return { goal: hits[0], why: 'its words' }
  if (hits.length > 1) return { unsure: hits.map(g => g.name) }
  const by = goals.filter(g => (g.cats || []).some(c => (cats || []).includes(c)))
  return by.length === 1 ? { goal: by[0], why: 'its label' } : by.length ? { unsure: by.map(g => g.name) } : {}
}

// Everyone the records name: the With fields, people you keep in a tracker, and
// a name written in at least two tasks. "Ann" is "Ann Lee" once both are seen.
export function roster(eps, people = [], notNames = []) {
  const seen = new Map(), roles = new Map(), skip = new Set(notNames.flatMap(n => clean(n).toLowerCase().split(' ')))
  const add = (n, k) => { const c = clean(n); if (c) seen.set(c, (seen.get(c) || new Set()).add(k)) }
  const fields = new Set()
  for (const p of people || []) if (p?.name) { add(p.name, 'tracker'); fields.add(clean(p.name)); if (clean(p.role)) roles.set(clean(p.name), clean(p.role)) }
  for (const e of eps) if (['task', 'step', 'note'].includes(e.kind)) {
    for (const n of String(e.person || '').split(/,|&|\band\b|\//).map(clean).filter(Boolean)) { add(n, e.id); fields.add(n) }
    for (const n of peopleIn({ title: e.kind === 'note' ? '' : e.what, desc: e.kind === 'note' ? e.text : e.desc })) if (!n.toLowerCase().split(' ').some(w => skip.has(w))) add(n, e.routine ? 'series:' + e.what : e.id)
  }
  const names = [...seen].filter(([n, k]) => fields.has(n) || k.size > 1).map(([n]) => n), full = new Map()
  // A first name alone counts once someone's full name is known.
  const known = [...new Set([...names, ...names.filter(n => n.includes(' ')).map(n => n.split(' ')[0])])]
  for (const n of known) { const longer = names.filter(x => x !== n && x.toLowerCase().startsWith(n.toLowerCase() + ' ')); full.set(n, longer.length > 1 ? null : longer[0] || n) }
  return { full, role: (n) => roles.get(n) || null }
}

export function whoIn(e, { full, role }) {
  const out = new Map(), text = clean(e.kind === 'note' ? e.text : `${e.what}. ${e.desc || ''}`)
  const put = (raw, rel, from) => { const name = full.get(raw); if (!name) return; const was = out.get(name); if (!was || (was.rel === 'with' && rel === 'for')) out.set(name, { name, rel, from, role: role(name) }) }
  for (const n of String(e.person || '').split(/,|&|\band\b|\//).map(clean).filter(Boolean)) if (full.has(n)) put(n, 'with', 'the With field')
  for (const n of full.keys()) {
    if (!word(n, 'u').test(text)) continue
    const to = new RegExp(`\\b(?:[Ff]or|to)\\s+${esc(n)}(?![\\p{L}\\p{N}])|\\b(?:[Ss]end|[Gg]ive|[Ss]how|[Ee]mail|[Bb]ring)\\s+${esc(n)}(?![\\p{L}\\p{N}])|^${esc(n)}:`, 'u').test(text)
    put(n, to ? 'for' : 'with', 'its words')
  }
  return [...out.values()]
}

export function sortOut(eps, { goals = [], people = [], corrections = {} } = {}) {
  const gs = goals.map(g => ({ ...g, res: [...new Set([clean(g.name), ...String(g.words || '').split(/[,\n]/).map(clean)].filter(w => w.length > 1))].map(w => [w, word(w)]) }))
  const steps = new Map()
  for (const e of eps) if (e.kind === 'step') { const top = e.id.split('~')[0]; for (const k of new Set([e.parent, top])) steps.set(k, `${steps.get(k) || ''} · ${e.what}`) }
  const all = roster(eps, people, [...gs.flatMap(g => [g.name, ...String(g.words || '').split(/[,\n]/)]), ...eps.map(e => e.place || '')]), done = new Map()
  const tag = (g, why) => ({ id: g.id, name: g.name, rank: gs.indexOf(g), why })
  const find = (e, up = null) => {
    const own = [e.id, 'title:' + clean(e.what).toLowerCase()].find(k => k in corrections), said = own && corrections[own], named = gs.find(g => g.id === e.goal)
    if (own) { const g = gs.find(x => x.id === said); return { purpose: g ? tag(g, 'you said so') : null, unsure: null } }
    if (named) return { purpose: tag(named, 'the record names it'), unsure: null }
    const r = goalFor(`${e.what} ${e.desc || ''} ${e.kind === 'note' ? e.text : ''}`, e.cats, gs)
    // What's inside it can say what a task was for, but not a heading over many different things.
    const under = steps.has(e.id) && e.role?.is !== 'container' && r.why !== 'its words' && !r.unsure ? goalFor(steps.get(e.id), [], gs) : {}
    if (under.goal) return { purpose: tag(under.goal, 'what’s inside it'), unsure: null }
    if (r.goal) return { purpose: tag(r.goal, r.why), unsure: null }
    // Its own words come first; with none, it's for what the thing it's inside is for.
    return up?.purpose && up.purpose.why !== 'what’s inside it' ? { purpose: { ...up.purpose, why: 'what it’s inside' }, unsure: r.unsure || null } : { purpose: null, unsure: r.unsure || under.unsure || null }
  }
  // Parents come before what's inside them in the list, so each is ready in time.
  const heads = new Map(eps.filter(e => e.kind === 'block' || e.kind === 'task').map(e => [e.id, e]))
  return eps.map(e => {
    if (!['task', 'time', 'step', 'note', 'amount', 'event', 'block'].includes(e.kind)) return e
    const up = done.get(e.parent), head = up || (e.within ? done.get(e.within) || heads.get(e.within) : null), next = { ...e, ...find(e, head), who: whoIn(e, all) }
    if (e.kind === 'step') { if (!next.who.length && up) next.who = up.who; next.act = up?.role?.is === 'container'; next.role = { is: 'action', from: 'a step' }; if (next.act && up.cats) next.cats = up.cats }
    done.set(e.id, next)
    return next
  })
}
