import { useEffect, useRef } from 'react'

// Drifting colour blobs, a mouse spotlight and parallax. Motion stops with "Reduce motion".
export default function Background() {
  const ref = useRef(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    let x = 0
    let y = 0
    const onMove = (e) => {
      x = e.clientX
      y = e.clientY
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const el = ref.current
        if (!el) return
        el.style.setProperty('--mx', `${x}px`)
        el.style.setProperty('--my', `${y}px`)
        el.style.setProperty('--px', (x / window.innerWidth - 0.5).toFixed(3))
        el.style.setProperty('--py', (y / window.innerHeight - 0.5).toFixed(3))
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div ref={ref} className="bg-scene" aria-hidden="true">
      <div className="bg-layer bg-layer-a">
        <span className="blob b1" /><span className="blob b3" /><span className="blob b5" />
      </div>
      <div className="bg-layer bg-layer-b">
        <span className="blob b2" /><span className="blob b4" /><span className="blob b6" />
      </div>
      <div className="bg-spotlight" />
      <div className="bg-sweep" />
    </div>
  )
}
