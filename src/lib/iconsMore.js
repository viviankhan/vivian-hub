// src/lib/iconsMore.js
// ─────────────────────────────────────────────────────────────
// The whole filled Material Design set (about 5,500 icons), beyond the
// curated ones in iconset.js. It is fetched the first time it's needed: a
// search in an icon picker, or an icon from it showing on screen. An icon from
// here is stored as "glyph:mdi:<name>" (e.g. "glyph:mdi:carabiner").
//
// The set itself comes from vite.config.js (`virtual:mdi-all`).
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'

let all = null
let loading = null
const subs = new Set()

export function loadMoreIcons() {
  if (all) return Promise.resolve(all)
  if (!loading) {
    loading = import('virtual:mdi-all')
      .then(m => { all = m.default || {}; for (const f of subs) f(); return all })
      .catch(() => { loading = null; return {} })
  }
  return loading
}

// The path for one icon, or null while the set hasn't loaded (or no such icon).
export function moreIconPath(name) { return all ? all[name] || null : null }
export function moreIconsReady() { return !!all }

// Re-render when the set arrives. `want`: start loading it now.
export function useMoreIcons(want = true) {
  const [, setV] = useState(0)
  useEffect(() => {
    if (!want) return
    const f = () => setV(v => v + 1)
    subs.add(f)
    if (!all) loadMoreIcons()
    return () => { subs.delete(f) }
  }, [want])
  return all
}

// Words people search with that aren't in an icon's name.
const ALSO = {
  climb: 'carabiner image-filter-hdr hiking', climbing: 'carabiner image-filter-hdr hiking', boulder: 'carabiner',
  workout: 'dumbbell weight-lifter kettlebell arm-flex', gym: 'dumbbell weight-lifter kettlebell', exercise: 'dumbbell run arm-flex',
  stretch: 'yoga gymnastics human-handsup', stretching: 'yoga gymnastics', abs: 'arm-flex', situp: 'arm-flex', pushup: 'arm-flex', pullup: 'arm-flex',
  shower: 'shower shower-head', wash: 'shower hand-wash', doctor: 'doctor stethoscope hospital', meds: 'pill medication', medicine: 'pill medication',
  study: 'school book-open-variant', class: 'school', lab: 'flask test-tube microscope', science: 'flask atom microscope dna',
  money: 'cash currency-usd wallet', pay: 'cash credit-card', food: 'food silverware', eat: 'food silverware', drink: 'cup glass-cocktail',
  friend: 'account-multiple', friends: 'account-multiple', family: 'human-male-female-child', love: 'heart', date: 'heart glass-wine',
  inbox: 'inbox tray', saved: 'bookmark clipboard-list', note: 'note-text', notes: 'note-text', journal: 'notebook book-open-page-variant',
}

// Search the whole set by name. → up to `limit` names, best first: names that
// start with the words, then names that contain them.
export function searchMoreIcons(term, { limit = 240, skip = null } = {}) {
  if (!all) return []
  const words = String(term || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const extra = new Set(words.flatMap(w => (ALSO[w] || ALSO[w.replace(/s$/, '')] || '').split(' ').filter(Boolean)))
  const starts = [], has = []
  for (const name of Object.keys(all)) {
    if (skip && skip.has(name)) continue
    const parts = name.split('-')
    if (extra.has(name) || words.every(w => parts.some(p => p.startsWith(w)))) starts.push(name)
    else if (words.every(w => name.includes(w))) has.push(name)
  }
  const rank = (n) => (extra.has(n) ? 0 : 1) * 1000 + n.length
  return [...starts.sort((a, b) => rank(a) - rank(b)), ...has.sort((a, b) => a.length - b.length)].slice(0, limit)
}
