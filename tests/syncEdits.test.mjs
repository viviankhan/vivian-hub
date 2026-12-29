// Edits made with Bloom open on two devices, and edits made while a save is
// still on its way. Each case here is a bug Vivian hit on Dec 10, 2026: an edit
// that came back undone. They run before every update goes out.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const REPO = fileURLToPath(new URL('..', import.meta.url))

const store = new Map()
globalThis.localStorage = {
  get length() { return store.size },
  key: i => [...store.keys()][i],
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
}
globalThis.window = { addEventListener: () => {}, dispatchEvent: () => true }
globalThis.document = { hidden: false, addEventListener: () => {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o) } }

const src = readFileSync(resolve(REPO, 'src/lib/storage.js'), 'utf8')
  .replace("from '@supabase/supabase-js'", `from ${JSON.stringify(resolve(here, 'mock-supabase.mjs'))}`)
  .replace("from './offline.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/offline.js'))}`)
  .replace("from './merge3.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/merge3.js'))}`)
  .replace("from './looks.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/looks.js'))}`)
  .replace("from './paging.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/paging.js'))}`)
  .replace("from './coverage.js'", `from ${JSON.stringify(resolve(REPO, 'src/lib/coverage.js'))}`)
  .replace('import.meta.env.VITE_SUPABASE_URL', JSON.stringify('https://proj.supabase.co'))
  .replace('import.meta.env.VITE_SUPABASE_ANON_KEY', JSON.stringify('anon-key'))
const shimPath = resolve(here, '.syncEdits.shim.mjs')
writeFileSync(shimPath, src)

const mock = await import(resolve(here, 'mock-supabase.mjs'))
const off = await import(resolve(REPO, 'src/lib/offline.js'))
const S = await import(shimPath)

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const wait = ms => new Promise(r => setTimeout(r, ms))
const saved = key => mock.state.tables.kv_store.find(r => r.key === key)?.value
const otherDevice = (key, value) => { mock.state.tables.kv_store.find(r => r.key === key).value = value }

await off.ready()
S.setStorageUser('u1')
mock.state.tables.kv_store = [{ user_id: 'u1', key: 'commitment_meta', value: { a: { description: 'old' } } }]

console.log('\n— an edit made while Bloom refreshes is not undone (Dec 10) —')
{
  const shown = await S.getCommitmentMeta()
  mock.state.writeDelay = 300; mock.state.delay = 20
  const next = { a: { description: 'NEW edit' } }
  const w = S.setCommitmentMeta(next, shown)
  await wait(15)
  const refreshed = await S.getCommitmentMeta()      // coming back to the app mid-save
  await w
  mock.state.writeDelay = 0; mock.state.delay = 0
  eq('the refresh shows the new edit, not the old value', refreshed, next)
  eq('and the new edit is what is saved', saved('commitment_meta'), next)
}

console.log('\n— changing something back after another device changed it (Dec 10) —')
{
  await S.setCommitmentMeta({ t1: { description: 'buy milk' } }, await S.getCommitmentMeta())
  otherDevice('commitment_meta', { t1: { description: 'buy oat milk' } })
  const seen = await S.getCommitmentMeta()
  eq('this device sees the other device\'s edit', seen, { t1: { description: 'buy oat milk' } })
  await S.setCommitmentMeta({ t1: { description: 'buy milk' } }, seen)
  eq('changing it back sticks', saved('commitment_meta'), { t1: { description: 'buy milk' } })
}

console.log('\n— two devices editing different tasks: both edits stay —')
{
  const shown = await S.getCommitmentMeta()                          // this device's view
  otherDevice('commitment_meta', { ...shown, t2: { description: 'added on the phone' } })
  await S.setCommitmentMeta({ ...shown, t1: { description: 'edited on the laptop' } }, shown)
  eq('task details', saved('commitment_meta'), { t1: { description: 'edited on the laptop' }, t2: { description: 'added on the phone' } })
  const now = await S.getCommitmentMeta()
  otherDevice('commitment_meta', { ...now, t3: { description: 'phone again' } })
  const { t2, ...rest } = now
  await S.setCommitmentMeta(rest, now)                                // deleted here
  eq('a delete here keeps the other device\'s new task', saved('commitment_meta'), { t1: { description: 'edited on the laptop' }, t3: { description: 'phone again' } })
}

console.log('\n— task templates —')
{
  mock.state.tables.kv_store.push({ user_id: 'u1', key: 'task_templates', value: [{ id: 'g', name: 'Gym' }] })
  const shown = await S.getTaskTemplates()
  otherDevice('task_templates', [...shown, { id: 'l', name: 'Laundry' }])
  await S.setTaskTemplates([...shown, { id: 'w', name: 'Walk Prince' }], shown)
  eq('both new templates kept', saved('task_templates').map(t => t.name), ['Gym', 'Laundry', 'Walk Prince'])
}

console.log('\n— the mind blob (meals, song pictures, rules) —')
{
  mock.state.tables.kv_store.push({ user_id: 'u1', key: 'wellness_mind', value: { since: 1, meals: [], songArt: {}, rules: {} } })
  const shown = await S.getWellnessMind()
  otherDevice('wellness_mind', { ...shown, songArt: { 'Song — Artist': 'pic' } })
  await S.setWellnessMind({ ...shown, meals: [{ at: 5, slot: 'dinner', ate: true }] }, shown)
  eq('the meal and the song picture both stay', saved('wellness_mind'), { since: 1, meals: [{ at: 5, slot: 'dinner', ate: true }], songArt: { 'Song — Artist': 'pic' }, rules: {} })
}

console.log('\n— offline: the change is laid on what this device last had —')
{
  const shown = await S.getCommitmentMeta()
  mock.state.offline = true; globalThis.navigator.onLine = false
  await S.setCommitmentMeta({ ...shown, t9: { description: 'on the train' } }, shown)
  eq('kept locally', (await S.getCommitmentMeta()).t9, { description: 'on the train' })
  mock.state.offline = false; globalThis.navigator.onLine = true
  await off.flush()
  eq('and saved when back online, with the rest intact', Object.keys(saved('commitment_meta')).sort(), ['t1', 't3', 't9'])
}

console.log('\n— a save with no "before" still saves everything —')
await S.setCommitmentMeta({ only: { description: 'x' } })
eq('whole save', saved('commitment_meta'), { only: { description: 'x' } })

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
