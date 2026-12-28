// src/lib/swipeClose.js
// ─────────────────────────────────────────────────────────────
// Closing a pop-up, the same way for all of them. swipeSheets() is called once
// (main.jsx) and finds each one as it opens, so a new one needs nothing.
//
// A clear pull down closes it, like its × or a tap outside. It isn't gone yet:
// it shrinks to a small picture in the lower left, the way a screenshot does,
// and a tap on that brings it back as it was, with what was typed in it. After a
// few seconds, or once you tap something else (checking a task off doesn't
// count), or flick the picture away, it really closes.
//
// Until then it is only hidden, still there in the page. So whatever its × does
// (for a question, not asking again) waits until it really closes. A pull on a
// question is a tap outside: it's left for later.
//
// A pull starts anywhere while the sheet is scrolled to its top, or on a header
// that stays put while the rest scrolls. One that scrolls away with the page is
// part of the scroll, so pulling on it only scrolls back up.
// Left alone: a scroll, a pull right after one (flicking back up to the top), a sideways move, two fingers, and a touch that starts
// in a text box, in something with its own scroll or drag, or inside anything
// marked data-no-swipe (an open picker). With the keyboard up, a pull only
// puts the keyboard away.
// ─────────────────────────────────────────────────────────────
const SLOP = 6          // px before it is clear which way the finger is going
const FAR = 80          // px down, at least
const REST_MS = 200     // held still this long first, it's a hold (a step being moved)
const SETTLE_MS = 400   // after the sheet last scrolled, a pull is still the scroll
const KEYBOARD = 120    // px a keyboard takes, at the very least
const STAY_MS = 8000    // how long the picture stays
const WIDE = 48         // px across the picture

const TEXT = 'input, textarea, select, [contenteditable="true"]'
const SHEETS = '.mind-sheet, .rail-sheet:not(.in-sheet), .rail-detail, .wd-card, .face-sheet, .papers-sheet, .papers-modal, .food-card, .task-sheet, .search-panel, .photo-lightbox, .db-screen:not(.slp)'
// Whether something is open that a restart would throw away (lib/notifications.js).
export const sheetOpen = () => !!document.querySelector(SHEETS)
const BEHIND = '.mind-scrim, .rail-overlay, .wd-over, .face-scrim, .papers-sheet-scrim, .task-scrim, .search-overlay'
const EXIT = '.rail-sheet-close, .sheet-x, .sleep-sheet-close, .photo-lightbox-x, .search-esc'

const keyboardUp = () => {
  const v = window.visualViewport
  return !!v && !!document.activeElement?.matches?.(TEXT) && window.innerHeight - v.height * v.scale > KEYBOARD
}
const exitOf = (el) => [...el.querySelectorAll(EXIT)].find(b => b.closest(SHEETS) === el)
const filmOf = (el) => el.parentElement?.querySelector(':scope > .rail-film')
const wholeOf = (el) => (el.matches('.food-card, .photo-lightbox, .db-screen') ? el : el.closest(BEHIND) || el)

// ── The picture in the corner ────────────────────────────────
let kept = null   // { el, whole, button, pic, timer }

const clear = () => {
  if (!kept) return null
  const was = kept
  kept = null
  clearTimeout(was.timer)
  for (const n of [was.whole, was.el]) delete n.dataset.putBy
  was.pic.remove()
  return was
}
const bringBack = () => { const was = clear(); if (was) { was.el.style.translate = ''; was.el.focus?.({ preventScroll: true }) } }
const reallyClose = () => { const was = clear(); if (was?.button.isConnected) was.button.click() }

const picture = (el) => {
  const { width, height } = el.getBoundingClientRect(), copy = el.cloneNode(true)
  // A copy doesn't carry what was typed, or what's drawn on a canvas.
  const from = el.querySelectorAll('input, textarea, select, canvas'), to = copy.querySelectorAll('input, textarea, select, canvas')
  from.forEach((f, i) => { try { if (f.tagName === 'CANVAS') { if (f.getContext('2d')) to[i].getContext('2d').drawImage(f, 0, 0); else to[i].style.display = 'none' } else if (f.type !== 'file') to[i].value = f.value } catch { /* it shows without it */ } })
  copy.dataset.putBy = ''; copy.setAttribute('inert', ''); copy.removeAttribute('role'); copy.removeAttribute('aria-modal')
  copy.querySelectorAll('[id], [data-testid], [name]').forEach(n => { if (!n.closest('svg')) { n.removeAttribute('id'); n.removeAttribute('name') } n.removeAttribute('data-testid') })
  copy.removeAttribute('data-testid')
  Object.assign(copy.style, { width: `${width}px`, height: `${height}px`, scale: `${WIDE / width}` })
  const pic = document.createElement('button')
  pic.type = 'button'; pic.className = 'put-by'; pic.dataset.testid = 'put-by'
  pic.setAttribute('aria-label', `Bring back ${el.getAttribute('aria-label') || 'what you closed'}`)
  pic.style.height = `${Math.min(76, Math.max(44, height * WIDE / width))}px`
  pic.append(copy)
  pic.addEventListener('click', bringBack)
  let x = null
  pic.addEventListener('touchstart', e => { x = e.touches[0].clientX }, { passive: true })
  pic.addEventListener('touchmove', e => { if (x == null) return; const d = Math.min(0, e.touches[0].clientX - x); pic.style.translate = `${d}px 0`; if (d < -36) { x = null; reallyClose() } }, { passive: true })
  pic.addEventListener('touchend', () => { x = null; pic.style.translate = '' })
  return pic
}

