// Details are not subtasks (src/lib/assistantDetails.js) — with the seminar
// flyer the assistant read on Nov 10, 2026.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const D = await import(resolve(REPO, 'src/lib/assistantDetails.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const flyer = [
  'In person: Phoenix - Main Auditorium - AZ EF GH 01 216',
  'Virtual: Teams - https://teams.microsoft.com/meet/1234567890123?p=example ; Meeting ID: 123 456 789 012 3 ; Passcode: Example1',
  'Presenter: Sam Rowe, Ph.D., Post-Doctoral Scholar, Example Medical School',
  'Host: Dr. Elena Marsh',
].map(text => ({ text, done: false }))

console.log('\n— what a detail looks like —')
eq('the four flyer lines are all details', flyer.map(s => D.isDetailLine(s.text)), [true, true, true, true])
eq('a step is not', ['read chapter 4', 'call to confirm', 'Bring insurance card', 'Email Miles the slides'].map(D.isDetailLine), [false, false, false, false])
eq('a bare link is a detail', D.isDetailLine('https://zoom.us/j/123'), true)

console.log('\n— moving them —')
const seminar = { kind: 'addSubtasks', taskId: 'c-sem', subtasks: flyer }
const out = D.normalizeActions([{ kind: 'reschedule', taskId: 'c-sem', date: '2026-11-11', time: '13:00' }, seminar])
eq('subtasks on an existing task become its notes', out.map(a => a.kind), ['reschedule', 'addDetails'])
eq('all four lines, in order', out[1].details.length === 4 && out[1].details[3] === 'Host: Dr. Elena Marsh', true)
const mixed = D.normalizeActions([{ kind: 'addSubtasks', taskId: 'c-x', subtasks: [flyer[3], { text: 'Read the paper first', done: false }] }])
eq('real steps stay steps', mixed.map(a => [a.kind, a.details || a.subtasks.map(s => s.text)]), [['addDetails', ['Host: Dr. Elena Marsh']], ['addSubtasks', ['Read the paper first']]])
const created = D.normalizeActions([{ kind: 'create', title: 'Seminar', description: 'Aging and immunity', subtasks: [...flyer.slice(0, 1), { text: 'Bring laptop', done: false }] }])[0]
eq('on a new task they go in its description', [created.description, created.subtasks.map(s => s.text)], ['Aging and immunity\nIn person: Phoenix - Main Auditorium - AZ EF GH 01 216', ['Bring laptop']])
const draft = { kind: "create", title: "A precise subject", isMeeting: true, description: "Presenter: Ada, Example University" }
eq("speaker affiliation is not a meeting location", D.needsMeetingVenue(draft), true)
eq("a meeting label works on an older suggestion", D.needsMeetingVenue({ ...draft, isMeeting: undefined, categoryIds: ["m"] }, [{ id: "m", label: "Meeting" }]), true)
eq("room and joining instructions suppress the warning", ["Location: Room 204", "Join: https://meet.google.com/abc-defg-hij", "Virtual: Teams / 1234"].map(description => D.needsMeetingVenue({ ...draft, description })), [false, false, false])
eq("unconfirmed locations do not suppress warnings", ["Location: TBD", "Location: Not provided", "Online: Teams", "Presenter: www.example.org"].map(description => D.needsMeetingVenue({ ...draft, description })), [true, true, true, true])
eq("ordinary tasks are not flagged", D.needsMeetingVenue({ kind:"create", title:"Read chapter 4" }), false)

const workshop = { kind:'create', title:'Grant Writing Workshop', description:'Location: Grant Writing Workshop Next Month\nQuestions: office@example.org' }
eq('a workshop title is not a venue', D.needsMeetingVenue(workshop), true)
eq('remove the bogus venue without dropping the contact', D.normalizeActions([workshop])[0].description, 'Questions: office@example.org')
eq('a registration CTA is not a way to join', D.needsMeetingVenue({ kind:'create', title:'K-Award Mock Study Section', description:'Join: Registration is now open' }), true)
eq('a real place is not stripped', D.normalizeActions([{ ...workshop, description:'Location: Birch 9-102, Long Lecture Hall' }])[0].description, 'Location: Birch 9-102, Long Lecture Hall')
const plain = [{ kind: 'addSubtasks', taskId: 'c-y', subtasks: [{ text: 'read chapter 4', done: true }] }]
eq('nothing to move: the same plan back', D.normalizePlan({ summary: '', actions: plain }).actions === plain, true)

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
