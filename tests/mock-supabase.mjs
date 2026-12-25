// A small in-memory stand-in for the Supabase client: enough of the query
// builder for everything storage.js calls, plus a switch to simulate the
// network being gone.
export const state = { tables: {}, files: {}, offline: false, forceError: null, calls: [], delay: 0, cap: 1000, onPage: null }
// cap: the most rows one answer holds, like the real server's.
// onPage(name, n, query): called before the nth read of a table; what it returns is the answer instead.

export function reset() { state.tables = {}; state.files = {}; state.offline = false; state.forceError = null; state.calls = []; state.delay = 0; state.writeDelay = 0; state.cap = 1000; state.onPage = null; state.pages = {} }
const table = t => (state.tables[t] ||= [])
const netErr = () => Object.assign(new Error('TypeError: Failed to fetch'), { name: 'TypeError' })
const match = (row, filters) => filters.every(f => {
  if (f.op === 'eq') return row[f.col] === f.val
  if (f.op === 'is') return (row[f.col] ?? null) === f.val
  if (f.op === 'in') return f.val.includes(row[f.col])
  if (f.op === 'gt') return String(row[f.col]) > String(f.val)
  if (f.op === 'gte') return String(row[f.col]) >= String(f.val)
  if (f.op === 'lt') return String(row[f.col]) < String(f.val)
  if (f.op === 'or') return either(row, f.val)
  if (f.op === 'not-is-null') return (row[f.col] ?? null) !== null
  return true
})

// PostgREST's or=(…): a.gt."1",and(a.eq."1",b.gt."2")
function either(row, text) {
  let i = 0
  const one = () => {
    if (text.startsWith('and(', i)) { i += 4; const all = []; for (;;) { all.push(one()); if (text[i++] === ')') return all.every(Boolean) } }
    const [head, col, op] = /^(\w+)\.(gt|eq)\."/.exec(text.slice(i)); i += head.length
    let v = ''; while (text[i] !== '"') { if (text[i] === '\\') i++; v += text[i++] } i++
    return op === 'gt' ? String(row[col]) > v : String(row[col]) === v
  }
  const any = []; for (;;) { any.push(one()); if (i >= text.length) return any.some(Boolean); i++ }
}

class Query {
  constructor(name) { this.name = name; this.filters = []; this.action = null; this.payload = null; this.sort = null; this._limit = null; this.opts = null }
  select(_c, o) { this._cols = _c; if (o?.count) this._count = true; if (!this.action) this.action = 'select'; this._selected = true; return this }
  insert(v) { this.action = 'insert'; this.payload = v; return this }
  upsert(v, o) { this.action = 'upsert'; this.payload = v; this.opts = o; return this }
  update(v) { this.action = 'update'; this.payload = v; return this }
  delete() { this.action = 'delete'; return this }
  eq(c, v) { this.filters.push({ op: 'eq', col: c, val: v }); return this }
  is(c, v) { this.filters.push({ op: 'is', col: c, val: v }); return this }
  in(c, v) { this.filters.push({ op: 'in', col: c, val: v }); return this }
  gt(c, v) { this.filters.push({ op: 'gt', col: c, val: v }); return this }
  gte(c, v) { this.filters.push({ op: 'gte', col: c, val: v }); return this }
  lt(c, v) { this.filters.push({ op: 'lt', col: c, val: v }); return this }
  or(v) { this.filters.push({ op: 'or', val: v }); return this }
  not(c, _op, v) { this.filters.push({ op: 'not-is-null', col: c, val: v }); return this }
  order(c, o) { (this.sort ||= []).push({ col: c, asc: !o || o.ascending !== false }); return this }
  limit(n) { this._limit = n; return this }
  maybeSingle() { this.single_ = 'maybe'; return this }
  single() { this.single_ = 'one'; return this }
  then(res, rej) { return this.run().then(res, rej) }

