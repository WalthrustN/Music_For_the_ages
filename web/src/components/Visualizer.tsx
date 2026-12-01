import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

// Songs play in a cross-origin YouTube frame. The archive has no same-origin
// audio file, so an AnalyserNode cannot read this recording. The bars follow
// play, pause, and position. They are not a frequency analysis.
export function Visualizer({ playing, position }: { playing: boolean; position: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduced = usePrefersReducedMotion()
  const sample = useRef({ position, at: performance.now() })
  const seen = useRef<number | null>(null)
  if (seen.current !== position) {
    seen.current = position
    sample.current = { position, at: performance.now() }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const surface: HTMLCanvasElement = canvas
    const paint: CanvasRenderingContext2D = context
    let frame = 0
    const bars = 72

    function seconds() {
      if (!playing || reduced) return sample.current.position
      return sample.current.position + (performance.now() - sample.current.at) / 1000
    }

    function draw() {
      const width = surface.clientWidth
      const height = surface.clientHeight
      if (width < 2 || height < 2) return
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
      const nextWidth = Math.floor(width * pixelRatio)
      const nextHeight = Math.floor(height * pixelRatio)
      if (surface.width !== nextWidth || surface.height !== nextHeight) {
        surface.width = nextWidth
        surface.height = nextHeight
      }
      paint.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      paint.clearRect(0, 0, width, height)
      const time = seconds()
      const gap = 4
      const barWidth = (width - gap * (bars - 1)) / bars
      const ceiling = Math.max(8, height - 28)
      for (let index = 0; index < bars; index += 1) {
        const across = index / (bars - 1)
        const envelope = 0.22 + 0.78 * Math.sin(across * Math.PI)
        const fundamental = Math.sin(time * (0.35 + across * 1.8) + index * 0.47)
        const harmonic = Math.sin(time * (1.1 + (index % 7) * 0.33) + index * 0.2)
        const shimmer = Math.sin(time * (2.4 + (index % 5) * 0.5) + index)
        const moving = 0.18
          + 0.5 * (fundamental * 0.5 + 0.5)
          + 0.22 * (harmonic * 0.5 + 0.5)
          + 0.1 * (shimmer * 0.5 + 0.5)
        const held = 0.16 + 0.22 * (Math.sin(time * 0.15 + index * 0.47) * 0.5 + 0.5)
        const energy = playing && !reduced ? moving : held
        const level = Math.max(0.035, Math.min(1, energy * envelope))
        const barHeight = Math.max(2, level * ceiling)
        paint.fillStyle = index % 5 === 0 ? 'rgba(228, 195, 154, 0.92)' : 'rgba(244, 239, 230, 0.5)'
        paint.beginPath()
        paint.roundRect(index * (barWidth + gap), height - barHeight, Math.max(1, barWidth), barHeight, 3)
        paint.fill()
      }
    }

    try {
      const observer = new ResizeObserver(() => draw())
      observer.observe(surface)
      if (reduced || !playing) {
        draw()
        return () => observer.disconnect()
      }
      const loop = () => {
        draw()
        frame = window.requestAnimationFrame(loop)
      }
      draw()
      frame = window.requestAnimationFrame(loop)
      return () => {
        window.cancelAnimationFrame(frame)
        observer.disconnect()
      }
    } catch {
      return undefined
    }
  }, [playing, reduced, position])

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 py-4 pb-12">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Playback shape</p>
        <p id="frequency-note" className="mt-1 max-w-md text-xs leading-relaxed text-stone-300">
          These bars follow play, pause, and the play position. They are not a live frequency reading, because the song plays in a YouTube frame.
        </p>
      </div>
    </div>
  )
}
