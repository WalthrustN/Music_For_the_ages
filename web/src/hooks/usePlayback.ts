import { useEffect, useMemo, useRef, useState } from 'react'
import {
  RESTART_AFTER_SECONDS,
  playOrder,
  sameQueue,
  shouldPrefetchNextYear,
  shuffledAfter,
  stationLabel,
  stationYearCandidates,
  stepSongId,
  type PlaybackPhase,
  type PlaybackSession,
  type PlaybackStation,
  type QueueTrack,
  type RepeatMode,
} from '../playback'
import {
  loadYouTubeIframeApi,
  YT_CUED,
  YT_ENDED,
  YT_PAUSED,
  YT_PLAYING,
  type YouTubePlayer,
} from '../youtube-player'

export type PlaybackProgress = { current: number; duration: number }

export type PlayTracksInput = {
  playlistId: number | null
  playlistName: string | null
  tracks: QueueTrack[]
  index: number
  station?: PlaybackStation | null
}

export type StationLoader = (genreSlug: string, year: number) => Promise<QueueTrack[]>
export type StationCatalog = (genreSlug: string) => number[]

type SlotName = 'mini' | 'full'

export type PlaybackControls = {
  playSingle: (track: QueueTrack) => void
  playTracks: (input: PlayTracksInput) => void
  toggle: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  close: () => void
  cycleRepeat: () => void
  toggleShuffle: () => void
  syncPlaylist: (playlistId: number, playlistName: string, tracks: QueueTrack[]) => void
  setStationLoader: (loader: StationLoader) => void
  setStationCatalog: (catalog: StationCatalog) => void
  prefetchStation: () => void
  registerSlot: (name: SlotName, element: HTMLElement | null) => void
  place: (where: SlotName | 'park') => void
  bindHost: (element: HTMLDivElement | null) => void
}

export type Playback = {
  session: PlaybackSession | null
  phase: PlaybackPhase
  progress: PlaybackProgress
  notice: string | null
  current: QueueTrack | null
  playerFailed: boolean
  repeatMode: RepeatMode
  shuffle: boolean
  hasNext: boolean
  upNext: QueueTrack[]
  controls: PlaybackControls
}

