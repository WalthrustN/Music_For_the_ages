import type { PlaybackPhase } from '../playback'

export function TransportButtons({
  phase,
  atEnd,
  onPrevious,
  onToggle,
  onNext,
}: {
  phase: PlaybackPhase
  atEnd: boolean
  onPrevious: () => void
  onToggle: () => void
  onNext: () => void
}) {
  const playing = phase === 'playing'
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="Previous song"
        onClick={onPrevious}
        className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-ivory hover:bg-white/20"
      >
        <SkipIcon direction="previous" />
      </button>
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        aria-pressed={playing}
        onClick={onToggle}
        className="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-neutral-950"
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <button
        type="button"
        aria-label="Next song"
        onClick={onNext}
        disabled={atEnd}
        className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-ivory hover:bg-white/20 disabled:opacity-40"
      >
        <SkipIcon direction="next" />
      </button>
    </div>
  )
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M4 2.5h2.6v11H4v-11Zm5.4 0H12v11H9.4v-11Z" />
    </svg>
  )
}

function SkipIcon({ direction }: { direction: 'previous' | 'next' }) {
  const flip = direction === 'previous'
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" className={flip ? '-scale-x-100' : undefined}>
      <path d="M3.2 2.6h1.8v10.8H3.2V2.6Zm2.6 5.4 6.6 4.6V3.4L5.8 8Z" />
    </svg>
  )
}
