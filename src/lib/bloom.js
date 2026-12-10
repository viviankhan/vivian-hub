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
