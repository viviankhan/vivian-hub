// src/lib/glyphs.jsx
// A curated set of monochrome line icons for tasks — the Structured look, in
// place of full-color emoji. An icon value of "glyph:<id>" renders one of these
// (see <Icon> in IconPicker.jsx). They inherit a single color, so they read
// cleanly white on a colored timeline pill and dark on a light picker chip.

import { EXTRA_GLYPHS, EXTRA_GROUPS } from './glyphsExtra.jsx'
import { ICON_ALL, ICON_GROUPS, ICONS } from './iconset.js'

const P = (d) => <path d={d} />

// id → inner SVG elements. All drawn on a 24×24 grid, stroke-based (the caller
// supplies stroke color); a few solid shapes set `solid` and are filled instead.
const GLYPHS = {
  // ── Daily ──
  sun:     { el: <><circle cx="12" cy="12" r="4.2"/>{P("M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8 6 18M18 6l1.8-1.8")}</> },
  moon:    { el: P("M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2Z") },
  alarm:   { el: <><circle cx="12" cy="13" r="7"/>{P("M12 9.5V13l2.5 1.5M5 4.5 2.6 7M19 4.5 21.4 7")}</> },
  coffee:  { el: <>{P("M4 8h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z")}{P("M16 9h2.2a2.5 2.5 0 0 1 0 5H16")}{P("M7.5 3v2M11 3v2")}</> },
  droplet: { el: P("M12 3.2S6 9.4 6 13.5a6 6 0 0 0 12 0C18 9.4 12 3.2 12 3.2Z") },
  sparkle: { solid: true, el: P("M12 3l1.7 5.1 5.1 1.7-5.1 1.7L12 17l-1.7-5.5L5.2 9.8l5.1-1.7Z") },
  bed:     { el: <>{P("M3 18v-6h13a4 4 0 0 1 4 4v2M3 9v9M20 18v-2")}<circle cx="7" cy="11" r="1.6"/></> },
  // ── Fitness ──
  dumbbell:{ el: P("M6.5 8.5v7M4 10v4M9.5 11h5M15.5 8.5v7M18 10v4") },
  pulse:   { el: P("M3 12h4l2 6 4-14 2 8h6") },
  bike:    { el: <><circle cx="6" cy="17" r="3.2"/><circle cx="18" cy="17" r="3.2"/>{P("M6 17l4.5-7.5H15M9 9.5h4l3 7.5")}</> },
  waves:   { el: P("M3 8c2.3 0 2.3 2 4.5 2S9.8 8 12 8s2.3 2 4.5 2S18.8 8 21 8M3 14c2.3 0 2.3 2 4.5 2s2.3-2 4.5-2 2.3 2 4.5 2 2.3-2 4.5-2") },
  trophy:  { el: <>{P("M8 4h8v4.5a4 4 0 0 1-8 0Z")}{P("M8 5.5H5.5v1a2.8 2.8 0 0 0 2.8 2.8M16 5.5h2.5v1a2.8 2.8 0 0 1-2.8 2.8")}{P("M12 12.5v3.5M9 20h6M10.2 20l.4-4M13.8 20l-.4-4")}</> },
  target:  { el: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></> },
  // ── Work & Study ──
  briefcase:{ el: <><rect x="3" y="8" width="18" height="11" rx="2"/>{P("M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18")}</> },
  laptop:  { el: <><rect x="4.5" y="6" width="15" height="9.5" rx="1.5"/>{P("M2.5 19h19")}</> },
  monitor: { el: <><rect x="3" y="4.5" width="18" height="11.5" rx="2"/>{P("M9 20h6M12 16v4")}</> },
  book:    { el: P("M6.5 4H16a2 2 0 0 1 2 2v14H8.5a2 2 0 0 0-2 2V4ZM6.5 20a2 2 0 0 1 2-2H18") },
  bookOpen:{ el: P("M12 6.5C10 5 7 5 5 6v12c2-1 5-1 7 .5 2-1.5 5-1.5 7-.5V6c-2-1-5-1-7 .5ZM12 6.5v12") },
  pencil:  { el: <>{P("M4 20l1.2-4.2L15.5 5.5l3 3L8.2 18.8Z")}{P("M13.5 7.5l3 3")}</> },
  copy:    { el: <><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/>{P("M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2")}</> },
  flask:   { el: P("M9.5 3v6l-4.2 8.2A2 2 0 0 0 7.1 20h9.8a2 2 0 0 0 1.8-2.8L14.5 9V3M8 3h8M7.2 14.5h9.6") },
  gradcap: { el: <>{P("M2.5 9 12 5.2 21.5 9 12 12.8Z")}{P("M6.5 11v4.2c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8V11M21.5 9v5")}</> },
  calendar:{ el: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/>{P("M3.5 9.5h17M8 3v4M16 3v4")}</> },
  clipboard:{ el: <><rect x="5" y="4.5" width="14" height="16" rx="2.5"/>{P("M9 4.5h6V7.5H9zM8 11.5h8M8 15.5h5")}</> },
  chart:   { el: P("M4 20h16M6.5 20v-6M11 20V8M15.5 20v-9M20 20V5") },
  // ── Home ──
  house:   { el: P("M4 11l8-6.2 8 6.2M6 9.5V19h12V9.5M10 19v-5h4v5") },
  sprout:  { el: P("M12 21v-8M12 13c0-3.6 2.8-6.4 7.2-6.4C19.2 11 16.4 13.8 12 13.8M12 13.4c0-2.8-2-4.8-5.6-4.8C6.4 12.4 8.4 14.4 12 13.4") },
  wrench:  { el: P("M15.5 6.2a3.8 3.8 0 0 0-4.8 4.8L4 17.7 6.3 20l6.7-6.7a3.8 3.8 0 0 0 4.8-4.8l-2.4 2.4-2.4-.4-.4-2.4Z") },
  cart:    { el: <><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>{P("M3 4.5h2l2.4 11.5h11l2-8.5H6")}</> },
  trash:   { el: P("M4.5 7h15M9 7V5.2a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 15 5.2V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6") },
  paw:     { el: <><circle cx="7" cy="10" r="1.8"/><circle cx="12" cy="8" r="1.9"/><circle cx="17" cy="10" r="1.8"/>{P("M12 12.2c3 0 5.2 2 5.2 4.4S14.4 20 12 20s-5.2-1-5.2-3.4S9 12.2 12 12.2Z")}</> },
  // ── Health ──
  capsule: { el: <g transform="rotate(45 12 12)"><rect x="4" y="9" width="16" height="6" rx="3"/>{P("M12 9v6")}</g> },
  heart:   { solid: true, el: P("M12 20.5S3.5 14.5 3.5 8.8A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8.5 1.6c0 5.7-8.5 11.7-8.5 11.7Z") },
  cross:   { el: <><rect x="4" y="4" width="16" height="16" rx="4.5"/>{P("M12 8.5v7M8.5 12h7")}</> },
  // ── Food ──
  utensils:{ el: P("M6 3v6.5a2 2 0 0 0 4 0V3M8 9.5V21M16.5 3c-2 0-3 2.2-3 5.2s1 4 2.4 4.2V21") },
  mug:     { el: <>{P("M5 7h10v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z")}{P("M15 8.5h2.5a2.2 2.2 0 0 1 0 4.4H15")}</> },
  wine:    { el: P("M8 3.5h8l-1 5.5a3 3 0 0 1-6 0ZM12 12v6M9 21h6") },
  // ── Fun & Social ──
  controller:{ el: <><rect x="3" y="8" width="18" height="9" rx="4.5"/>{P("M8 11v3M6.5 12.5h3M15.5 12.2h.01M17.5 14h.01")}</> },
  film:    { el: <><rect x="3.5" y="4.5" width="17" height="15" rx="2"/>{P("M8 4.5v15M16 4.5v15M3.5 9.5h4.5M16 9.5h4.5M3.5 14.5h4.5M16 14.5h4.5")}</> },
  music:   { el: <><circle cx="7" cy="18" r="2.4"/><circle cx="17" cy="16" r="2.4"/>{P("M9.4 18V6l10-2v10")}</> },
  camera:  { el: <><rect x="3" y="7.5" width="18" height="11.5" rx="2.5"/><circle cx="12" cy="13.2" r="3.4"/>{P("M8.5 7.5 10 5h4l1.5 2.5")}</> },
  gift:    { el: <><rect x="4.5" y="9" width="15" height="11" rx="1.5"/>{P("M4.5 13h15M12 9v11M9 9a2 2 0 1 1 3-2 2 2 0 1 1 3 2")}</> },
  headphones:{ el: <>{P("M4.5 14v-1.5a7.5 7.5 0 0 1 15 0V14")}<rect x="3" y="14" width="4" height="6" rx="1.8"/><rect x="17" y="14" width="4" height="6" rx="1.8"/></> },
  plane:   { el: P("M21 12 3.5 6.2l4 5.8-4 5.8Z") },
  rocket:  { el: <>{P("M12 3c3 2.2 4.5 5.3 4.5 8.8 0 2.2-1 4.3-4.5 7-3.5-2.7-4.5-4.8-4.5-7C7.5 8.3 9 5.2 12 3Z")}<circle cx="12" cy="10" r="1.9"/>{P("M9.2 16.5 6.5 21l3.4-1.4M14.8 16.5 17.5 21l-3.4-1.4")}</> },
  chat:    { el: P("M4.5 5.5h15v10h-9l-6 4.2V5.5Z") },
  ticket:  { el: P("M4 8.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2 2 2 0 0 0 0 4 2 2 0 0 1-2 2H6a2 2 0 0 1-2-2 2 2 0 0 0 0-4Z") },
  // ── General ──
  star:    { solid: true, el: P("M12 3.2l2.6 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17.1l-5.4 2.8 1.1-6.1L3.3 9.6l6.1-.8Z") },
  flame:   { solid: true, el: P("M12 3c1 3 4.8 4.3 4.8 8.6A4.8 4.8 0 0 1 7.2 12c0-2 1-3.2 2-4.2.5 2 1.6 2 2 1 .5-1.2-1.2-3.2-1.2-5.8Z") },
  pin:     { el: <>{P("M12 21s6-5.6 6-10.2A6 6 0 0 0 6 10.8C6 15.4 12 21 12 21Z")}<circle cx="12" cy="10.8" r="2.2"/></> },
  bulb:    { el: P("M9.2 18h5.6M10 21h4M8 13a5 5 0 1 1 8 0c-1 1.1-1.5 2-1.5 3h-5C9.5 15 9 14.1 8 13Z") },
  dollar:  { el: <><circle cx="12" cy="12" r="8.5"/>{P("M12 7v10M14.6 9.3c0-1.3-1.2-1.9-2.6-1.9s-2.6.7-2.6 1.9 1.1 1.6 2.6 2 2.6.8 2.6 2-1.2 1.9-2.6 1.9-2.6-.6-2.6-1.9")}</> },
  bag:     { el: P("M6 8h12l1 12H5ZM9 8V6.2a3 3 0 0 1 6 0V8") },
  phone:   { el: P("M6 3.5h3.5l1.5 4.5-2 1.4a11 11 0 0 0 5 5l1.4-2 4.5 1.5V19a1.8 1.8 0 0 1-1.8 1.8A15.5 15.5 0 0 1 4.2 5.3 1.8 1.8 0 0 1 6 3.5Z") },
  mail:    { el: <><rect x="3" y="5.5" width="18" height="13" rx="2.5"/>{P("M3.5 7.5 12 13l8.5-5.5")}</> },
  bell:    { el: P("M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4.6 2 5.8 2 5.8H4.5s2-1.2 2-5.8ZM10 19a2 2 0 0 0 4 0") },
  check:   { el: <><circle cx="12" cy="12" r="8.5"/>{P("M8.2 12.4l2.5 2.5 5-5")}</> },
  clock:   { el: <><circle cx="12" cy="12" r="8.5"/>{P("M12 7v5.2l3.4 2")}</> },
  // Nav-only glyphs (not offered in the task picker).
  list:    { el: <>{P("M9 6h11M9 12h11M9 18h11")}<circle cx="4.5" cy="6" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="18" r="1.3"/></> },
  repeat:  { el: P("M17 3.5l3 3-3 3M20 6.5H9A5 5 0 0 0 4 11.5M7 20.5l-3-3 3-3M4 17.5h11a5 5 0 0 0 5-5") },
  grid:    { el: <><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/></> },
  // ── Getting around / tech ──
  bus:     { el: <><rect x="4" y="4.5" width="16" height="12" rx="2.5"/>{P("M4 11h16M9 4.5v6.5M15 4.5v6.5M6 16.5v2M18 16.5v2")}<circle cx="8" cy="13.6" r="0.9" fill="currentColor" stroke="none"/><circle cx="16" cy="13.6" r="0.9" fill="currentColor" stroke="none"/></> },
  car:     { el: <>{P("M4 13l1.6-4.5A2.2 2.2 0 0 1 7.7 7h8.6a2.2 2.2 0 0 1 2.1 1.5L20 13")}{P("M3.5 13h17v3.3a1 1 0 0 1-1 1H18.5M5.5 17.3H4.5a1 1 0 0 1-1-1V13")}<circle cx="8" cy="17.2" r="1.6"/><circle cx="16" cy="17.2" r="1.6"/></> },
  wifi:    { el: <>{P("M4 9.5a13 13 0 0 1 16 0M6.7 12.7a9 9 0 0 1 10.6 0M9.3 15.9a5 5 0 0 1 5.4 0")}<circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none"/></> },
  // The big second batch (see glyphsExtra.jsx) is folded in here, so every
  // consumer that renders "glyph:<id>" can reach these too.
  ...EXTRA_GLYPHS,
}

export function hasGlyph(id) { return !!GLYPHS[id] }

// Pick a readable icon/text color for a filled background: dark on light
// colors, light on dark ones. Falls back to white for anything it can't parse
// (e.g. a CSS var), which is the safe default on Bloom's medium accents.
export function iconColorOn(bg, dark = '#20242E', light = '#FFFFFF') {
  if (typeof bg !== 'string' || bg[0] !== '#' || (bg.length !== 7 && bg.length !== 4)) return light
  let r, g, b
  if (bg.length === 4) { r = parseInt(bg[1]+bg[1],16); g = parseInt(bg[2]+bg[2],16); b = parseInt(bg[3]+bg[3],16) }
  else { r = parseInt(bg.slice(1,3),16); g = parseInt(bg.slice(3,5),16); b = parseInt(bg.slice(5,7),16) }
  // Perceived brightness (0–1). Above ~0.62 reads as "light".
  const L = (0.299*r + 0.587*g + 0.114*b) / 255
  return L > 0.62 ? dark : light
}

// Render a glyph by id in a single color (defaults to the current text color).
// A few of these were drawn off the middle of their square, which shows once
// they're in a circle: how far each one's middle is from it, across and down.
const OFF = { sparkle: [0, -2], brain: [0, -1.4], droplet: [0, -.65], flame: [0, -2.2], cloud: [-.76, .35], rain: [-.76, -.15], storm: [-.76, -.65], pulse: [0, -1], yoga: [0, -.5], bed: [-.5, 1.5], coffee: [.35, -2], bulb: [0, 1] }
export function Glyph({ id, size = 22, color = 'currentColor', style }) {
  const g = GLYPHS[id]
  if (!g) return null
  return (
    <svg viewBox={`${(OFF[id] || [0, 0]).join(' ')} 24 24`} width={size} height={size}
      fill={g.solid ? color : 'none'} stroke={g.solid ? 'none' : color}
      strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
      style={{ display:'block', ...style }} aria-hidden="true">
      {g.el}
    </svg>
  )
}

// Grouped for the picker, each with search keywords. The base groups first,
// then the large extra set (glyphsExtra.jsx) appended after.
const BASE_GROUPS = [
  { name:'Daily', items:[
    ['sun','morning day wake rise sunrise dawn am'],['moon','night sleep evening bedtime pm dusk'],['alarm','clock wake time alarm snooze'],
    ['coffee','drink tea morning cup coffee brew caffeine espresso latte breakfast'],['droplet','water hydrate drink hydration bottle rain'],
    ['sparkle','clean fresh shine tidy cleaning wash sparkle laundry vacuum'],['bed','sleep rest nap bed bedtime relax'],
  ]},
  { name:'Fitness', items:[
    ['dumbbell','gym weights lift strength workout exercise train training fitness muscle'],
    ['pulse','activity cardio heart run running jog exercise steps hiit'],['bike','cycle cycling ride bike biking spin peloton'],
    ['waves','swim swimming pool water surf ocean laps'],['trophy','win goal achievement award prize compete match game won'],
    ['target','goal focus aim objective habit target milestone'],['run','run running jog jogging walk walking sprint marathon exercise commute'],
  ]},
  { name:'Work & Study', items:[
    ['briefcase','work job office career business interview client meeting boss'],['laptop','computer work code coding laptop dev develop program email zoom'],
    ['monitor','desktop screen work display setup pc'],
    ['book','read reading study school book textbook chapter novel library learn'],['bookOpen','read reading study review revise study notes'],
    ['pencil','write writing edit note homework essay draft assignment journal sign'],
    ['flask','lab science chemistry experiment research biology'],['gradcap','school class degree graduation lecture college university course exam'],
    ['calendar','date plan schedule meeting event appointment calendar booking deadline day'],
    ['clipboard','tasks list checklist notes todo plan agenda form survey'],['chart','data report analytics stats metrics dashboard finance review numbers'],
  ]},
  { name:'Home', items:[
    ['house','home house apartment rent mortgage move room'],['sprout','plant plants garden water grow gardening flower yard tree'],
    ['wrench','fix repair tool maintenance setup install assemble handyman plumber'],
    ['cart','shopping groceries grocery errand store market supermarket buy shop food'],
    ['trash','clean chore garbage trash rubbish bins recycling dishes'],['paw','pet dog cat animal walk vet feed puppy litter'],
    ['wifi','wifi internet router network setup connect broadband online'],
  ]},
  { name:'Health', items:[
    ['capsule','pill pills medicine meds vitamin vitamins supplement prescription dose refill pharmacy medication'],
    ['heart','love date care health relationship wellbeing self'],
    ['cross','doctor appointment health clinic hospital dentist tooth checkup medical nurse therapy therapist'],
  ]},
  { name:'Food', items:[
    ['utensils','food eat meal dinner lunch breakfast cook cooking recipe restaurant kitchen dish prep'],
    ['mug','drink coffee tea cup mug hot cocoa'],['wine','drink dinner date bar drinks party wine beer happy hour cocktail'],
  ]},
  { name:'Fun & Social', items:[
    ['controller','game gaming play fun video xbox playstation nintendo arcade'],['film','movie movies cinema watch tv show series stream netflix film'],
    ['music','song music listen play band practice guitar sing concert playlist'],
    ['camera','photo photos picture pictures shoot camera selfie album'],['gift','present gift birthday anniversary wrap holiday christmas'],
    ['headphones','music podcast listen audio audiobook'],['chat','talk message call social text catch chat meet friend hangout'],
    ['ticket','event concert show festival ticket game match theatre'],
  ]},
  { name:'Travel', items:[
    ['plane','travel trip flight vacation fly airport plane holiday abroad boarding'],
    ['bus','bus commute transit ride stop shuttle coach public'],
    ['car','car drive commute vehicle uber lyft taxi road trip parking gas dmv'],
  ]},
  { name:'General', items:[
    ['star','important favorite star special priority'],['flame','streak priority hot urgent fire momentum'],
    ['pin','important reminder location place map address pin'],
    ['bulb','idea think plan brainstorm inspiration creative concept'],
    ['dollar','money finance budget budgeting pay bill bills invoice bank taxes salary save savings payment venmo'],
    ['bag','shopping buy errand bag purchase order pack packing'],
    ['phone','call phone contact ring dial telephone voicemail'],['mail','email message inbox mail letter send reply newsletter'],
    ['bell','reminder alert notify notification ping ring'],['check','done complete task finish check tick verify'],
    ['clock','time schedule timer deadline duration wait later'],
  ]},
]

export const GLYPH_GROUPS = [...BASE_GROUPS, ...EXTRA_GROUPS]

export const GLYPH_ALL = GLYPH_GROUPS.flatMap(g => g.items.map(([id, k]) => ({ id, k, group:g.name })))

// Common filler words that shouldn't drive an icon choice.
const STOPWORDS = new Set(('a an the to of in on at for with and or but my me your our this that these those ' +
  'is be am are do does go get got set make made take give have has had new some any it its ' +
  'up out off via about into from over again more less week day today tomorrow morning night').split(/\s+/))

// Fold a word toward a comparable stem: drop a trailing plural/verb suffix so
// "meetings", "running", "budgeting", "called" all line up with their root.
function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 5 && w.endsWith('ed'))  return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('es'))  return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}
function related(a, b) {
  if (a === b) return true
  if (a.length < 4 || b.length < 4) return false
  return a.startsWith(b) || b.startsWith(a)
}

