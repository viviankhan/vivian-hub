// src/lib/aboveKeys.js
// Tapping a box partway down a page: the phone leaves it right above the
// keyboard, under its own bar of arrows, where the words can't be seen. This
// moves the page so the box sits just under Bloom's title bar instead.
// It follows the keyboard while it opens, and stops as soon as the page is touched.

// How far the page has to move. `top` is the box's, `bars` the bottoms of what stays above it, `seen` where the visible screen starts.
export const moveBy = (top, bars, seen = 0) => Math.round(top - Math.max(seen, 0, ...bars) - 10)

let stopLast = null
export function aboveKeys(box, alsoAbove = '') {
  if (!box || !window.matchMedia?.('(pointer: coarse)').matches) return   // no keyboard comes up on a computer
  stopLast?.()
  const view = window.visualViewport
  const place = () => {
    if (!box.isConnected) return
    const bars = [...document.querySelectorAll(['header.header', alsoAbove].filter(Boolean).join(','))]
    // Where each one is once the page has moved: a bar that sticks is under the one before it.
    let under = 0
    for (const bar of bars) under = bar.matches('header.header') ? bar.offsetHeight : under + 6 + bar.offsetHeight
    const by = moveBy(box.getBoundingClientRect().top, [under], view?.offsetTop || 0)
    if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: 'instant' })
  }
  const timers = [60, 350, 700].map(ms => setTimeout(place, ms))
  const end = setTimeout(() => stop(), 1000)
  const stop = () => {
    timers.forEach(clearTimeout); clearTimeout(end)
    view?.removeEventListener('resize', place)
    window.removeEventListener('touchstart', stop)
    stopLast = null
  }
  view?.addEventListener('resize', place)
  window.addEventListener('touchstart', stop, { passive: true })
  stopLast = stop
}
