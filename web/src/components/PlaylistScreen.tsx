import { useQuery } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { Playback } from '../hooks/usePlayback'
import { usePlaylists } from '../hooks/usePlaylists'
import { formatClock, queueFromEntries, toQueue } from '../playback'
import type { MixPlaylist, SearchHit } from '../types'
import { TransportButtons } from './Transport'
import { Visualizer } from './Visualizer'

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
  const { controls, session, phase, progress, current, notice, playerFailed } = playback
  const { query, create, add, remove, rename, reorder, clear, removeList } = usePlaylists()
  const [name, setName] = useState('')
  const [draft, setDraft] = useState('')
  const [songQuery, setSongQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [localNotice, setLocalNotice] = useState<string | null>(null)
  const playlists = query.data?.playlists ?? []
  const active = playlists.find((list) => list.id === activeId) ?? null

  useLayoutEffect(() => {
    controls.registerSlot('full', slotRef.current)
    return () => controls.registerSlot('full', null)
  }, [controls])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(songQuery.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [songQuery])

  useEffect(() => {
    setDraft(active?.name ?? '')
    setConfirmClear(false)
    setConfirmDelete(false)
    setLocalNotice(null)
  }, [active?.id, active?.name])

  useEffect(() => {
    if (!active) return
    controls.syncPlaylist(active.id, active.name, toQueue(active.entries))
  }, [active, controls])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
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
    if (currentId == null) return
    document.getElementById(`playlist-track-${currentId}`)?.scrollIntoView({ block: 'nearest' })
  }, [currentId])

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
    || (rename.error as Error | null)?.message
    || (reorder.error as Error | null)?.message
    || (clear.error as Error | null)?.message
    || (removeList.error as Error | null)?.message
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

  const canPlay = active ? toQueue(active.entries).length > 0 : false
  const atEnd = !session || session.index >= session.tracks.length - 1
  const fraction = progress.duration > 0 ? Math.min(1, Math.max(0, progress.current / progress.duration)) : 0

  return (
    <section className="flex min-h-0 flex-1 flex-col px-3 pb-24 sm:px-5" aria-labelledby="playlist-heading">
      <div className="panel-glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/15 shadow-2xl shadow-black/40">
        <div data-player-bounds className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="flex flex-col gap-6 lg:flex-row">
            <div className="min-w-0 flex-1">
              <button type="button" className="text-sm text-stone-300 underline decoration-white/30 underline-offset-2" onClick={onBack}>
                Back to the chart
              </button>
              <p className="mt-4 text-xs uppercase tracking-[0.2em] text-gold">Playlist</p>
              <h2 id="playlist-heading" className="font-serif text-4xl text-ivory">
                {active?.name ?? 'Playlist'}
              </h2>
              {!active ? (
                <p className="mt-3 max-w-lg text-sm text-stone-300">
                  No playlist open. Name one to save it, or choose a playlist you already saved.
                </p>
              ) : null}
              {active?.note ? <p className="mt-2 max-w-lg text-sm text-stone-400">{active.note}</p> : null}

              {active ? (
                <form
                  className="mt-4 flex flex-wrap gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const next = draft.trim()
                    if (!next || next === active.name || rename.isPending) return
                    rename.mutate({ id: active.id, name: next })
                  }}
                >
                  <label htmlFor="playlist-rename" className="sr-only">Rename playlist</label>
                  <input
                    id="playlist-rename"
                    value={draft}
                    maxLength={120}
                    onChange={(event) => setDraft(event.target.value)}
                    className="min-w-0 flex-1 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || draft.trim() === active.name || rename.isPending}
                    className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory disabled:opacity-40"
                  >
                    Rename
                  </button>
                </form>
              ) : null}

              <div className="mt-4">
                <Visualizer active={phase === 'playing'} />
              </div>

              <div className="relative mt-3 aspect-video max-h-[36vh] w-full overflow-hidden rounded-2xl bg-black">
                {!session ? (
                  <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-stone-300">
                    {active ? 'Play this playlist whenever you are ready.' : 'Nothing is playing.'}
                  </p>
                ) : null}
                <div ref={slotRef} data-player-radius="all" className="absolute inset-0" />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <TransportButtons
                  phase={session ? phase : 'paused'}
                  atEnd={atEnd}
                  onPrevious={controls.previous}
                  onToggle={controls.toggle}
                  onNext={controls.next}
                />
                <p className="min-w-0 flex-1 text-sm text-stone-200">
                  {current ? (
                    <>
                      <span className="text-gold">Now playing</span>{' '}
                      <span className="font-serif text-ivory">{current.title}</span>
                      <span className="text-stone-400"> · {current.artist}</span>
                    </>
                  ) : (
                    <span className="text-stone-300">Nothing is playing.</span>
                  )}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <span className="w-10 text-xs tabular-nums text-stone-300">{formatClock(progress.current)}</span>
                <input
                  type="range"
                  min={0}
                  max={progress.duration || 0}
                  step={0.1}
                  value={Math.min(progress.current, progress.duration || 0)}
                  aria-label="Playback position"
                  aria-valuetext={`${formatClock(progress.current)} of ${formatClock(progress.duration)}`}
                  disabled={!session || progress.duration <= 0}
                  onChange={(event) => controls.seek(Number(event.target.value))}
                  className="min-w-0 flex-1 accent-amber-100 disabled:opacity-40"
                />
                <span className="w-10 text-right text-xs tabular-nums text-stone-300">{formatClock(progress.duration)}</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!active || !canPlay}
                  onClick={() => { if (active) playAt(active, 0) }}
                  className="rounded-full bg-amber-100 px-3 py-1.5 text-sm text-neutral-950 disabled:opacity-40"
                >
                  Play from the start
                </button>
                {session ? (
                  <button type="button" className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory" onClick={controls.close}>
                    Stop
                  </button>
                ) : null}
                {active ? (
                  <button
                    type="button"
                    className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory disabled:opacity-40"
                    disabled={active.entries.length === 0 || clear.isPending}
                    onClick={() => {
                      if (!confirmClear) {
                        setConfirmClear(true)
                        return
                      }
                      clear.mutate(active.id, { onSuccess: () => setConfirmClear(false) })
                    }}
                  >
                    {confirmClear ? 'Confirm clear' : 'Clear'}
                  </button>
                ) : null}
                {active ? (
                  <button
                    type="button"
                    className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory"
                    onClick={() => {
                      if (!confirmDelete) {
                        setConfirmDelete(true)
                        return
                      }
                      const id = active.id
                      removeList.mutate(id, {
                        onSuccess: () => {
                          if (session?.playlistId === id) controls.close()
                          onActiveId(null)
                          setConfirmDelete(false)
                        },
                      })
                    }}
                  >
                    {confirmDelete ? 'Confirm delete' : 'Delete'}
                  </button>
                ) : null}
              </div>
              {playerFailed ? (
                <p className="mt-3 text-sm text-rose-200" role="status">The player could not load. The playlist is still here when it does.</p>
              ) : null}
              {message ? <p className="mt-3 text-sm text-rose-200" role="alert">{message}</p> : null}
            </div>

            <div className="flex min-w-0 flex-col gap-5 lg:w-96">
              {active ? (
              <div>
                <h3 className="font-serif text-2xl text-ivory">Songs</h3>
                  <>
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
                  </>
              </div>
              ) : null}

              <div>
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
          </div>
        </div>
      </div>
    </section>
  )
}
