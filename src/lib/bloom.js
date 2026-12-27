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

// A finished task's whole box shines once when you come back to Today from Focus.
// Vivian (2026-12-26): "The box itself is supposed to have an animation not the"
// circle; "If it's the circle it's a cherry on top"; "Colors should match task
// colors". So the box lights up in the task's color, light crosses it, and it
// ends as a sparkle on the box's upper right corner. Last, a small star sits in
// the circle and fades into the done icon.
// `folds`: what stands for the task when it is folded away, nearest first. It
// waits for the row to be there and in view. Returns how to call it off.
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

// A tall, thin four-point star.
const STAR = 'M0-50C.8-6 6-1 32 0C6 1 .8 6 0 50C-.8 6-6 1-32 0C-6-1-.8-6 0-50Z'
const star = (cls) => `<svg class="shine-star ${cls}" viewBox="-50 -50 100 100"><path class="shine-haze" d="${STAR}"/><path class="shine-lit" d="${STAR}"/></svg>`

const SHINE = 2300
function shine(row) {
  if (row.classList.contains('task-shine')) return
  const check = row.querySelector('.task-check[data-state="done"]')
  const layers = [['shine-card', ''], ['shine-sweep', '<i></i>'], ['shine-corner', star('is-big') + star('is-near') + star('is-far')]].map(([cls, html]) => {
    const n = document.createElement('span')
    n.className = cls
    n.innerHTML = html
    return n
  })
  const cherry = document.createElement('span')
  cherry.className = 'shine-cherry'
  cherry.innerHTML = star('')
  for (const n of [...layers, cherry]) n.setAttribute('aria-hidden', 'true')
  row.style.setProperty('--shine', row.dataset.tint || 'var(--teal)')
  row.classList.add('task-shine')
  row.append(...layers)
  if (check) { check.classList.add('has-cherry'); check.appendChild(cherry) }
  setTimeout(() => {
    for (const n of [...layers, cherry]) n.remove()
    check?.classList.remove('has-cherry')
    row.classList.remove('task-shine')
    row.style.removeProperty('--shine')
  }, SHINE)
}
