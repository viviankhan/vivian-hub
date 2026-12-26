// src/components/JumpControl.jsx
// ─────────────────────────────────────────────────────────────
// The one small button on the right for getting around a long page. App.jsx
// shows it once, and it follows whatever is being scrolled: the page, or the
// sheet or list open over it. No screen has its own.
//
// It comes up as soon as you scroll, stays while you do, and goes soon after:
//   • scrolling up, away from the top   → Scroll to top
//   • scrolling down on Today           → Jump to now
//   • once Scroll to top has arrived    → Back to where you were
//
// "Back" is there for a few seconds at the top and never while you scroll: any
// scroll of your own ends it, and up and now are all there is. It takes you to
// the same item, even if things above it got longer.
//
// On a page it has one place, on the right edge just above ⋯ and + (index.css),
// the same on every page. Over a sheet it belongs to that sheet's own list and
// stays inside the sheet. It never takes a tap from anything else: if a small
// button (a tick circle, ⋯, ×) or a message is right there, it sits a little
// higher or to the left, and if there's no clear spot it goes. While the page is
// moving it only keeps clear of what is fixed on the screen, since the rest is
// going past under it; it looks again once the scroll stops.
//
// It stays away when there is hardly anything to scroll, while you type, and
// from the page while a sheet covers it.
//
// It also keeps each page's own place: come back to a page (or reload it) and
// it is where you left it. A page you haven't scrolled opens at its top, and a
// link to a certain day or task goes there instead (openingAnItem).
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const STILL_MS = 140            // a scroll has stopped when nothing moved for this long
const IDLE_MS = 1500            // gone this long after it came up
const BACK_MS = 5000            // the way back stays a little longer the first time
const KEPT = 'bloom_page_places'
const NAMES = { top: 'Scroll to top', now: 'Jump to now', back: 'Back to where you were' }
const HIGHER = 120              // how far up it may go to be clear of something
const CONTROLS = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])'

// ── What the open page says about itself ─────────────────────
// sub: a page inside the page (a folder, a paper), with a place of its own.
// view: another look at the same page (a day, a list). The scroll stays put.
// now: how to get to now (Today only).
const PLAIN = { sub: '', view: '', now: null }
let here = PLAIN, changed = () => {}
export function useJumpPage({ sub = '', view = '', now = null, on = true }) {
  const go = useRef(now); go.current = now
  const hasNow = !!now
  useLayoutEffect(() => {
    if (!on) return
    const mine = here = { sub, view, now: hasNow ? () => go.current() : null }
    changed()
    return () => { if (here === mine) { here = PLAIN; changed() } }
  }, [on, sub, view, hasNow])
}

// Called by a link that opens a certain day, task or section: the page then
// starts from there, not from where you last left it.
let itemAt = -Infinity
export const openingAnItem = () => { itemAt = performance.now() }

// Has the screen been touched since Bloom opened? Then a reload's place is let go.
let touched = false
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'wheel', 'keydown'])
  window.addEventListener(e, () => { touched = true }, { capture: true, once: true, passive: true })

