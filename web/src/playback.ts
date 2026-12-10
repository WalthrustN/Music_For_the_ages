import type { ChartSong, PlaylistSong } from './types'

export type QueueTrack = {
  songId: number
  title: string
  artist: string
  videoId: string
  /** Chart year, set when the queue is a genre run. */
  year?: number
  /** Stable identity for this queue entry. The same song can chart again in a later year. */
  uid?: number
}

/** A chart run that keeps going through the genre, year by year. */
export type PlaybackStation = {
  genreSlug: string
  genreName: string
  /** Years with chart entries, oldest first. */
  years: number[]
}

export type PlaybackSession = {
  playlistId: number | null
  playlistName: string | null
  tracks: QueueTrack[]
  index: number
  station: PlaybackStation | null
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

export type RepeatMode = 'off' | 'all' | 'one'

/** Shuffle every id except `firstId`, which stays at the front. */
export function shuffledAfter(ids: number[], firstId: number): number[] {
  const rest = ids.filter((id) => id !== firstId)
  for (let index = rest.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    const current = rest[index]
    rest[index] = rest[swap] as number
    rest[swap] = current as number
  }
  return ids.includes(firstId) ? [firstId, ...rest] : rest
}

/** Playlist order, or the saved shuffle with new songs appended. */
export function playOrder(trackIds: number[], shuffle: boolean, shuffleOrder: number[]): number[] {
  if (!shuffle) return trackIds
  const allowed = new Set(trackIds)
  const next: number[] = []
  const seen = new Set<number>()
  for (const id of shuffleOrder) {
    if (!allowed.has(id) || seen.has(id)) continue
    seen.add(id)
    next.push(id)
  }
  for (const id of trackIds) {
    if (seen.has(id)) continue
    seen.add(id)
    next.push(id)
  }
  return next
}

/** Next or previous id in the play order. Repeat-one does not wrap; that case replays the current song. */
export function stepSongId(
  order: number[],
  currentId: number,
  delta: 1 | -1,
  repeat: 'off' | 'all',
): number | null {
  if (order.length === 0) return null
  const index = order.indexOf(currentId)
  if (index < 0) return delta > 0 ? order[0] ?? null : order[order.length - 1] ?? null
  const next = index + delta
  if (next >= 0 && next < order.length) return order[next] ?? null
  if (repeat === 'all') return delta > 0 ? order[0] ?? null : order[order.length - 1] ?? null
  return null
}

export function catalogYears(
  cells: { genreSlug: string; year: number; entryCount: number }[],
  genreSlug: string,
): number[] {
  const years = new Set<number>()
  for (const cell of cells) {
    if (cell.genreSlug === genreSlug && cell.entryCount > 0) years.add(cell.year)
  }
  return [...years].sort((left, right) => left - right)
}

/** The next catalog year after `year`, or the oldest year when `year` is the newest. */
export function yearAfter(years: number[], year: number): number | null {
  if (years.length === 0) return null
  let oldest = years[0] ?? null
  let next: number | null = null
  for (const candidate of years) {
    if (oldest == null || candidate < oldest) oldest = candidate
    if (candidate > year && (next == null || candidate < next)) next = candidate
  }
  return next ?? oldest
}

/**
 * Years to load after the queue's tail.
 * Replay of the tail year is included only when `allowReplay` is set,
 * and only after every other year has been tried.
 */
export function stationYearCandidates(years: number[], lastYear: number, allowReplay: boolean): number[] {
  const result: number[] = []
  const seen = new Set<number>()
  let year = yearAfter(years, lastYear)
  if (year == null) return result
  if (!allowReplay && year === lastYear) return result
  while (!seen.has(year)) {
    seen.add(year)
    result.push(year)
    const following = yearAfter(years, year)
    if (following == null || following === year) break
    if (!allowReplay && following === lastYear) break
    year = following
  }
  return result
}

/** True when the queue's tail is still the year now playing, and a later catalog year exists. */
export function shouldPrefetchNextYear(
  years: number[],
  tracks: { year?: number }[],
  index: number,
): boolean {
  const last = tracks[tracks.length - 1]
  const current = tracks[index]
  if (last?.year == null || current?.year == null) return false
  if (last.year !== current.year) return false
  return stationYearCandidates(years, last.year, false).length > 0
}

export function stationLabel(genreName: string, year: number | undefined): string {
  return year != null ? `${genreName} · ${year}` : genreName
}

/** Chart order, skipping songs with no recording. */
export function tracksFromChart(songs: ChartSong[], year: number): QueueTrack[] {
  const tracks: QueueTrack[] = []
  const seen = new Set<number>()
  for (const entry of songs) {
    const videoId = entry.song.youtubeVideoId
    if (!videoId || seen.has(entry.song.id)) continue
    seen.add(entry.song.id)
    tracks.push({
      songId: entry.song.id,
      title: entry.song.title,
      artist: entry.artist.name,
      videoId,
      year,
    })
  }
  return tracks
}

/** Start at `songId`, then the rest of the year, then the songs that came before it. */
export function rotateToSong<T extends { songId: number }>(tracks: T[], songId: number): T[] {
  const start = tracks.findIndex((track) => track.songId === songId)
  if (start <= 0) return tracks
  return [...tracks.slice(start), ...tracks.slice(0, start)]
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const remain = total % 60
  return `${minutes}:${String(remain).padStart(2, '0')}`
}
