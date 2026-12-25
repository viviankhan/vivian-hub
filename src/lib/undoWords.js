// src/lib/undoWords.js
// ─────────────────────────────────────────────────────────────
// What an Undo says when the old time isn't clear. It says only the reason
// found: something overlaps, there'd be too little time to get there, or Work
// is still set aside. "still" is for the very thing the task made room for, by
// who it is and not by its time. Wording: ChatGPT, comms #60.
//
//   wall: { name, mins, why: 'overlap' | 'travel' | 'hold', after, cause }
//     after  it comes after the old time (travel)   cause  it's what the move made room for
// → { said, ask }   ask is '' when the sentence already names the time
// Pure: tests/undoWords.test.mjs.
// ─────────────────────────────────────────────────────────────
export const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`

export function undoWords(wall, { name, from, tomorrow = false }) {
  const who = wall.name || 'Something else', ask = `Put ${name} back at ${clock(from)}?`
  if (wall.why === 'travel') {
    if (tomorrow) return { said: `That would leave too little time to get from ${wall.after ? name : who} to ${wall.after ? who : name} tomorrow.`, ask }
    return { said: `Putting ${name} back at ${clock(from)} would leave too little time to get ${wall.after ? `to ${who}` : `there from ${who}`}.`, ask: '' }
  }
  if (wall.why === 'hold') return { said: `${who} is set aside for now, but I haven’t confirmed you’re off.`, ask }
  if (tomorrow) return { said: `${who} is at ${clock(wall.mins)} tomorrow and runs into ${name}’s old time.`, ask }
  if (wall.cause && wall.mins === wall.at) return { said: `${who} is still at ${clock(wall.mins)}.`, ask }
  return { said: `${who} is at ${clock(wall.mins)} and overlaps the old time.`, ask }
}
