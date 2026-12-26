// src/lib/paging.js
// ─────────────────────────────────────────────────────────────
// Reads a whole list from the database. One request never returns more than
// the server's limit (usually 1,000 rows) and says nothing about the rest, so
// every list that can grow is read through here.
//
//   readAll((after, first) => query, { key, … })
//     → { rows, status, total, error, requests }
//   readTable(supabase, table, { columns, order, where })   the same, for one table
//
// status:
//   complete  the end was reached, and nothing the server counted is missing.
//   partial   a page couldn't be read. `rows` is only the beginning.
//   unknown   it ended, but that can't be checked: the server didn't say how
//             many there are, repeated itself, or counted more than came.
//
// Each page starts after the last row of the one before ("later than this, or
// the same time and a higher id"), not at a row number. So a row added or
// deleted while reading never shifts another across a page edge, and rows with
// the same time are neither skipped nor read twice.
//
// Pure: tests/paging.test.mjs.
// ─────────────────────────────────────────────────────────────
export const PAGE = 1000
const MAX = 200000               // far past any real list; stops a runaway
const wait = (ms) => new Promise(r => setTimeout(r, ms))
// Asking again can't help when the server refused the question itself.
const refused = (e) => e?.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429

// order: columns, unique all together. Oldest first.
const quoted = (v) => `"${String(v).replace(/[\\"]/g, '\\$&')}"`
export const laterThan = (order, row) => order.map((c, i) => {
  const parts = [...order.slice(0, i).map(p => `${p}.eq.${quoted(row[p])}`), `${c}.gt.${quoted(row[c])}`]
  return parts.length > 1 ? `and(${parts.join(',')})` : parts[0]
}).join(',')

// A Supabase query → the same query for one page.
export function pageOf(query, order, after, size = PAGE) {
  let q = query
  if (after && order.length === 1) q = q.gt(order[0], after[order[0]])
  // The first column on its own as well, so the index is used.
  else if (after) q = q.gte(order[0], after[order[0]]).or(laterThan(order, after))
  for (const c of order) q = q.order(c, { ascending: true })
  q = q.limit(size)
  // The client asks again by itself, for up to 7 seconds. readAll does that here.
  return q.retry ? q.retry(false) : q
}

export async function readAll(ask, { key, size = PAGE, tries = 3, max = MAX, pause = 400 } = {}) {
  const idOf = Array.isArray(key) ? (r) => JSON.stringify(key.map(k => r[k])) : (r) => r[key]
  const rows = new Map()
  let after = null, total = null, cap = null, requests = 0
  const end = (status, error = null) => ({ rows: [...rows.values()], status, total, error, requests })
  for (;;) {
    let got = null
    for (let t = 1; ; t++) {
      requests++
      try { got = await ask(after, size) } catch (error) { got = { data: null, error } }
      if (!got.error && !Array.isArray(got.data)) got = { data: null, error: new Error('The answer wasn’t a list') }
      if (!got.error) break
      const error = got.error.status || !got.status ? got.error : Object.assign(got.error, { status: got.status })
      if (t >= tries || refused(error)) return end('partial', error)
      await wait(pause * t)
    }
    const page = got.data, before = rows.size, first = !after
    if (first && Number.isFinite(got.count)) total = got.count
    // Read again later in the list (it changed meanwhile): the later copy is newer.
    for (const r of page) { const id = idOf(r); rows.delete(id); rows.set(id, r) }
    if (first && total != null) {
      if (page.length >= total) return end('complete')
      cap = page.length           // it held some back, so this is all it gives at once
    }
    if (!page.length || (cap && page.length < cap)) return end(total != null && rows.size < total ? 'unknown' : 'complete')
    if (rows.size === before) return end('unknown')
    if (rows.size >= max) return end('partial', new Error('The list is too long to read'))
    after = page[page.length - 1]
  }
}

// The whole of a table, or of the part `where` narrows it to.
export function readTable(supabase, table, { columns = '*', order = ['id'], where = (q) => q, ...rest } = {}) {
  return readAll((after, size) => pageOf(where(supabase.from(table).select(columns, after ? undefined : { count: 'exact' })), order, after, size), { key: order, ...rest })
    // A part of Bloom that was never set up has no table: nothing is missing.
    .then(r => (r.error && ['42P01', 'PGRST205'].includes(r.error.code) ? { ...r, status: 'complete', total: 0, notSetUp: true } : r))
}

// ── Putting a list with this device's copy ────────────────────
// Lists of rows with an id, or a map. `now` is the copy as it is, `before` as it
// was when the read began. What changed here meanwhile stays changed. A list cut
// short only adds to the copy and never takes from it.
const asMap = (v) => (Array.isArray(v) ? new Map(v.filter(Boolean).map(r => [r.id, r])) : new Map(Object.entries(v || {})))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function joinCopy(value, { now, before, complete }) {
  if (now === undefined) return value
  const read = asMap(value), mine = asMap(now), was = asMap(before), touched = (id) => (mine.has(id) ? !same(mine.get(id), was.get(id)) : was.has(id))
  const out = complete ? read : new Map(mine)
  if (complete) {
    for (const [id, r] of mine) if (touched(id)) out.set(id, r)
    for (const id of was.keys()) if (!mine.has(id)) out.delete(id)
  } else for (const [id, r] of read) if (!touched(id)) out.set(id, r)
  return Array.isArray(value) ? [...out.values()] : Object.fromEntries(out)
}
