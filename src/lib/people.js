// src/lib/people.js
// ─────────────────────────────────────────────────────────────
// Who a task was with, read from the task itself, so you can look someone up
// and get every time they appear and how long it added up to.
//
// A person is found three ways:
//   • the task's own "with" field (person);
//   • a name leading the title before a colon: "Felix: continue the stain";
//   • "with Felix Lane" / "w/ Felix" / "meet Felix" in the title or description.
// A first name and a full name seen elsewhere are one person ("Felix" is
// "Felix Lane" once Bloom has seen both).
//
//   peopleIn({ title, desc, person }, known?)  → ['Felix Lane']
//   tagPeople(entries, extraNames?)            → entries with .people, names unified
//   computePeople(entries)                     → [{ name, mins, count, days, entries }]
//   findPerson(people, query)                  → the person a query names, or null
//
// Pure: tests/people.test.mjs.
// ─────────────────────────────────────────────────────────────

const NAME = "[A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+)?"
// Capitalised words that are not people.
const NOT_NAMES = new Set(['I', 'Me', 'My', 'The', 'A', 'An', 'Work', 'Lab', 'Class', 'Home', 'Gym', 'Team', 'Mom', 'Dad', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Zoom', 'Teams', 'Email', 'Call', 'Meeting', 'Lunch', 'Dinner', 'Breakfast',
  'Mayo', 'Clinic', 'Reminder', 'Todo', 'Note', 'Part', 'Chapter', 'Review', 'Study', 'Read', 'Write', 'Prep', 'Plan', 'Draft', 'Fix', 'Update', 'Send', 'Check', 'Stain', 'Flow', 'Experiment', 'Project', 'Paper', 'Bloom',
  'Myself', 'Rescheduled', 'Skipped', 'Moved', 'Missed', 'Canceled', 'Cancelled', 'Finished', 'Started', 'Starting', 'Getting', 'Done', 'Dr', 'Uni'])
const clean = (n) => String(n || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim()
const ok = (n) => { const w = clean(n).split(' '); return w.length > 0 && w.length <= 3 && w.every(x => x.length > 1) && !NOT_NAMES.has(w[0]) }

export function peopleIn({ title = '', desc = '', person = '' } = {}, known = []) {
  const out = new Set()
  for (const p of String(person || '').split(/,|&|\band\b|\//)) { const n = clean(p); if (n && !/^(me|myself)$/i.test(n)) out.add(n) }
  const lead = new RegExp(`^(${NAME}):`).exec(String(title).trim())
  if (lead && ok(lead[1])) out.add(clean(lead[1]))
  const withRe = new RegExp(`\\b(?:with|w\\/|meet(?:ing)?(?: with)?|call(?: with)?|for|from|covering for)\\s+(${NAME})`, 'g')
  for (const text of [title, desc]) {
    let m
    while ((m = withRe.exec(String(text || '')))) {
      let n = clean(m[1])
      const w = n.split(' ')
      if (w[1] && NOT_NAMES.has(w[1])) n = w[0]
      if (ok(n)) out.add(n)
    }
  }
  const hay = ` ${title} ${desc} `
  for (const k of known || []) if (k && new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(hay)) out.add(k)
  return [...out]
}

// One name per person: "Felix" becomes "Felix Lane" when exactly one fuller name starts with it.
function unify(names) {
  const all = [...new Set(names)]
  const map = new Map()
  for (const n of all) {
    const fuller = all.filter(x => x !== n && x.toLowerCase().startsWith(n.toLowerCase() + ' '))
    map.set(n, fuller.length === 1 ? fuller[0] : n)
  }
  return map
}

export function tagPeople(entries, extraNames = []) {
  const first = (entries || []).map(e => peopleIn({ title: e.title, desc: `${e.desc || ''} ${e.subs || ''}`, person: e.person }))
  const known = [...new Set([...first.flat(), ...extraNames.map(clean).filter(Boolean)])]
  const canon = unify(known)
  return (entries || []).map((e, i) => {
    const names = new Set([...first[i], ...peopleIn({ title: e.title, desc: `${e.desc || ''} ${e.subs || ''}` }, known)].map(n => canon.get(n) || n))
    // A first name alone drops out when its full name is there too.
    const list = [...names].filter(n => ![...names].some(x => x !== n && x.toLowerCase().startsWith(n.toLowerCase() + ' ')))
    return { ...e, people: list }
  })
}

export function computePeople(entries) {
  const by = new Map()
  for (const e of entries || []) {
    for (const name of e.people || []) {
      const p = by.get(name) || { name, mins: 0, count: 0, dates: new Set(), entries: [] }
      p.mins += e.mins || 0; p.count++; if (e.date) p.dates.add(e.date); p.entries.push(e)
      by.set(name, p)
    }
  }
  return [...by.values()].map(p => ({ name: p.name, mins: p.mins, count: p.count, days: p.dates.size, entries: p.entries }))
    .sort((a, b) => b.mins - a.mins || b.count - a.count || a.name.localeCompare(b.name))
}

// "Felix", "felix lane", "time with Felix Lane" → that person. The rest of the
// query (after the name) is returned too, to narrow their entries: "Felix Lane CLL".
export function findPerson(people, query) {
  const q = clean(query).toLowerCase()
  if (!q) return null
  let best = null
  for (const p of people || []) {
    const full = p.name.toLowerCase(), firstName = full.split(' ')[0]
    for (const form of [full, firstName]) {
      const at = q.search(new RegExp(`\\b${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`))
      if (at >= 0 && (!best || form.length > best.form.length)) best = { person: p, form, rest: (q.slice(0, at) + ' ' + q.slice(at + form.length)).trim() }
    }
  }
  if (!best) return null
  const rest = best.rest.split(/\s+/).filter(w => w.length > 2 && !/^(with|time|spent|spend|how|many|much|hours?|did|does|the|and|for|about|all|lab|in|on|of)$/.test(w))
  return { person: best.person, words: rest }
}
