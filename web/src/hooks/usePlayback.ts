import { useEffect, useMemo, useRef, useState } from 'react'
import {
  RESTART_AFTER_SECONDS,
  sameQueue,
  type PlaybackPhase,
  type PlaybackSession,
  type QueueTrack,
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
}

type SlotName = 'mini' | 'full'

export type PlaybackControls = {
  playSingle: (track: QueueTrack) => void
  playTracks: (input: PlayTracksInput) => void
  toggle: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  close: () => void
  syncPlaylist: (playlistId: number, playlistName: string, tracks: QueueTrack[]) => void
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
  controls: PlaybackControls
}

export function usePlayback(): Playback {
  const [session, setSession] = useState<PlaybackSession | null>(null)
  const [phase, setPhase] = useState<PlaybackPhase>('idle')
  const [progress, setProgress] = useState<PlaybackProgress>({ current: 0, duration: 0 })
  const [notice, setNotice] = useState<string | null>(null)
  const [playerFailed, setPlayerFailed] = useState(false)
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
  const hostRef = useRef<HTMLDivElement | null>(null)
  const slots = useRef<Record<SlotName, HTMLElement | null>>({ mini: null, full: null })
  const destinationRef = useRef<SlotName | 'park'>('park')
  const life = useRef(0)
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

  function go(index: number) {
    const current = sessionRef.current
    if (!current) return
    const nextIndex = Math.max(0, Math.min(index, current.tracks.length - 1))
    const next = { ...current, index: nextIndex }
    commit(next)
    setPhase('playing')
    const track = next.tracks[nextIndex]
    if (track) playVideoId(track.videoId, true)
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
    if (currentSession.index < currentSession.tracks.length - 1) {
      advancing.current = true
      go(currentSession.index + 1)
      window.setTimeout(() => {
        advancing.current = false
      }, 700)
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
    if (currentSession.index < currentSession.tracks.length - 1) {
      setNotice('That recording cannot be played here. Starting the next song.')
      go(currentSession.index + 1)
      return
    }
    setNotice('That recording cannot be played here.')
    setPhase('ended')
  }

  function onState(state: number) {
    if (state === YT_PLAYING) {
      advancing.current = false
      endedFor.current = null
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
      commit({ playlistId: null, playlistName: null, tracks: [track], index: 0 })
      setPhase('playing')
      playVideoId(track.videoId, true)
    },
    playTracks: (input) => {
      if (input.tracks.length === 0) return
      const index = Math.max(0, Math.min(input.index, input.tracks.length - 1))
      commit({
        playlistId: input.playlistId,
        playlistName: input.playlistName,
        tracks: input.tracks,
        index,
      })
      setNotice(null)
      setPhase('playing')
      const track = input.tracks[index]
      if (track) playVideoId(track.videoId, true)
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
      const currentSession = sessionRef.current
      if (!currentSession || currentSession.index >= currentSession.tracks.length - 1) return
      go(currentSession.index + 1)
    },
    previous: () => {
      const currentSession = sessionRef.current
      const player = playerRef.current
      if (!currentSession || !player) return
      let time = 0
      try {
        time = player.getCurrentTime() || 0
      } catch {
        time = 0
      }
      if (time > RESTART_AFTER_SECONDS || currentSession.index === 0) {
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
      go(currentSession.index - 1)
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
      const nextTrack = tracks[index]
      const videoChanged = nextTrack?.videoId !== current?.videoId
      const orderChanged = !sameQueue(currentSession.tracks, tracks)
      const labelChanged = currentSession.playlistName !== playlistName
        || currentSession.tracks.some((track, trackIndex) => (
          track.title !== tracks[trackIndex]?.title || track.artist !== tracks[trackIndex]?.artist
        ))
      if (!videoChanged && !orderChanged && !labelChanged && index === currentSession.index) return
      commit({ ...currentSession, playlistName, tracks, index })
      if (videoChanged && nextTrack) playVideoId(nextTrack.videoId, true)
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

  return { session, phase, progress, notice, current, playerFailed, controls }
}
