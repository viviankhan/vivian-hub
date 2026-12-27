import assert from 'node:assert/strict'
import { groundNow, hasGround, isSpring, leavesNow, calmed } from '../src/lib/ground.js'
const now = new Date(2026, 3, 20, 15).getTime(), run = (f, at = now, n = 48) => ({ hours: Array.from({ length: n }, (_, i) => ({ ms: at - (n - i) * 3600000, temp: 12, wet: 0, snow: 0, ...f(n - i) })) })
const is = (n, c, x) => assert.ok(c, `${n} ${JSON.stringify(x)}`)
let g = groundNow(run(() => ({}))); g = groundNow(run(() => ({})), now); is('dry: nothing but petals', !g.snow && !g.water && !g.flowers && !g.jar.water && !g.jar.snow, g); is('dry in summer: nothing', !hasGround(groundNow(run(() => ({}), new Date(2026, 6, 20).getTime()), new Date(2026, 6, 20).getTime()))); is('no forecast', groundNow(null) === null)
const shower = run(h => ({ wet: h > 8 && h <= 11 ? 2 : 0 })); g = groundNow(shower, now); is('spring, hours after a shower: flowers and a puddle', g.flowers > .9 && g.water > .1, g)
is('straight after it: just starting', groundNow(run(h => ({ wet: h > 1 && h <= 4 ? 2 : 0 })), now).flowers < .3); is('dry spring: no flowers', groundNow(run(() => ({})), now).flowers === 0)
const july = new Date(2026, 6, 20, 15).getTime(); is('summer: none', groundNow(run(h => ({ wet: h > 8 && h < 12 ? 2 : 0 }), july), july).flowers === 0); is('spring in the south', isSpring(new Date(2026, 9, 1).getTime(), -30) && !isSpring(now, -30))
const jan = new Date(2027, 0, 10, 15).getTime(), cold = (cm, t = -4) => groundNow(run(h => ({ temp: h > 4 ? -4 : t, snow: h > 6 && h <= 16 ? cm : 0, wet: h > 6 && h <= 16 ? cm / .7 : 0 }), jan), jan)
is('more snow, a deeper pile', cold(.1).snow < cold(.5).snow && cold(.5).snow < cold(1.5).snow, [cold(.1), cold(.5), cold(1.5)]); is('snow is not a puddle', cold(1).water === 0, cold(1)); is('a thaw melts it into one', cold(.3, 9).snow < cold(.3).snow && cold(.3, 9).water > 0, cold(.3, 9))
is('what hasn’t fallen yet doesn’t count', groundNow({ hours: [{ ms: now - 60000, temp: 5, wet: 0, snow: 0 }, { ms: now + 3600000, temp: 5, wet: 9, snow: 0 }] }, now).water === 0)
// The jar is open: rain and snow get in, and it doesn't drain like the ground does.
const soaked = groundNow(run(h => ({ wet: h > 30 && h <= 36 ? 3 : 0 })), now); is('a day later the puddle is nearly gone but the jar still holds it', soaked.jar.water > .2 && soaked.water < .3, soaked)
is('snow in the jar', cold(1).jar.snow > .1 && cold(1).jar.water === 0, cold(1)); is('it melts to water in there', cold(.3, 9).jar.water > 0, cold(.3, 9)); is('never over half full', cold(9).jar.snow <= .5 && groundNow(run(() => ({ wet: 20 })), now).jar.water <= .5)
// Leaves and petals build up over their season, and go.
const on = (m, d) => new Date(2026, m, d, 12).getTime(), much = (m, d, lat) => leavesNow(on(m, d), lat)?.amount ?? 0
is('leaves build up', much(8, 10) < much(9, 1) && much(9, 1) < much(10, 10) && much(10, 25) === 1, [much(8, 10), much(9, 1), much(10, 10)]); is('gone by Christmas', !leavesNow(on(11, 24))); is('none in summer', !leavesNow(on(6, 20)))
is('petals in spring, leaves in fall', leavesNow(on(3, 20)).what === 'petal' && leavesNow(on(9, 20)).what === 'leaf'); is('the other way round in the south', leavesNow(on(3, 20), -30).what === 'leaf' && leavesNow(on(9, 20), -30).what === 'petal')
// Water never turns to teeth, and calming it doesn't lose any.
let teeth = Array.from({ length: 30 }, (_, i) => (i % 2 ? 9 : -9)); for (let i = 0; i < 40; i++) teeth = calmed(teeth); is('teeth smooth out', teeth.every((q, i) => !i || Math.abs(q - teeth[i - 1]) < .3), teeth); const bump = [0, 0, 12, 0, 0]; is('none lost', Math.abs(calmed(bump).reduce((a, b) => a + b) - 12) < 1e-9)
// The page leaves room under the day for the jar and the box behind it, set in one rule. A second one after it once
// won, and the box covered the last thing on Today (2026-12-27: "it deleted the block").
const css = (await import('node:fs')).readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '')
const page = [...css.matchAll(/([^{}]*\.app-page)\s*\{([^}]*)\}/g)], pads = page.filter(m => /padding(-bottom)?:/.test(m[2]))
is('one rule makes the room', pads.length === 1 && /var\(--under-day/.test(pads[0][2]) && page.some(m => /has-jar/.test(m[1]) && /--under-day:.*--behind-jar/.test(m[2])), pads.map(m => m[0]))
console.log('ground: all passed')