// Direct word → icon map: the fast, intuitive path. If a meaningful word in the
// title is in here (e.g. "walk" → walk, "dentist" → tooth, "budget" → dollar),
// that icon wins immediately — no scoring guesswork. Keys are lowercase; both
// the raw word and its stem are looked up, so plurals/verb forms resolve too.
// Every value must be a real glyph id.
const INTENT = {
  // Movement & transport
  walk:'walk', walking:'walk', stroll:'walk', steps:'walk', pedestrian:'walk',
  run:'run', running:'run', jog:'run', jogging:'run', sprint:'run', marathon:'run',
  gym:'dumbbell', workout:'dumbbell', exercise:'dumbbell', lift:'dumbbell', weights:'dumbbell', fitness:'pulse',
  yoga:'yoga', stretch:'yoga', pilates:'yoga', meditate:'meditation', meditation:'meditation', mindfulness:'meditation',
  swim:'swim', swimming:'swim', pool:'swim', surf:'swim',
  bike:'bike', biking:'bike', cycle:'bike', cycling:'bike', spin:'bike',
  hike:'hiking', hiking:'hiking', trek:'hiking',
  drive:'car', driving:'car', car:'car', taxi:'car', uber:'car', lyft:'car', gas:'fuel', fuel:'fuel',
  commute:'bus', bus:'bus', train:'train', subway:'subway', metro:'subway', tram:'subway',
  flight:'plane', fly:'plane', plane:'plane', airport:'plane', travel:'plane', trip:'plane', vacation:'plane', holiday:'plane',
  boat:'boat', sail:'boat', cruise:'ship', scooter:'scooter', motorcycle:'motorcycle',
  // Food & drink
  eat:'utensils', meal:'utensils', cook:'utensils', cooking:'utensils', recipe:'utensils', kitchen:'utensils',   breakfast:'coffee', brunch:'restaurant', lunch:'restaurant', dinner:'restaurant', supper:'restaurant', restaurant:'restaurant', reservation:'restaurant',
  coffee:'coffee', espresso:'coffee', latte:'coffee', cafe:'coffee', tea:'mug', drink:'mug',
  water:'droplet', hydrate:'droplet', hydration:'droplet',
  pizza:'pizza', burger:'burger', taco:'taco', salad:'salad', snack:'apple', fruit:'apple', apple:'apple',
  bake:'cake', baking:'cake', cake:'cake', dessert:'icecream', cookie:'cookie',
  wine:'wine', beer:'beer', bar:'beer', drinks:'cocktail', cocktail:'cocktail', brewery:'beer',
  groceries:'cart', grocery:'cart', shop:'cart', shopping:'cart', store:'cart', market:'cart',
  // Sleep & daily
  sleep:'bed', nap:'bed', bed:'bed', bedtime:'moon', rest:'bed', relax:'bed',
  wake:'sunrise', wakeup:'sunrise', morning:'sunrise', sunrise:'sunrise', rise:'sunrise',
  night:'moon', evening:'sunset', sunset:'sunset', dusk:'sunset', winddown:'moon',
  shower:'droplet', bath:'bath', bathe:'bath',
  brush:'toothbrush', teeth:'tooth', tooth:'tooth', floss:'tooth', dental:'tooth', dentist:'tooth',
  makeup:'lipstick', beauty:'lipstick', haircut:'scissors', hair:'scissors',
  dress:'dress', clothes:'dress', outfit:'dress', wardrobe:'dress', shirt:'shirt', tshirt:'tshirt',
  pants:'dress', jeans:'dress', shorts:'dress', shoe:'sneaker', shoes:'sneaker', sneakers:'sneaker',
  boots:'boot', hat:'hat', cap:'cap', socks:'shoe', glasses:'glasses', ring:'ring',
  jacket:'jacket', coat:'jacket', scarf:'scarf', backpack:'backpack', purse:'bag', handbag:'bag',
  clean:'broom', cleaning:'broom', tidy:'broom', chores:'broom', chore:'broom', sweep:'broom',
  // Work & study
  work:'briefcase', job:'briefcase', office:'briefcase', career:'briefcase', interview:'briefcase', client:'briefcase', boss:'briefcase',
  meeting:'chat', meet:'chat', standup:'chat', sync:'chat', catchup:'chat', oneonone:'chat',
  call:'phone', phone:'phone', dial:'phone',
  email:'mail', emails:'mail', newsletter:'mail',
  zoom:'laptop', code:'code', coding:'code', program:'code', dev:'code', develop:'code', laptop:'laptop', computer:'laptop',
  study:'book', studying:'book', read:'book', reading:'book', book:'book', revise:'bookOpen', revision:'bookOpen',
  homework:'pencil', essay:'pencil', write:'pencil', writing:'pencil', draft:'pencil', sign:'pencil',
  notes:'clipboard', note:'clipboard', todo:'clipboard', checklist:'clipboard', tasks:'clipboard', agenda:'clipboard',
  plan:'clipboard', planning:'calendar', schedule:'calendar', calendar:'calendar', booking:'calendar', appointment:'calendar', appt:'calendar',
  deadline:'clock', due:'clock', reminder:'bell', remind:'bell', alert:'bell', alarm:'alarm',
  exam:'gradcap', test:'gradcap', quiz:'gradcap', class:'gradcap', lecture:'gradcap', school:'gradcap', college:'gradcap', university:'gradcap', course:'gradcap', degree:'gradcap',
  lab:'flask', research:'flask', science:'flask', experiment:'flask', chemistry:'flask', biology:'flask',
  design:'palette', present:'presentation', presentation:'presentation', pitch:'presentation', deck:'presentation', slides:'presentation',
  review:'chart', report:'chart', data:'chart', analytics:'chart', stats:'chart', metrics:'chart', dashboard:'chart',
  // Money
  budget:'dollar', budgeting:'dollar', finance:'dollar', money:'dollar', save:'piggybank', savings:'piggybank',
  pay:'creditcard', payment:'creditcard', bill:'receipt', invoice:'receipt', expense:'receipt',
  taxes:'calculator', tax:'calculator', bank:'building', rent:'house', mortgage:'house', salary:'coins', payday:'coins',
  // Health
  doctor:'cross', clinic:'cross', hospital:'cross', checkup:'stethoscope', nurse:'cross',
  medicine:'capsule', meds:'capsule', med:'capsule', pill:'capsule', pills:'capsule', vitamin:'capsule', vitamins:'capsule', supplement:'capsule', prescription:'pillbottle', pharmacy:'pillbottle', refill:'pillbottle',
  vaccine:'syringe', shot:'syringe', jab:'syringe', therapy:'heart', therapist:'chat', doctorappt:'cross',
  // Home & errands
  home:'house', house:'house', apartment:'house', garden:'sprout', plant:'sprout', plants:'sprout', gardening:'sprout', water_plants:'sprout',
  fix:'wrench', repair:'wrench', maintenance:'wrench', install:'wrench', assemble:'wrench', handyman:'wrench', plumber:'wrench',
  wifi:'wifi', internet:'wifi', router:'wifi', garbage:'trash', recycle:'trash', recycling:'trash', bins:'trash',
  pet:'paw', dog:'dog', puppy:'dog', cat:'cat', kitten:'cat', vet:'cross', feed:'paw', litter:'paw', bird:'bird', fish:'fish',
  key:'key', keys:'key', lock:'lock', move:'box', moving:'box', pack:'box', packing:'box',
  delivery:'package', package:'package', order:'package', parcel:'package', amazon:'package',
  // Fun & social
  gift:'gift', birthday:'cake', anniversary:'heart', party:'party', celebrate:'party', celebration:'party',
  game:'controller', gaming:'controller', play:'controller', video:'controller',
  movie:'film', movies:'film', film:'film', cinema:'film', tv:'tv', show:'tv', stream:'tv', netflix:'tv', series:'tv',
  music:'music', song:'music', playlist:'music', sing:'mic', karaoke:'mic', band:'guitar', guitar:'guitar', piano:'piano', practice:'music',
  listen:'headphones', audiobook:'headphones',
  photo:'camera', photos:'camera', picture:'camera', pictures:'camera', camera:'camera', selfie:'camera',
  chat:'chat', talk:'chat', message:'chat', friend:'chat', friends:'chat', hangout:'chat', social:'chat',
  date:'heart', concert:'ticket', festival:'ticket', event:'ticket', ticket:'ticket', church:'church',
  // Ideas & misc
  idea:'bulb', brainstorm:'bulb', inspiration:'bulb', think:'brain', thinking:'brain',
  important:'star', favorite:'star', priority:'flame', urgent:'flame', streak:'flame',
  goal:'target', focus:'target', habit:'target', objective:'target', milestone:'target',
  done:'check', complete:'check', finish:'check', search:'search', find:'search',
  timer:'timer', pomodoro:'timer', time:'clock', wait:'hourglass', pray:'heart',
  // Weather & nature
  sun:'sun', sunny:'sun', rain:'rain', rainy:'rain', snow:'snow', storm:'storm', cloud:'cloud', cloudy:'cloud',
  beach:'beach', ocean:'beach', sea:'beach', mountain:'mountain', tree:'tree', flower:'flower', hiking_trail:'hiking',
  // More specific pictures from the larger set, so the same few icons don't repeat
  thaw:'freezer', freezer:'freezer', fridge:'fridge2', stain:'stain', staining:'stain', antibody:'antibody', antibodies:'antibody',
  flow:'flow', cytometry:'flow', facs:'flow', aurora:'laser', cytek:'laser', gating:'gate', gate:'gate', gates:'gate', flowjo:'gate',
  centrifuge:'centrifuge', sample:'testtube', samples:'tubes', tubes:'tubes', pipette:'pipette', culture:'petri', plate:'petri', plating:'petri',
  incubate:'incubator', incubation:'incubator', cells:'cell', cell:'cell', marrow:'bone', dna:'dna', pcr:'dna', rna:'rna', microscope:'microscope',
  protocol:'protocol', notebook:'notebookLab', analysis:'figure', analyze:'figure', figure:'figure', figures:'figure', results:'figure', plot:'figure',
  mcat:'quiz', anki:'flashcards', flashcards:'flashcards', khan:'bookOpen', lesson:'teacher', tutor:'teacher', tutoring:'teacher', professor:'teacher', teach:'teacher',
  seminar:'meetingRoom', paper:'pdf', papers:'pdf', article:'newspaper', poster:'presentation', inbox:'inbox',
  happyhour:'cocktail', pub:'beerMug', climb:'climb', climbing:'climb', boulder:'climb', bouldering:'climb', dance:'dance', salsa:'dance', dancing:'dance',
  row:'rowing', rowing:'rowing', weigh:'scaleBody', weight:'scaleBody', breathe:'breathe', breathing:'breathe', massage:'massage', spa:'wellness',
  laundry:'laundry', dishes:'dishes', vacuum:'vacuum', trash:'trashBag', mailbox:'mailbox', shave:'razor', nails:'nailPolish', sunscreen:'lotion', skincare:'lotion',
  gratitude:'gratitude', journal:'journal', reflect:'journal', diary:'journal', vote:'vote', volunteer:'volunteer',
  family:'family', mom:'parent', dad:'parent', parents:'family', grandma:'elder', grandpa:'elder', baby:'baby', kids:'child', wedding:'wedding', hug:'hug',
  parking:'parking', lot:'parking', passport:'passport', luggage:'luggage', suitcase:'luggage', hotel:'hotel', museum:'museum', theater:'theater', theatre:'theater',
  dnd:'dnd', chess:'chess2', cards:'cards', poker:'cards', podcast:'podcast', spotify:'spotify', youtube:'youtube', violin:'violin', draw:'drawing', sketch:'drawing',
  paint:'brush2', painting:'brush2', knit:'yarn', crochet:'yarn', iron:'iron2', oil:'carService', mechanic:'carService', carwash:'carWash',
  mealprep:'mealPrep', prep:'mealPrep', takeout:'delivery2', doordash:'delivery2', leftovers:'microwave', bbq:'grill', grill:'grill', soup:'pot',
  ramen:'bowl', noodles:'bowl', pho:'bowl', smoothie:'juice', juice:'juice', champagne:'whiskey', venmo:'transfer', zelle:'transfer', invest:'invest', stocks:'invest',
  text:'phoneText', texts:'phoneText', voicemail:'voicemail', bills:'bill', refund:'refund', coupon:'coupon', network:'networking', networking:'networking', mentor:'mentor',
}

