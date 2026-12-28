// The day's mood clouds as small animals round the campfire (components/CampLife.jsx).
// Only today's: tomorrow has its own. Each behaves like what it is, and like the
// weather it's in. Cold or wet, they pile up by the fire; warm, they chase each
// other, squash together and lie flat on the grass. The later it gets, the more
// of them sleep.
//   cast(checkins, date)      who is there today, from what was logged, six at most
//   climateOf({ temp, camp }) cold, mild or warm
//   makePets(cast, env)       → pets, already where they'd be
//   stepPets(pets, dt, env)   moves them on
//   poseOf(pet, t)            → { x, y, sx, sy, rot, lift } to draw it
// Places are in pixels from the foot of the fire: x to the right, y down.
//   env: { climate, wet, sleepy 0–1, deep (how far forward the grass goes), naps: [{ x, y }], medal, rnd, over (the story's told: all to bed) }
// Pure: tests/pets.test.mjs.
import { moodScene } from './scene.js'

// What each one tends to do. The numbers are how likely, against each other.
//   cuddle  in the pile by the fire      comfort  goes and leans on one who's down
//   nap     on the clothes or a log      stroll   wanders
//   play    runs and hops, after others  splay    lies flat on the grass
//   apart   sits by itself at the edge   gaze     looks up at the sky
//   stand   by the medal, chest out      stomp    stamps until it's out
//   pace    back and forth, trembling    back     keeps away from the others
const N = (w, o = {}) => ({ w, speed: 26, need: 0, ...o })
export const NATURE = {
  1: N({ cuddle: 5, apart: 2, nap: 2 }, { speed: 13, need: 3, droop: .1 }),
  2: N({ nap: 4, cuddle: 3, splay: 2, apart: 1 }, { speed: 15, need: 1, droop: .06 }),
  3: N({ stroll: 3, cuddle: 3, nap: 2, gaze: 2, splay: 1 }),
  4: N({ comfort: 4, stroll: 3, play: 3, cuddle: 3, splay: 1 }, { speed: 32 }),
  5: N({ play: 7, comfort: 3, stroll: 1, cuddle: 1, splay: 1 }, { speed: 48, hop: 1 }),
  sadness: N({ cuddle: 4, apart: 3, nap: 1 }, { speed: 13, need: 3, droop: .1 }),
  loneliness: N({ apart: 7, cuddle: 2 }, { speed: 14, need: 4, droop: .05 }),
  regret: N({ apart: 3, nap: 3, cuddle: 2 }, { speed: 13, need: 2, droop: .08 }),
  anxiety: N({ pace: 5, cuddle: 4, apart: 1 }, { speed: 38, need: 2, shake: 1 }),
  overwhelm: N({ nap: 5, cuddle: 3, apart: 2 }, { speed: 16, need: 2, shake: .5, droop: .08 }),
  anger: N({ stomp: 6, apart: 2, pace: 1, cuddle: 1 }, { speed: 34 }),
  disgust: N({ back: 6, stroll: 1, nap: 1 }, { speed: 24 }),
  excitement: N({ play: 9, stroll: 1 }, { speed: 56, hop: 1 }),
  hope: N({ gaze: 7, stroll: 2, comfort: 1 }, { speed: 22 }),
  gratitude: N({ comfort: 7, cuddle: 3 }, { speed: 28 }),
  contentment: N({ nap: 5, splay: 4, cuddle: 4 }, { speed: 18 }),
  pride: N({ stand: 8, stroll: 1 }, { speed: 24 }),
}
export const natureOf = (p) => NATURE[p.kind === 'mood' ? p.v : p.id] || NATURE[p.v] || NATURE[3]
const CLIMATE = {
  cold: { cuddle: 6, nap: .8, comfort: 1.6, play: .22, stroll: .3, splay: 0, apart: .35, gaze: .5, pace: .6, back: .5 },
  mild: { splay: .4 },
  warm: { cuddle: .12, splay: 4, play: 1.7, nap: 1.2, stand: 1, comfort: .7 },
}
export function climateOf({ temp = null, camp = {} } = {}) {
  if (camp.snowing || camp.snow > 0) return 'cold'
  if (temp == null) return camp.season === 'winter' ? 'cold' : camp.season === 'summer' ? 'warm' : 'mild'
  return temp <= 9 || (camp.rain && temp < 15) ? 'cold' : temp >= 20 && !camp.rain ? 'warm' : 'mild'
}
// A check-in after midnight, before 4, is still that evening's.
export const nightOf = (c) => { const at = new Date(c?.ts || NaN); if (!Number.isFinite(at.getTime()) || at.getHours() >= 4) return c?.date; at.setHours(-12); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }
export function cast(checkins, date) {
  const mine = (checkins || []).filter(c => c && nightOf(c) === date).map(c => ({ ...c, date })), s = moodScene(mine, date), size = (n, most) => 50 + 14 * Math.min(1, n / most)
  const most = Math.max(1, ...s.moods.map(m => m.n)), moods = s.moods.slice(0, 3), left = 6 - moods.length
  return [...moods.map(m => ({ id: m.id, kind: 'mood', v: m.v, emotions: [], size: size(m.n, most) })), ...s.feelings.slice(0, left).map(f => ({ id: f.id, kind: 'feeling', v: f.v, emotions: [f.id], name: f.name, size: 46 + Math.min(8, f.n * 2) }))]
}
// The pile: beside the fire, against the log.
const PILE = [[-60, 44], [-104, 46], [-82, 60], [-146, 50], [-124, 62], [-38, 62]]
const EDGE = [[-158, 58], [152, 60], [-20, 60]], QUIET = ['cuddle', 'nap', 'splay']
export function odds(pet, env) {
  const n = natureOf(pet), c = CLIMATE[env.climate] || {}, out = {}
  for (const [a, w] of Object.entries(n.w)) out[a] = w * (c[a] ?? 1) * (env.wet && !QUIET.includes(a) ? .35 : 1) * (env.sleepy ? (QUIET.includes(a) ? 1 + env.sleepy * 3 : 1 - env.sleepy * .85) : 1)
  // Lying in the grass comes to everyone when it's warm, and the pile when it's cold.
  if (env.climate === 'warm' && !env.wet) out.splay = Math.max(out.splay || 0, 2.5); if (env.climate === 'cold') out.cuddle = Math.max(out.cuddle || 0, 7)
  return out
}
const LONG = { cuddle: 26, nap: 34, splay: 22, apart: 18, gaze: 14, stand: 20, comfort: 17, play: 9, stroll: 6, stomp: 7, pace: 9, back: 10 }
const near = (p, q) => Math.hypot(p.x - q.x, (p.y - q.y) * 1.6)
// Anywhere on the grass in front, never in the fire.
const free = (env) => { const x = -160 + env.rnd() * 320; return { x, y: Math.abs(x) < 66 ? 48 + env.rnd() * ((env.deep || 62) - 48) : 32 + env.rnd() * ((env.deep || 62) - 32) } }
function begin(pet, pets, env) {
  const all = odds(pet, env), others = pets.filter(q => q !== pet), used = (a) => others.filter(q => q.act === a).map(q => q.slot)
  const down = others.filter(q => natureOf(q).need > natureOf(pet).need).sort((a, b) => natureOf(b).need - natureOf(a).need || near(a, pet) - near(b, pet))[0] || (others.length ? others[Math.floor(env.rnd() * others.length)] : null)
  const naps = env.naps.map((s, i) => i).filter(i => !used('nap').includes(i))
  if (!down) delete all.comfort; if (!naps.length) delete all.nap
  let left = env.rnd() * Object.values(all).reduce((a, b) => a + b, 0), act = 'stroll'; for (const [a, w] of Object.entries(all)) { left -= w; if (left <= 0) { act = a; break } }
  // The story's over: everyone lies down where they can, and stays.
  if (env.over && !QUIET.includes(act)) act = env.climate === 'warm' && !env.wet ? 'splay' : 'cuddle'
  const slot = act === 'cuddle' ? Math.max(0, PILE.findIndex((_, i) => !used('cuddle').includes(i))) : act === 'nap' ? naps[Math.floor(env.rnd() * naps.length)] : act === 'apart' ? Math.floor(env.rnd() * 2) : 0
  const side = down && (down.x > 60 ? -1 : down.x < -120 ? 1 : pet.x < down.x ? -1 : 1)
  const to = act === 'cuddle' ? { x: PILE[slot][0], y: PILE[slot][1] } : act === 'nap' ? { ...env.naps[slot], up: true } : act === 'comfort' ? { x: down.x + side * (pet.size + down.size) * .36, y: Math.max(34, down.y + 2) }
    : act === 'apart' ? { x: EDGE[slot][0], y: Math.max(EDGE[slot][1], (env.deep || 0) * (slot ? .62 : .8)) } : act === 'stand' ? { x: env.medal.x, y: env.medal.y } : act === 'back' ? { x: others.reduce((a, q) => a + q.x, 0) > 0 ? -150 : 118, y: Math.max(60, (env.deep || 0) * .9) } : free(env)
  Object.assign(pet, { act, slot, to, by: act === 'comfort' ? down.id : null, there: false, left: LONG[act] * (.7 + env.rnd() * .7) * (1 + env.sleepy * 2) })
}
export function makePets(list, env) {
  const pets = list.map((c, i) => ({ ...c, x: free(env).x, y: 56, p: i * 1.7, act: '', slot: 0, up: 0, go: 0, face: 1 }))
  // Everyone is already where they were going, so nobody walks in from nowhere.
  for (const p of pets) { begin(p, pets, env); Object.assign(p, { x: p.to.x, y: p.to.y, there: true, left: p.left * env.rnd(), up: p.to.up ? 1 : 0 }) }
  return pets
}
export function stepPets(pets, dt, env) {
  for (const p of pets) {
    p.left -= dt; if (env.over && !QUIET.includes(p.act)) p.left = Math.min(p.left, p.p % 6)
    if (p.left <= 0) begin(p, pets, env)
    if (p.there && ['play', 'pace', 'stroll'].includes(p.act) && p.left > 1) {   // on to the next bit of it
      const mate = p.act === 'play' && pets.find(q => q !== p && q.act === 'play'); p.there = false
      p.to = mate && env.rnd() < .6 ? { x: mate.x + (p.x < mate.x ? -26 : 26), y: Math.max(40, mate.y) } : p.act === 'pace' ? { x: Math.max(-160, Math.min(160, p.x + (p.pace = -(p.pace || 1)) * 34)), y: p.y } : free(env)
    }
    const dx = p.to.x - p.x, crossing = Math.sign(p.to.x) !== Math.sign(p.x) || Math.abs(p.x) < 58, y = crossing && Math.abs(dx) > 6 ? Math.max(52, p.to.up ? 52 : p.to.y) : p.to.y, dy = y - p.y, d = Math.hypot(dx, dy), v = natureOf(p).speed * (env.climate === 'warm' && p.act !== 'play' ? .85 : 1) * (1 - env.sleepy * .45)
    if (d > 1.5 && !p.there) { const s = Math.min(1, v * dt / d); p.x += dx * s; p.y += dy * s; p.go = Math.min(1, p.go + dt * 4); if (Math.abs(dx) > 2) p.face = Math.sign(dx) }
    else { p.there = true; p.go = Math.max(0, p.go - dt * 4) }
    p.up += ((p.there && p.to.up ? 1 : 0) - p.up) * Math.min(1, dt * 5)
    // Room for each other, except in the pile and when leaning on someone.
    for (const q of pets) if (q !== p && !p.there && p.act !== 'cuddle' && p.act !== 'comfort' && near(p, q) < 24) p.x += Math.sign(p.x - q.x || 1) * 14 * dt
    p.x = Math.max(-168, Math.min(168, p.x)); if (Math.abs(p.x) < 56 && p.y < 40) p.y = Math.min(40, p.y + 60 * dt)
    // Two at play that meet squash into each other.
    const bump = p.act === 'play' && pets.some(q => q !== p && q.act === 'play' && near(p, q) < 34); p.smoosh = (p.smoosh || 0) + ((bump ? 1 : 0) - (p.smoosh || 0)) * Math.min(1, dt * 7)
  }
}
export const asleepPet = (p) => p.there && (p.act === 'nap' || (p.act === 'cuddle' && natureOf(p).speed < 30) || (p.act === 'splay' && natureOf(p).speed < 22))
export function poseOf(p, t) {
  const n = natureOf(p), a = p.act, set = p.there, breath = Math.sin(t * (asleepPet(p) ? 1.05 : 1.8) + (a === 'cuddle' ? 0 : p.p))
  let sx = 1 - breath * .018, sy = 1 + breath * .03 - (n.droop || 0), rot = 0, lift = 0, x = p.x, y = p.y
  if (p.go > 0) { const hop = Math.abs(Math.sin(t * (n.hop || a === 'play' ? 6.4 : 4.2) + p.p)); lift += p.go * hop * (a === 'play' ? 13 : n.hop ? 9 : 3.4); sy += p.go * (hop - .5) * .09; sx -= p.go * (hop - .5) * .07; rot += p.go * p.face * 3 }
  if (set && a === 'splay') { sx += .24; sy -= .3 }
  if (set && a === 'nap') { sx += .07; sy -= .1 }
  if (set && a === 'cuddle') { rot += p.slot % 2 ? 5 : -4; sx += .05; sy -= .04 }
  if (set && a === 'comfort') rot += p.face * (5 + 2.5 * Math.sin(t * 1.5))
  if (set && a === 'gaze') { sy += .06; rot -= 7 * p.face }
  if (set && a === 'stand') { sx += .04; sy += .08 + .02 * Math.sin(t * 1.3) }
  if (set && a === 'apart') rot += 4 * Math.sign(p.x)
  if (set && a === 'stomp') { const k = Math.max(0, Math.sin(t * 5)); lift += k * 7; sy += k * .08 - (k < .05 ? .12 : 0); sx += k < .05 ? .1 : 0 }
  if (a === 'pace' || (n.shake && a !== 'nap')) x += Math.sin(t * 31 + p.p) * .7 * (n.shake || .5)
  if (p.smoosh) { sx -= p.smoosh * .2; sy += p.smoosh * .12 }
  return { x, y, sx, sy, rot, lift }
}