// ── Measuring. `box` is a sheet or list that scrolls itself; null is the page ──
const rootOf = (box) => box || document.querySelector('main.content') || document.body
const viewOf = (box) => {
  if (box) { const r = box.getBoundingClientRect(); return { top: r.top, left: r.left, width: r.width, height: box.clientHeight } }
  const top = Math.max(0, document.querySelector('header.header')?.getBoundingClientRect().bottom || 0)   // the title bar stays on top
  return { top, left: 0, width: document.documentElement.clientWidth, height: window.innerHeight - top }
}
const mostOf = (box) => (box ? box.scrollHeight - box.clientHeight : (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight)
// Held inside the ends, so iOS bouncing at an edge isn't a change of direction.
const at = (box) => Math.max(0, Math.min(box ? box.scrollTop : window.scrollY, mostOf(box)))
const scrollTo = (box, top, behavior) => (box || window).scrollTo({ top, behavior })
const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
const farFrom = (view) => Math.min(200, view.height / 2)

// Fixed on the screen (a sheet, the + button): the element that is, or null.
const fixedOver = (el) => { for (; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return el; return null }
// Lists and sheets count. Clock wheels, small boxes and text fields don't.
const isList = (box) => box instanceof HTMLElement && box.clientHeight >= 180 && !/^(TEXTAREA|INPUT|SELECT)$/.test(box.tagName)
  && !box.closest('.bloom-feedback-stack') && getComputedStyle(box).scrollSnapType === 'none'
const covered = (box) => {
  const v = viewOf(box)
  const el = document.elementFromPoint(v.left + v.width / 2, Math.min(window.innerHeight - 4, v.top + v.height / 2))
  if (box) return !box.isConnected || (!!el && !box.contains(el))
  const f = fixedOver(el)
  return !!f && f.offsetHeight > window.innerHeight * .5
}
const typing = () => {
  const el = document.activeElement
  const field = el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)
    || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file)$/.test(el.type)))
  const vv = window.visualViewport
  return !!field || (!!vv && vv.scale === 1 && window.innerHeight - vv.height > 120)   // the keyboard is up
}

// Would the button, here, take a tap from something else? `inside` is the sheet
// it has to stay in, or null on a page. A wide row it only touches the end of is
// fine: the row still opens from everywhere else, its middle included. How strict:
// 'clear' is off every label and name too, 'taps' may lie on words, and 'tight' is
// for a screen packed with tiles, where it may lie on the corner of a big one.
// 'moving' is mid-scroll: only what doesn't scroll away counts.
const pointed = (el) => /pointer|grab/.test(getComputedStyle(el).cursor)
const onLabel = (h, r) => {
  const box = h.getBoundingClientRect()
  return [...h.childNodes].some(n => {
    if (n.nodeType !== 3 || !n.data.trim() || (n.data.length > 80 && !h.closest(CONTROLS) && !pointed(h))) return false   // a paragraph isn't a label
    const text = document.createRange(); text.selectNodeContents(n)
    return [...text.getClientRects()].some(q => q.left < r.left + 41 && Math.min(q.right, box.right) > r.left + 3 && q.top < r.top + 41 && q.bottom > r.top + 3)
  })
}
function inTheWay(r, inside, how) {
  // The inside, and closer together all along the edge.
  const steps = [1, 5, 11, 17, 22, 27, 33, 39, 43]
  if (r.left < 0 || r.top < viewOf(null).top * !inside || r.left + 44 > window.innerWidth || r.top + 44 > window.innerHeight) return true
  const seen = new Set()
  for (const dx of steps) for (const dy of steps) {
    if ([dx, dy].every(d => d > 1 && d < 43 && d % 11)) continue
    const h = document.elementFromPoint(r.left + dx, r.top + dy)
    if (!h) return true
    if (seen.has(h)) continue
    seen.add(h)
    if (inside ? !inside.contains(h) : fixedOver(h) || h.closest('.bloom-feedback-stack, header.header')) return true
    if (how === 'moving') { if (h.closest('.layer-bar')) return true; continue }
    if (how === 'clear' && onLabel(h, r)) return true
    let c = h.closest(CONTROLS)
    if (!c && pointed(h)) for (c = h; c.parentElement && pointed(c.parentElement);) c = c.parentElement
    if (!c) continue
    const q = c.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, wide = Math.min(q.right, window.innerWidth) - q.left
    const part = (Math.min(q.right, r.left + 44) - Math.max(q.left, r.left)) * (Math.min(q.bottom, r.top + 44) - Math.max(q.top, r.top)) / (wide * q.height)
    if ((how === 'tight' ? wide <= 64 || part > .3 : wide <= 150) || (x > r.left && x < r.left + 44 && y > r.top && y < r.top + 44)) return true
  }
  return false
}
// The sheet a list is in: the biggest part around it that isn't the whole screen.
function sheetOf(box) {
  const back = fixedOver(box)
  let el = box
  if (back && back.offsetHeight >= window.innerHeight - 2 && back.offsetWidth >= window.innerWidth - 2) while (el !== back && el.parentElement !== back) el = el.parentElement
  else el = back || box
  return el
}