// Precompute each icon's searchable stems once (id name + keywords), over the
// filled icon set so suggestions resolve to icons that actually render.
const GLYPH_INDEX = ICON_ALL.map(it => ({
  id: it.id,
  name: stem(it.id.toLowerCase()),
  tokens: new Set(`${it.id} ${it.k}`.toLowerCase().split(/\s+/).map(stem)),
}))

// Guess the best-matching icon for a task title. First the direct INTENT map
// (walk → walk, dentist → tooth) in title order — the intuitive, on-the-nose
// path. If nothing matches there, fall back to scoring meaningful words against
// every glyph's name + keywords (exact stem hit counts most). Returns
// "glyph:<id>" or null when there's no confident match.
// The icon a title clearly means, or null. Only the direct INTENT map, and not
// through words that mean many things ("practice" is not music when it is MCAT
// practice). Used where a wrong guess is worse than none: the day's coin.
const VAGUE = new Set(['practice', 'play', 'show', 'time', 'date', 'event', 'done', 'complete', 'finish', 'find', 'search', 'focus', 'goal', 'text', 'message', 'talk', 'order', 'move', 'moving', 'important', 'wait', 'think', 'thinking', 'video', 'series', 'stream', 'social', 'habit', 'priority', 'urgent', 'favorite', 'objective', 'milestone'])
export function confidentGlyph(title) {
  const raw = (title || '').toLowerCase().match(/[a-z]+/g) || []
  for (const w of raw) {
    if (w.length < 2 || STOPWORDS.has(w) || VAGUE.has(w)) continue
    const hit = INTENT[w] || (!VAGUE.has(stem(w)) && INTENT[stem(w)])
    if (hit && (ICONS[hit] || GLYPHS[hit])) return 'glyph:' + hit
  }
  return null
}

