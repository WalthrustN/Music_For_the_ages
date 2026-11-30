import type { PlaylistSong } from './types'

export type QueueTrack = {
  songId: number
  title: string
  artist: string
  videoId: string
}

export type PlaybackSession = {
  playlistId: number | null
  playlistName: string | null
  tracks: QueueTrack[]
  index: number
}

export type PlaybackPhase = 'idle' | 'playing' | 'paused' | 'ended'

export const RESTART_AFTER_SECONDS = 3

export function toQueue(entries: PlaylistSong[]): QueueTrack[] {
  const tracks: QueueTrack[] = []
  for (const entry of entries) {
    const videoId = entry.song.youtubeVideoId
    if (!videoId) continue
    tracks.push({
      songId: entry.song.id,
      title: entry.song.title,
      artist: entry.artist.name,
      videoId,
    })
  }
  return tracks
}

export function queueFromEntries(
  entries: PlaylistSong[],
  entryIndex: number,
): { tracks: QueueTrack[]; index: number } | null {
  const tracks = toQueue(entries)
  if (tracks.length === 0) return null
  const start = entries[Math.max(0, entryIndex)]
  if (start?.song.youtubeVideoId) {
    const index = tracks.findIndex((track) => track.songId === start.song.id)
    if (index >= 0) return { tracks, index }
  }
  const later = entries.slice(Math.max(0, entryIndex)).find((entry) => entry.song.youtubeVideoId)
  if (later) {
    const index = tracks.findIndex((track) => track.songId === later.song.id)
    if (index >= 0) return { tracks, index }
  }
  return { tracks, index: 0 }
}

export function sameQueue(left: QueueTrack[], right: QueueTrack[]): boolean {
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index += 1) {
    if (left[index].songId !== right[index].songId || left[index].videoId !== right[index].videoId) return false
  }
  return true
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const remain = total % 60
  return `${minutes}:${String(remain).padStart(2, '0')}`
}