// ── Remembering a place: the item at the top of the view ─────
// Words are kept only as a short number, so nothing you wrote is stored twice.
const words = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim()
const sum = (s) => { let h = 5381; for (let i = 0; i < Math.min(s.length, 160); i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return h }
const textNodes = (root) => document.createTreeWalker(root, NodeFilter.SHOW_TEXT, n => (n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP))
function placeNow(box) {
  const v = viewOf(box), root = rootOf(box), y = at(box)
  // Something small enough to be one item; failing that, a long paragraph.
  for (const tallest of [.6, 2.5]) for (const down of [6, 30, 60, 100, 150, 220]) for (const across of [.5, .25, .75]) {
    if (down > v.height) break
    let el = document.elementsFromPoint(v.left + v.width * across, v.top + down).find(e => e !== root && root.contains(e) && (box || !fixedOver(e)))
    if (!el || el.getBoundingClientRect().height > v.height * tallest) continue
    while (el.parentElement !== root && el.parentElement.getBoundingClientRect().height <= v.height * .4) el = el.parentElement
    const text = words(el)
    if (text.length < 2) continue
    const first = textNodes(el).nextNode()
    return { y, el, tag: el.tagName, first: sum(words(first)), all: sum(text), from: Math.round(el.getBoundingClientRect().top - v.top) }
  }
  return { y }
}
// Where to scroll for that item now, or null when it isn't on the page.
function whereIs(place, box) {
  if (!place.tag && !place.el) return null
  const v = viewOf(box), y = box ? box.scrollTop : window.scrollY
  const goal = (el) => y + el.getBoundingClientRect().top - v.top - place.from
  const drawn = (el) => el.getClientRects().length > 0
  if (place.el?.isConnected && drawn(place.el) && sum(words(place.el)) === place.all) return goal(place.el)
  let best = null
  const w = textNodes(rootOf(box))
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (sum(words(n)) !== place.first) continue
    let el = n.parentElement
    while (el && el !== rootOf(box) && !(el.tagName === place.tag && sum(words(el)) === place.all)) el = el.parentElement
    if (!el || el === rootOf(box) || !drawn(el)) continue
    const g = goal(el)
    if (best === null || Math.abs(g - place.y) < Math.abs(best - place.y)) best = g
  }
  if (best !== null) return best
  return place.el?.isConnected && drawn(place.el) ? goal(place.el) : null
}

const readKept = () => { try { return JSON.parse(sessionStorage.getItem(KEPT)) || {} } catch { return {} } }
const keep = (all) => { try { sessionStorage.setItem(KEPT, JSON.stringify(all)) } catch { /* private mode */ } }