// `button` is what really closes it: the page behind a question, or its ×.
const putBy = (el, button) => {
  reallyClose()
  if (!button?.isConnected) return
  const whole = wholeOf(el), pic = picture(el)
  if (whole.contains(document.activeElement)) document.activeElement.blur()
  for (const n of [whole, el]) n.dataset.putBy = ''
  document.body.append(pic)
  kept = { el, whole, button, pic, timer: setTimeout(reallyClose, STAY_MS) }
}

// ── The pull down ────────────────────────────────────────────
// Does something between the touch and the sheet want this touch for itself?
const taken = (from, sheet) => {
  if (from.closest(TEXT) || from.closest('[data-no-swipe]')) return true
  for (let el = from; el && el !== sheet; el = el.parentElement) {
    const s = getComputedStyle(el)
    if (s.touchAction === 'none' || (s.position === 'fixed' && !el.matches(EXIT))) return true
    // Scrolled down, or a wheel of times, which is its own even at its top.
    if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && (el.scrollTop > 0 || /y|block|both/.test(s.scrollSnapType))) return true
  }
  return false
}

const watch = (el) => {
  let st = null   // { id, x, y, dy, t, on, keys }
  let scrolled = -Infinity
  el.addEventListener('scroll', (e) => { scrolled = e.timeStamp }, { capture: true, passive: true })
  const back = () => {
    if (st?.on) { el.style.transition = 'translate .2s ease'; el.style.translate = '' }
    st = null
  }
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) { back(); return }
    const p = e.touches[0], head = el.firstElementChild
    const onHeader = !!head?.contains(e.target) && getComputedStyle(head).position === 'sticky'
    st = (!onHeader && el.scrollTop > 0) || e.timeStamp - scrolled < SETTLE_MS || taken(e.target, el) ? null : { id: p.identifier, x: p.clientX, y: p.clientY, dy: 0, t: e.timeStamp, on: false, keys: keyboardUp() }
  }, { passive: true })
  el.addEventListener('touchmove', (e) => {
    if (!st) return
    const p = [...e.touches].find(q => q.identifier === st.id)
    if (!p) return
    const dx = p.clientX - st.x, dy = p.clientY - st.y
    if (!st.on) {
      if (Math.hypot(dx, dy) < SLOP) return
      // Clearly down, or it isn't ours. Not cancelable: already scrolling.
      if (dy < Math.abs(dx) * 1.5 || !e.cancelable || e.defaultPrevented || e.timeStamp - st.t > REST_MS) { st = null; return }
      st.on = true
      el.style.transition = 'none'
    }
    if (e.cancelable) e.preventDefault()
    st.dy = dy
    if (!st.keys) el.style.translate = `0 ${Math.max(0, dy)}px`
  }, { passive: false })
  el.addEventListener('touchend', () => {
    const go = !!st?.on && st.dy >= FAR, keys = st?.keys
    if (go && !keys) { st = null; el.style.transition = 'none'; el.style.translate = ''; putBy(el, filmOf(el) || exitOf(el)) }
    else { back(); if (go) document.activeElement?.blur?.() }
  })
  el.addEventListener('touchcancel', back)
}

export function swipeSheets() {
  const seen = new WeakSet()
  const look = () => {
    if (kept && !kept.el.isConnected) clear()   // it closed by itself
    document.querySelectorAll(SHEETS).forEach(el => {
      if (seen.has(el) || el.closest('.put-by')) return
      seen.add(el)
      watch(el)
      // Something else opened: in the same place, it takes over; anywhere else, the one put by is done.
      if (kept && el !== kept.el) kept.whole.contains(el) ? clear() : reallyClose()
    })
  }
  look()
  new MutationObserver(look).observe(document.body, { childList: true, subtree: true })

  let keys = false
  window.addEventListener('pointerdown', () => { keys = keyboardUp() }, true)
  window.addEventListener('click', (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || e.target.closest('.put-by')) return
    // The × of a pop-up, or the page behind it.
    let el = null, button = e.target.closest(EXIT)
    if (button) el = button.closest(SHEETS)
    else if (e.target.matches(`${BEHIND}, .rail-film`) && !e.target.matches('[data-stay]') && !(keys && e.target.matches('.food-scrim'))) {
      const inside = (e.target.matches('.rail-film') ? e.target.parentElement : e.target).querySelectorAll(SHEETS)
      el = inside.length ? inside[0] : null
      button = el && (e.target.matches('.rail-film') ? e.target : exitOf(el))
    }
    if (el && button && el !== kept?.el) { e.preventDefault(); e.stopImmediatePropagation(); putBy(el, button); return }
    if (kept && !e.target.closest('.task-check, .step-box')) reallyClose()
  }, true)
  // Bloom is being left: nothing waits.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') reallyClose() })
}