export function usePlayback(): Playback {
  const [session, setSession] = useState<PlaybackSession | null>(null)
  const [phase, setPhase] = useState<PlaybackPhase>('idle')
  const [progress, setProgress] = useState<PlaybackProgress>({ current: 0, duration: 0 })
  const [notice, setNotice] = useState<string | null>(null)
  const [playerFailed, setPlayerFailed] = useState(false)
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off')
  const [shuffle, setShuffle] = useState(false)
  const [placed, setPlaced] = useState<SlotName | 'park'>('park')
  const [frameKey, setFrameKey] = useState(0)
  const [hostReady, setHostReady] = useState(false)

  const sessionRef = useRef<PlaybackSession | null>(null)
  const playerRef = useRef<YouTubePlayer | null>(null)
  const readyRef = useRef(false)
  const wantedRef = useRef<string | null>(null)
  const loadedRef = useRef<string | null>(null)
  const endedFor = useRef<string | null>(null)
  const advancing = useRef(false)
  const errorSkips = useRef(0)
  const repeatRef = useRef<RepeatMode>('off')
  const shuffleRef = useRef(false)
  const shuffleOrder = useRef<number[]>([])
  const stepRef = useRef<(delta: 1 | -1) => number | null>(() => null)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const slots = useRef<Record<SlotName, HTMLElement | null>>({ mini: null, full: null })
  const destinationRef = useRef<SlotName | 'park'>('park')
  const life = useRef(0)
  const uidRef = useRef(1)
  const stationGen = useRef(0)
  const inflight = useRef<Promise<void> | null>(null)
  const continuing = useRef(false)
  const loaderRef = useRef<StationLoader | null>(null)
  const catalogRef = useRef<StationCatalog | null>(null)
  const exhaustedTail = useRef<string | null>(null)
  const aheadRef = useRef<(force: boolean) => Promise<void>>(async () => {})
  const continueRef = useRef<() => void>(() => {})
  const handlers = useRef({
    onState: (_state: number) => {},
    onError: () => {},
    play: (_videoId: string, _force: boolean) => {},
  })
  handlers.current = { onState, onError: handleError, play: playVideoId }

  function commit(next: PlaybackSession | null) {
    sessionRef.current = next
    setSession(next)
  }

  function readProgress() {
    const player = playerRef.current
    if (!player || !readyRef.current) return
    try {
      const current = player.getCurrentTime() || 0
      const duration = player.getDuration() || 0
      setProgress((previous) => (
        Math.abs(previous.current - current) < 0.25 && Math.abs(previous.duration - duration) < 0.25
          ? previous
          : { current, duration }
      ))
    } catch {
      // The player can reject calls before the first video is cued.
    }
  }

  function playVideoId(videoId: string, force: boolean) {
    wantedRef.current = videoId
    const player = playerRef.current
    if (!player || !readyRef.current) return
    if (!force && loadedRef.current === videoId) {
      try {
        player.playVideo()
      } catch {
        // Ignore until the frame is ready.
      }
      return
    }
    loadedRef.current = videoId
    try {
      player.loadVideoById(videoId)
    } catch {
      // Ignore until the frame is ready.
    }
  }

  function stamp(tracks: QueueTrack[]): QueueTrack[] {
    return tracks.map((track) => ({ ...track, uid: uidRef.current++ }))
  }

  function trackKey(track: QueueTrack): number {
    return track.uid ?? track.songId
  }

  function yearsFor(station: PlaybackStation): number[] {
    const live = catalogRef.current?.(station.genreSlug) ?? []
    if (live.length === 0) return station.years
    return [...new Set([...station.years, ...live])].sort((left, right) => left - right)
  }

  function labeled(session: PlaybackSession, index: number): PlaybackSession {
    if (!session.station) return { ...session, index }
    const year = session.tracks[index]?.year
    return { ...session, index, playlistName: stationLabel(session.station.genreName, year) }
  }

  function go(index: number) {
    const current = sessionRef.current
    if (!current) return
    const nextIndex = Math.max(0, Math.min(index, current.tracks.length - 1))
    const next = labeled(current, nextIndex)
    commit(next)
    setPhase('playing')
    const track = next.tracks[nextIndex]
    if (track) playVideoId(track.videoId, true)
    if (next.station) void aheadRef.current(false)
  }

  async function loadAhead(gen: number, force: boolean) {
    const loader = loaderRef.current
    let session = sessionRef.current
    if (!loader || !session?.station) return
    const years = yearsFor(session.station)
    if (!force && !shouldPrefetchNextYear(years, session.tracks, session.index)) return
    const lastYear = session.tracks[session.tracks.length - 1]?.year
    if (lastYear == null) return
    const mark = `${session.station.genreSlug}:${lastYear}:${session.tracks.length}:${years.length}`
    if (!force && exhaustedTail.current === mark) return
    const candidates = stationYearCandidates(years, lastYear, force)
    for (const year of candidates) {
      let loaded: QueueTrack[]
      try {
        loaded = await loader(session.station.genreSlug, year)
      } catch {
        if (force && stationGen.current === gen) setNotice('The next year could not be loaded.')
        return
      }
      if (stationGen.current !== gen) return
      session = sessionRef.current
      if (!session?.station) return
      if (loaded.length === 0) continue
      const stamped = stamp(loaded.map((track) => ({ ...track, year: track.year ?? year })))
      commit({ ...session, tracks: [...session.tracks, ...stamped] })
      return
    }
    if (!force) exhaustedTail.current = mark
  }

  async function ensureAhead(force: boolean) {
    if (inflight.current) {
      if (!force) return
      await inflight.current
    }
    const gen = stationGen.current
    if (!sessionRef.current?.station || stationGen.current !== gen) return
    const job = loadAhead(gen, force)
    inflight.current = job
    try {
      await job
    } finally {
      if (inflight.current === job) inflight.current = null
    }
  }

  async function continueForward() {
    if (continuing.current) return
    continuing.current = true
    advancing.current = true
    const gen = stationGen.current
    try {
      if (inflight.current) await inflight.current
      if (stationGen.current !== gen) return
      let nextIndex = stepRef.current(1)
      if (nextIndex == null) {
        await ensureAhead(true)
        if (stationGen.current !== gen) return
        nextIndex = stepRef.current(1)
      }
      if (nextIndex != null) go(nextIndex)
      else {
        setNotice('No further recordings in this genre.')
        setPhase('ended')
      }
    } finally {
      continuing.current = false
      window.setTimeout(() => {
        advancing.current = false
      }, 700)
    }
  }

  function handleEnded() {
    if (advancing.current) return
    const currentSession = sessionRef.current
    if (!currentSession) return
    const current = currentSession.tracks[currentSession.index]
    if (!current) return
    let reported = ''
    try {
      reported = playerRef.current?.getVideoData()?.video_id ?? ''
    } catch {
      reported = ''
    }
    if (reported && reported !== current.videoId) return
    const key = `${currentSession.index}:${current.videoId}`
    if (endedFor.current === key) return
    endedFor.current = key
    if (repeatRef.current === 'one') {
      advancing.current = true
      setPhase('playing')
      playVideoId(current.videoId, true)
      window.setTimeout(() => {
        advancing.current = false
      }, 700)
      return
    }
    const nextIndex = stepRef.current(1)
    if (nextIndex != null) {
      advancing.current = true
      go(nextIndex)
      window.setTimeout(() => {
        advancing.current = false
      }, 700)
      return
    }
    if (currentSession.station) {
      void continueForward()
      return
    }
    setPhase('ended')
    try {
      playerRef.current?.pauseVideo()
    } catch {
      // The video has already finished.
    }
    readProgress()
  }

  function handleError() {
    const currentSession = sessionRef.current
    if (!currentSession) return
    errorSkips.current += 1
    const nextIndex = stepRef.current(1)
    const blocked = nextIndex == null || nextIndex === currentSession.index || errorSkips.current > currentSession.tracks.length
    if (!blocked && nextIndex != null) {
      setNotice('That recording cannot be played here. Starting the next song.')
      go(nextIndex)
      return
    }
    if (currentSession.station && errorSkips.current <= currentSession.tracks.length) {
      setNotice('That recording cannot be played here. Starting the next song.')
      void continueForward()
      return
    }
    setNotice('That recording cannot be played here.')
    setPhase('ended')
  }

  function onState(state: number) {
    if (state === YT_PLAYING) {
      advancing.current = false
      endedFor.current = null
      errorSkips.current = 0
      setPhase('playing')
      setNotice(null)
      readProgress()
      return
    }
    if (state === YT_PAUSED || state === YT_CUED) {
      setPhase((current) => (current === 'ended' ? current : 'paused'))
      readProgress()
      return
    }
    if (state === YT_ENDED) handleEnded()
  }

  function syncFrame() {
    const host = hostRef.current
    if (!host) return
    const destination = destinationRef.current
    const target = destination === 'full' ? slots.current.full : destination === 'mini' ? slots.current.mini : null
    if (!target) {
      host.style.width = '0px'
      host.style.height = '0px'
      host.style.opacity = '0'
      host.style.visibility = 'hidden'
      host.style.pointerEvents = 'none'
      host.inert = true
      host.setAttribute('aria-hidden', 'true')
      return
    }
    const rect = target.getBoundingClientRect()
    const bounds = target.closest('[data-player-bounds]')?.getBoundingClientRect()
    const top = Math.max(rect.top, bounds?.top ?? 0)
    const left = Math.max(rect.left, bounds?.left ?? 0)
    const right = Math.min(rect.right, bounds?.right ?? window.innerWidth)
    const bottom = Math.min(rect.bottom, bounds?.bottom ?? window.innerHeight)
    const width = Math.max(0, right - left)
    const height = Math.max(0, bottom - top)
    const hidden = width < 2 || height < 2
    // Parked keeps the frame mounted at its real size so a display change does not reload the song.
    const parked = target.dataset.playerParked === 'true'
    const concealed = hidden || parked
    host.style.position = 'fixed'
    host.style.left = `${left}px`
    host.style.top = `${top}px`
    host.style.width = `${width}px`
    host.style.height = `${height}px`
    host.style.opacity = concealed ? '0' : '1'
    host.style.visibility = parked ? 'hidden' : 'visible'
    host.style.pointerEvents = concealed ? 'none' : 'auto'
    host.style.zIndex = '30'
    host.style.overflow = 'hidden'
    host.style.borderRadius = target.dataset.playerRadius === 'top' ? '1rem 1rem 0 0' : '1rem'
    host.inert = concealed
    host.setAttribute('aria-hidden', concealed ? 'true' : 'false')
  }

  function adoptTracks(existing: QueueTrack[], incoming: QueueTrack[]): QueueTrack[] {
    const pools = new Map<string, QueueTrack[]>()
    for (const track of existing) {
      const key = `${track.songId}:${track.videoId}`
      const list = pools.get(key)
      if (list) list.push(track)
      else pools.set(key, [track])
    }
    return incoming.map((track) => {
      const match = pools.get(`${track.songId}:${track.videoId}`)?.shift()
      if (match?.uid != null) return { ...track, uid: match.uid, year: track.year ?? match.year }
      return { ...track, uid: uidRef.current++ }
    })
  }

  aheadRef.current = ensureAhead
  continueRef.current = () => {
    void continueForward()
  }

  stepRef.current = (delta) => {
    const currentSession = sessionRef.current
    if (!currentSession) return null
    const track = currentSession.tracks[currentSession.index]
    if (!track) return null
    const ids = currentSession.tracks.map((item) => trackKey(item))
    const order = playOrder(ids, shuffleRef.current, shuffleOrder.current)
    // A genre run loads the next year instead of wrapping the songs already queued.
    const repeat = currentSession.station ? 'off' : repeatRef.current === 'all' ? 'all' : 'off'
    const nextId = stepSongId(order, trackKey(track), delta, repeat)
    if (nextId == null) return null
    const index = currentSession.tracks.findIndex((item) => trackKey(item) === nextId)
    return index >= 0 ? index : null
  }

  const controls = useMemo<PlaybackControls>(() => ({
    playSingle: (track) => {
      const existing = sessionRef.current
      const current = existing?.tracks[existing.index]
      setNotice(null)
      if (
        existing
        && existing.playlistId == null
        && existing.tracks.length === 1
        && current?.songId === track.songId
        && current.videoId === track.videoId
      ) {
        playVideoId(track.videoId, false)
        setPhase('playing')
        return
      }
      stationGen.current += 1
      exhaustedTail.current = null
      commit({ playlistId: null, playlistName: null, tracks: stamp([track]), index: 0, station: null })
      setPhase('playing')
      playVideoId(track.videoId, true)
    },
    playTracks: (input) => {
      if (input.tracks.length === 0) return
      stationGen.current += 1
      exhaustedTail.current = null
      const tracks = stamp(input.tracks)
      const index = Math.max(0, Math.min(input.index, tracks.length - 1))
      if (shuffleRef.current) {
        const start = tracks[index]
        const ids = tracks.map((item) => trackKey(item))
        shuffleOrder.current = start ? shuffledAfter(ids, trackKey(start)) : ids
      }
      const station = input.station ?? null
      commit(labeled({
        playlistId: input.playlistId,
        playlistName: input.playlistName,
        tracks,
        index,
        station,
      }, index))
      setNotice(null)
      setPhase('playing')
      const track = tracks[index]
      if (track) playVideoId(track.videoId, true)
      if (station) void aheadRef.current(false)
    },
    toggle: () => {
      const currentSession = sessionRef.current
      const player = playerRef.current
      if (!currentSession) return
      if (!player || !readyRef.current) {
        const track = currentSession.tracks[currentSession.index]
        if (track) playVideoId(track.videoId, false)
        setPhase('playing')
        return
      }
      try {
        if (player.getPlayerState() === YT_PLAYING) {
          player.pauseVideo()
          setPhase('paused')
        } else {
          player.playVideo()
          setPhase('playing')
        }
      } catch {
        // Ignore until the frame is ready.
      }
    },
    next: () => {
      const index = stepRef.current(1)
      if (index != null) {
        go(index)
        return
      }
      if (sessionRef.current?.station) continueRef.current()
    },
    previous: () => {
      const currentSession = sessionRef.current
      const player = playerRef.current
      if (!currentSession || !player) return
      const track = currentSession.tracks[currentSession.index]
      if (!track) return
      let time = 0
      try {
        time = player.getCurrentTime() || 0
      } catch {
        time = 0
      }
      const order = playOrder(
        currentSession.tracks.map((item) => trackKey(item)),
        shuffleRef.current,
        shuffleOrder.current,
      )
      const atStart = order.indexOf(trackKey(track)) <= 0
      const holdStart = currentSession.station != null || repeatRef.current !== 'all'
      if (time > RESTART_AFTER_SECONDS || (atStart && holdStart)) {
        try {
          player.seekTo(0, true)
          player.playVideo()
          setPhase('playing')
          setProgress((previous) => ({ ...previous, current: 0 }))
        } catch {
          // Ignore until the frame is ready.
        }
        return
      }
      const index = stepRef.current(-1)
      if (index == null) return
      go(index)
    },
    seek: (seconds) => {
      const player = playerRef.current
      if (!player || !readyRef.current) return
      try {
        player.seekTo(seconds, true)
        setProgress((previous) => ({ ...previous, current: seconds }))
      } catch {
        // Ignore until the frame is ready.
      }
    },
    close: () => {
      stationGen.current += 1
      exhaustedTail.current = null
      wantedRef.current = null
      loadedRef.current = null
      endedFor.current = null
      try {
        playerRef.current?.stopVideo()
      } catch {
        // Ignore until the frame is ready.
      }
      commit(null)
      setPhase('idle')
      setProgress({ current: 0, duration: 0 })
      setNotice(null)
    },
    cycleRepeat: () => {
      const order: RepeatMode[] = ['off', 'all', 'one']
      const index = order.indexOf(repeatRef.current)
      const next = order[(index + 1) % order.length] ?? 'off'
      repeatRef.current = next
      setRepeatMode(next)
    },
    toggleShuffle: () => {
      const next = !shuffleRef.current
      shuffleRef.current = next
      if (next) {
        const currentSession = sessionRef.current
        if (currentSession) {
          const ids = currentSession.tracks.map((track) => trackKey(track))
          const currentTrack = currentSession.tracks[currentSession.index]
          shuffleOrder.current = currentTrack ? shuffledAfter(ids, trackKey(currentTrack)) : ids
        }
      }
      setShuffle(next)
    },
    syncPlaylist: (playlistId, playlistName, tracks) => {
      const currentSession = sessionRef.current
      if (!currentSession || currentSession.playlistId !== playlistId) return
      if (tracks.length === 0) {
        wantedRef.current = null
        loadedRef.current = null
        try {
          playerRef.current?.stopVideo()
        } catch {
          // Ignore until the frame is ready.
        }
        commit(null)
        setPhase('idle')
        setProgress({ current: 0, duration: 0 })
        return
      }
      const current = currentSession.tracks[currentSession.index]
      let index = current
        ? tracks.findIndex((track) => track.songId === current.songId && track.videoId === current.videoId)
        : -1
      if (index < 0 && current) index = tracks.findIndex((track) => track.songId === current.songId)
      if (index < 0) index = Math.min(currentSession.index, tracks.length - 1)
      const adopted = adoptTracks(currentSession.tracks, tracks)
      const nextTrack = adopted[index]
      const videoChanged = nextTrack?.videoId !== current?.videoId
      const orderChanged = !sameQueue(currentSession.tracks, tracks)
      const labelChanged = currentSession.playlistName !== playlistName
        || currentSession.tracks.some((track, trackIndex) => (
          track.title !== tracks[trackIndex]?.title || track.artist !== tracks[trackIndex]?.artist
        ))
      if (!videoChanged && !orderChanged && !labelChanged && index === currentSession.index) return
      commit({ ...currentSession, playlistName, tracks: adopted, index })
      if (videoChanged && nextTrack) playVideoId(nextTrack.videoId, true)
    },
    setStationLoader: (loader) => {
      loaderRef.current = loader
    },
    setStationCatalog: (catalog) => {
      catalogRef.current = catalog
    },
    prefetchStation: () => {
      void aheadRef.current(false)
    },
    registerSlot: (name, element) => {
      if (slots.current[name] === element) return
      slots.current[name] = element
      setFrameKey((value) => value + 1)
    },
    place: (where) => {
      destinationRef.current = where
      setPlaced((current) => (current === where ? current : where))
      syncFrame()
    },
    bindHost: (element) => {
      hostRef.current = element
      setHostReady(element != null)
    },
  }), [])

  useEffect(() => {
    const host = hostRef.current
    if (!hostReady || !host) return
    const generation = life.current + 1
    life.current = generation
    let cancelled = false
    const mount = document.createElement('div')
    mount.className = 'h-full w-full'
    host.appendChild(mount)

    void loadYouTubeIframeApi().then(() => {
      if (cancelled || !window.YT?.Player) return
      playerRef.current = new window.YT.Player(mount, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (generation !== life.current) return
            readyRef.current = true
            setPlayerFailed(false)
            try {
              const iframe = playerRef.current?.getIframe()
              if (iframe) {
                iframe.style.width = '100%'
                iframe.style.height = '100%'
                iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture')
                const track = sessionRef.current?.tracks[sessionRef.current.index]
                iframe.title = track ? `${track.title} by ${track.artist}` : 'Playlist player'
              }
            } catch {
              // The frame title is helpful, not required for playback.
            }
            const videoId = wantedRef.current
            if (videoId) handlers.current.play(videoId, true)
          },
          onStateChange: (event) => {
            if (generation !== life.current) return
            handlers.current.onState(event.data)
          },
          onError: () => {
            if (generation !== life.current) return
            handlers.current.onError()
          },
        },
      })
    }).catch(() => {
      if (!cancelled) setPlayerFailed(true)
    })

    return () => {
      cancelled = true
      if (life.current === generation) life.current += 1
      readyRef.current = false
      try {
        playerRef.current?.destroy()
      } catch {
        // The frame may already be gone.
      }
      playerRef.current = null
      mount.remove()
    }
  }, [hostReady])

  useEffect(() => {
    const track = session?.tracks[session.index]
    if (!track || !readyRef.current) return
    try {
      const iframe = playerRef.current?.getIframe()
      if (iframe) iframe.title = `${track.title} by ${track.artist}`
    } catch {
      // The frame title is helpful, not required for playback.
    }
  }, [session])

  useEffect(() => {
    if (phase !== 'playing') return
    readProgress()
    const timer = window.setInterval(readProgress, 500)
    return () => window.clearInterval(timer)
  }, [phase])

  useEffect(() => {
    syncFrame()
    const destination = destinationRef.current
    const target = destination === 'full' ? slots.current.full : destination === 'mini' ? slots.current.mini : null
    if (!target) return
    const observer = new ResizeObserver(() => syncFrame())
    observer.observe(target)
    const bounds = target.closest('[data-player-bounds]')
    if (bounds && bounds !== target) observer.observe(bounds)
    function onMove() {
      syncFrame()
    }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [placed, frameKey])

  const current = session ? session.tracks[session.index] ?? null : null
  const order = session
    ? playOrder(session.tracks.map((track) => track.uid ?? track.songId), shuffle, shuffleOrder.current)
    : []
  const currentKey = current ? current.uid ?? current.songId : null
  const orderIndex = currentKey == null ? -1 : order.indexOf(currentKey)
  const repeatWrap = session?.station ? 'off' as const : repeatMode === 'all' ? 'all' as const : 'off' as const
  const queuedNext = currentKey != null && stepSongId(order, currentKey, 1, repeatWrap) != null
  const hasNext = current != null && (queuedNext || session?.station != null)
  const wrapped = repeatWrap === 'all' && orderIndex >= 0
    ? [...order.slice(orderIndex + 1), ...order.slice(0, orderIndex)]
    : orderIndex >= 0
      ? order.slice(orderIndex + 1)
      : []
  const upNext = wrapped
    .slice(0, 4)
    .flatMap((key) => {
      const track = session?.tracks.find((item) => (item.uid ?? item.songId) === key)
      return track ? [track] : []
    })

  return { session, phase, progress, notice, current, playerFailed, repeatMode, shuffle, hasNext, upNext, controls }
}
