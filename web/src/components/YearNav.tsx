import { useEffect, useMemo, useRef, useState } from 'react'

function catalogYears(counts: Map<number, number>, maxYear: number): number[] {
  const years: number[] = []
  for (const [year, count] of counts) {
    if (count > 0 && year <= maxYear) years.push(year)
  }
  years.sort((a, b) => a - b)
  return years
}

function decadesOf(years: number[]): number[] {
  const decades: number[] = []
  for (const year of years) {
    const decade = Math.floor(year / 10) * 10
    if (decades[decades.length - 1] !== decade) decades.push(decade)
  }
  return decades
}

function nearestDecade(decades: number[], decade: number): number {
  return decades.reduce((best, value) => (
    Math.abs(value - decade) < Math.abs(best - decade) ? value : best
  ))
}

function nearestYear(years: number[], year: number): number {
  return years.reduce((best, value) => (
    Math.abs(value - year) < Math.abs(best - year) ? value : best
  ))
}

/** Odd window of 1–7 decade pills that fits the row, including the arrow buttons. */
function decadeSlots(width: number): number {
  const arrows = 32 * 2 + 8 * 2
  const per = 78
  const fit = Math.max(1, Math.floor((width - arrows + 6) / per))
  const capped = Math.min(7, fit)
  const odd = capped % 2 === 0 ? capped - 1 : capped
  return Math.max(1, odd)
}

function placedStart(decades: number[], anchor: number, size: number, shift: number): number {
  const index = decades.indexOf(anchor)
  const focus = index === -1 ? 0 : index
  const max = Math.max(0, decades.length - size)
  const base = Math.min(Math.max(focus - Math.floor(size / 2), 0), max)
  return Math.min(Math.max(base + shift, 0), max)
}

