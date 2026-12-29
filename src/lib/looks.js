// What you had on, from a photo: kept with the day's outfit (lib/daybreak.js),
// at the time you got dressed. Changing clothes later is another look, so a day
// can hold a few, and `items` is always the one you're in now.
//   outfit.looks: [{ id, at, items, pics, note, name, on, laid }]   pics: photo ids (lib/photos.js)   note: what you wrote about it
//   on, name: the task or step you put it on (lib/putOn.js), and what that's called: that's what it was for
//   laid: true   it's on a step about setting out tomorrow's clothes, so it's kept on the day it's for and is that
//                day's plan until a photo of getting dressed. It still shows at the time of the photo.
// Pure: tests/looks.test.mjs.
import { dayKeyOf, shiftDay } from './sleep.js'
const HOUR = 3600000
const list = (v) => (Array.isArray(v) ? v : [])
export function normalizeLooks(v) {
  return list(v).filter(l => l && typeof l.id === 'string' && Number(l.at) > 0).map(l => ({ id: l.id, at: Number(l.at), items: list(l.items).map(String).slice(0, 14), pics: list(l.pics).map(String).slice(0, 8), ...(l.note ? { note: String(l.note) } : {}), ...(l.name ? { name: String(l.name).slice(0, 80) } : {}), ...(typeof l.on === 'string' ? { on: l.on } : {}), ...(l.laid ? { laid: true } : {}) })).sort((a, b) => a.at - b.at).slice(-8)
}
const withLooks = (o, looks) => { const l = normalizeLooks(looks); return { ...o, items: l.at(-1)?.items.length ? l.at(-1).items : list(o?.items), note: o?.note || '', looks: l } }

// Several photos of the same clothes: a piece seen again in another one, maybe in
// other light, isn't a second piece. Two of a kind in one photo are two.
export function sameClothes(photos) {
  const out = [], kinds = new Set()
  for (const found of photos) { const fresh = list(found).filter(p => !kinds.has(p.kind)); for (const p of fresh) out.push(p); for (const p of fresh) kinds.add(p.kind) }
  return out
}
// Photos within an hour of each other are of getting dressed once.
export function byTime(shots, gap = HOUR) {
  const out = []
  for (const s of [...shots].sort((a, b) => a.at - b.at)) { const g = out.at(-1); if (g && s.at - g.at < gap) g.shots.push(s); else out.push({ at: s.at, shots: [s] }) }
  return out
}
// More photos within an hour of a look join it. Its time stays the earlier one.
export function addLook(outfit, look) {
  const all = normalizeLooks(outfit?.looks), near = all.find(l => !!l.laid === !!look.laid && Math.abs(l.at - look.at) < HOUR)
  const next = near ? { ...near, at: Math.min(near.at, look.at), items: [...new Set([...near.items, ...look.items])], pics: [...near.pics, ...look.pics], note: near.note || look.note } : look
  // What was picked last night was the plan. The photo is what you wore.
  return { outfit: withLooks(outfit, [...all.filter(l => l !== near), next]), id: next.id }
}
// A new time, name or note leaves what's picked for the day alone, unless another look is now the last.
export function changeLook(outfit, id, patch) {
  const was = normalizeLooks(outfit?.looks), next = withLooks(outfit, was.map(l => (l.id === id ? { ...l, ...patch } : l)))
  return !patch.items && next.looks.at(-1)?.id === was.at(-1)?.id ? { ...next, items: list(outfit?.items) } : next
}
export function removeLook(outfit, id) {
  const looks = normalizeLooks(outfit?.looks).filter(l => l.id !== id)
  return looks.length ? withLooks(outfit, looks) : { ...outfit, items: [], looks: [] }
}
// When a photo was taken; else now, or this time of day on the day it was added to.
export function shotAt(takenAt, day, today, now = Date.now()) {
  if (Number.isFinite(takenAt) && takenAt > 0 && takenAt <= now + 60000) return takenAt
  if (!day || day === today) return now
  const t = new Date(now), d = new Date(day + 'T12:00:00'); d.setHours(t.getHours(), t.getMinutes(), 0, 0)
  return d.getTime()
}

// A look is on one day. One moved to another could be left on both (lib/merge3.js, 2026-12-28): the one that was
// put on something stays, the one set out for the next day before any other.
export function onOneDay(outfits) {
  const best = new Map(), rank = (l) => (l.laid ? 2 : typeof l.on === 'string' ? 1 : 0)
  let twice = false
  for (const [d, o] of Object.entries(outfits || {})) for (const l of list(o?.looks)) { const b = l && best.get(l.id); if (b) twice = true; if (l && (!b || rank(l) > b.rank)) best.set(l.id, { d, rank: rank(l) }) }
  return twice ? Object.fromEntries(Object.entries(outfits).map(([d, o]) => [d, o?.looks ? { ...o, looks: list(o.looks).filter(l => !l || best.get(l.id).d === d) } : o])) : outfits
}

// ── Set out for tomorrow ──────────────────────────────────────
// Vivian (2026-12-28), of clothes on the floor at 10:32 PM: "it's not got dressed", and it belongs with "the
// subtask about setting clothes out for tomorrow". So one she puts on that step isn't what she had on that day.
// At 1 AM it's still the night before.
export const nightOf = (at) => (new Date(at).getHours() < 5 ? shiftDay(dayKeyOf(at), -1) : dayKeyOf(at))
// Is this step (or task) setting out tomorrow's clothes? Not washing them, or putting them away.
export function setsOutClothes(text) {
  const t = String(text || '')
  if (!/\b(clothes|outfit)\b/i.test(t) || /\b(wash|dry|dryer|iron|fold|hang|laundry|away|pack|donate)\b/i.test(t)) return false
  return /\b(set|lay|put|pick|get)(ting|ing|s)?\b.*\bout\b(?!\s+of\b)/i.test(t) || (/\btomorrow/i.test(t) && /\b(set|lay|put|pick|get|choose|plan|prep|prepare|ready)(ting|ing|s)?\b/i.test(t)) || /^\s*(tomorrow[’']?s (clothes|outfit)|(clothes|outfit) for tomorrow)\s*$/i.test(t)
}
// Put it on a task or a step called `name`, or on none (on: ''; undefined: as if never put anywhere). The look and
// its clothes move to the day they're for, or back.
export function putLook(outfits, date, id, on, name = '') {
  const look = normalizeLooks(outfits?.[date]?.looks).find(l => l.id === id)
  if (!look) return outfits
  const laid = !!on && setsOutClothes(name), at = Date.now()
  if (laid === !!look.laid) return { ...outfits, [date]: { ...changeLook(outfits[date], id, { on, name: on ? name : '' }), at } }
  const to = laid ? shiftDay(nightOf(look.at), 1) : dayKeyOf(look.at), out = { ...outfits, [date]: { ...removeLook(outfits[date], id), at } }
  // Its own entry there, never joined to another: it can be put back.
  const { laid: _, ...rest } = look, day = out[to] || {}
  const looks = normalizeLooks([...(day.looks || []), { ...rest, on, name: on ? name : '', ...(laid ? { laid } : {}) }])
  return { ...out, [to]: { ...day, looks, items: looks.at(-1).items.length ? looks.at(-1).items : list(day.items), note: day.note || '', at } }
}
