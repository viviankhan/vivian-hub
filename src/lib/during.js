// src/lib/during.js
// ─────────────────────────────────────────────────────────────
// "Happens during this": one task carries another.
//
// The MCAT session IS the walk with Prince: it starts when the walk starts and
// lasts as long as the walk does. So the walk says what happens during it
// (during: ['MCAT morning walk']), and anything on that day whose name starts
// that way sits inside the walk, the way "meanwhile · Jacob" sits inside a
// class, instead of being a second row with a clock of its own.
//
// The host is the one you named it on, whichever of the two is longer. Names
// are matched on how a title starts, ignoring case and punctuation, so
// "MCAT morning walk" takes "MCAT morning walk: Dot structures" and leaves
// "MCAT lunch reading" alone. When two hosts name the same thing (a morning
// and an evening walk both carrying "MCAT"), the nearer one in time takes it,
// and nothing further than DURING_REACH minutes away is taken at all.
//
//   cleanDuring(list)        → tidy list of names (trimmed, no repeats)
//   matchesDuring(title, n)  → does this title start with that name?
//   duringPairs(items)       → Map(guestId → hostId)
//       items: [{ id, title, mins, dur, isBlock, during: [names] }]
//   duringOpen(items, pairs) → [{ hostId, name }] names nothing has filled yet
//   applyDuring(entries, { commitments, recurringTasks })
//       → Insights entries with the shared minutes counted once, on the guest
//
// Pure: tests/during.test.mjs.
// ─────────────────────────────────────────────────────────────

export const DURING_REACH = 180
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

const plain = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function cleanDuring(list) {
  const out = []
  for (const raw of Array.isArray(list) ? list : []) {
    const name = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (name && plain(name) && !out.some(x => plain(x) === plain(name))) out.push(name)
  }
  return out
}

export function matchesDuring(title, name) {
  const t = plain(title), n = plain(name)
  return !!n && (t === n || t.startsWith(n + ' '))
}

// Minutes between two stretches of the day; 0 when they touch or overlap.
function gap(aStart, aDur, bStart, bDur) {
  const aEnd = aStart + (aDur || 0), bEnd = bStart + (bDur || 0)
  return Math.max(0, bStart - aEnd, aStart - bEnd)
}

export function duringPairs(items) {
  const list = (items || []).filter(t => t && t.id != null && t.mins != null && !t.isBlock)
  const hosts = list.map(t => ({ ...t, names: cleanDuring(t.during) })).filter(t => t.names.length)
  const out = new Map()
  if (!hosts.length) return out
  for (const g of list) {
    // Something that carries others is never itself carried.
    if (hosts.some(h => h.id === g.id)) continue
    const host = hosts
      .filter(h => h.names.some(n => matchesDuring(g.title, n)))
      .map(h => ({ h, d: gap(h.mins, h.dur, g.mins, g.dur) }))
      .filter(x => x.d <= DURING_REACH)
      .sort((a, b) => a.d - b.d || Math.abs(a.h.mins - g.mins) - Math.abs(b.h.mins - g.mins))[0]
    if (host) out.set(g.id, host.h.id)
  }
  return out
}

// What a host says happens during it that nothing on the day has filled yet.
export function duringOpen(items, pairs) {
  const list = (items || []).filter(t => t && t.id != null && t.mins != null && !t.isBlock)
  const byId = new Map(list.map(t => [t.id, t]))
  const out = []
  for (const h of list) {
    const guests = [...(pairs || new Map())].filter(([, hostId]) => hostId === h.id).map(([gid]) => byId.get(gid)).filter(Boolean)
    for (const name of cleanDuring(h.during)) {
      if (!guests.some(g => matchesDuring(g.title, name))) out.push({ hostId: h.id, name })
    }
  }
  return out
}

// ── Insights ───────────────────────────────────────────────────
// The walk and the session are the same half hour. It is counted once, on the
// session (so "how many hours on MCAT?" is right), at the walk's length; the
// walk counts as done that day (logging the session logs the walk), without
// its minutes added again.
// A session Bloom was handed already finished never went through the
// completion log, so it is added here when it's missing.
const hhmm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null }
const labelTime = (label) => {
  const m = /^~?(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(String(label || '').trim())
  if (!m) return null
  let h = +m[1]; const ap = (m[3] || '').toUpperCase()
  if (ap === 'PM' && h < 12) h += 12
  if (ap === 'AM' && h === 12) h = 0
  return h * 60 + +m[2]
}
const titleOf = (label) => String(label || '').replace(/^\s*~?\d{1,2}:\d{2}\s*(?:am|pm)?\s*[—–-]\s*/i, '').trim()

function runsOn(task, date) {
  if (task.date) return task.date === date
  const start = task.startDate || task.start_date, end = task.endDate || task.end_date
  if (start && date < start) return false
  if (end && date > end) return false
  const days = Array.isArray(task.days) ? task.days : []
  return !days.length || days.includes(WEEKDAYS[new Date(date + 'T12:00:00').getDay()])
}

export function applyDuring(entries, { commitments = [], recurringTasks = [] } = {}) {
  const hosts = [
    ...(recurringTasks || []).map(t => ({ t, title: (t.title || titleOf(t.label ?? t.text)).trim(), mins: labelTime(t.label ?? t.text) })),
    ...(commitments || []).map(t => ({ t, title: (t.text || '').trim(), mins: hhmm(t.time) })),
  ].filter(h => !h.t.block && h.mins != null && cleanDuring(h.t.during).length)
    .map(h => ({ ...h, names: cleanDuring(h.t.during), dur: Number(h.t.durationMins) || 0 }))
  if (!hosts.length) return entries
  const out = (entries || []).map(e => ({ ...e }))
  const hostIds = new Set(hosts.map(h => h.t.id))
  for (const c of commitments || []) {
    if (!c || !c.done || !c.date || c.block || hostIds.has(c.id)) continue
    const at = hhmm(c.time)
    if (at == null) continue
    const host = hosts
      .filter(h => runsOn(h.t, c.date) && h.names.some(n => matchesDuring(c.text, n)))
      .map(h => ({ h, d: gap(h.mins, h.dur, at, c.durationMins) }))
      .filter(x => x.d <= DURING_REACH)
      .sort((a, b) => a.d - b.d)[0]?.h
    if (!host) continue
    const mins = host.dur || c.durationMins || 0
    const title = (c.text || '').trim()
    const mine = out.find(e => e.date === c.date && e.title === title && !e._during)
    if (mine) { mine.mins = mins; mine._during = true }
    else out.push({ date: c.date, mins, cat: c.cat || '', title, desc: c.description || '', subs: '', subList: [], kind: 'during', _during: true })
    // The host's own minutes for that day are the same minutes.
    // If the host was never ticked, the session being logged logs it.
    const hostEntry = out.find(e => e.date === c.date && e.title === host.title && !e._during && !e._hosted)
    if (hostEntry) { hostEntry.mins = 0; hostEntry._hosted = true }
    else out.push({ date: c.date, mins: 0, cat: host.t.cat || host.t.tag || '', title: host.title, desc: '', subs: '', subList: [], kind: 'during', _hosted: true })
  }
  return out
}
