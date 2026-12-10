import { useLayoutEffect, useRef } from 'react'
import type { Playback } from '../hooks/usePlayback'
import type { PlayerSide } from '../settings'
import { RepeatButton, ShuffleButton, TransportButtons } from './Transport'

export function Player({
  playback,
  side,
  collapsed,
  onToggleCollapsed,
  onOpen,
}: {
  playback: Playback
  side: PlayerSide
  collapsed: boolean
  onToggleCollapsed: () => void
  onOpen: () => void
}) {
  const slotRef = useRef<HTMLDivElement>(null)
  const { controls, current, phase, session, progress, notice, playerFailed, shuffle, repeatMode, hasNext } = playback

  useLayoutEffect(() => {
    controls.registerSlot('mini', slotRef.current)
    return () => controls.registerSlot('mini', null)
  }, [controls])

  if (!current || !session) return null

  const atEnd = !hasNext
  const fraction = progress.duration > 0 ? Math.min(1, progress.current / progress.duration) : 0
  const place = side === 'right' ? 'bottom-24 right-3 sm:right-5' : 'bottom-4 left-3 sm:left-5'

  return (
    <section
      className={`fixed z-30 w-72 overflow-hidden rounded-2xl border border-white/15 bg-neutral-950/95 shadow-2xl ${place}`}
      aria-label="Now playing"
      data-player-bounds
    >
      <div className="h-0.5 bg-white/10" aria-hidden="true">
        <div className="h-full bg-gold" style={{ width: `${fraction * 100}%` }} />
      </div>
      <div className={collapsed ? 'h-0 overflow-hidden' : 'aspect-video w-full bg-black'}>
        <div ref={slotRef} data-player-radius="top" className="h-full w-full" />
      </div>
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onOpen} aria-label={`Open ${current.title}`}>
          <span className="block truncate font-serif text-ivory">{current.title}</span>
          <span className="block truncate text-xs text-stone-300">{current.artist}</span>
          {session.playlistName ? <span className="block truncate text-xs text-gold">{session.playlistName}</span> : null}
        </button>
        <TransportButtons
          phase={phase}
          atEnd={atEnd}
          onPrevious={controls.previous}
          onToggle={controls.toggle}
          onNext={controls.next}
        />
      </div>
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <div className="flex items-center gap-1">
          <ShuffleButton shuffle={shuffle} onToggle={controls.toggleShuffle} />
          <RepeatButton repeatMode={repeatMode} onCycle={controls.cycleRepeat} />
        </div>
        <div className="flex gap-3">
          <button type="button" className="text-sm text-stone-300" onClick={onToggleCollapsed}>
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
          <button type="button" className="text-sm text-stone-300" onClick={controls.close}>
            Close
          </button>
        </div>
      </div>
      {playerFailed ? <p className="px-3 pb-2 text-xs text-rose-200" role="status">The player could not load. Playback stays on this page once it does.</p> : null}
      {notice ? <p className="px-3 pb-2 text-xs text-rose-200" role="status">{notice}</p> : null}
    </section>
  )
}
