import { useEffect, useRef } from 'react'

export type ArrowMode = 'browse' | 'songs' | 'years'

type Handlers = {
  onYear: (delta: number) => void
  onGenre: (delta: number) => void
  onSong: (delta: number) => void
  onPlaySong: () => void
  arrowMode: ArrowMode
  onSearch: () => void
  onMic: () => void
  onHeatmap: () => void
  onPlayPause?: () => void
  captureArrows: boolean
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable
}

export function useHotkeys(handlers: Handlers): void {
  const latest = useRef(handlers)
  latest.current = handlers

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      const arrows = event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'ArrowUp'
      if (arrows && !latest.current.captureArrows) return
      const mode = latest.current.arrowMode
      if (mode === 'songs' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault()
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        latest.current.onSong(event.key === 'ArrowDown' ? 1 : -1)
        return
      }
      if (mode === 'songs' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        return
      }
      if (mode === 'years' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault()
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        latest.current.onYear(1)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        latest.current.onYear(-1)
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        latest.current.onGenre(1)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        latest.current.onGenre(-1)
      } else if (event.key === 'Enter') {
        if (mode !== 'songs' || event.repeat) return
        const tag = event.target instanceof HTMLElement ? event.target.tagName : ''
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return
        event.preventDefault()
        latest.current.onPlaySong()
      } else if (event.key === '/') {
        event.preventDefault()
        latest.current.onSearch()
      } else if (event.key === 'h' || event.key === 'H') {
        latest.current.onHeatmap()
      } else if (event.key === 'm' || event.key === 'M') {
        latest.current.onMic()
      } else if (event.key === ' ' || event.key === 'Spacebar') {
        if (event.repeat) return
        const tag = event.target instanceof HTMLElement ? event.target.tagName : ''
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return
        event.preventDefault()
        latest.current.onPlayPause?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
