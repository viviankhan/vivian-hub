// src/lib/calendarList.js
// ─────────────────────────────────────────────────────────────
// The list of subscribed calendars (Settings › Calendars), as changes rather
// than whole lists.
//
// Why this exists: on Dec 8, 2026 Vivian's saved list was overwritten with an
// older copy that had only the Family calendar, and her Mayo Outlook feed
// disappeared. Each Bloom window read the list once when it opened and, on any
// toggle, rename or add, saved its whole copy back. A window opened before a
// calendar was added (a phone app that stays open for days, say) would save a
// list without it, and nothing could bring it back.
//
// So a change is now applied to the list as it stands in the cloud at the
// moment of saving, and it only ever touches the one calendar it names. A
// calendar removed on purpose is kept for a while in a "recently removed" list
// so it can be put back from Settings, link and all.
//
// Everything here is pure: no storage, no network. Tested in
// tests/calendarList.test.mjs.
// ─────────────────────────────────────────────────────────────

const REMOVED_KEEP_MS = 60 * 24 * 60 * 60 * 1000   // two months
const REMOVED_MAX = 20

const list = v => Array.isArray(v) ? v.filter(c => c && typeof c === 'object' && c.id) : []

// The feed a link points at, for telling two entries for the same calendar apart.
export function feedKey(url) {
  let u = String(url || '').trim().toLowerCase()
  u = u.replace(/^webcal:\/\//, 'https://').replace(/^http:\/\//, 'https://')
  u = u.replace(/\/calendar\.html(\?.*)?$/, '/calendar.ics')
  return u.replace(/\/+$/, '')
}

// One change, applied to a list. `change` is one of
//   { op: 'add', sub }                 a new subscription
//   { op: 'toggle', id }               flip it on/off
//   { op: 'remove', id }               unsubscribe
//   { op: 'update', id, changes }      name, color, icon
// Calendars the change doesn't name are left exactly as they are.
export function applyCalendarChange(current, change) {
  const cur = list(current)
  if (!change || !change.op) return cur
  if (change.op === 'add') {
    const sub = change.sub
    if (!sub || !sub.id || !sub.url) return cur
    if (cur.some(c => c.id === sub.id)) return cur
    // The same feed added twice (two windows, or putting back one that is
    // already there): keep the one that's there, but switch it on.
    const dupe = cur.find(c => feedKey(c.url) === feedKey(sub.url))
    if (dupe) return cur.map(c => c === dupe ? { ...c, enabled: true } : c)
    return [...cur, sub]
  }
  if (change.op === 'toggle') return cur.map(c => c.id === change.id ? { ...c, enabled: !(c.enabled !== false) } : c)
  if (change.op === 'remove') return cur.filter(c => c.id !== change.id)
  if (change.op === 'update') {
    const { id: _ignore, url: _keepUrl, ...rest } = change.changes || {}
    return cur.map(c => c.id === change.id ? { ...c, ...rest } : c)
  }
  return cur
}

// Keep a removed calendar in the recently-removed list (newest first).
export function rememberRemoved(removed, sub, now = Date.now()) {
  if (!sub || !sub.id || !sub.url) return pruneRemoved(removed, now)
  const entry = { ...sub, removedAt: new Date(now).toISOString() }
  const rest = list(removed).filter(r => r.id !== sub.id && feedKey(r.url) !== feedKey(sub.url))
  return pruneRemoved([entry, ...rest], now)
}

export function forgetRemoved(removed, id) {
  return list(removed).filter(r => r.id !== id)
}

export function pruneRemoved(removed, now = Date.now()) {
  return list(removed)
    .filter(r => r.url && (!r.removedAt || now - Date.parse(r.removedAt) < REMOVED_KEEP_MS))
    .slice(0, REMOVED_MAX)
}

// Calendars that could be put back: ones in `candidates` (the removed list,
// and any earlier copies of the list this device still remembers) that aren't
// subscribed now. One entry per feed, the first seen wins.
export function canPutBack(current, candidates) {
  const have = new Set(list(current).map(c => feedKey(c.url)))
  const ids = new Set(list(current).map(c => c.id))
  const out = []
  const seen = new Set()
  for (const c of list(candidates)) {
    const k = feedKey(c.url)
    if (!c.url || have.has(k) || ids.has(c.id) || seen.has(k)) continue
    seen.add(k)
    out.push(c)
  }
  return out
}

// A calendar ready to subscribe again: switched on, without its removal stamp.
export function asSubscription(c) {
  const { removedAt: _r, ...sub } = c || {}
  return { ...sub, enabled: true }
}
