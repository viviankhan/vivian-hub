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

import { UI_ICONS } from './iconset.js'

// What "blooms" when you finish a task depends on the active season, so the
// reward matches the current look: blossoms in spring, leaves in summer/fall,
// snow in winter, flowers for the signature Bloom. Each is a themed icon
// (from iconset.js) and the colour it is drawn in.
const SEASON_BURST = {
  bloom:  [['flower', '#E58FB0'], ['tulip', '#D96C8E'], ['poppy', '#F0A3BC'], ['flower', '#C88FD6'], ['tulip', '#F2B5C8']],
  spring: [['flower', '#E58FB0'], ['tulip', '#E07A9A'], ['sunflower', '#E8B64C'], ['flower', '#F2C14E'], ['sprout', '#6FB37A']],
  summer: [['leaf', '#4F9A63'], ['sprout', '#6FB37A'], ['clover', '#3E8A5A'], ['sunflower', '#E8B64C'], ['sun', '#F2B33D']],
  fall:   [['maple', '#D9733A'], ['leaf', '#C98A3A'], ['mushroom', '#B5654A'], ['maple', '#B8502E'], ['leaf', '#D9A441']],
  winter: [['snowflake', '#7FB3D5'], ['snowflake', '#A9C8E2'], ['sparkles', '#9DB7D8'], ['snowflake', '#6E9CC4'], ['tree', '#5E8C7A']],
}
function burstSet() {
  const s = (typeof document !== 'undefined' && document.documentElement.dataset.season) || 'bloom'
  return SEASON_BURST[s] || SEASON_BURST.bloom
}
// One icon, drawn into a span the burst animates.
function drawIcon(el, [name, color]) {
  el.style.color = color
  el.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="${UI_ICONS[name] || UI_ICONS.flower}"/></svg>`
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
  drawIcon(flower, FLOWERS[Math.floor(Math.random() * FLOWERS.length)])
  layer.appendChild(flower)

  // A ring of petals drifting outward — skipped when reduced-motion is on.
  const petalCount = reduce ? 0 : 6
  for (let i = 0; i < petalCount; i++) {
    const petal = document.createElement('span')
    petal.className = 'bloom-petal'
    drawIcon(petal, FLOWERS[(i + 1) % FLOWERS.length])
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
