// Who a task was with (src/lib/people.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const P = await import(resolve(REPO, 'src/lib/people.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
eq('a name leading the title', P.peopleIn({ title: 'Felix: continue the stain (Vivian in class, IMM 5100)' }), ['Felix'])
eq('"with" in the description', P.peopleIn({ title: 'Stain (part 2)', desc: 'Project sessions with Felix Lane covering the 2-4 timeslot.' }), ['Felix Lane'])
eq('the task’s own with-field', P.peopleIn({ title: 'Lunch', person: 'Wren & Mom' }), ['Wren', 'Mom'])
eq('ordinary capitalised words are not people', P.peopleIn({ title: 'Email: reply to the Lab', desc: 'Meeting with Work on Monday' }), [])
const entries = P.tagPeople([
  { date: '2026-12-01', mins: 120, title: 'Felix: continue the stain', desc: '' },
  { date: '2026-12-02', mins: 75, title: 'Stain (part 2)', desc: 'Project sessions with Felix Lane covering the 2-4 timeslot. CLL panel.' },
  { date: '2026-12-03', mins: 30, title: 'Flow run', desc: 'Felix set up the cytometer' },
  { date: '2026-12-03', mins: 45, title: 'Climbing', person: 'Wren' },
  { date: '2026-12-04', mins: 60, title: 'Write the grant', desc: '' },
])
eq('a first name and a full name are one person, everywhere they appear', entries.map(e => e.people), [['Felix Lane'], ['Felix Lane'], ['Felix Lane'], ['Wren'], []])
const people = P.computePeople(entries)
eq('each person’s time adds up', people.map(p => [p.name, p.mins, p.count, p.days]), [['Felix Lane', 225, 3, 3], ['Wren', 45, 1, 1]])
eq('looking someone up by first name finds them', P.findPerson(people, 'Felix')?.person.name, 'Felix Lane')
eq('the rest of the question narrows it', (r => [r.person.name, r.words])(P.findPerson(people, 'how much time did Felix Lane spend on CLL')), ['Felix Lane', ['cll']])
eq('a question naming no one finds no one', P.findPerson(people, 'how many hours on MCAT'), null)
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
