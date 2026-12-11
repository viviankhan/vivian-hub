// src/lib/fridayRepair.js
// ─────────────────────────────────────────────────────────────
// Puts Friday, December 11 back the way it was planned, once.
//
// At 1:24 AM on Dec 11 the Q&A lunch was saved at midnight by the time
// picker, and moving it to noon slid the whole day twelve hours later:
// Rise and Shine at 7 PM, Work in the evening, and lunch, the walk to the
// pub, the bus and the drive home sent on to Saturday. Then Sleep started at
// 1:35 pushed what was left another hour and a half. Both causes are fixed
// (lib/slideDay.js isJump and isSleepItem, lib/wheelStart.js); this undoes
// what they did to that one day.
//
// It only touches what is still where the bad move left it, so a later edit
// of hers is never undone, and it does nothing once Dec 11 is over.
// Her own changes that night stay: Bus to work at 30 minutes, the seminar back
// at 11:00 and Fixed, the Q&A lunch at noon.
//
//   fridayRepairPlan(commitments, fridayMoves, today)
//     → { updates: [{ id, changes }], deletes: [ids], moves: { shifts, removed } | null }
//     or null when there is nothing to do.
// Pure. tests/fridayDec11.test.mjs.
// ─────────────────────────────────────────────────────────────

export const FRIDAY = '2026-12-11'
export const REPAIR_KEY = 'bloom_repair_fri1211_v1'

const hhmm = (t) => (t ? String(t).slice(0, 5) : null)

// Where each one-off belongs on Friday, and what the bad move left it as.
const PUT_BACK = [
  { id: 'c-1796941800001-drf1', was: { date: FRIDAY, time: '21:40' }, to: { date: FRIDAY, time: '08:15' } },   // Drive to the lot
  { id: 'c-1796941800003-lnf1', was: { date: '2026-12-12', time: null }, to: { date: FRIDAY, time: '15:05' } }, // Lunch
  { id: 'c-1796935500002-wpub', was: { date: '2026-12-12', time: null }, to: { date: FRIDAY, time: '16:00' } }, // Walk to the Irish pub
  { id: 'c-1796941800004-bhf1', was: { date: '2026-12-12', time: null }, to: { date: FRIDAY, time: '17:00' } }, // Bus to the lot
  { id: 'c-1796941800005-dhf1', was: { date: '2026-12-12', time: null }, to: { date: FRIDAY, time: '17:25' } }, // Drive home
]
// Copies made when Check email and Export "ran out of day".
const COPIES = ['shifted-r-1791211678466-1796973855106', 'shifted-r-labwk-fri-export-1796973855106']
// Sleep started at 1:35 for 410 minutes: it ends at 7:00, as planned.
const SLEEP = { id: 'occ-r-1796883060000-2026-12-11', time: '01:35', was: 410, to: 325 }

// The repeating tasks' times for Friday, as planned before 1 AM.
export const FRIDAY_SHIFTS = {
  'r-1796277592646': 420,   // Rise and Shine 7:00
  'r-blk-morning': 420,     // Morning 7:00
  'r-1785200352117': 450,   // Walk Prince 7:30
  'r-1785202300408': 480,   // Breakfast 8:00
  'r-work-tuefri': 530,     // Work 8:50, when the bus gets in
  'r-clockin-tuefri': 530,  // Clock In 8:50
  'r-labwk-fri-export': 875, // Export 2:35, when the flow run ends
  'r-1791211678466': 810,   // Check email 1:30, after the Q&A lunch (at 3:05 it sat on Lunch)
  'r-afterwork': 1065,      // After work 5:45
  'r-1788493242318': 1290,  // Shower 9:30
  'r-1796782629181': 1290,  // Take meds 9:30
  'r-1796750889381': 1380,  // Wind down 11:00
}
// What the bad move left them at: the day is only reset while Rise and Shine
// and Work are still in the evening.
const looksBroken = (shifts) => (shifts?.['r-1796277592646'] ?? 0) >= 17 * 60 && (shifts?.['r-work-tuefri'] ?? 0) >= 17 * 60

export function fridayRepairPlan(commitments, fridayMoves, today) {
  if (!today || today > FRIDAY) return null
  const byId = new Map((commitments || []).map(c => [c.id, c]))
  const updates = [], deletes = []
  for (const p of PUT_BACK) {
    const c = byId.get(p.id)
    if (c && c.date === p.was.date && hhmm(c.time) === p.was.time) updates.push({ id: p.id, changes: { ...p.to } })
  }
  for (const id of COPIES) {
    const c = byId.get(id)
    if (c && !c.done) deletes.push(id)
  }
  const s = byId.get(SLEEP.id)
  if (s && s.date === FRIDAY && hhmm(s.time) === SLEEP.time && Number(s.durationMins ?? s.duration_mins) === SLEEP.was) {
    updates.push({ id: SLEEP.id, changes: { durationMins: SLEEP.to } })
  }
  let moves = null
  if (looksBroken(fridayMoves?.shifts)) {
    moves = { shifts: { ...fridayMoves.shifts, ...FRIDAY_SHIFTS }, removed: (fridayMoves.removed || []).filter(id => !(id in FRIDAY_SHIFTS)) }
  }
  if (!updates.length && !deletes.length && !moves) return null
  return { updates, deletes, moves }
}

export const FRIDAY_PINS_KEY = 'bloom_pin_fri1211_events_v1'

// These two events had set times. Restore a missing start while preserving a
// time Vivian has already set. Match the seminar on that date by its title;
// the lunch has a known commitment ID.
export function fridayEventPins(commitments, meta) {
  const rows = (commitments || []).filter(c => c.date === FRIDAY)
  const seminars = rows.filter(c => /^from academia to industry\b/i.test(String(c.text || '').trim()))
  const lunch = rows.find(c => c.id === 'c-1796763422469-y9bs')
  return [[seminars.length === 1 ? seminars[0] : null, '11:00'], [lunch, '12:00']]
    .filter(([event]) => event)
    .map(([event, time]) => {
      const changes = {}
      if (!event.time) changes.time = time
      if (meta?.[event.id]?.fixed !== true) changes.fixed = true
      return { id: event.id, changes }
    })
}
