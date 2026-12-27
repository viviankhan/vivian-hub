// TOOLS.md says what Bloom already has, so it gets reused and not rebuilt.
// This fails when a new file isn't in it, or when it names something that's gone.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const text = readFileSync(new URL('TOOLS.md', root), 'utf8')
const isCode = f => /\.jsx?$/.test(f)
const files = d => readdirSync(new URL(d, root)).filter(isCode)
const parts = files('src/components/'), lib = files('src/lib/'), evidence = files('src/lib/evidence/')
const functions = readdirSync(new URL('supabase/functions/', root), { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name)

// Only what's written as code counts as naming a file.
const named = [...text.matchAll(/`([^`\n]+)`/g)].map(m => m[1])
const has = new Set(named)

const unlisted = [...parts, ...lib, ...functions].filter(f => !has.has(f))
assert.deepEqual(unlisted, [], 'Not in TOOLS.md. First check that nothing there already does this job. If it is new, add its line: ' + unlisted.join(', '))

const known = new Set([...parts, ...lib, ...evidence.map(f => 'evidence/' + f), ...functions, 'App.jsx'])
const goneFiles = named.filter(n => isCode(n) && !n.startsWith('src/') && !known.has(n))
assert.deepEqual(goneFiles, [], 'TOOLS.md names files that are gone: ' + goneFiles.join(', '))

// Names of functions and props: the word before any bracket has to be in the code.
const code = [...parts.map(f => 'src/components/' + f), ...lib.map(f => 'src/lib/' + f), 'src/App.jsx'].map(f => readFileSync(new URL(f, root), 'utf8')).join('\n')
const words = new Set(code.match(/[A-Za-z_$][\w$]*/g))
const goneNames = named.filter(n => /^[A-Za-z]\w*(\(.*\))?$/.test(n)).map(n => n.replace(/\(.*/, '')).filter(n => !words.has(n))
assert.deepEqual(goneNames, [], 'TOOLS.md names things that are not in the code any more: ' + goneNames.join(', '))

console.log('tools: ok')
