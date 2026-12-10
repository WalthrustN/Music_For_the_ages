import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../api'
import { usePlaylists } from '../hooks/usePlaylists'
import type { Genre, MixPlaylist, SearchHit } from '../types'

export type PendingSong = { songId: number; title: string }

export function PlaylistMenu({
  open,
  onOpenChange,
  activeId,
  onActiveId,
  genres,
  pending,
  onPendingHandled,
  notice,
  onPlayList,
  onOpenScreen,
  screenOpen,
  onStop,
  playbackActive,
  onDeleted,
  onRenamed,
  onStatus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeId: number | null
  onActiveId: (id: number | null) => void
  genres: Genre[]
  pending: PendingSong | null
  onPendingHandled: () => void
  notice: string | null
  onPlayList: (playlist: MixPlaylist, entryIndex: number) => void
  onOpenScreen: () => void
  screenOpen: boolean
  onStop: () => void
  playbackActive: boolean
  onDeleted: (id: number) => void
  onRenamed: (playlist: MixPlaylist) => void
  onStatus: (message: string) => void
}) {
  const panelId = useId()
  const fieldId = useId()
  const listboxId = useId()
  const sent = useRef<string | null>(null)
  const { query, create, add, remove, random, removeList, rename, clear } = usePlaylists()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameEditing, setRenameEditing] = useState(false)
  const renameHold = useRef<string | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [count, setCount] = useState(12)
  const [songQuery, setSongQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const playlists = query.data?.playlists ?? []
  const active = playlists.find((list) => list.id === activeId) ?? null

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(songQuery.trim()), 200)
    return () => window.clearTimeout(timer)
  }, [songQuery])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  useEffect(() => {
    setConfirming(false)
    setConfirmClear(false)
    setRenameEditing(false)
    renameHold.current = null
  }, [activeId])

  useEffect(() => {
    if (renameEditing) return
    const hold = renameHold.current
    if (hold != null && hold !== active?.name) {
      setRenameDraft(hold)
      return
    }
    renameHold.current = null
    setRenameDraft(active?.name ?? '')
  }, [active?.id, active?.name, renameEditing])

  useEffect(() => {
    if (!open) {
      setEditing(false)
      setListOpen(false)
      setConfirming(false)
      setConfirmClear(false)
    }
  }, [open])

  useEffect(() => {
    if (editing) return
    const list = playlists.find((item) => item.id === activeId)
    setDraft(list?.name ?? '')
  }, [activeId, playlists, editing])

  const pendingKey = pending && active ? `${active.id}:${pending.songId}` : null
  useEffect(() => {
    if (!pendingKey || !pending || !active) {
      sent.current = null
      return
    }
    if (sent.current === pendingKey) return
    sent.current = pendingKey
    const title = pending.title
    const playlistName = active.name
    add.mutate(
      { id: active.id, songIds: [pending.songId] },
      {
        onSuccess: () => onStatus(`Added “${title}” to ${playlistName}.`),
        onSettled: () => onPendingHandled(),
      },
    )
  }, [pendingKey, pending, active, add, onPendingHandled, onStatus])

  const search = useQuery({
    queryKey: ['playlist-search', debounced],
    queryFn: () => api.search({ q: debounced, limit: 6 }),
    enabled: open && debounced.length > 0 && active != null,
  })

  const seen = new Set<number>()
  const hits = (search.data?.results ?? []).filter((hit) => {
    if (seen.has(hit.songId)) return false
    seen.add(hit.songId)
    return true
  })

  const message = notice
    || (create.error as Error | null)?.message
    || (add.error as Error | null)?.message
    || (random.error as Error | null)?.message
    || (remove.error as Error | null)?.message
    || (removeList.error as Error | null)?.message
    || (rename.error as Error | null)?.message
    || (clear.error as Error | null)?.message
    || (query.error as Error | null)?.message
    || null

  function choose(id: number) {
    onActiveId(id)
    setSongQuery('')
  }

  function existingByName(text: string) {
    const trimmed = text.trim()
    if (!trimmed) return null
    const matches = playlists.filter((list) => list.name === trimmed)
    return matches.find((list) => list.id === activeId) ?? matches[0] ?? null
  }

  function pickList(list: MixPlaylist) {
    setDraft(list.name)
    setEditing(false)
    setListOpen(false)
    choose(list.id)
  }

  function openNamed() {
    const trimmed = draft.trim()
    if (!trimmed || create.isPending) return
    const existing = existingByName(trimmed)
    if (existing) {
      setDraft(existing.name)
      setEditing(false)
      setListOpen(false)
      onActiveId(existing.id)
      onOpenScreen()
      return
    }
    create.mutate(trimmed, {
      onSuccess: (result) => {
        setDraft(result.playlist.name)
        setEditing(false)
        setListOpen(false)
        onActiveId(result.playlist.id)
        onOpenScreen()
      },
    })
  }

  const suggestionQuery = editing ? draft.trim().toLowerCase() : ''
  const suggestions = playlists.filter((list) => (
    suggestionQuery.length === 0 || list.name.toLowerCase().includes(suggestionQuery)
  ))

  function submitRename(event: { preventDefault: () => void }) {
    event.preventDefault()
    if (!active || rename.isPending) return
    const next = renameDraft.trim()
    if (!next || next === active.name) return
    rename.mutate(
      { id: active.id, name: next },
      {
        onSuccess: (result) => {
          renameHold.current = result.playlist.name
          setRenameDraft(result.playlist.name)
          setRenameEditing(false)
          onRenamed(result.playlist)
        },
      },
    )
  }

  function addHit(hit: SearchHit) {
    if (!active || add.isPending) return
    add.mutate(
      { id: active.id, songIds: [hit.songId] },
      { onSuccess: () => setSongQuery('') },
    )
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
        className={`max-w-36 truncate rounded-full border px-3 py-1.5 text-sm ${
          open || active || screenOpen
            ? 'border-amber-100 bg-amber-100 text-neutral-950'
            : 'border-white/20 bg-black/50 text-ivory hover:bg-black/70'
        }`}
      >
        {active ? active.name : 'Playlist'}
      </button>
      {open ? (
        <div
          id={panelId}
          className="scroll-thin absolute left-0 top-12 z-40 max-h-[min(32rem,calc(100dvh-6rem))] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-white/15 bg-neutral-950/95 p-3 shadow-2xl"
        >
          <form
            className="flex items-start gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              openNamed()
            }}
          >
            <div className="min-w-0 flex-1">
              <label htmlFor={fieldId} className="sr-only">Choose or name a playlist</label>
              <input
                id={fieldId}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={listOpen && playlists.length > 0}
                aria-controls={listboxId}
                value={draft}
                placeholder="Choose or name a playlist"
                autoComplete="off"
                onChange={(event) => {
                  setDraft(event.target.value)
                  setEditing(true)
                  setListOpen(true)
                }}
                onFocus={() => setListOpen(true)}
                onClick={() => setListOpen(true)}
                onBlur={() => setListOpen(false)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  openNamed()
                }}
                className="w-full rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory placeholder:text-stone-400"
              />
              {listOpen && playlists.length > 0 ? (
                <ul
                  id={listboxId}
                  role="listbox"
                  aria-label="Saved playlists"
                  className="mt-1 max-h-36 overflow-y-auto rounded-xl border border-white/15 bg-black/40 p-1"
                >
                  {suggestions.length === 0 ? (
                    <li className="px-2 py-1.5 text-xs text-stone-400">No saved playlist with that name. Open creates it.</li>
                  ) : suggestions.map((list) => (
                    <li key={list.id} role="option" aria-selected={list.id === activeId}>
                      <button
                        type="button"
                        className={`block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/10 ${
                          list.id === activeId ? 'bg-white/10 text-ivory' : 'text-ivory'
                        }`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => pickList(list)}
                      >
                        {list.name} <span className="text-stone-400">({list.entryCount})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={!draft.trim() || create.isPending}
              className="shrink-0 whitespace-nowrap rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory disabled:opacity-40"
            >
              {create.isPending ? 'Opening…' : 'Open playlist'}
            </button>
          </form>

          {playlists.length === 0 ? (
            <p className="mt-3 text-xs text-stone-400">Name a playlist and open it, or add songs from the chart.</p>
          ) : null}

          {pending && !active ? (
            <p className="mt-2 text-xs text-gold">“{pending.title}” is waiting for a playlist.</p>
          ) : null}
          {active?.note ? <p className="mt-2 truncate text-xs text-stone-400">{active.note}</p> : null}

          {active ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!active.entries.some((entry) => entry.song.youtubeVideoId)}
                onClick={() => onPlayList(active, 0)}
                className="rounded-full bg-amber-100 px-3 py-1 text-sm text-neutral-950 disabled:opacity-40"
              >
                Play from the start
              </button>
              {playbackActive ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="rounded-full border border-white/20 px-3 py-1 text-sm text-ivory"
                >
                  Stop
                </button>
              ) : null}
              <button
                type="button"
                disabled={active.entries.length === 0 || clear.isPending}
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true)
                    setConfirming(false)
                    return
                  }
                  clear.mutate(active.id, { onSuccess: () => setConfirmClear(false) })
                }}
                className="rounded-full border border-white/20 px-3 py-1 text-sm text-ivory disabled:opacity-40"
              >
                {confirmClear ? 'Confirm clear' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirming) {
                    setConfirming(true)
                    setConfirmClear(false)
                    return
                  }
                  const id = active.id
                  removeList.mutate(id, {
                    onSuccess: () => {
                      setEditing(false)
                      setConfirming(false)
                      onDeleted(id)
                      onActiveId(null)
                    },
                  })
                }}
                className="rounded-full border border-white/20 px-3 py-1 text-sm text-ivory"
              >
                {confirming ? 'Confirm delete' : 'Delete'}
              </button>
            </div>
          ) : null}

          {active ? (
            <form className="mt-2 flex gap-2 border-t border-white/10 pt-2" onSubmit={submitRename}>
              <label htmlFor="playlist-rename" className="sr-only">Rename playlist</label>
              <input
                id="playlist-rename"
                value={renameDraft}
                maxLength={120}
                onChange={(event) => {
                  setRenameDraft(event.target.value)
                  setRenameEditing(true)
                }}
                className="min-w-0 flex-1 rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory"
              />
              <button
                type="submit"
                disabled={!renameDraft.trim() || renameDraft.trim() === active.name || rename.isPending}
                className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-ivory disabled:opacity-40"
              >
                Rename
              </button>
            </form>
          ) : null}

          {active ? (
            <>
              <label htmlFor="playlist-song" className="sr-only">Search the archive to add a song</label>
              <input
                id="playlist-song"
                value={songQuery}
                onChange={(event) => setSongQuery(event.target.value)}
                placeholder="Add a song from the archive"
                className="mt-2 w-full rounded-full border border-white/20 bg-black/40 px-3 py-1.5 text-sm text-ivory placeholder:text-stone-400"
              />
              {debounced.length > 0 ? (
                <ul className="mt-1 max-h-28 overflow-y-auto rounded-xl bg-white/5" aria-label="Songs to add">
                  {search.isFetching ? <li className="px-2 py-1.5 text-xs text-stone-300">Searching…</li> : null}
                  {!search.isFetching && hits.length === 0 ? <li className="px-2 py-1.5 text-xs text-stone-300">No songs match.</li> : null}
                  {hits.map((hit) => (
                    <li key={hit.songId}>
                      <button
                        type="button"
                        className="block w-full truncate px-2 py-1.5 text-left text-sm hover:bg-white/10"
                        onClick={() => addHit(hit)}
                      >
                        {hit.title} <span className="text-stone-400">· {hit.artistName}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <ul className="mt-2 max-h-36 space-y-0.5 overflow-y-auto" aria-label={`${active.name} songs`}>
                {active.entries.length === 0 ? <li className="text-xs text-stone-400">Nothing on this playlist yet.</li> : null}
                {active.entries.map((entry, index) => (
                  <li key={entry.song.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm text-ivory hover:text-gold disabled:text-stone-500"
                      disabled={!entry.song.youtubeVideoId}
                      onClick={() => onPlayList(active, index)}
                    >
                      {entry.song.title}
                      <span className="text-stone-400"> · {entry.artist.name}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${entry.song.title}`}
                      className="grid h-6 w-6 shrink-0 place-items-center text-stone-400 hover:text-ivory"
                      onClick={() => remove.mutate({ id: active.id, songId: entry.song.id })}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <fieldset className="mt-3 border-t border-white/10 pt-3">
            <legend className="text-xs uppercase tracking-[0.16em] text-gold">Random from the archive</legend>
            <div className="mt-2 flex flex-wrap gap-1">
              {genres.map((genre) => {
                const selected = picked.includes(genre.slug)
                return (
                  <button
                    key={genre.slug}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPicked((current) => (
                      selected ? current.filter((slug) => slug !== genre.slug) : [...current, genre.slug]
                    ))}
                    className={`rounded-full px-2 py-1 text-xs ${
                      selected ? 'bg-amber-100 text-neutral-950' : 'bg-white/10 text-ivory'
                    }`}
                  >
                    {genre.name}
                  </button>
                )
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <label htmlFor="playlist-count" className="text-xs text-stone-300">Songs</label>
              <input
                id="playlist-count"
                type="number"
                min={1}
                max={40}
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
                className="w-14 rounded-lg border border-white/20 bg-black/40 px-2 py-1 text-sm text-ivory"
              />
              <button
                type="button"
                disabled={picked.length === 0 || random.isPending}
                onClick={() => {
                  const nextCount = Math.min(40, Math.max(1, count || 12))
                  random.mutate(
                    { name: editing && draft.trim() ? draft.trim() : undefined, genres: picked, count: nextCount },
                    {
                      onSuccess: (result) => {
                        setEditing(false)
                        onActiveId(result.playlist.id)
                      },
                    },
                  )
                }}
                className="rounded-full border border-white/20 px-3 py-1 text-sm text-ivory disabled:opacity-40"
              >
                {random.isPending ? 'Drawing…' : 'Make'}
              </button>
            </div>
          </fieldset>
          {message ? <p className="mt-2 text-xs text-rose-200" role="alert">{message}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
