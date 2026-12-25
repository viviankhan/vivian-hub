// What something was for, and who for. Read from the records, never from a
// list of names in the code. The first of these that settles it wins:
//
//   1. your own correction
//   2. the goal the record itself names
//   3. a goal's name, or its words, in the title, note or steps. When two goals
//      match it stays unsorted, unless one's words are inside the other's
//   4. for a step: whatever its task is for
//   5. its label, when only one goal has that label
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
  for (const e of eps) if (e.kind === 'task') {
    for (const n of String(e.person || '').split(/,|&|\band\b|\//).map(clean).filter(Boolean)) { add(n, e.id); fields.add(n) }
    for (const n of peopleIn({ title: e.what, desc: e.desc })) if (!n.toLowerCase().split(' ').some(w => skip.has(w))) add(n, e.routine ? 'series:' + e.what : e.id)
  }
  const names = [...seen].filter(([n, k]) => fields.has(n) || k.size > 1).map(([n]) => n), full = new Map()
  // A first name alone counts once someone's full name is known.
  const known = [...new Set([...names, ...names.filter(n => n.includes(' ')).map(n => n.split(' ')[0])])]
  for (const n of known) { const longer = names.filter(x => x !== n && x.toLowerCase().startsWith(n.toLowerCase() + ' ')); full.set(n, longer.length > 1 ? null : longer[0] || n) }
  return { full, role: (n) => roles.get(n) || null }
}

export function whoIn(e, { full, role }) {
  const out = new Map(), text = clean(`${e.what}. ${e.desc || ''}`)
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
  for (const e of eps) if (e.kind === 'step') steps.set(e.parent, `${steps.get(e.parent) || ''} · ${e.what}`)
  const all = roster(eps, people, [...gs.flatMap(g => [g.name, ...String(g.words || '').split(/[,\n]/)]), ...eps.map(e => e.place || '')]), done = new Map()
  const tag = (g, why) => ({ id: g.id, name: g.name, rank: gs.indexOf(g), why })
  const sorted = eps.map(e => {
    if (!['task', 'time'].includes(e.kind)) return e
    const own = [e.id, 'title:' + clean(e.what).toLowerCase()].find(k => k in corrections), said = own && corrections[own], named = gs.find(g => g.id === e.goal)
    let purpose = null, unsure = null
    if (own) { const g = gs.find(x => x.id === said); purpose = g ? tag(g, 'you said so') : null }
    else if (named) purpose = tag(named, 'the record names it')
    else { const r = goalFor(`${e.what} ${e.desc || ''} ${steps.get(e.id) || ''}`, e.cats, gs); if (r.goal) purpose = tag(r.goal, r.why); unsure = r.unsure || null }
    const next = { ...e, purpose, unsure, who: whoIn(e, all) }
    done.set(e.id, next)
    return next
  })
  return sorted.map(e => (e.kind === 'step' ? { ...e, purpose: done.get(e.parent)?.purpose ? { ...done.get(e.parent).purpose, why: 'its task' } : null, who: done.get(e.parent)?.who || [] } : e))
}
