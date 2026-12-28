// lib/records.js says what Bloom keeps and where Insights reads each thing, or why
// it's left out. Vivian (2026-12-28): "OFF THE TOP OF MY HEAD MEANS YOUR MISSING A TON."
// This fails when something is saved somewhere in the code and isn't listed, or when
// the list names something that's gone, so the inventory stays whole.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { RECORDS, NOT_RECORDS } from '../src/lib/records.js'

const root = new URL('../', import.meta.url)
const files = (d) => readdirSync(new URL(d, root)).flatMap(f => { const p = d + f; return statSync(new URL(p, root)).isDirectory() ? files(p + '/') : /\.(jsx?|mjs)$/.test(f) ? [p] : [] })
const src = files('src/').map(f => [f, readFileSync(new URL(f, root), 'utf8')])
const all = src.map(([, t]) => t).join('\n')
const found = (re, pick = 1) => new Set([...all.matchAll(re)].map(m => m[pick]))

// What the code saves or reads, by kind.
const kv = found(/\bdb(?:Get|Set|MergeSet|Copy|GetChanged)\(\s*'([A-Za-z_]+)'/g)
// A blob saved under a named constant: dbGet(KEY) with const KEY = '…' in the same file.
for (const [, text] of src) for (const m of text.matchAll(/\bdb(?:Get|Set|MergeSet)\(\s*([A-Z][A-Z_]*)\b/g)) { const v = new RegExp(`\\b${m[1]} = '([A-Za-z_]+)'`).exec(text); if (v) kv.add(v[1]) }
for (const k of found(/'(wellness_photo_|wellness_day_recall_)'/g)) kv.add(k)
const tables = new Set([...found(/\.from\('([a-z_]+)'\)/g), ...found(/\b(?:readKept|readTable)\([^,]+,\s*'([a-z_]+)'/g)])
const mindText = readFileSync(new URL('src/lib/mind.js', root), 'utf8'), mindBody = mindText.slice(mindText.indexOf('export function normalizeMind'))
const mind = new Set([...mindBody.slice(0, mindBody.indexOf('\n}')).matchAll(/^ {4}(\w+):/gm)].map(m => m[1]))
const lifelog = found(/\bload\('(\w+)'\)/g)
// Names of things drawn on the screen (a className, an element id) aren't storage.
const local = new Set([...all.matchAll(/(?<!className=|className = |id=|getElementById\()['"`](bloom[-_][A-Za-z0-9_:.-]*)['"`]/g)].map(m => m[1]))

const ids = new Set(RECORDS.map(r => r.id)), not = new Set(Object.values(NOT_RECORDS).flat())
const want = [...[...kv].map(k => 'kv:' + k), ...[...tables].map(k => 'table:' + k), ...[...mind].map(k => 'mind:' + k), ...[...lifelog].map(k => 'lifelog:' + k), ...[...local].map(k => 'local:' + k)]
// A synced blob whose key starts with bloom_ is listed once, as kv:.
const missing = want.filter(id => !ids.has(id) && !not.has(id) && !(id.startsWith('local:') && ids.has('kv:' + id.slice(6))))
assert.deepEqual(missing, [], 'Saved in the code and not in lib/records.js. Say what it is and which column of Insights reads it, or why it is left out: ' + missing.join(', '))

const known = new Set(want)
const gone = [...ids, ...not].filter(id => !known.has(id))
assert.deepEqual(gone, [], 'lib/records.js names things the code no longer keeps: ' + gone.join(', '))

// Each record says where it's read, or why not. One with a column names a real one.
const inputsText = readFileSync(new URL('src/lib/dayInputs.js', root), 'utf8') + readFileSync(new URL('src/lib/scientist.js', root), 'utf8')
for (const r of RECORDS) {
  assert.ok(r.what && (r.read || r.left), `${r.id} needs what it is, and read or left`)
  for (const col of String(r.read || '').match(/`([^`]+)`/g) || []) assert.ok(inputsText.includes(col.slice(1, -1).replace(/:.*/, ':')) || all.includes(col.slice(1, -1)), `${r.id} names ${col}, which isn't in the code`)
}
console.log('records: ok')
