import assert from 'node:assert/strict'
import { readMotions, drawn, toggleMotion } from '../src/lib/motion.js'
const eq = assert.deepEqual
eq(drawn(readMotions(null), 'bubbles'), ['bubbles', 'weather'])          // weather by default, in front
eq(readMotions(null, true), []); eq(readMotions('[]'), []); eq(readMotions('junk'), ['theme', 'weather']); eq(readMotions('["snow","nope","snow"]'), ['snow'])
let l = readMotions(null); l = toggleMotion(l, 'petals', 'bubbles'); eq(drawn(l, 'bubbles'), ['bubbles', 'weather', 'petals'])
l = toggleMotion(l, 'weather', 'bubbles'); l = toggleMotion(l, 'weather', 'bubbles'); eq(drawn(l, 'bubbles'), ['bubbles', 'petals', 'weather'])   // tapped last, in front
eq(drawn(l, 'snow'), ['snow', 'petals', 'weather'])                      // a new theme brings its own
eq(drawn(l, 'petals'), ['petals', 'weather'])                            // never the same one twice
eq(drawn(toggleMotion(l, 'petals', 'petals'), 'petals'), ['weather']); eq(toggleMotion([], 'bubbles', 'bubbles'), ['theme'])
console.log('motion: all passed')
