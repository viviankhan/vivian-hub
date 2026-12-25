// What an Undo says when the old time isn't clear (lib/undoWords.js). Made-up names.
import { undoWords } from '../src/lib/undoWords.js'
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(x)) }
const say = (w, o = {}) => { const r = undoWords({ name: 'Dentist', mins: 600, at: 600, why: 'overlap', ...w }, { name: 'Stretch', from: 600, ...o }); return `${r.said} ${r.ask}`.trim() }
const is = (n, got, want) => ok(n, got === want, got)
is('the same event, where it was', say({ cause: true }), 'Dentist is still at 10:00 AM. Put Stretch back at 10:00 AM?')
is('a different event at the same time is not “still”', say({ name: 'Call Mom' }), 'Call Mom is at 10:00 AM and overlaps the old time. Put Stretch back at 10:00 AM?')
is('the same event, moved since', say({ cause: true, mins: 610 }), 'Dentist is at 10:10 AM and overlaps the old time. Put Stretch back at 10:00 AM?')
is('too little time to get there', say({ why: 'travel', after: true, mins: 630 }), 'Putting Stretch back at 10:00 AM would leave too little time to get to Dentist.')
is('or to get there from something before', say({ why: 'travel', after: false, mins: 540 }), 'Putting Stretch back at 10:00 AM would leave too little time to get there from Dentist.')
is('Work set aside', say({ name: 'Work', why: 'hold' }), 'Work is set aside for now, but I haven’t confirmed you’re off. Put Stretch back at 10:00 AM?')
is('tomorrow', say({ name: 'Seminar', mins: 1035 }, { name: 'Sketching', from: 1080, tomorrow: true }), 'Seminar is at 5:15 PM tomorrow and runs into Sketching’s old time. Put Sketching back at 6:00 PM?')
is('tomorrow, too little time', say({ name: 'Seminar', why: 'travel', after: false }, { name: 'Sketching', from: 1080, tomorrow: true }), 'That would leave too little time to get from Seminar to Sketching tomorrow. Put Sketching back at 6:00 PM?')
is('no name: none is made up', say({ name: '' }), 'Something else is at 10:00 AM and overlaps the old time. Put Stretch back at 10:00 AM?')
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
