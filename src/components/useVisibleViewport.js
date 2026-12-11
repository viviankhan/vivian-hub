import { useEffect, useState } from 'react'

// On iOS the keyboard can shrink and pan the visible viewport while fixed
// elements still use the larger layout viewport.
export default function useVisibleViewport() {
  const [bounds, setBounds] = useState(null)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => setBounds({ top: viewport.offsetTop, height: viewport.height, bottom: 'auto' })
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  return bounds ?? undefined
}
