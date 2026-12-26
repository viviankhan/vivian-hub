// src/components/PagePlace.jsx
// ─────────────────────────────────────────────────────────────
// Keeps each page's own place: come back to a page (or reload it) and it is
// where you left it, at the same item even if things above it got longer. A page
// you haven't scrolled opens at its top, and a link to a certain day or task
// goes there instead (openingAnItem). Nothing here is drawn on the screen; the
// button on Today that shows while you scroll is TimelineJump.jsx.
// ─────────────────────────────────────────────────────────────
import { useEffect, useLayoutEffect, useReducer, useRef } from 'react'

const KEPT = 'bloom_page_places'

// ── What the open page says about itself ─────────────────────
// sub: a page inside the page (a folder, a paper), with a place of its own.
// view: another look at the same page (a day, a list). The scroll stays put.
const PLAIN = { sub: '', view: '' }
let here = PLAIN, changed = () => {}
export function usePagePlace({ sub = '', view = '', on = true }) {
  useLayoutEffect(() => {
    if (!on) return
    const mine = here = { sub, view }
    changed()
    return () => { if (here === mine) { here = PLAIN; changed() } }
  }, [on, sub, view])
}

// Called by a link that opens a certain day, task or section: the page then
// starts from there, not from where you last left it.
let itemAt = -Infinity
export const openingAnItem = () => { itemAt = performance.now() }

// Has the screen been touched since Bloom opened? Then a reload's place is let go.
let touched = false
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'wheel', 'keydown'])
  window.addEventListener(e, () => { touched = true }, { capture: true, once: true, passive: true })

// ── Measuring ────────────────────────────────────────────────
const rootOf = () => document.querySelector('main.content') || document.body
const viewOf = () => {
  const top = Math.max(0, document.querySelector('header.header')?.getBoundingClientRect().bottom || 0)   // the title bar stays on top
  return { top, width: document.documentElement.clientWidth, height: window.innerHeight - top }
}
const mostOf = () => (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight
// Held inside the ends, so iOS bouncing at an edge isn't a place.
const at = () => Math.max(0, Math.min(window.scrollY, mostOf()))
const fixedOver = (el) => { for (; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return el; return null }

// ── Remembering a place: the item at the top of the view ─────
// Words are kept only as a short number, so nothing you wrote is stored twice.
const words = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim()
const sum = (s) => { let h = 5381; for (let i = 0; i < Math.min(s.length, 160); i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return h }
const textNodes = (root) => document.createTreeWalker(root, NodeFilter.SHOW_TEXT, n => (n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP))
function placeNow() {
  const v = viewOf(), root = rootOf(), y = at()
  // Something small enough to be one item; failing that, a long paragraph.
  for (const tallest of [.6, 2.5]) for (const down of [6, 30, 60, 100, 150, 220]) for (const across of [.5, .25, .75]) {
    if (down > v.height) break
    let el = document.elementsFromPoint(v.width * across, v.top + down).find(e => e !== root && root.contains(e) && !fixedOver(e))
    if (!el || el.getBoundingClientRect().height > v.height * tallest) continue
    while (el.parentElement !== root && el.parentElement.getBoundingClientRect().height <= v.height * .4) el = el.parentElement
    const text = words(el)
    if (text.length < 2) continue
    const first = textNodes(el).nextNode()
    return { y, tag: el.tagName, first: sum(words(first)), all: sum(text), from: Math.round(el.getBoundingClientRect().top - v.top) }
  }
  return { y }
}
// Where to scroll for that item now, or null when it isn't on the page.
function whereIs(place) {
  if (!place.tag) return null
  const v = viewOf(), root = rootOf()
  let best = null
  const w = textNodes(root)
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (sum(words(n)) !== place.first) continue
    let el = n.parentElement
    while (el && el !== root && !(el.tagName === place.tag && sum(words(el)) === place.all)) el = el.parentElement
    if (!el || el === root || !el.getClientRects().length) continue
    const g = window.scrollY + el.getBoundingClientRect().top - v.top - place.from
    if (best === null || Math.abs(g - place.y) < Math.abs(best - place.y)) best = g
  }
  return best
}

const readKept = () => { try { return JSON.parse(sessionStorage.getItem(KEPT)) || {} } catch { return {} } }
const keep = (all) => { try { sessionStorage.setItem(KEPT, JSON.stringify(all)) } catch { /* private mode */ } }

export default function PagePlace({ page }) {
  const [version, bump] = useReducer(n => n + 1, 0)
  const live = useRef(null)
  live.current ||= { kept: readKept(), open: null, area: null, landing: null }

  // ── Landing on a remembered place ────────────────────────────
  // The page may still be filling in, so this looks again until the item is
  // there and still. It gives up as soon as you touch the screen or something
  // else scrolls. A place that never turns up leaves the page at its top.
  const stopLanding = () => { const s = live.current; clearInterval(s.landing?.timer); s.landing = null }
  const land = (place) => {
    const s = live.current
    stopLanding()
    const job = s.landing = { y: null, until: performance.now() + 4000 }
    const look = () => {
      if (s.landing !== job) return
      const t = performance.now(), spot = whereIs(place), most = mostOf()
      const y = spot !== null ? Math.max(0, Math.min(spot, most)) : most >= place.y ? place.y : null
      if (y !== null && Math.abs(at() - y) > 1) { window.scrollTo({ top: y, behavior: 'instant' }); job.y = at() }
      if (spot !== null && spot <= most + 2 && !job.found) { job.found = true; job.until = Math.min(job.until, t + 1200) }
      if (t > job.until) stopLanding()
    }
    look()
    if (s.landing === job) job.timer = setInterval(look, 150)
  }

  // ── Another page, or another part of this one ────────────────
  useLayoutEffect(() => { changed = bump; return () => { changed = () => {} } }, [])
  useLayoutEffect(() => {
    const s = live.current, area = `${page}|${here.sub}`, open = `${area}|${here.view}`
    if (open === s.open) return
    const first = s.open === null, moved = area !== s.area
    s.open = open; s.area = area
    clearTimeout(s.saving)
    stopLanding()
    if (!moved || (first && touched)) return
    const place = performance.now() - itemAt < 1000 ? null : s.kept[open]
    if (!first) window.scrollTo({ top: 0, behavior: 'instant' })
    if (place) land(place)
  }, [page, version])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = live.current
    try { window.history.scrollRestoration = 'manual' } catch { /* the browser's own, then */ }
    const save = () => {
      clearTimeout(s.saving)
      if (s.landing || !s.open) return
      const place = placeNow()
      if (place.y > 4) s.kept[s.open] = place; else delete s.kept[s.open]
      keep(s.kept)
    }
    const onScroll = () => {
      if (s.landing && s.landing.y !== null && Math.abs(at() - s.landing.y) > 2) stopLanding()
      if (!s.landing) { clearTimeout(s.saving); s.saving = setTimeout(save, 150) }
    }
    // A finger or a wheel on the screen means you are choosing where to be.
    const onDown = () => { save(); stopLanding() }
    const quiet = { capture: true, passive: true }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointerdown', onDown, quiet)
    window.addEventListener('wheel', stopLanding, quiet)
    window.addEventListener('touchmove', stopLanding, quiet)
    window.addEventListener('keydown', stopLanding, true)
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointerdown', onDown, quiet)
      window.removeEventListener('wheel', stopLanding, quiet)
      window.removeEventListener('touchmove', stopLanding, quiet)
      window.removeEventListener('keydown', stopLanding, true)
      window.removeEventListener('pagehide', save)
      clearTimeout(s.saving); stopLanding()
    }
  }, [])

  return null
}
