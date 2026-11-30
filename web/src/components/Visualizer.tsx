import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

// The recording plays inside a cross-origin YouTube frame, so its audio
// cannot feed an AnalyserNode. This draws a calm stand-in instead.
export function Visualizer({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const surface: HTMLCanvasElement = canvas
    const paint: CanvasRenderingContext2D = context
    let frame = 0
    const bars = 42

    function draw(time: number) {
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
      const gap = 3
      const barWidth = (width - gap * (bars - 1)) / bars
      for (let index = 0; index < bars; index += 1) {
        const envelope = 0.28 + 0.72 * Math.sin((index / (bars - 1)) * Math.PI)
        let level = 0.16 * envelope
        if (active && !reduced) {
          const wave = Math.sin(time / 320 + index * 0.42) * 0.5 + 0.5
          const flutter = Math.sin(time / 180 + index * 1.15) * 0.12
          level = Math.max(0.08, (0.18 + 0.7 * wave + flutter) * envelope)
        }
        const barHeight = Math.max(2, level * height)
        paint.fillStyle = index % 6 === 0 ? 'rgba(228, 195, 154, 0.9)' : 'rgba(244, 239, 230, 0.45)'
        paint.beginPath()
        paint.roundRect(index * (barWidth + gap), height - barHeight, Math.max(1, barWidth), barHeight, 2)
        paint.fill()
      }
    }

    try {
      if (reduced || !active) {
        draw(0)
        const observer = new ResizeObserver(() => draw(0))
        observer.observe(surface)
        return () => observer.disconnect()
      }
      const observer = new ResizeObserver(() => draw(performance.now()))
      observer.observe(surface)
      const loop = (time: number) => {
        draw(time)
        frame = window.requestAnimationFrame(loop)
      }
      frame = window.requestAnimationFrame(loop)
      return () => {
        window.cancelAnimationFrame(frame)
        observer.disconnect()
      }
    } catch {
      return undefined
    }
  }, [active, reduced])

  return <canvas ref={canvasRef} className="h-16 w-full" aria-hidden="true" />
}