export function suggestGlyph(title) {
  const raw = (title || '').toLowerCase().match(/[a-z]+/g) || []
  const meaningful = raw.filter(w => w.length >= 2 && !STOPWORDS.has(w))
  // 1) Direct intent hit, honoring title word order (the first real word wins).
  for (const w of meaningful) {
    const hit = INTENT[w] || INTENT[stem(w)]
    if (hit && (ICONS[hit] || GLYPHS[hit])) return 'glyph:' + hit
  }
  // 2) Keyword scoring fallback.
  const words = [...new Set(meaningful.filter(w => w.length >= 3).map(stem))]
  if (!words.length) return null
  let bestId = null, best = 0
  for (const it of GLYPH_INDEX) {
    let score = 0
    for (const w of words) {
      let s = 0
      for (const t of it.tokens) {
        if (t === w) { s = 3; break }
        if (related(w, t)) s = Math.max(s, 2)
      }
      if (w === it.name) s = 4   // a hit on the icon's own name is strongest
      score += s
    }
    if (score > best) { best = score; bestId = it.id }
  }
  return best >= 3 ? 'glyph:' + bestId : null
}

// Ways of getting somewhere, by the word a travel row starts with ("Walk to
// Bravo", "Drive to the lot", "Bus to work"). A row's saved icon can go stale
// when the row is renamed (a drive turned into a walk kept its car), so when
// the title names one way of travelling and the saved icon shows another, the
// title wins.
const TRAVEL_WORD = {
  walk:'walk', walking:'walk', walked:'walk', stroll:'walk',
  drive:'car', driving:'car', drove:'car', car:'car',
  bus:'bus', train:'train', subway:'subway', metro:'subway',
  bike:'bike', biking:'bike', biked:'bike', cycle:'bike', cycling:'bike',
  fly:'plane', flight:'plane', ferry:'boat',
}
const TRAVEL_ICONS = new Set(['walk', 'run', 'car', 'taxi', 'bus', 'train', 'subway', 'tram', 'bike', 'scooter', 'motorcycle', 'truck', 'plane', 'boat', 'ship'])
export function travelFix(title, icon) {
  if (typeof icon !== 'string' || !icon.startsWith('glyph:')) return icon
  const id = icon.slice(6)
  if (!TRAVEL_ICONS.has(id)) return icon
  const words = (title || '').toLowerCase().match(/[a-z]+/g) || []
  const mode = TRAVEL_WORD[words[0]]
  return mode && mode !== id && (ICONS[mode] || GLYPHS[mode]) ? 'glyph:' + mode : icon
}

