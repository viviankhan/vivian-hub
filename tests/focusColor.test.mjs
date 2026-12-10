// The timer screens' colour (src/lib/focusColor.js): white text on every task.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const C = await import(resolve(REPO, 'src/lib/focusColor.js'))
let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
for (const [name, hex] of [['Rise and Shine amber', '#E0A33E'], ['Morning routine yellow', '#FBE79E'], ['white', '#ffffff'], ['short form', '#fd0'], ['not a colour', 'var(--teal)']]) {
  eq(`${name}: white text reads on it`, C.whiteContrast(C.deepForWhite(hex)) >= 4.5, true)
}
eq('a colour that already passes is kept', C.deepForWhite('#1F4E79'), '#1f4e79')
eq('the deeper shade is darker', C.whiteContrast(C.deeper('#4A9EB5')) > C.whiteContrast('#4A9EB5'), true)
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
