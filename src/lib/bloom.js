// src/lib/bloom.js
// ─────────────────────────────────────────────────────────────
// A little flower that blooms when you complete a task. Call
// bloomBurst(el) with the checkbox element the moment a to-do goes
// from unchecked → done: a blossom pops open where you tapped and a
// few petals drift outward, then everything cleans itself up.
//
// Pure DOM + CSS (see the BLOOM BURST block in styles/index.css), so
// it works from any component without extra React wiring.
// ─────────────────────────────────────────────────────────────

import { ICONS } from './iconset.js'

// What "blooms" when you finish a task depends on the active season, so the
// reward matches the current look: blossoms in spring, leaves in summer/fall,
// snow in winter, flowers for the signature Bloom.
// Each entry is a Bloom icon id and the colour it blooms in.
const SEASON_BURST = {
  bloom:  [['flower', '#E58FB0'], ['flowerTulip', '#D9708F'], ['flower', '#F2A9C4'], ['sunflower', '#E7B84F'], ['flower', '#C98BD6']],
  spring: [['flower', '#E58FB0'], ['flowerTulip', '#D9708F'], ['sunflower', '#E7B84F'], ['sprout', '#6FAF7B'], ['flower', '#F2A9C4']],
  summer: [['leaf', '#5FA06A'], ['leaf', '#7DBB6E'], ['sprout', '#6FAF7B'], ['sunflower', '#E7B84F'], ['sun', '#F0B840']],
  fall:   [['leaf', '#D9822B'], ['leaf', '#C2562F'], ['leaf', '#E0A33A'], ['mushroom', '#B5734A'], ['leaf', '#D9822B']],
  winter: [['snow', '#7FB4DA'], ['snowman', '#8DB8D6'], ['snow', '#A8CBE6'], ['sparkles', '#9FB7E0'], ['snow', '#7FB4DA']],
}
function burstSet() {
  const s = (typeof document !== 'undefined' && document.documentElement.dataset.season) || 'bloom'
  return SEASON_BURST[s] || SEASON_BURST.bloom
}

// Fill a petal or blossom element with a Bloom icon drawn at the element's text size.
function paint(el, [id, color]) {
  const icon = ICONS[id]
  if (!icon) return
  el.style.color = color
  el.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" style="display:block">${icon.body}</svg>`
}

export function bloomBurst(anchorEl) {
  if (typeof document === 'undefined' || !anchorEl?.getBoundingClientRect) return
  const FLOWERS = burstSet()

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const rect = anchorEl.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2

  const layer = document.createElement('div')
  layer.className = 'bloom-layer'
  layer.style.left = `${cx}px`
  layer.style.top = `${cy}px`

  // The central blossom that "opens."
  const flower = document.createElement('span')
  flower.className = 'bloom-flower'
  paint(flower, FLOWERS[Math.floor(Math.random() * FLOWERS.length)])
  layer.appendChild(flower)

  // A ring of petals drifting outward — skipped when reduced-motion is on.
  const petalCount = reduce ? 0 : 6
  for (let i = 0; i < petalCount; i++) {
    const petal = document.createElement('span')
    petal.className = 'bloom-petal'
    paint(petal, FLOWERS[(i + 1) % FLOWERS.length])
    const angle = (i / petalCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.6
    const dist = 24 + Math.random() * 20
    petal.style.setProperty('--dx', `${Math.cos(angle) * dist}px`)
    petal.style.setProperty('--dy', `${Math.sin(angle) * dist}px`)
    petal.style.animationDelay = `${Math.random() * 60}ms`
    layer.appendChild(petal)
  }

  document.body.appendChild(layer)
  // Longest animation is ~950ms; remove a touch after it finishes.
  setTimeout(() => layer.remove(), 1100)
}

// A finished task shines once when you come back to Today from Focus. Vivian
// (2026-12-26): "like an anime character", "something sharp", in the upper right,
// "where the twinkle stays in the checked off circle for moment and fades to
// the check mark icon that's been selected". So one sharp four-point star flashes on
// its circle, shrinks to sit inside it in the icon's own color, and fades into the icon.
// `folds`: what stands for the task when it is folded away, nearest first; the
// star is then in that row's upper right. It waits for the row to be there and
// in view. Returns how to call it off.
export function shineOnce(taskId, folds = []) {
  if (typeof document === 'undefined') return () => {}
  let timer = 0, tries = 0, last = null, el = null
  const by = (attr, id) => id && [...document.querySelectorAll(`[${attr}]`)].find(n => n.getAttribute(attr) === String(id) && n.offsetHeight)
  const look = () => {
    if (!el?.isConnected) {
      const row = by('data-task-row', taskId)
      el = row ? row.querySelector('[data-task-body]') || row : folds.map(id => by('data-folds', id)).find(Boolean)
      last = null
    }
    if (el) {
      const { top, height } = el.getBoundingClientRect(), mid = top + Math.min(height, 120) / 2
      // Its circle can also be under the side tab or a corner button.
      const c = el.querySelector('.task-check')?.getBoundingClientRect(), over = c && document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)
      if (last === null && (mid < 90 || mid > window.innerHeight - 130 || (over && !el.contains(over)))) el.scrollIntoView({ behavior: 'smooth', block: height > window.innerHeight / 2 ? 'start' : 'center' })
      if (last !== null && Math.abs(top - last) < 1) return shine(el)
      last = top
    }
    if (++tries < 30) timer = setTimeout(look, 110)
  }
  timer = setTimeout(look, 60)
  return () => clearTimeout(timer)
}