export function YearNav({
  year,
  maxYear,
  counts,
  onYear,
  onEngage,
}: {
  year: number
  maxYear: number
  counts: Map<number, number>
  onYear: (year: number) => void
  onEngage: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState(5)
  const [shift, setShift] = useState(0)
  const catalog = useMemo(() => catalogYears(counts, maxYear), [counts, maxYear])
  const decades = useMemo(() => decadesOf(catalog), [catalog])
  const activeDecade = Math.floor(year / 10) * 10
  const anchor = decades.includes(activeDecade) || decades.length === 0
    ? activeDecade
    : nearestDecade(decades, activeDecade)
  const decadeKey = decades.join(',')

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const measure = () => {
      const style = getComputedStyle(node)
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
      setSlots(decadeSlots(node.clientWidth - pad))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setShift(0)
  }, [decadeKey, anchor, slots])

  const size = Math.min(slots, Math.max(decades.length, 1))
  const start = placedStart(decades, anchor, size, shift)
  const visible = decades.slice(start, start + size)
  const maxStart = Math.max(0, decades.length - size)
  const decadeYears = catalog.filter((value) => Math.floor(value / 10) * 10 === activeDecade)
  let prevYear: number | null = null
  let nextYear: number | null = null
  for (const value of catalog) {
    if (value < year) prevYear = value
    else if (value > year && nextYear == null) nextYear = value
  }

  function nudge(direction: -1 | 1) {
    setShift((current) => {
      const currentStart = placedStart(decades, anchor, size, current)
      const nextStart = Math.min(Math.max(currentStart + direction, 0), maxStart)
      const index = decades.indexOf(anchor)
      const focus = index === -1 ? 0 : index
      const base = Math.min(Math.max(focus - Math.floor(size / 2), 0), maxStart)
      return nextStart - base
    })
  }

  function chooseDecade(decade: number) {
    if (year >= decade && year < decade + 10) return
    const inDecade = catalog.filter((value) => value >= decade && value < decade + 10)
    if (inDecade.length === 0) return
    onYear(nearestYear(inDecade, year))
  }

  return (
    <div ref={rootRef} onPointerDown={onEngage} className="flex flex-col gap-2 px-3 sm:px-5">
      {counts.size > 0 && catalog.length === 0 ? (
        <p className="text-sm text-stone-300">No recordings on record for this genre.</p>
      ) : null}
      {catalog.length > 0 ? (
      <>
      <div className="flex items-center gap-2" role="group" aria-label="Jump to decade">
        <DecadeStep direction="previous" disabled={start === 0} onClick={() => nudge(-1)} />
        <div className="flex min-w-0 flex-1 justify-center gap-1.5">
          {visible.map((decade) => (
            <button
              key={decade}
              type="button"
              aria-pressed={decade === activeDecade}
              onClick={() => chooseDecade(decade)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${
                decade === activeDecade ? 'bg-white/20 text-ivory' : 'bg-black/40 text-stone-300'
              }`}
            >
              {decade}s
            </button>
          ))}
        </div>
        <DecadeStep direction="next" disabled={start >= maxStart} onClick={() => nudge(1)} />
      </div>
      <div className="flex items-center gap-2">
        <YearStep direction="previous" year={prevYear} onYear={onYear} />
        {decadeYears.length === 0 ? (
          <p className="min-w-0 flex-1 px-2 text-center text-xs text-stone-400" role="status">
            No recordings in the {activeDecade}s.
          </p>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap justify-center gap-1" role="listbox" aria-label="Years">
            {decadeYears.map((value) => {
              const count = counts.get(value)
              const selected = value === year
              return (
                <button
                  key={value}
                  id={`year-${value}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-label={`${value}, ${count} songs`}
                  onClick={() => onYear(value)}
                  className={`flex min-w-12 shrink-0 flex-col items-center rounded-xl px-2 py-1.5 text-sm tabular-nums ${
                    selected ? 'bg-amber-100 text-neutral-950' : 'bg-black/50 text-ivory'
                  }`}
                >
                  <span>{value}</span>
                  <span className={`mt-1 h-1.5 w-1.5 rounded-full ${selected ? 'bg-neutral-950' : 'bg-gold'}`} />
                </button>
              )
            })}
          </div>
        )}
        <YearStep direction="next" year={nextYear} onYear={onYear} />
      </div>
      </>
      ) : null}
    </div>
  )
}

function YearStep({
  direction,
  year,
  onYear,
}: {
  direction: 'previous' | 'next'
  year: number | null
  onYear: (year: number) => void
}) {
  const label = direction === 'previous' ? 'Previous' : 'Next'
  const text = year == null ? `${label} year is unavailable` : `${label} year with recordings, ${year}`
  return (
    <button
      type="button"
      disabled={year == null}
      aria-label={text}
      onClick={() => { if (year != null) onYear(year) }}
      className="flex shrink-0 items-center gap-1 rounded-xl border border-amber-100/40 bg-black/60 px-2.5 py-1 text-ivory disabled:cursor-not-allowed disabled:opacity-35"
    >
      {direction === 'previous' ? <Chevron direction="left" /> : null}
      <span className="flex flex-col items-start leading-tight">
        <span className="text-[10px] uppercase tracking-[0.14em] text-gold">{label}</span>
        <span className="text-sm tabular-nums">{year ?? '—'}</span>
      </span>
      {direction === 'next' ? <Chevron direction="right" /> : null}
    </button>
  )
}

function DecadeStep({
  direction,
  disabled,
  onClick,
}: {
  direction: 'previous' | 'next'
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={direction === 'previous' ? 'Earlier decades' : 'Later decades'}
      onClick={onClick}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/15 bg-black/50 text-ivory disabled:opacity-30"
    >
      <Chevron direction={direction === 'previous' ? 'left' : 'right'} />
    </button>
  )
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      {direction === 'left'
        ? <path d="M14.5 6 8.5 12l6 6" strokeLinecap="round" strokeLinejoin="round" />
        : <path d="M9.5 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}
