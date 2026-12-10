import type { PlaybackPhase, RepeatMode } from '../playback'

export function TransportButtons({
  phase,
  atEnd,
  onPrevious,
  onToggle,
  onNext,
  large = false,
}: {
  phase: PlaybackPhase
  atEnd: boolean
  onPrevious: () => void
  onToggle: () => void
  onNext: () => void
  large?: boolean
}) {
  const playing = phase === 'playing'
  const skipClass = large
    ? 'grid h-14 w-14 place-items-center rounded-full bg-white/10 text-ivory hover:bg-white/20 disabled:opacity-40'
    : 'grid h-9 w-9 place-items-center rounded-full bg-white/10 text-ivory hover:bg-white/20 disabled:opacity-40'
  const playClass = large
    ? 'grid h-20 w-20 place-items-center rounded-full bg-amber-100 text-neutral-950'
    : 'grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-neutral-950'
  return (
    <div className={large ? 'flex items-center gap-4' : 'flex items-center gap-1'}>
      <button type="button" aria-label="Previous song" onClick={onPrevious} className={skipClass}>
        <SkipIcon direction="previous" size={large ? 22 : 16} />
      </button>
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        aria-pressed={playing}
        onClick={onToggle}
        className={playClass}
      >
        {playing ? <PauseIcon size={large ? 26 : 16} /> : <PlayIcon size={large ? 26 : 16} />}
      </button>
      <button type="button" aria-label="Next song" onClick={onNext} disabled={atEnd} className={skipClass}>
        <SkipIcon direction="next" size={large ? 22 : 16} />
      </button>
    </div>
  )
}

export function ShuffleButton({
  shuffle,
  onToggle,
  large = false,
}: {
  shuffle: boolean
  onToggle: () => void
  large?: boolean
}) {
  const box = large
    ? 'grid h-14 w-14 place-items-center rounded-full'
    : 'grid h-9 w-9 place-items-center rounded-full'
  return (
    <button
      type="button"
      aria-pressed={shuffle}
      aria-label={shuffle ? 'Shuffle is on' : 'Shuffle is off'}
      title={shuffle ? 'Shuffle is on' : 'Shuffle is off'}
      onClick={onToggle}
      className={`${box} ${shuffle ? 'bg-amber-100 text-neutral-950' : 'bg-white/10 text-ivory hover:bg-white/20'}`}
    >
      <ShuffleIcon size={large ? 22 : 16} />
    </button>
  )
}

export function RepeatButton({
  repeatMode,
  onCycle,
  large = false,
}: {
  repeatMode: RepeatMode
  onCycle: () => void
  large?: boolean
}) {
  const box = large
    ? 'grid h-14 w-14 place-items-center rounded-full'
    : 'grid h-9 w-9 place-items-center rounded-full'
  const label = repeatMode === 'one'
    ? 'Repeating this song'
    : repeatMode === 'all'
      ? 'Repeating playlist'
      : 'Repeat is off'
  return (
    <button
      type="button"
      aria-pressed={repeatMode !== 'off'}
      aria-label={label}
      title={label}
      onClick={onCycle}
      className={`${box} ${repeatMode === 'off' ? 'bg-white/10 text-ivory hover:bg-white/20' : 'bg-amber-100 text-neutral-950'}`}
    >
      <RepeatIcon size={large ? 22 : 16} one={repeatMode === 'one'} />
    </button>
  )
}

function PlayIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M4.5 2.8v10.4L13 8 4.5 2.8Z" />
    </svg>
  )
}

function PauseIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M4 2.5h2.6v11H4v-11Zm5.4 0H12v11H9.4v-11Z" />
    </svg>
  )
}

function ShuffleIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M2.4 4.4h2.1l6.8 7.2H13.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.4 11.6h2.1l2.1-2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.6 6.6 11.3 4.4h2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.4 3.1 13.6 4.4 11.4 5.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.4 10.3 13.6 11.6 11.4 12.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function RepeatIcon({ size, one }: { size: number; one: boolean }) {
  return (
    <span className="relative grid place-items-center">
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3.2 5.2h7.6a1.8 1.8 0 0 1 1.8 1.8v2.2" strokeLinecap="round" />
        <path d="M12.8 10.8H5.2a1.8 1.8 0 0 1-1.8-1.8V6.8" strokeLinecap="round" />
        <path d="M5.1 3.4 3.2 5.2l1.9 1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.9 12.6 12.8 10.8l-1.9-1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {one ? <span className="absolute text-[9px] font-semibold leading-none">1</span> : null}
    </span>
  )
}

function SkipIcon({ direction, size }: { direction: 'previous' | 'next'; size: number }) {
  const flip = direction === 'next'
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" className={flip ? '-scale-x-100' : undefined}>
      <path d="M3.2 2.6h1.8v10.8H3.2V2.6Zm2.6 5.4 6.6 4.6V3.4L5.8 8Z" />
    </svg>
  )
}