// The icon a row shows. Its own saved icon first (with travelFix), then an icon
// the title clearly means ("Coffee with Ann" is a cup even under a Personal
// label), then its label's icon, then a looser guess from the title. Putting
// the title ahead of the label is what keeps a whole label's rows from all
// wearing the same picture.
// photo: one the task has. It stands in for an icon Bloom picked, never for one
// you did.
export function shownIconFor(title, icon, labelIcon, photo = '') {
  if (photo && (!icon || icon === suggestGlyph(title))) return photo
  if (icon) return travelFix(title, icon)
  return confidentGlyph(title) || labelIcon || suggestGlyph(title) || ''
}

// The icon for a meal with no photo: the first food you named, or a knife and
// fork when Bloom doesn't know it. In "2 deviled eggs and 3 spoonfuls of soup"
// that is the egg. Within one food the last word says what it is: chicken
// soup is a soup, coffee cake is a cake. An icon you picked comes before this.
const FOOD_WORDS = [
  [/\b(ice creams?|gelato|sorbet|frozen yogh?urt|froyo|popsicles?|sundaes?|milkshakes?)\b/, 'icecream'],
  [/\b(corn ?dogs?|hot ?dogs?|bratwursts?|brats?|sausages?)\b/, 'hotdog'],
  [/\b(egg rolls?|spring rolls?|dumplings?|potstickers?|gyoza|takeout|orange chicken)\b/, 'mealPrep'],
  [/\b(ramen|pho|udon|soba|lo mein|pad thai|pasta|noodles?|spaghetti|macaroni|penne|lasagna|ravioli)\b/, 'bowl'],
  [/\b(soups?|stews?|curry|curries|chili|chowder|broth|gumbo|ragu|hot ?pot)\b/, 'pot'],
  [/\b(salads?|coleslaw|cereal|granola|oats|oatmeal|porridge|grits|yogh?urt|parfaits?|acai|dal|lentils?|beans?|chickpeas?|hummus|mashed potato(es)?|pudding)\b/, 'salad'],
  [/\b(rice|risotto|bibimbap|poke|quinoa|couscous)\b/, 'rice'],
  [/\b(krumkak[ae]r?|cookies?|biscotti|biscuits?|brownies?|oreos?|shortbread|snickerdoodles?|crackers?|do(ugh)?nuts?)\b/, 'cookie'],
  [/\b(cupcakes?)\b/, 'cupcake'], [/\b(muffins?|scones?)\b/, 'muffin'], [/\b(cakes?|cheesecakes?|tiramisu)\b/, 'cake'],
  [/\b(pies?|quiches?|tarts?)\b/, 'pie'], [/\b(croissants?|pastry|pastries|danish)\b/, 'croissant'],
  [/\b(pancakes?|waffles?|crepes?|french toast|stir ?fry)\b/, 'pan'],
  [/\b(bread|toast|bagels?|naan|pita|rolls?|garlic knots?)\b/, 'bread'],
  [/\b(sandwich(es)?|subs?|wraps?|paninis?|blt|grilled cheese|hoagies?)\b/, 'sandwich'],
  [/\b(burgers?|cheeseburgers?|hamburgers?|sliders?)\b/, 'burger'], [/\b(pizzas?|calzones?)\b/, 'pizza'],
  [/\b(tacos?|burritos?|quesadillas?|enchiladas?|fajitas?|tamales?)\b/, 'taco'],
  [/\b(fries|tater tots|hash ?browns?)\b/, 'fries'], [/\b(popcorn)\b/, 'popcorn'],
  [/\b(eggs?|omelett?es?|frittatas?)\b/, 'egg'],
  [/\b(chicken|turkey|wings?|nuggets?|drumsticks?)\b/, 'drumstick'],
  [/\b(steaks?|beef|pork|ham|bacon|ribs?|lamb|brisket|meatballs?|meatloaf)\b/, 'steak'],
  [/\b(fish|sushi|sashimi|salmon|tuna|tilapia|cod|shrimp|lobster|crab|seafood)\b/, 'fish'],
  [/\b(cheese|mozzarella|cheddar|brie)\b/, 'cheese'], [/\b(carrots?)\b/, 'carrot'], [/\b(corn)\b/, 'corn'],
  [/\b(mushrooms?)\b/, 'mushroom'], [/\b(avocados?|guacamole|guac)\b/, 'avocado'],
  [/\b(apples?|applesauce|fruits?)\b/, 'apple'], [/\b(cherry|cherries)\b/, 'fruitCherries'], [/\b(grapes?)\b/, 'fruitGrapes'],
  [/\b(oranges?|clementines?|mandarins?|tangerines?|grapefruits?|lemons?|limes?)\b/, 'fruitCitrus'],
  [/\b(pineapples?)\b/, 'fruitPineapple'], [/\b(watermelons?|melons?)\b/, 'fruitWatermelon'],
  [/\b(coffee|espresso|lattes?|cappuccinos?|americanos?|mochas?|cold brew|tea|chai|matcha|cocoa|hot chocolate)\b/, 'coffee'],
  [/\b(cand(y|ies)|chocolates?|gumm(y|ies)|skittles)\b/, 'candy'],
  [/\b(juice|smoothies?|lemonade|milk|sodas?|coke|sprite|protein shakes?|shakes?|boba|cider)\b/, 'juice'],
  [/\b(water)\b/, 'droplet'], [/\b(beers?|ales?|lagers?)\b/, 'beerMug'], [/\b(wines?|sangria)\b/, 'wine'],
  [/\b(champagne|prosecco)\b/, 'whiskey'], [/\b(cocktails?|margaritas?|martinis?|mojitos?)\b/, 'cocktail'],
]
// A food's own color, until you give it one. A word for a color or a flavor
// comes first (tomato soup is red), the first in this list that's there.
const FOOD_HUES = [
  [/\b(matcha|pistachio|pesto|green tea|green curry|green juice)\b/, '#8DAE5B'], [/\b(ube|taro|a[cç]a[ií]|eggplants?|beets?|plums?)\b/, '#85598F'],
  [/\b(white chocolate|vanilla|coconuts?|tofu|alfredo|cauliflower)\b/, '#EAD9B2'], [/\bchocolate chips?\b/, '#C4935A'],
  [/\b(chocolates?|mochas?|cocoa|brownies?|nutella|oreos?|tiramisu|fudge)\b/, '#6F4A37'],
  [/\b(strawberr(y|ies)|raspberr(y|ies)|watermelons?)\b/, '#DD6272'], [/\b(blueberr(y|ies)|blackberr(y|ies))\b/, '#5D6DA6'],
  [/\b(peach(es)?|salmon|shrimp|lox|grapefruits?)\b/, '#EE9A7F'],
  [/\b(tomato(es)?|marinara|salsa|ketchup|kimchi|spaghetti|lasagna|ravioli|bolognese|cherry|cherries|pomegranates?|lobster|crab|crawfish)\b/, '#CB4B3F'],
  [/\b(oranges?|clementines?|mandarins?|tangerines?|apricots?|carrots?|pumpkins?|sweet potato(es)?|yams?|butternut|thai tea|cantaloupes?|buffalo)\b/, '#E88F3C'],
  [/\b(mangos?|mangoes|pineapples?|bananas?|corn|lemons?|lemonade|honey|mac|macaroni|mustard)\b/, '#EFC44F'],
  [/\b(avocados?|guacamole|guac|broccoli|spinach|kale|lettuce|cucumbers?|zucchini|asparagus|peas|edamame|green beans?|brussels sprouts?|celery|bok choy|pickles?|kiwis?|limes?|pears?|seaweed|green apples?)\b/, '#7BA457'],
  [/\b(teriyaki|gravy|soy sauce|tacos?|chili|lentils?|dal|beans?|gumbo|stews?)\b/, '#A0623D'], [/\b(curry|curries|butter chicken|tikka)\b/, '#D9973B'],
  [/\b(milk|yogh?urt|mashed potato(es)?|cereal|popcorn)\b/, '#EAD9B2'], [/\b(oats|oatmeal|porridge|granola|grits|hummus|chickpeas?|nuts?|almonds?|peanuts?|peanut butter|cashews?|walnuts?|potato(es)?|chips)\b/, '#C9A26A'],
  [/\b(coke|cola|root beer|dr\.? pepper)\b/, '#6B3E33'], [/\b(ros[eé])\b/, '#E79AA0'], [/\b(white wine|chardonnay|riesling|pinot grigio|sauvignon blanc|apple juice|cider)\b/, '#E3C878'], [/\b(chai|milk tea|boba|iced coffee|lattes?|cappuccinos?)\b/, '#B98D66'], [/\b(tea)\b/, '#B9793F'],
]
// Else by its icon, the one you picked or the one Bloom did.
const GLYPH_HUE = {
  icecream: '#F0B9C2', hotdog: '#C9673F', mealPrep: '#D9A45E', bowl: '#E0B25F', pot: '#D28A45', salad: '#7FAA5C', rice: '#EAD9B2', cookie: '#C4935A',
  cupcake: '#E6A3B4', muffin: '#C08A56', cake: '#E9B4BB', pie: '#CB8B4B', croissant: '#D79E55', pan: '#DDA552', bread: '#CF9A5B', sandwich: '#D2A35F',
  burger: '#A9683F', pizza: '#DE7B45', taco: '#DDA243', fries: '#EDC04F', popcorn: '#EAD9B2', egg: '#F2C95C', drumstick: '#C98548', steak: '#A84E45',
  fish: '#7FA9BD', cheese: '#F0C04E', carrot: '#E88F3C', corn: '#EFC44F', mushroom: '#B59A83', avocado: '#7BA457', apple: '#CF4F48', fruitCherries: '#B93A48',
  fruitGrapes: '#85598F', fruitCitrus: '#F0A63E', fruitPineapple: '#EFC44F', fruitWatermelon: '#DD6272', coffee: '#80573D', candy: '#DF86A6', juice: '#EE9F47',
  droplet: '#7DB7D6', beerMug: '#DDA13A', wine: '#8C3448', whiskey: '#E3C878', cocktail: '#D97F8E',
}
// The first thing named that has an icon, and that icon.
function firstFood(name) {
  const parts = String(name || '').toLowerCase().split(/[,;+&\n]|\b(?:and|with|plus|on|over|then)\b/)
  for (const food of parts) {
    let end = 0, id = ''
    for (const [re, icon] of FOOD_WORDS) for (const m of food.matchAll(new RegExp(re, 'g'))) if (m.index + m[0].length > end) { end = m.index + m[0].length; id = icon }
    if (id) return { food, id }
  }
  // No icon for any of them ("Broccoli"): a color may still be known.
  return { food: parts.find(p => FOOD_HUES.some(([re]) => re.test(p))) || '', id: '' }
}
export const foodGlyph = name => 'glyph:' + (firstFood(name).id || 'utensils')
export function foodColor(f) {
  const { food, id } = firstFood(f?.food)
  return FOOD_HUES.find(([re]) => re.test(food))?.[1] || GLYPH_HUE[id] || GLYPH_HUE[String(f?.icon || '').slice(6)] || ''
}
// What's behind a food's icon: the color you gave it, else its own, else the
// theme's. One you gave is also the ring around its photo.
export function foodLook(f) {
  const c = f?.color || foodColor(f)
  return c ? { background: c, color: iconColorOn(c), ...(f.color ? { boxShadow: `0 0 0 2px ${c}` } : {}) } : undefined
}

// For tests/icons.test.mjs: the title-word map, to check every target exists.
export const INTENT_FOR_TESTS = INTENT
export const FOOD_WORDS_FOR_TESTS = FOOD_WORDS
export const GLYPH_HUE_FOR_TESTS = GLYPH_HUE
