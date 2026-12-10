import { useQuery } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { api } from '../api'
import type { Playback, PlaybackProgress } from '../hooks/usePlayback'
import { usePlaylists } from '../hooks/usePlaylists'
import { formatClock, queueFromEntries, toQueue, type PlaybackPhase, type QueueTrack, type RepeatMode } from '../playback'
import type { MixPlaylist, SearchHit } from '../types'
import { RepeatButton, ShuffleButton, TransportButtons } from './Transport'
import { Visualizer } from './Visualizer'

type StageMode = 'video' | 'frequencies' | 'now'

const STAGE_MODES: { id: StageMode; label: string }[] = [
  { id: 'video', label: 'Video' },
  { id: 'frequencies', label: 'Frequencies' },
  { id: 'now', label: 'Now playing' },
]

export function PlaylistScreen({
  activeId,
  onActiveId,
  playback,
  onBack,
}: {
  activeId: number | null
  onActiveId: (id: number | null) => void
  playback: Playback
  onBack: () => void
}) {
  const slotRef = useRef<HTMLDivElement>(null)
  const { controls, session, phase, progress, current, notice, playerFailed, shuffle, repeatMode, hasNext } = playback
  const { query, create, add, remove, reorder } = usePlaylists()
  const [name, setName] = useState('')
  const [songQuery, setSongQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [localNotice, setLocalNotice] = useState<string | null>(null)
  const [mode, setMode] = useState<StageMode>('video')
  const [songsOpen, setSongsOpen] = useState(false)
  const playlists = query.data?.playlists ?? []
  const active = playlists.find((list) => list.id === activeId) ?? null

  useLayoutEffect(() => {
    controls.registerSlot('full', slotRef.current)
    return () => controls.registerSlot('full', null)
  }, [controls])

  useLayoutEffect(() => {
    controls.place(session ? 'full' : 'park')
  }, [controls, mode, session])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(songQuery.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [songQuery])

  useEffect(() => {
    setLocalNotice(null)
  }, [active?.id])

  useEffect(() => {
    if (!active) return
    controls.syncPlaylist(active.id, active.name, toQueue(active.entries))
  }, [active, controls])

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return
      }
      onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  const playingHere = session?.playlistId != null && session.playlistId === active?.id
  const currentId = playingHere ? current?.songId ?? null : null

  useEffect(() => {
    if (!songsOpen || currentId == null) return
    document.getElementById(`playlist-track-${currentId}`)?.scrollIntoView({ block: 'nearest' })
  }, [currentId, songsOpen])

  const search = useQuery({
    queryKey: ['playlist-search', debounced],
    queryFn: () => api.search({ q: debounced, limit: 6 }),
    enabled: debounced.length > 0 && active != null,
  })
  const seen = new Set<number>()
  const hits = (search.data?.results ?? []).filter((hit) => {
    if (seen.has(hit.songId)) return false
    seen.add(hit.songId)
    return true
  })

  const message = localNotice
    || notice
    || (create.error as Error | null)?.message
    || (add.error as Error | null)?.message
    || (remove.error as Error | null)?.message
    || (reorder.error as Error | null)?.message
    || (query.error as Error | null)?.message
    || null

  function playAt(list: MixPlaylist, index: number) {
    const queued = queueFromEntries(list.entries, index)
    if (!queued) {
      setLocalNotice('This playlist has no recordings to play.')
      return
    }
    setLocalNotice(null)
    controls.playTracks({
      playlistId: list.id,
      playlistName: list.name,
      tracks: queued.tracks,
      index: queued.index,
    })
  }

  function onToggle() {
    if (session) {
      controls.toggle()
      return
    }
    if (active) playAt(active, 0)
  }

  function addHit(list: MixPlaylist, hit: SearchHit) {
    if (add.isPending) return
    add.mutate(
      { id: list.id, songIds: [hit.songId] },
      { onSuccess: () => setSongQuery('') },
    )
  }

  function move(index: number, delta: number) {
    if (!active || reorder.isPending) return
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= active.entries.length) return
    const songIds = active.entries.map((entry) => entry.song.id)
    const [songId] = songIds.splice(index, 1)
    if (songId == null) return
    songIds.splice(nextIndex, 0, songId)
    reorder.mutate({ id: active.id, songIds })
  }

  function onModeKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const order = STAGE_MODES.map((item) => item.id)
    const index = order.indexOf(mode)
    const delta = event.key === 'ArrowRight' ? 1 : -1
    const next = order[(index + delta + order.length) % order.length]
    if (!next) return
    setMode(next)
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus()
  }

  const atEnd = !session || !hasNext
  const upcoming = playingHere ? playback.upNext : hintedSongs(active, session, false)
  const positionLabel = playingHere && session
    ? `${session.index + 1} of ${session.tracks.length}`
    : active
      ? `${active.entryCount} ${active.entryCount === 1 ? 'song' : 'songs'}`
      : null

  return (
    <section className="flex min-h-0 flex-1 flex-col px-3 pb-20 sm:px-5" aria-labelledby="playlist-heading">
      <h2 id="playlist-heading" className="sr-only">{active ? `${active.name} playlist` : 'Playlist'}</h2>
      <div className="panel-glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/15 shadow-2xl shadow-black/40 lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div
              role="radiogroup"
              aria-label="Display"
              className="flex rounded-full bg-black/50 p-0.5"
              onKeyDown={onModeKey}
            >
              {STAGE_MODES.map((item) => {
                const selected = mode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    data-mode={item.id}
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setMode(item.id)}
                    className={`rounded-full px-3 py-1 text-sm ${
                      selected ? 'bg-amber-100 text-neutral-950' : 'text-ivory hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              aria-expanded={songsOpen}
              aria-controls="playlist-songs"
              aria-label={songsOpen ? 'Hide songs' : 'Show songs'}
              onClick={() => setSongsOpen((open) => !open)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                songsOpen
                  ? 'border-amber-100 bg-amber-100 text-neutral-950'
                  : 'border-white/20 bg-black/50 text-ivory hover:bg-black/70'
              }`}
            >
              {songsOpen ? 'Hide songs' : 'Songs'}
            </button>
          </div>

          <div className="relative min-h-0 flex-1 bg-black" data-player-bounds>
            <div
              ref={slotRef}
              data-player-radius="all"
              data-player-parked={mode === 'video' ? undefined : 'true'}
              className="absolute inset-0"
            />
            {mode === 'video' && !session ? (
              <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-stone-300">
                {active ? 'Play this playlist whenever you are ready.' : 'Choose a playlist to fill this screen.'}
              </p>
            ) : null}
            {mode === 'frequencies' ? (
              <Visualizer playing={phase === 'playing'} position={progress.current} />
            ) : null}
            {mode === 'now' ? (
              <NowPlaying
                playlistName={active?.name ?? session?.playlistName ?? null}
                note={active?.note ?? null}
                positionLabel={positionLabel}
                title={current?.title ?? null}
                artist={current?.artist ?? null}
                idleCopy={active ? 'Play this playlist whenever you are ready.' : 'Choose a playlist to fill this screen.'}
                phase={session ? phase : 'paused'}
                atEnd={atEnd}
                progress={progress}
                upcomingLabel={playingHere ? 'Coming up' : 'On this playlist'}
                upcoming={upcoming}
                onPrevious={controls.previous}
                onToggle={onToggle}
                onNext={controls.next}
                onSeek={controls.seek}
                shuffle={shuffle}
                repeatMode={repeatMode}
                onShuffle={controls.toggleShuffle}
                onRepeat={controls.cycleRepeat}
                onPlay={(songId) => {
                  if (!active) return
                  const index = active.entries.findIndex((entry) => entry.song.id === songId)
                  if (index >= 0) playAt(active, index)
                }}
              />
            ) : null}
          </div>

          {mode === 'now' ? null : (
            <div className="flex flex-wrap items-center gap-3 border-t border-white/10 bg-black/55 px-3 py-2.5 sm:px-4">
              <div className="flex items-center gap-1">
                <ShuffleButton shuffle={shuffle} onToggle={controls.toggleShuffle} />
                <TransportButtons
                  phase={session ? phase : 'paused'}
                  atEnd={atEnd}
                  onPrevious={controls.previous}
                  onToggle={onToggle}
                  onNext={controls.next}
                />
                <RepeatButton repeatMode={repeatMode} onCycle={controls.cycleRepeat} />
              </div>
              <p className="min-w-0 max-w-full flex-[1_1_12rem] truncate text-sm text-stone-200">
                {current ? (
                  <>
                    <span className="font-serif text-ivory">{current.title}</span>
                    <span className="text-stone-400"> · {current.artist}</span>
                  </>
                ) : (
                  <span className="text-stone-300">Nothing is playing.</span>
                )}
              </p>
              <Seek
                current={progress.current}
                duration={progress.duration}
                disabled={!session || progress.duration <= 0}
                onSeek={controls.seek}
              />
            </div>
          )}
          {playerFailed ? (
            <p className="px-4 py-2 text-sm text-rose-200" role="status">The player could not load. The playlist is still here when it does.</p>
          ) : null}
          {message ? <p className="px-4 py-2 text-sm text-rose-200" role="alert">{message}</p> : null}
        </div>

        {songsOpen ? (
          <aside id="playlist-songs" className="flex max-h-[46%] min-h-0 w-full shrink-0 flex-col border-t border-white/10 lg:max-h-none lg:w-96 lg:border-t-0 lg:border-l">
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">
              {active ? (
                <div>
                  <h3 className="font-serif text-2xl text-ivory">Songs</h3>
                  {active.note ? <p className="mt-1 text-sm text-stone-400">{active.note}</p> : null}
                  <ul className="mt-3 space-y-1" aria-label={`${active.name} songs`}>
                    {active.entries.length === 0 ? (
                      <li className="text-sm text-stone-300">Nothing on this playlist yet. Add a song from the chart, or search the archive below.</li>
                    ) : null}
                    {active.entries.map((entry, index) => {
                      const currentRow = entry.song.id === currentId
                      const playable = entry.song.youtubeVideoId != null
                      return (
                        <li
                          key={entry.song.id}
                          id={`playlist-track-${entry.song.id}`}
                          className={`flex items-center gap-1 rounded-2xl px-2 py-1.5 ${
                            currentRow ? 'bg-amber-200/20 ring-1 ring-amber-200/80' : 'hover:bg-white/5'
                          }`}
                          aria-current={currentRow ? 'true' : undefined}
                        >
                          <span className="w-8 shrink-0 font-serif tabular-nums text-gold">{String(index + 1).padStart(2, '0')}</span>
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            disabled={!playable}
                            onClick={() => playAt(active, index)}
                          >
                            <span className="block truncate font-serif text-ivory">{entry.song.title}</span>
                            <span className="block truncate text-xs text-stone-300">
                              {entry.artist.name}
                              {currentRow ? <span className="text-gold"> · Now playing</span> : null}
                              {!playable ? <span> · No recording</span> : null}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${entry.song.title} up`}
                            disabled={index === 0 || reorder.isPending}
                            onClick={() => move(index, -1)}
                            className="shrink-0 text-xs text-stone-300 disabled:opacity-30"
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${entry.song.title} down`}
                            disabled={index === active.entries.length - 1 || reorder.isPending}
                            onClick={() => move(index, 1)}
                            className="shrink-0 text-xs text-stone-300 disabled:opacity-30"
                          >
                            Down
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${entry.song.title}`}
                            onClick={() => remove.mutate({ id: active.id, songId: entry.song.id })}
                            className="grid h-7 w-7 shrink-0 place-items-center text-stone-300 hover:text-ivory"
                          >
                            ×
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <label htmlFor="playlist-screen-song" className="sr-only">Search the archive to add a song</label>
                  <input
                    id="playlist-screen-song"
                    value={songQuery}
                    onChange={(event) => setSongQuery(event.target.value)}
                    placeholder="Add a song from the archive"
                    className="mt-3 w-full rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory placeholder:text-stone-400"
                  />
                  {debounced.length > 0 ? (
                    <ul className="mt-1 max-h-36 overflow-y-auto rounded-xl bg-white/5" aria-label="Songs to add">
                      {search.isFetching ? <li className="px-2 py-1.5 text-xs text-stone-300">Searching…</li> : null}
                      {!search.isFetching && hits.length === 0 ? <li className="px-2 py-1.5 text-xs text-stone-300">No songs match.</li> : null}
                      {hits.map((hit) => (
                        <li key={hit.songId}>
                          <button
                            type="button"
                            className="block w-full truncate px-2 py-1.5 text-left text-sm hover:bg-white/10"
                            onClick={() => addHit(active, hit)}
                          >
                            {hit.title} <span className="text-stone-400">· {hit.artistName}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-stone-300">No playlist open. Name one below, or choose a playlist you already saved.</p>
              )}

              <div className="mt-6">
                <h3 className="font-serif text-2xl text-ivory">Saved</h3>
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const next = name.trim()
                    if (!next || create.isPending) return
                    create.mutate(next, {
                      onSuccess: (result) => {
                        setName('')
                        onActiveId(result.playlist.id)
                      },
                    })
                  }}
                >
                  <label htmlFor="playlist-screen-name" className="sr-only">New playlist</label>
                  <input
                    id="playlist-screen-name"
                    value={name}
                    maxLength={120}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="New playlist"
                    className="min-w-0 flex-1 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory"
                  />
                  <button type="submit" className="rounded-full bg-amber-100 px-3 py-1.5 text-sm text-neutral-950">Save</button>
                </form>
                {playlists.length === 0 ? (
                  <p className="mt-3 text-sm text-stone-300">No saved playlists yet.</p>
                ) : (
                  <ul className="mt-3 space-y-1" aria-label="Saved playlists">
                    {playlists.map((list) => {
                      const selected = list.id === active?.id
                      return (
                        <li key={list.id}>
                          <button
                            type="button"
                            aria-current={selected ? 'true' : undefined}
                            onClick={() => onActiveId(list.id)}
                            className={`flex w-full items-baseline justify-between gap-3 rounded-xl px-2 py-2 text-left ${
                              selected ? 'bg-amber-200/20 text-ivory' : 'hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate font-serif">{list.name}</span>
                            <span className="shrink-0 text-xs text-stone-400">{list.entryCount}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </section>
  )
}

function hintedSongs(
  active: MixPlaylist | null,
  session: Playback['session'],
  playingHere: boolean,
): QueueTrack[] {
  if (playingHere && session) return session.tracks.slice(session.index + 1, session.index + 5)
  if (!active) return []
  return toQueue(active.entries).slice(0, 4)
}

function Seek({
  current,
  duration,
  disabled,
  onSeek,
  className,
}: {
  current: number
  duration: number
  disabled: boolean
  onSeek: (seconds: number) => void
  className?: string
}) {
  return (
    <div className={className ?? 'flex min-w-[12rem] flex-1 items-center gap-3'}>
      <span className="w-10 shrink-0 text-xs tabular-nums text-stone-300">{formatClock(current)}</span>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(current, duration || 0)}
        aria-label="Playback position"
        aria-valuetext={`${formatClock(current)} of ${formatClock(duration)}`}
        disabled={disabled}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="min-w-0 flex-1 accent-amber-100 disabled:opacity-40"
      />
      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-stone-300">{formatClock(duration)}</span>
    </div>
  )
}

function NowPlaying({
  playlistName,
  note,
  positionLabel,
  title,
  artist,
  idleCopy,
  phase,
  atEnd,
  progress,
  upcomingLabel,
  upcoming,
  onPrevious,
  onToggle,
  onNext,
  onSeek,
  onPlay,
  shuffle,
  repeatMode,
  onShuffle,
  onRepeat,
}: {
  playlistName: string | null
  note: string | null
  positionLabel: string | null
  title: string | null
  artist: string | null
  idleCopy: string
  phase: PlaybackPhase
  atEnd: boolean
  progress: PlaybackProgress
  upcomingLabel: string
  upcoming: QueueTrack[]
  onPrevious: () => void
  onToggle: () => void
  onNext: () => void
  onSeek: (seconds: number) => void
  onPlay: (songId: number) => void
  shuffle: boolean
  repeatMode: RepeatMode
  onShuffle: () => void
  onRepeat: () => void
}) {
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(228,195,154,0.18),transparent_62%)]" />
      <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-6 text-center">
        <p className="font-serif text-sm tracking-[0.12em] text-gold">{playlistName ?? 'Playlist'}</p>
        {positionLabel ? <p className="mt-2 font-serif tabular-nums text-stone-300">{positionLabel}</p> : null}
        <p className="mt-3 max-w-4xl text-balance font-serif text-[clamp(2.2rem,5vw,4.25rem)] leading-[0.95] text-ivory">
          {title ?? 'Nothing is playing'}
        </p>
        <p className="mt-3 max-w-xl text-lg text-stone-300">{artist ?? idleCopy}</p>
        {note ? <p className="mt-2 max-w-xl text-sm text-stone-400">{note}</p> : null}
        <div className="mt-6 flex items-center gap-4">
          <ShuffleButton large shuffle={shuffle} onToggle={onShuffle} />
          <TransportButtons large phase={phase} atEnd={atEnd} onPrevious={onPrevious} onToggle={onToggle} onNext={onNext} />
          <RepeatButton large repeatMode={repeatMode} onCycle={onRepeat} />
        </div>
        <Seek
          className="mt-5 flex w-full max-w-xl items-center gap-3"
          current={progress.current}
          duration={progress.duration}
          disabled={progress.duration <= 0 || title == null}
          onSeek={onSeek}
        />
        {upcoming.length > 0 ? (
          <div className="mt-6 w-full max-w-xl text-left">
            <p className="text-xs uppercase tracking-[0.18em] text-gold">{upcomingLabel}</p>
            <ul className="mt-2" aria-label={upcomingLabel}>
              {upcoming.map((track) => (
                <li key={track.uid ?? `${track.songId}-${track.year ?? 'track'}-${track.videoId}`}>
                  <button
                    type="button"
                    className="flex w-full items-baseline justify-between gap-4 rounded-2xl px-2 py-2 text-left hover:bg-white/10"
                    onClick={() => onPlay(track.songId)}
                  >
                    <span className="truncate font-serif text-lg text-ivory">{track.title}</span>
                    <span className="shrink-0 text-sm text-stone-400">{track.artist}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  )
}
