import assert from 'node:assert/strict'
import { groundNow, hasGround, isSpring } from '../src/lib/ground.js'
const now = new Date(2026, 3, 20, 15).getTime(), run = (f, at = now, n = 48) => ({ hours: Array.from({ length: n }, (_, i) => ({ ms: at - (n - i) * 3600000, temp: 12, wet: 0, snow: 0, ...f(n - i) })) })
const is = (n, c, x) => assert.ok(c, `${n} ${JSON.stringify(x)}`)
let g = groundNow(run(() => ({}))); g = groundNow(run(() => ({})), now); is('dry: nothing', !hasGround(g), g); is('no forecast', groundNow(null) === null)
const shower = run(h => ({ wet: h > 8 && h <= 11 ? 2 : 0 })); g = groundNow(shower, now); is('spring, hours after a shower: flowers and a puddle', g.flowers > .9 && g.water > .1, g)
is('straight after it: just starting', groundNow(run(h => ({ wet: h > 1 && h <= 4 ? 2 : 0 })), now).flowers < .3); is('dry spring: no flowers', groundNow(run(() => ({})), now).flowers === 0)
const july = new Date(2026, 6, 20, 15).getTime(); is('summer: none', groundNow(run(h => ({ wet: h > 8 && h < 12 ? 2 : 0 }), july), july).flowers === 0); is('spring in the south', isSpring(new Date(2026, 9, 1).getTime(), -30) && !isSpring(now, -30))
const jan = new Date(2027, 0, 10, 15).getTime(), cold = (cm, t = -4) => groundNow(run(h => ({ temp: h > 4 ? -4 : t, snow: h > 6 && h <= 16 ? cm : 0, wet: h > 6 && h <= 16 ? cm / .7 : 0 }), jan), jan)
is('more snow, a deeper pile', cold(.1).snow < cold(.5).snow && cold(.5).snow < cold(1.5).snow, [cold(.1), cold(.5), cold(1.5)]); is('snow is not a puddle', cold(1).water === 0, cold(1)); is('a thaw melts it into one', cold(.3, 9).snow < cold(.3).snow && cold(.3, 9).water > 0, cold(.3, 9))
is('what hasn’t fallen yet doesn’t count', groundNow({ hours: [{ ms: now - 60000, temp: 5, wet: 0, snow: 0 }, { ms: now + 3600000, temp: 5, wet: 9, snow: 0 }] }, now).water === 0)
console.log('ground: all passed')
