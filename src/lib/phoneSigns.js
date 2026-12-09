// src/lib/phoneSigns.js
// ─────────────────────────────────────────────────────────────
// What the location app's own reports say about the phone, with no Shortcuts:
// OwnTracks sends the battery level and whether it's charging along with
// where you are. Two reports in a row are enough to tell that
//
//   • the phone was plugged in or unplugged          → 'plug' / 'unplug'
//   • the battery fell fast while unplugged (in use) → 'drain'
//   • the charger came out in the morning                → 'awake'
//
// Each is a moment you were handling the phone, which is what Bloom reads
// bedtimes and wake-ups from (lib/sleep.js). An idle iPhone loses about a
// point an hour; DRAIN_PER_HOUR is well above that.
//
// The place-hook function carries a copy of the block between the markers
// (it deploys as a single file); tests/phoneSigns.test.mjs checks the two are
// the same text.
// ─────────────────────────────────────────────────────────────

// <phone-signs>
const PS_NEAR_MS = 45 * 60 * 1000      // two reports this close can time a change
const DRAIN_PER_HOUR = 8, DRAIN_MIN = 2
const psCharging = (bs) => bs === 2 || bs === 3   // OwnTracks: 1 unplugged, 2 charging, 3 full
// prev / cur: { batt, bs, at (ms), lng }. lastAwakeMs: the last 'awake' Bloom has.
// → signal names for the moment of `cur`.
function phoneSigns(prev, cur, lastAwakeMs) {
  if (!prev || !(cur.at > prev.at)) return []
  const out = []
  const gap = cur.at - prev.at
  const known = (b) => b === 1 || b === 2 || b === 3
  const flipped = known(prev.bs) && known(cur.bs) && psCharging(prev.bs) !== psCharging(cur.bs)
  if (flipped && gap <= PS_NEAR_MS) out.push(psCharging(cur.bs) ? 'plug' : 'unplug')
  if (Number.isFinite(prev.batt) && Number.isFinite(cur.batt) && !psCharging(prev.bs) && !psCharging(cur.bs) && gap >= 2 * 60000 && gap <= PS_NEAR_MS) {
    const drop = prev.batt - cur.batt
    if (drop >= DRAIN_MIN && drop / (gap / 3600000) >= DRAIN_PER_HOUR) out.push('drain')
  }
  // Morning, by the sun where the phone is (15° of longitude an hour): close
  // enough to tell 7 AM from 7 PM without knowing the time zone.
  const d = new Date(cur.at)
  const solar = (((d.getUTCHours() + d.getUTCMinutes() / 60 + (Number.isFinite(cur.lng) ? cur.lng : 0) / 15) % 24) + 24) % 24
  const morning = solar >= 4 && solar < 13
  const unplugged = flipped && !psCharging(cur.bs)
  // Only the charger coming out counts: a report after a quiet night is the
  // location app checking in by itself, which it does with you still asleep.
  if (morning && unplugged && !(cur.at - (lastAwakeMs || 0) < 16 * 3600 * 1000)) out.push('awake')
  return out
}
// </phone-signs>

export { phoneSigns }
