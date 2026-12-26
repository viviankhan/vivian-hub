// src/lib/lifelogPure.js — the pure half of lifelog.js (no storage), so it can
// be unit-tested in node and shared with the assistant's recall.

export function noteKey(date, taskId) { return `${date}_${taskId}` }

// What you said about a dose, as its note keeps it. `skipped` is a missed dose;
// `saidSkipped` beside it means you said you skipped it. A new answer takes the
// place of the one before. Why you couldn't take it at first stays beside a
// time you add later. A note with no such answer is left as it is.
export const doseMarks = (n) => ({ takenAt: n?.takenAt || null, skipped: !!n?.skipped, unavailable: !!n?.unavailable, unavailableReason: n?.unavailableReason || null, saidSkipped: !!n?.saidSkipped })
// A dose you started or moved to another time (lib/medCheck.js). It says when
// to ask, never that it was taken.
export const dosePlan = (n) => ({ movedTo: n?.movedTo || null, startedAt: n?.startedAt || null })
export function oneAnswer(prev, patch) {
  if (patch?.unavailable) return { ...(prev?.skipped ? { skipped: false } : {}), ...(prev?.takenAt ? { takenAt: null } : {}), ...patch }
  const was = prev?.unavailable || prev?.unavailableReason
  if (was && patch?.skipped) return { unavailable: false, unavailableReason: null, ...patch }
  if (was && patch?.takenAt) return { unavailable: false, ...patch }
  return patch
}

// Words that mean a medication problem worth keeping in front of you.
export const MED_ALERT_RE = /\b(ran out|run out|running (?:low|out)|out of (?:my )?\w+|need(?:s)? (?:a |to )?refill|refill|no more (?:pills|meds?)|missed (?:a |my )?(?:dose|meds?|pills?)|forgot (?:to take )?(?:my )?(?:meds?|pills?|dose)|pharmacy|prescription|side effects?)\b/i

export function isMedAlert(text) { return MED_ALERT_RE.test(String(text || '')) }

// The med notes and journal entries that read like a medication problem and
// haven't been cleared. → [{ id, at, text, title, source }] newest first.
export function medAlerts({ dayNotes = {}, journal = [], medIds = {}, cleared = {} }) {
  const out = []
  for (const [key, n] of Object.entries(dayNotes || {})) {
    if (!n || !n.text || cleared[key]) continue
    if (medIds[String(n.taskId).split('~')[0]] && isMedAlert(n.text)) out.push({ id: key, at: n.updatedAt || n.at, text: n.text, title: n.title || 'Medication', source: 'med' })
  }
  for (const j of journal || []) {
    if (!j || cleared[j.id] || !isMedAlert(j.text)) continue
    // A journal line counts only when it's about meds ("ran out of coffee" isn't).
    const aboutMeds = /\b(med|meds|medication|pill|pills|dose|prescription|refill|pharmacy|mg)\b/i.test(j.text)
    if (!aboutMeds) continue
    out.push({ id: j.id, at: j.at, text: j.text, title: 'Journal', source: 'journal' })
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)))
}

