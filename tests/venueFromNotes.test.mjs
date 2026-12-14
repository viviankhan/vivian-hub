// The place and join link at the top of a task sheet (lib/assistantDetails.js venueFromNotes).
import { venueFromNotes, needsMeetingVenue } from '../src/lib/assistantDetails.js'
let pass = 0, fail = 0
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n    got ', g, '\n    want', w) } }
eq('a Location line further down the notes is found',
  venueFromNotes('Monday GIH Research Conference\nPresenter: Daniel Leung, M.D. M.Sc., University of British Columbia, C-SiG\nLocation: GO 9-102, Lecture Hall\nLunch available to pick up in the Gonda 9-102 Dubai Lecture Hall prior to the conference at 11:50am'),
  { place: 'GO 9-102, Lecture Hall', join: '', registration: '', instructions: '' })
eq('rooms listed under a Locations line are joined, and the Zoom link is kept',
  venueFromNotes('Presenter: Shannon Trottier\nLocations:\nMN RO GU 02 38\nAZ PX RE 03 400\nARZ CR 03 011\n\nZoom: https://mc-meet.zoom.us/j/91322714238?pwd=abc\nPasscode: 582153'),
  { place: 'MN RO GU 02 38, AZ PX RE 03 400, ARZ CR 03 011', join: 'https://mc-meet.zoom.us/j/91322714238?pwd=abc', registration: '', instructions: '' })
eq('a cut-off link is not offered', venueFromNotes('Zoom: https://mayoclinic.zoom.us/j/322142...pwd=9F').join, '')
eq('a labelled location like "Presentation location" counts', venueFromNotes('Presentation location:\n(Rochester Campus) MN RO GU 2-31 Charlton Hall\n\nZoom link:').place, '(Rochester Campus) MN RO GU 2-31 Charlton Hall')
eq('the event headline is not a place', venueFromNotes('Location: NIH Grant Writing Workshop Next Month', 'NIH Grant Writing Workshop').place, '')
eq('TBD is not a place', venueFromNotes('Location: TBD').place, '')
eq('notes with no place give nothing', venueFromNotes('Designed for early-career investigators.'), { place: '', join: '', registration: '', instructions: '' })
const cases = [
  ['room', 'In person: Gonda 9-102', false, 'Gonda 9-102', '', ''],
  ['rooms', 'Locations:\nRoom A\nRoom B\n- Speaker: Example', false, 'Room A, Room B', '', ''],
  ['format only', 'Location: Virtual', true, '', '', ''],
  ['registration not join', 'Registration: https://example.zoom.us/webinar/register/WN_Fixture', true, '', '', 'https://example.zoom.us/webinar/register/WN_Fixture'],
  ['mislabeled registration', 'Join link: https://example.org/register', true, '', '', 'https://example.org/register'],
  ['short registration link', 'Registration: https://example.org/events/abcd', true, '', '', 'https://example.org/events/abcd'],
  ['misleading label', 'Registration: https://example.zoom.us/j/987654321', true, '', '', 'https://example.zoom.us/j/987654321'],
  ['provider landing page', 'Join: https://example.zoom.us/support', true, '', '', ''],
  ['lookalike provider', 'Join: https://example.zoom.us.example.org/j/987654321', true, '', '', ''],
  ['hybrid plus registration', 'In person: Room A\nOnline: https://teams.microsoft.com/meet/1234?p=def\nRegister: https://example.org/form', false, 'Room A', 'https://teams.microsoft.com/meet/1234?p=def', 'https://example.org/form'],
  ['unrelated speaker link', 'Presenter: https://example.zoom.us/j/987654321', true, '', '', ''],
  ['third-party join unknown', 'Join link: https://example.org/event', true, '', '', ''],
]
for (const [name, description, warning, place, join, registration] of cases) {
  const actual = venueFromNotes(description, 'Example Workshop')
  eq(name, [needsMeetingVenue({kind:'create', title:'Example Workshop', description}), actual.place, actual.join, actual.registration], [warning, place, join, registration])
}
eq('numeric Teams instructions are available in both surfaces', [venueFromNotes('Virtual: Teams / 1234').instructions, needsMeetingVenue({kind:'create', title:'Example Workshop', description:'Virtual: Teams / 1234'})], ['Virtual: Teams / 1234', false])
console.log(`venueFromNotes: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