// A four-point star with sides that curve in, taller than it is wide.
const STAR = 'M0-50C1-7 5-1 38 0C5 1 1 7 0 50C-1 7-5 1-38 0C-5-1-1-7 0-50Z'

const SHINE = 2000
function shine(row) {
  if (row.classList.contains('task-shine')) return
  const check = row.querySelector('.task-check[data-state="done"]')
  const star = document.createElement('span')
  star.className = 'glint'
  star.setAttribute('aria-hidden', 'true')
  // Light, not a shape: a white middle, rays that melt away at the tips, and a
  // haze of the theme's color around it. Nothing has an edge.
  const GLOW = 'hsl(from var(--teal) h calc(s * 1.5) l)'
  const fade = (id, color, stops) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="50">${stops.map(([at, o]) => `<stop offset="${at}" style="stop-color:var(--teal);stop-color:${color};stop-opacity:${o}"/>`).join('')}</radialGradient>`
  star.innerHTML = `<svg viewBox="-50 -50 100 100"><defs>${fade('glint-haze', GLOW, [[0, .75], [.3, .38], [.65, .1], [1, 0]])}${fade('glint-ray', GLOW, [[0, .9], [.5, .6], [1, 0]])}${fade('glint-white', '#fff', [[0, 1], [.45, .95], [.8, 0]])}</defs>
    <g class="glint-big"><circle r="50" fill="url(#glint-haze)"/>
      <path class="glint-cross" fill="url(#glint-ray)" transform="rotate(45) scale(.62)" d="${STAR}"/>
      <path class="glint-ray" fill="url(#glint-ray)" d="${STAR}"/><path class="glint-white" fill="url(#glint-white)" transform="scale(.86)" d="${STAR}"/><circle class="glint-white" r="6" fill="#fff"/></g>
    <g transform="translate(25 -30)"><g class="glint-small"><path class="glint-ray" fill="url(#glint-ray)" d="${STAR}"/><path class="glint-white" fill="url(#glint-white)" transform="scale(.7)" d="${STAR}"/></g></g></svg>`
  if (!check) star.classList.add('glint-corner')
  row.classList.add('task-shine')
  check?.classList.add('has-glint')
  ;(check || row).appendChild(star)
  setTimeout(() => { star.remove(); check?.classList.remove('has-glint'); row.classList.remove('task-shine') }, SHINE)
}
