import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import { Assistant, type AssistantHandle } from './components/Assistant'
import { ChartList } from './components/ChartList'
import { Player } from './components/Player'
import { Drawer } from './components/Drawer'
import { Heatmap } from './components/Heatmap'
import { PlaylistMenu, type PendingSong } from './components/PlaylistMenu'
import { PlaylistScreen } from './components/PlaylistScreen'
import { GenrePage } from './components/GenrePage'
import { TopBar } from './components/TopBar'
import { VideoBackground } from './components/VideoBackground'
import { YearNav } from './components/YearNav'
import { useHotkeys, type ArrowMode } from './hooks/useHotkeys'
import { usePlayback } from './hooks/usePlayback'
import { usePlaylists } from './hooks/usePlaylists'
import { useSettings } from './hooks/useSettings'
import { catalogYears, queueFromEntries, rotateToSong, stationLabel, toQueue, tracksFromChart } from './playback'
import type { ChartSong, MixPlaylist, SearchHit, UiAction } from './types'

type ArchiveView = 'chart' | 'heatmap' | 'guide' | 'playlist'

const YEAR_MIN = 1490

export function App() {
  const genresQuery = useQuery({ queryKey: ['genres'], queryFn: api.genres })
  const coverageQuery = useQuery({ queryKey: ['coverage'], queryFn: api.coverage })
  const [genre, setGenre] = useState('soul')
  const [year, setYear] = useState(1972)
  const [view, setView] = useState<ArchiveView>('chart')
  const [guideSlug, setGuideSlug] = useState<string | null>(null)
  const [songId, setSongId] = useState<number | null>(null)
  const [artistId, setArtistId] = useState<number | null>(null)
  const [highlightRank, setHighlightRank] = useState<number | null>(null)
  const [arrowMode, setArrowMode] = useState<ArrowMode>('browse')
  const [cursorSongId, setCursorSongId] = useState<number | null>(null)
  const playback = usePlayback()
  const { settings, update: updateSettings } = useSettings()
  const searchRef = useRef<HTMLInputElement>(null)
  const assistantRef = useRef<AssistantHandle>(null)
  const queryClient = useQueryClient()
  const playlists = usePlaylists()
  const [playlistOpen, setPlaylistOpen] = useState(false)
  const [playlistId, setPlaylistId] = useState<number | null>(null)
  const [pendingSong, setPendingSong] = useState<PendingSong | null>(null)
  const [playlistNotice, setPlaylistNotice] = useState<string | null>(null)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [membershipOverrides, setMembershipOverrides] = useState<Map<number, boolean>>(new Map())
  const playlistInflight = useRef(new Set<number>())

  const genres = genresQuery.data?.genres ?? []
  const coverage = coverageQuery.data?.coverage ?? []
  const maxYear = coverage.reduce((max, cell) => Math.max(max, cell.year), new Date().getFullYear())
  const counts = useMemo(() => {
    const map = new Map<number, number>()
    for (const cell of coverage) {
      if (cell.genreSlug === genre) map.set(cell.year, cell.entryCount)
    }
    return map
  }, [coverage, genre])

  playback.controls.setStationCatalog((slug) => catalogYears(coverage, slug))
  playback.controls.setStationLoader(async (genreSlug, chartYear) => {
    const chart = await queryClient.fetchQuery({
      queryKey: ['chart', genreSlug, chartYear],
      queryFn: () => api.chart(genreSlug, chartYear),
    })
    return tracksFromChart(chart.songs, chartYear)
  })

  const chartQuery = useQuery({
    queryKey: ['chart', genre, year],
    queryFn: () => api.chart(genre, year),
    enabled: view === 'chart',
  })

  const genreName = genres.find((item) => item.slug === genre)?.name ?? genre
  const activePlaylist = playlists.query.data?.playlists.find((list) => list.id === playlistId) ?? null
  const playlistSongIds = useMemo(() => {
    const ids = new Set(activePlaylist?.entries.map((entry) => entry.song.id) ?? [])
    for (const [songId, on] of membershipOverrides) {
      if (on) ids.add(songId)
      else ids.delete(songId)
    }
    return ids
  }, [activePlaylist, membershipOverrides])

  useLayoutEffect(() => {
    setMembershipOverrides((current) => (current.size === 0 ? current : new Map()))
  }, [playlistId])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current))
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    playback.controls.prefetchStation()
  }, [coverageQuery.data, playback.controls])

  useEffect(() => {
    if (!activePlaylist || membershipOverrides.size === 0) return
    setMembershipOverrides((current) => {
      const next = new Map(current)
      let changed = false
      for (const [songId, on] of current) {
        const has = activePlaylist.entries.some((entry) => entry.song.id === songId)
        if (has === on) {
          next.delete(songId)
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [activePlaylist, membershipOverrides.size])

  function announce(text: string) {
    setToast({ id: Date.now(), text })
  }

  function engageSong(entry: ChartSong) {
    setArrowMode('songs')
    setCursorSongId(entry.song.id)
    setHighlightRank(null)
  }

  function moveSong(delta: number) {
    const songs = chartQuery.data?.songs ?? []
    if (songs.length === 0) return
    const index = songs.findIndex((entry) => entry.song.id === cursorSongId)
    const next = Math.max(0, Math.min(songs.length - 1, (index < 0 ? 0 : index) + delta))
    const entry = songs[next]
    if (entry) setCursorSongId(entry.song.id)
  }

  function playSelected() {
    const songs = chartQuery.data?.songs ?? []
    const entry = songs.find((item) => item.song.id === cursorSongId)
    if (entry) playEntry(entry)
  }

  function selectYear(next: number) {
    setYear(Math.min(maxYear, Math.max(YEAR_MIN, next)))
    setHighlightRank(null)
  }

  function selectGenre(slug: string) {
    setGenre(slug)
    setHighlightRank(null)
    setView((current) => (current === 'guide' ? 'chart' : current))
  }

  function openGuide(slug: string | null) {
    setGuideSlug(slug)
    setView('guide')
  }

  function openAbout() {
    if (view === 'guide' && guideSlug === genre) {
      setView('chart')
      return
    }
    openGuide(genre)
  }

  function openGenreIndex() {
    if (view === 'guide' && guideSlug === null) {
      setView('chart')
      return
    }
    openGuide(null)
  }

  function openChartAt(slug: string, nextYear: number) {
    setGenre(slug)
    setYear(Math.min(maxYear, Math.max(YEAR_MIN, nextYear)))
    setHighlightRank(null)
    setView('chart')
  }

  function beginStation(
    genreSlug: string,
    label: string,
    chartYear: number,
    songs: ChartSong[],
    start: { songId: number; title: string; artist: string; videoId: string },
  ) {
    const years = catalogYears(coverage, genreSlug)
    if (!years.includes(chartYear)) {
      years.push(chartYear)
      years.sort((left, right) => left - right)
    }
    let tracks = rotateToSong(tracksFromChart(songs, chartYear), start.songId)
    if (!tracks.some((track) => track.songId === start.songId)) {
      tracks = [{ ...start, year: chartYear }, ...tracks]
    }
    if (tracks.length === 0) return
    const index = Math.max(0, tracks.findIndex((track) => track.songId === start.songId))
    playback.controls.playTracks({
      playlistId: null,
      playlistName: stationLabel(label, tracks[index]?.year ?? chartYear),
      tracks,
      index,
      station: { genreSlug, genreName: label, years },
    })
  }

  function playEntry(entry: ChartSong) {
    const videoId = entry.song.youtubeVideoId
    if (!videoId) return
    const chart = chartQuery.data
    const start = {
      songId: entry.song.id,
      title: entry.song.title,
      artist: entry.artist.name,
      videoId,
    }
    if (!chart || chart.genre.slug !== genre) {
      playback.controls.playSingle(start)
      return
    }
    beginStation(genre, chart.genre.name, year, chart.songs, start)
  }

  function playRecording(song: { songId: number; title: string; artist: string; videoId: string | null }) {
    if (!song.videoId) {
      if (playback.current?.songId === song.songId) playback.controls.close()
      return
    }
    playback.controls.playSingle({
      songId: song.songId,
      title: song.title,
      artist: song.artist,
      videoId: song.videoId,
    })
  }

  function playPlaylistAt(playlist: MixPlaylist, entryIndex: number) {
    const queued = queueFromEntries(playlist.entries, entryIndex)
    if (!queued) {
      setPlaylistNotice('This playlist has no recordings to play.')
      setPlaylistOpen(true)
      return
    }
    playback.controls.playTracks({
      playlistId: playlist.id,
      playlistName: playlist.name,
      tracks: queued.tracks,
      index: queued.index,
    })
    setPlaylistId(playlist.id)
    setPlaylistNotice(null)
    setPlaylistOpen(false)
    setView('playlist')
  }

  function openPlaylistScreen() {
    setPlaylistOpen(false)
    setView('playlist')
  }

  function clearSongCursor() {
    setArrowMode('browse')
    setCursorSongId(null)
  }

  function addChartSong(entry: ChartSong) {
    const list = playlists.query.data?.playlists.find((item) => item.id === playlistId) ?? null
    if (!playlistId || !list) {
      setPendingSong({ songId: entry.song.id, title: entry.song.title })
      setPlaylistNotice(null)
      setPlaylistOpen(true)
      return
    }
    if (playlistInflight.current.has(entry.song.id)) return
    const onList = playlistSongIds.has(entry.song.id)
    playlistInflight.current.add(entry.song.id)
    setMembershipOverrides((current) => new Map(current).set(entry.song.id, !onList))
    const finish = () => {
      playlistInflight.current.delete(entry.song.id)
    }
    const revert = () => {
      setMembershipOverrides((current) => {
        const next = new Map(current)
        next.delete(entry.song.id)
        return next
      })
    }
    if (onList) {
      playlists.remove.mutate(
        { id: playlistId, songId: entry.song.id },
        {
          onSuccess: () => announce(`Removed “${entry.song.title}” from ${list.name}.`),
          onError: (error: Error) => {
            revert()
            announce(error.message)
          },
          onSettled: finish,
        },
      )
      return
    }
    playlists.add.mutate(
      { id: playlistId, songIds: [entry.song.id] },
      {
        onSuccess: () => announce(`Added “${entry.song.title}” to ${list.name}.`),
        onError: (error: Error) => {
          revert()
          announce(error.message)
          setPlaylistOpen(true)
        },
        onSettled: finish,
      },
    )
  }

  function openHit(hit: SearchHit) {
    setGenre(hit.genreSlug)
    setYear(hit.year)
    setHighlightRank(hit.rank)
    clearSongCursor()
    setView('chart')
    setSongId(null)
    setArtistId(null)
  }

  function applyAction(action: UiAction) {
    if (action.type === 'showChart') {
      setGenre(action.genre)
      setYear(action.year)
      setView('chart')
      setHighlightRank(action.rank ?? null)
      clearSongCursor()
    } else if (action.type === 'scrollToRank') {
      setView('chart')
      setHighlightRank(action.rank)
      clearSongCursor()
    } else if (action.type === 'showArtist') {
      setArtistId(action.artistId)
      setSongId(null)
    } else if (action.type === 'showPlaylist') {
      setPlaylistId(action.playlistId)
      setPlaylistOpen(false)
      setPlaylistNotice(null)
      setView('playlist')
      void queryClient.invalidateQueries({ queryKey: ['playlists'] })
    } else if (action.type === 'playPlaylist') {
      setPlaylistId(action.playlistId)
      setPlaylistOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['playlists'] })
      if (action.tracks.length === 0) {
        setPlaylistNotice('This playlist has no recordings to play.')
        setView('playlist')
      } else {
        setPlaylistNotice(null)
        playback.controls.playTracks({
          playlistId: action.playlistId,
          playlistName: action.name,
          tracks: action.tracks,
          index: 0,
        })
        setView('playlist')
      }
    } else if (action.type === 'playSong') {
      if (action.genre) setGenre(action.genre)
      if (action.year) setYear(Math.min(maxYear, Math.max(YEAR_MIN, action.year)))
      setHighlightRank(action.rank ?? null)
      clearSongCursor()
      setView('chart')
      setSongId(null)
      setArtistId(null)
      if (action.videoId && action.genre && action.year != null) {
        const slug = action.genre
        const chartYear = action.year
        const start = {
          songId: action.songId,
          title: action.title,
          artist: action.artist,
          videoId: action.videoId,
        }
        const label = genres.find((item) => item.slug === slug)?.name ?? slug
        void queryClient.fetchQuery({
          queryKey: ['chart', slug, chartYear],
          queryFn: () => api.chart(slug, chartYear),
        }).then((chart) => {
          beginStation(slug, chart.genre.name || label, chartYear, chart.songs, start)
        }).catch(() => {
          playback.controls.playSingle(start)
        })
      } else if (action.videoId) {
        playback.controls.playSingle({
          songId: action.songId,
          title: action.title,
          artist: action.artist,
          videoId: action.videoId,
        })
      }
    }
  }

  const keyHint = arrowMode === 'songs'
    ? '↑ ↓ move through songs · Enter plays · click a year for ← →'
    : arrowMode === 'years'
      ? '← → change year · click a song for ↑ ↓'
      : '← → change year · ↑ ↓ change genre'

  useHotkeys({
    onYear: (delta) => selectYear(year + delta),
    onGenre: (delta) => {
      if (genres.length === 0) return
      const index = genres.findIndex((item) => item.slug === genre)
      const next = genres[(index + delta + genres.length) % genres.length]
      if (next) selectGenre(next.slug)
    },
    onSong: moveSong,
    onPlaySong: playSelected,
    arrowMode: view === 'chart' ? arrowMode : 'browse',
    onSearch: () => searchRef.current?.focus(),
    onMic: () => assistantRef.current?.toggleMic(),
    onHeatmap: () => setView((current) => (current === 'heatmap' ? 'chart' : 'heatmap')),
    onPlayPause: () => playback.controls.toggle(),
    captureArrows: view !== 'guide' && view !== 'playlist',
  })

  useLayoutEffect(() => {
    playback.controls.place(view === 'playlist' && playback.session ? 'full' : playback.session ? 'mini' : 'park')
  }, [view, playback.session, playback.controls])

  return (
    <div className="relative h-dvh overflow-hidden text-ivory">
      <a href={view === 'guide' ? '#guide-heading' : view === 'playlist' ? '#playlist-heading' : '#chart-heading'} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-3 focus:rounded-full focus:bg-amber-100 focus:px-3 focus:py-2 focus:text-neutral-950">
        {view === 'guide' ? 'Skip to genres' : view === 'playlist' ? 'Skip to playlist' : 'Skip to chart'}
      </a>
      <VideoBackground genre={genre} />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/45 to-black/80" />
      <div className={`relative flex h-full min-h-0 flex-col ${view === 'playlist' ? 'gap-2' : 'gap-3'}`}>
        <div className="relative z-40 shrink-0">
        {genresQuery.isError ? (
          <p className="m-4 rounded-2xl bg-neutral-950/80 p-4" role="alert">
            {(genresQuery.error as Error).message}
          </p>
        ) : (
          <TopBar
            genres={genres}
            genre={genre}
            view={view}
            searchRef={searchRef}
            onGenre={selectGenre}
            onToggleHeatmap={() => setView((current) => (current === 'heatmap' ? 'chart' : 'heatmap'))}
            guideSlug={guideSlug}
            onOpenAbout={openAbout}
            onOpenGenres={openGenreIndex}
            onPick={openHit}
            settings={settings}
            onSettings={updateSettings}
            onBack={() => setView('chart')}
            playlist={(
              <PlaylistMenu
                open={playlistOpen}
                onOpenChange={setPlaylistOpen}
                activeId={playlistId}
                onActiveId={setPlaylistId}
                genres={genres}
                pending={pendingSong}
                onPendingHandled={() => setPendingSong(null)}
                notice={playlistNotice}
                onPlayList={playPlaylistAt}
                onOpenScreen={openPlaylistScreen}
                screenOpen={view === 'playlist'}
                onStop={() => playback.controls.close()}
                playbackActive={playback.session != null}
                onDeleted={(id) => {
                  if (playback.session?.playlistId === id) playback.controls.close()
                }}
                onRenamed={(playlist) => {
                  playback.controls.syncPlaylist(playlist.id, playlist.name, toQueue(playlist.entries))
                }}
                onStatus={announce}
              />
            )}
          />
        )}
        </div>
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3">
        {view === 'heatmap' ? (
          coverageQuery.isError ? (
            <p className="px-5" role="alert">{(coverageQuery.error as Error).message}</p>
          ) : (
            <Heatmap
              genres={genres}
              cells={coverage}
              genre={genre}
              year={year}
              onSelect={(slug, nextYear) => {
                setGenre(slug)
                setYear(nextYear)
                setHighlightRank(null)
                setView('chart')
              }}
            />
          )
        ) : view === 'guide' ? (
          <GenrePage slug={guideSlug} year={year} onOpenGuide={openGuide} onOpenChart={openChartAt} />
        ) : view === 'playlist' ? (
          <PlaylistScreen
            activeId={playlistId}
            onActiveId={setPlaylistId}
            playback={playback}
            onBack={() => setView('chart')}
          />
        ) : (
          <>
            <YearNav
              year={year}
              maxYear={maxYear}
              counts={counts}
              onYear={selectYear}
              onEngage={() => setArrowMode((mode) => (mode === 'browse' ? 'browse' : 'years'))}
            />
            <div className="flex min-h-0 flex-1 flex-col px-3 pb-24 sm:px-5">
              <ChartList
                genreName={genreName}
                year={year}
                chart={chartQuery.data}
                isLoading={chartQuery.isLoading}
                isError={chartQuery.isError}
                error={chartQuery.error as Error | null}
                onRetry={() => { void chartQuery.refetch() }}
                highlightRank={highlightRank}
                cursorSongId={arrowMode === 'songs' ? cursorSongId : null}
                playlistIds={playlistSongIds}
                keyHint={keyHint}
                onOpenSong={(id) => { setSongId(id); setArtistId(null) }}
                onOpenArtist={(id) => { setArtistId(id); setSongId(null) }}
                onPlay={playEntry}
                onAdd={addChartSong}
                onFocusSong={engageSong}
              />
            </div>
          </>
        )}
        <p className="sr-only">
          {view === 'chart'
            ? `Keyboard shortcuts: ${keyHint}. Slash focuses search, m toggles the microphone, h toggles coverage, space plays or pauses.`
            : 'Keyboard shortcuts: slash focuses search, m toggles the microphone, h toggles coverage, space plays or pauses.'}
        </p>
        {view === 'chart' || playback.session || view === 'playlist' ? null : (
          <p className="pointer-events-none absolute bottom-3 left-3 hidden text-[11px] tracking-wide text-stone-300 sm:block">
            ← → year · ↑ ↓ genre · / search · m mic · h coverage
          </p>
        )}
        {toast ? (
          <p
            role="status"
            className="fixed top-16 right-3 z-50 max-w-sm rounded-full border border-amber-100/50 bg-neutral-950/95 px-4 py-2 text-sm text-ivory shadow-2xl sm:right-5"
          >
            {toast.text}
          </p>
        ) : null}
        </div>
      </div>
      <Drawer
        songId={songId}
        artistId={artistId}
        onClose={() => { setSongId(null); setArtistId(null) }}
        onOpenArtist={(id) => { setArtistId(id); setSongId(null) }}
        onOpenChart={(slug, nextYear, rank) => {
          setGenre(slug)
          setYear(nextYear)
          setHighlightRank(rank)
          setView('chart')
        }}
        onPlay={playRecording}
      />
      <div ref={playback.controls.bindHost} className="yt-shell pointer-events-none fixed top-0 left-0 z-30 h-0 w-0 overflow-hidden" />
      {playback.session && view !== 'playlist' ? (
        <Player
          playback={playback}
          side={settings.playerSide}
          collapsed={settings.playerCollapsed}
          onToggleCollapsed={() => updateSettings({ playerCollapsed: !settings.playerCollapsed })}
          onOpen={() => {
            if (playback.session?.playlistId) setPlaylistId(playback.session.playlistId)
            setView('playlist')
          }}
        />
      ) : null}
      <Assistant handleRef={assistantRef} onAction={applyAction} onPick={openHit} />
    </div>
  )
}
