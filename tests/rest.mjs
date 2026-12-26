// Answers a list read the way the real server does: its order, its page, and how
// many there are. For browser tests that stand in for the database.
//   listAnswer(url, request headers, rows) → { headers, body }
const parts = (text) => { const out = []; let depth = 0, q = false, at = 0; for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === '\\') i++; else if (c === '"') q = !q; else if (!q && c === '(') depth++; else if (!q && c === ')') depth--; else if (!q && !depth && c === ',') { out.push(text.slice(at, i)); at = i + 1 } } return [...out, text.slice(at)] }
const bare = (v) => (v.startsWith('"') ? v.slice(1, -1).replace(/\\(.)/g, '$1') : v)
const cmp = (a, b) => { const x = typeof a === 'number' ? a - Number(b) : Date.parse(a) - Date.parse(b), s = String(a ?? ''), t = String(b ?? ''); return typeof a === 'number' || (/^\d{4}-\d\d-\d\dT/.test(s) && !Number.isNaN(x)) ? x : s < t ? -1 : s > t ? 1 : 0 }
const test = (row, col, rule) => { const op = rule.slice(0, rule.indexOf('.')), v = bare(rule.slice(op.length + 1)), c = cmp(row[col], v); return op === 'gt' ? c > 0 : op === 'gte' ? c >= 0 : op === 'lt' ? c < 0 : op === 'lte' ? c <= 0 : op === 'eq' ? !(col in row) || c === 0 : true }
const one = (row, text) => (text.startsWith('and(') ? parts(text.slice(4, -1)).every(t => one(row, t)) : test(row, text.slice(0, text.indexOf('.')), text.slice(text.indexOf('.') + 1)))
export function listAnswer(url, asked, rows, cap = 1000) {
  const q = url.searchParams, order = (q.get('order') || '').split(',').filter(Boolean).map(o => o.split('.'))
  let out = rows.filter(r => [...q].every(([k, v]) => (k === 'or' ? parts(v.slice(1, -1)).some(t => one(r, t)) : ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k) || test(r, k, v))))
  const total = out.length
  if (order.length) out = [...out].sort((a, b) => { for (const [c, d] of order) { const x = cmp(a[c], b[c]); if (x) return d === 'desc' ? -x : x } return 0 })
  const from = Number(q.get('offset') || 0)
  out = out.slice(from, from + Math.min(Number(q.get('limit') || cap), cap))
  return { body: out, headers: { 'access-control-expose-headers': 'content-range', 'content-range': `${out.length ? `${from}-${from + out.length - 1}` : '*'}/${/count=exact/.test(asked.prefer || '') ? total : '*'}` } }
}