  async run() {
    state.calls.push(`${this.name}.${this.action}`)
    // A connection that is up but painfully slow: the answer does come, late.
    // writeDelay: a save that takes a while to land (a slow upload).
    { const d = this.action === 'upsert' ? (state.writeDelay || state.delay || 0) : (state.delay || 0); if (d) await new Promise(r => setTimeout(r, d)) }
    if (state.offline) return { data: null, error: netErr() }
    // A server that is reachable but answering with an error (down, overloaded,
    // or refusing our token) rather than refusing the connection outright.
    if (state.forceError) return { data: null, error: state.forceError }
    const rows = table(this.name)
    try {
      if (this.action === 'insert') {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload]
        for (const r of list) {
          if (r.id != null && rows.some(x => x.id === r.id)) {
            return { data: null, error: Object.assign(new Error('duplicate key value'), { code: '23505' }) }
          }
          if (this.name === 'kv_store' && rows.some(x => x.key === r.key && (x.user_id ?? null) === (r.user_id ?? null))) return { data: null, error: Object.assign(new Error('duplicate key value'), { code: '23505' }) }
          rows.push({ ...r })
        }
        return this.shape(list.map(r => rows.find(x => x.id === r.id) || r))
      }
      if (this.action === 'upsert') {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload]
        // Conflict target: the declared onConflict columns, else `id`, else the
        // single-column primary keys these tables actually use.
        const keys = this.opts?.onConflict ? this.opts.onConflict.split(',')
          : (this.name === 'task_completions' ? ['storage_key'] : ['id'])
        const out = []
        for (const r of list) {
          const i = rows.findIndex(x => keys.every(k => x[k] === r[k]))
          if (i >= 0) rows[i] = { ...rows[i], ...r }; else rows.push({ ...r })
          out.push(rows[i >= 0 ? i : rows.length - 1])
        }
        return this.shape(out)
      }
      if (this.action === 'update') {
        const hits = rows.filter(r => match(r, this.filters))
        if (!hits.length) return { data: null, error: Object.assign(new Error('JSON object requested, multiple (or no) rows returned'), { code: 'PGRST116' }) }
        hits.forEach(r => Object.assign(r, this.payload))
        return this.shape(hits)
      }
      if (this.action === 'delete') {
        const keep = rows.filter(r => !match(r, this.filters))
        state.tables[this.name] = keep
        return { data: null, error: null }
      }
      if (state.onPage) { const n = ((state.pages ||= {})[this.name] = (state.pages[this.name] || 0) + 1), r = await state.onPage(this.name, n, this); if (r) return r }
      let out = table(this.name).filter(r => match(r, this.filters))
      const count = this._count ? out.length : null, text = (v) => String(v ?? '')
      if (this.sort) out = [...out].sort((a, b) => { for (const { col, asc } of this.sort) { const x = text(a[col]), y = text(b[col]); if (x !== y) return (x < y ? -1 : 1) * (asc ? 1 : -1) } return 0 })
      out = out.slice(0, Math.min(this._limit ?? Infinity, state.cap))
      return { ...this.shape(out), count }
    } catch (e) { return { data: null, error: e } }
  }
  shape(out) {
    if (this.single_ === 'one') {
      if (out.length !== 1) return { data: null, error: Object.assign(new Error('JSON object requested, multiple (or no) rows returned'), { code: 'PGRST116' }) }
      return { data: out[0], error: null }
    }
    if (this.single_ === 'maybe') return { data: out[0] ?? null, error: null }
    return { data: out, error: null }
  }
}

export function createClient() {
  return {
    from: name => new Query(name),
    storage: {
      from: bucket => ({
        upload: async (path, file) => {
          if (state.offline) return { error: netErr() }
          state.files[bucket + '/' + path] = file
          return { error: null }
        },
        getPublicUrl: path => ({ data: { publicUrl: 'https://cdn.test/' + path } }),
        remove: async paths => { paths.forEach(p => delete state.files[bucket + '/' + p]); return { error: null } },
      }),
    },
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => {} },
  }
}