export default function JumpControl({ page }) {
  const [shown, setShown] = useState(null)      // { act, box, moving }
  const [version, bump] = useReducer(n => n + 1, 0)
  const button = useRef(null)
  const live = useRef(null)
  if (live.current) live.current.shown = shown
  else live.current = { kept: readKept(), open: null, area: null, back: null, landing: null, quietUntil: 0, lastScroll: 0, touchedAt: -1e9, held: false, pressed: null, next: null, settle: 0, seen: new WeakMap() }

  const hide = useCallback(() => { const s = live.current; clearTimeout(s.idle); clearTimeout(s.settle); s.next = null; s.pressed = null; setShown(null) }, [])
  // Shows it right away, and settles its place once nothing has moved for a
  // moment. Each further scroll waits again. Under a finger it stays put.
  const showWhile = useCallback((next) => {
    const s = live.current
    s.next = next
    clearTimeout(s.idle); clearTimeout(s.settle)
    // The way back is for once you have arrived, never while things move.
    if (next.act === 'back' && !s.held) setShown(null)
    else setShown(was => (was?.moving && was.act === next.act && was.box === next.box ? was : { ...next, moving: true }))
    const settle = () => {
      if (s.pressed) { s.settle = setTimeout(settle, STILL_MS); return }
      s.next = null; setShown({ ...next, moving: false }); hideSoon(next.stay)
    }
    s.settle = setTimeout(settle, STILL_MS)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const hideSoon = useCallback((ms = IDLE_MS) => {
    const s = live.current
    clearTimeout(s.idle)
    s.idle = setTimeout(() => { if (!s.held && !s.pressed) setShown(null) }, ms)
  }, [])

  // ── Landing on a remembered place ────────────────────────────
  // The page may still be filling in, so this looks again until the item is
  // there and still. It gives up as soon as you touch the screen or something
  // else scrolls. A place that never turns up leaves the page at its top.
  const stopLanding = () => { const s = live.current; clearInterval(s.landing?.timer); s.landing = null }
  const land = (box, place, glide) => {
    const s = live.current
    stopLanding()
    const job = s.landing = { box, y: null, gliding: glide, until: performance.now() + (glide ? 3500 : 4000) }
    const set = (y, how) => {
      s.quietUntil = Math.max(s.quietUntil, performance.now() + (how === 'smooth' ? 600 : 120))
      scrollTo(box, y, how); job.y = at(box)
    }
    const look = () => {
      if (s.landing !== job) return
      const t = performance.now()
      if (job.gliding && t - s.lastScroll < 140) return
      job.gliding = false
      if (box && !box.isConnected) return stopLanding()
      const spot = whereIs(place, box), most = mostOf(box)
      const y = spot !== null ? Math.max(0, Math.min(spot, most)) : most >= place.y ? place.y : null
      if (y !== null && Math.abs(at(box) - y) > 1) set(y, 'instant')
      if (spot !== null && spot <= most + 2 && !job.found) { job.found = true; job.until = Math.min(job.until, t + 1200) }
      if (t > job.until) stopLanding()
    }
    if (glide) { const spot = whereIs(place, box); s.lastScroll = performance.now(); set(Math.max(0, Math.min(spot ?? place.y, mostOf(box))), smooth()) }
    else look()
    if (s.landing === job) job.timer = setInterval(look, 150)
  }

  // ── Another page, or another part of this one ────────────────
  useLayoutEffect(() => { changed = bump; return () => { changed = () => {} } }, [])
  useLayoutEffect(() => {
    const s = live.current, area = `${page}|${here.sub}`, open = `${area}|${here.view}`
    if (open === s.open) return
    const first = s.open === null, moved = area !== s.area
    s.open = open; s.area = area; s.back = null
    clearTimeout(s.saving)
    stopLanding(); hide()
    if (!moved || (first && touched)) return
    const place = performance.now() - itemAt < 1000 ? null : s.kept[open]
    s.quietUntil = performance.now() + 120
    if (!first) scrollTo(null, 0, 'instant')
    if (place) land(null, place, false)
  }, [page, version])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = live.current
    try { window.history.scrollRestoration = 'manual' } catch { /* the browser's own, then */ }
    const save = () => {
      clearTimeout(s.saving)
      if (s.landing || !s.open) return
      const { el, ...place } = placeNow(null)
      if (place.y > 4) s.kept[s.open] = place; else delete s.kept[s.open]
      keep(s.kept)
    }
    const onScroll = (e) => {
      const box = e.target === document ? null : e.target
      if (box && !isList(box)) return
      if (s.next?.box === box) showWhile(s.next)
      const id = box || document, t = performance.now(), y = at(box), most = mostOf(box)
      s.lastScroll = t
      const was = s.seen.get(id) || { y: 0, most, travel: 0 }   // nothing starts out scrolled
      const now = { y, most, travel: 0 }
      s.seen.set(id, now)
      if (s.landing && s.landing.box === box && !s.landing.gliding && Math.abs(y - s.landing.y) > 2) stopLanding()
      if (!box && !s.landing) { clearTimeout(s.saving); s.saving = setTimeout(save, 150) }
      if (t < s.quietUntil) { s.quietUntil = Math.max(s.quietUntil, t + 160); return }
      const delta = y - was.y
      // The page itself got longer or shorter, with nobody scrolling it.
      if (!delta || (most !== was.most && t - s.touchedAt > 1000)) { now.travel = was.travel; return }
      if (s.held) return
      // Scrolling again is moving on: the way back is over.
      if (s.back?.box === box) { s.back = null; hide() }
      now.travel = delta * was.travel < 0 ? delta : was.travel + delta
      if (Math.abs(now.travel) < 12) { if (s.shown?.box === box) showWhile(s.shown); return }
      const up = now.travel < 0, view = viewOf(box)
      now.travel = 0
      const act = up ? (y > farFrom(view) ? 'top' : null) : (!box && here.now ? 'now' : null)
      if (!act || most < farFrom(view) || typing() || covered(box)) return hide()
      showWhile({ act, box })
    }
    // A finger or a wheel on the screen means you are choosing where to be.
    const mine = () => { s.quietUntil = 0; s.touchedAt = performance.now(); stopLanding() }
    const onDown = () => { save(); mine() }
    const onClick = (e) => { if (!button.current?.contains(e.target)) hide() }
    const onKey = (e) => { if (e.key === 'Escape') hide(); if (!button.current?.contains(e.target)) mine() }
    const onFocus = () => { if (typing()) hide() }
    const quiet = { capture: true, passive: true }
    document.addEventListener('scroll', onScroll, quiet)
    window.addEventListener('pointerdown', onDown, quiet)
    window.addEventListener('wheel', mine, quiet)
    window.addEventListener('touchmove', mine, quiet)
    window.addEventListener('click', onClick, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('focusin', onFocus)
    window.addEventListener('pagehide', save)
    return () => {
      document.removeEventListener('scroll', onScroll, quiet)
      window.removeEventListener('pointerdown', onDown, quiet)
      window.removeEventListener('wheel', mine, quiet)
      window.removeEventListener('touchmove', mine, quiet)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('focusin', onFocus)
      window.removeEventListener('pagehide', save)
      clearTimeout(s.idle); clearTimeout(s.settle); clearTimeout(s.saving); stopLanding()
    }
  }, [hide, showWhile])

  // ── Where it sits ────────────────────────────────────────────
  useLayoutEffect(() => {
    const el = button.current
    if (!el || !shown) return
    const { box, moving } = shown, sheet = box && sheetOf(box)
    const was = moving && el.style.left ? { left: parseFloat(el.style.left), top: parseFloat(el.style.top) } : null
    el.style.cssText = ''
    let home = el.getBoundingClientRect(), low = 0, side = home.left
    if (box) {
      // The clear end of the sheet just below the list when there is one, so it's
      // always in the same place there; otherwise the bottom right of the list.
      const b = box.getBoundingClientRect(), edge = sheet.getBoundingClientRect()
      home = { left: Math.min(b.right, window.innerWidth) - 46, top: Math.min(b.bottom, window.innerHeight) - 52 }
      low = Math.max(0, Math.min(edge.bottom, window.innerHeight) - 46 - home.top)
      side = Math.min(edge.right, window.innerWidth) - 46
      let z = 0
      for (let p = box; p && p !== document.body; p = p.parentElement) z = Number(getComputedStyle(p).zIndex) || z
      el.style.zIndex = z + 1
    }
    el.style.pointerEvents = 'none'
    // Where every row ends in a small button there's no gap to go up to, so it
    // sits just left of them. Steps in Focus end in two, so in a sheet it may go
    // further. With the layers sidebar open on Today it is in front of the white,
    // under the layer buttons, or just left of them on a short screen.
    const bar = !box && document.querySelector('.layer-bar.open')?.getBoundingClientRect()
    const across = Array.from({ length: box ? 20 : 8 }, (_, i) => home.left - 24 - 4 * i).concat(bar ? bar.left - 46 : [])
    let spot = null
    const tryAt = (left, top, how) => { if (!spot && !inTheWay({ left, top }, sheet, how)) spot = { left, top, how } }
    if (was) tryAt(was.left, was.top, 'moving')      // already up: it doesn't hop as you scroll on
    for (const how of moving ? ['moving'] : ['clear', 'taps', 'tight']) {
      if (box && low >= 50) for (const left of [home.left, side]) tryAt(left, home.top + 52, how)
      for (let up = 0; up <= HIGHER; up += 4) tryAt(home.left, home.top - up, how)
      for (let down = 4; down <= low; down += 4) tryAt(home.left, home.top + down, how)
      for (const left of across) for (let up = 0; up <= HIGHER; up += 4) tryAt(left, home.top - up, how)
    }
    el.style.pointerEvents = ''
    if (!spot && !live.current.held) return hide()
    spot ||= home
    el.dataset.spot = spot.how || ''
    Object.assign(el.style, { left: `${spot.left}px`, top: `${spot.top}px`, right: 'auto', bottom: 'auto' })
    // Looked at again while it's up, in case a message or a sheet comes over it.
    const t = setInterval(() => {
      if (live.current.pressed) return
      el.style.pointerEvents = 'none'
      const gone = covered(box) || inTheWay(spot, sheet, spot.how)
      el.style.pointerEvents = ''
      if (gone && !live.current.held) hide()
    }, 300)
    return () => clearInterval(t)
  }, [shown, hide])

  if (!shown) return null
  const { act, box } = shown
  const press = () => {
    const s = live.current
    stopLanding()
    if (act === 'top') {
      const place = placeNow(box)
      s.back = { box, place }
      s.quietUntil = performance.now() + 600
      scrollTo(box, 0, smooth())
      showWhile({ act: 'back', box, stay: BACK_MS })
      return
    }
    if (act === 'back') {
      // Kept straight away, in case you go to another page while it settles.
      if (s.back && !box) { const { el: _, ...place } = s.back.place; s.kept[s.open] = place; keep(s.kept) }
      if (s.back) land(box, s.back.place, true)
      s.back = null
    }
    else { s.quietUntil = performance.now() + 600; here.now?.() }
    // Reached with the keyboard, it stays under your fingers as the way up.
    if (s.held) { hide(); setShown({ act: 'top', box }) } else hide()
  }
  const el = (
    <button ref={button} type="button" className="jump-button" data-testid="jump-button" aria-label={NAMES[act]} title={NAMES[act]}
      onFocus={e => { live.current.held = e.currentTarget.matches(':focus-visible') }}
      onBlur={() => { live.current.held = false; hideSoon() }}
      // A tap while the page is still gliding can stop it without a click, so the
      // lift of the finger is what counts. preventDefault drops the click after it.
      onTouchStart={e => { const q = e.touches[0]; live.current.pressed = e.touches.length === 1 ? { x: q.clientX, y: q.clientY } : null }}
      onTouchCancel={() => { live.current.pressed = null }}
      onTouchEnd={e => {
        const from = live.current.pressed, q = e.changedTouches[0]
        live.current.pressed = null
        if (!from) return
        e.preventDefault()
        if (Math.hypot(q.clientX - from.x, q.clientY - from.y) < 24) press()
      }}
      onClick={press}>
      <span aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {act === 'now' ? <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></>
          : act === 'top' ? <path d="M5 10l5-5 5 5M10 5v10" /> : <path d="M5 10l5 5 5-5M10 15V5" />}
      </svg></span>
    </button>
  )
  // A sheet that shuts out the rest of the screen needs the button inside it.
  const modal = box?.closest('[aria-modal="true"]')
  return modal ? createPortal(el, modal) : el
}
