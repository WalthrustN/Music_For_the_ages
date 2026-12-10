import type { PrismaClient } from '@prisma/client'
import { executeTool, type ToolContext, type UiAction } from './tools.js'

export type ArchiveCommand =
  | { type: 'create_playlist'; name: string; songs: string[] }
  | { type: 'add_to_playlist'; playlist: string; songs: string[] }
  | { type: 'play_playlist'; name: string; start: boolean }
  | { type: 'open_chart'; genre: string; genreName: string; year: number }
  | { type: 'search'; text: string }
  | { type: 'catalog'; kind: 'counts'; subject: 'songs' | 'artists' | 'playlists' | 'recordings' | 'charts' | 'all' }
  | { type: 'catalog'; kind: 'playlists' }
  | { type: 'catalog'; kind: 'genre_years'; genre: string; genreName: string }
  | { type: 'catalog'; kind: 'lookup'; name: string }

const ALIASES: [string, string][] = [
  ['rhythm and blues', 'rnb'],
  ['hip hop', 'rap-hip-hop'],
  ['hip-hop', 'rap-hip-hop'],
  ['r and b', 'rnb'],
  ['r&b', 'rnb'],
  ['dancehall', 'reggae-dancehall'],
  ['reggae', 'reggae-dancehall'],
  ['haitian', 'kompa'],
  ['rap', 'rap-hip-hop'],
]

function words(value: string): string {
  return value.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
}

export function matchGenre(
  text: string,
  genres: { slug: string; name: string }[],
): { slug: string; name: string } | null {
  const cleaned = words(text)
  if (!cleaned) return null
  const bySlug = new Map(genres.map((genre) => [genre.slug, genre]))
  const named = [...genres].sort((a, b) => b.name.length - a.name.length)
  for (const genre of named) {
    const name = words(genre.name)
    const slug = genre.slug.replace(/-/g, ' ')
    if (cleaned === name || cleaned === slug) return genre
  }
  const aliases = [...ALIASES].sort((a, b) => b[0].length - a[0].length)
  for (const [alias, slug] of aliases) {
    if (cleaned === words(alias)) return bySlug.get(slug) ?? null
  }
  for (const genre of named) {
    const name = words(genre.name)
    const slug = genre.slug.replace(/-/g, ' ')
    if (new RegExp(`\\b${name}\\b`).test(cleaned) || new RegExp(`\\b${slug}\\b`).test(cleaned)) return genre
  }
  for (const [alias, slug] of aliases) {
    if (new RegExp(`\\b${words(alias)}\\b`).test(cleaned)) return bySlug.get(slug) ?? null
  }
  return null
}

function unquote(value: string): string {
  return value.replace(/^["“']+|["”']+$/g, '').replace(/[.?!]+$/g, '').trim()
}

function splitTitles(raw: string): string[] {
  return raw
    .split(/\s*,\s*|\s+&\s+|\s+and\s+/i)
    .map((part) => part.replace(/^(?:the\s+)?songs?\s+/i, '').trim())
    .filter((part) => part.length > 1)
}

function vagueTitle(value: string): boolean {
  return /^(it|that|this|them|those|these|one|the one|that one|this one)$/i.test(value.trim())
}

function parseCreate(message: string): ArchiveCommand | null {
  if (/\brandom\b/i.test(message)) return null
  const match = message.match(/^(?:please\s+)?(?:create|make|save)\s+(?:me\s+)?(?:a\s+|an\s+)?playlist\s+(?:called|named|titled\s+)?(.+)$/i)
  if (!match) return null
  const body = unquote(match[1])
  const split = body.match(/^(.*?)(?:\s+with|\s+including|\s+and add)\s+(.+)$/i)
  const name = unquote(split ? split[1] : body)
  if (!name || name.length > 120 || /^(?:of|from|for)\b/i.test(name)) return null
  const songs = split ? splitTitles(split[2]) : []
  if (songs.some(vagueTitle)) return null
  return { type: 'create_playlist', name, songs }
}

function parseAdd(message: string): ArchiveCommand | null {
  const match = message.match(/^(?:please\s+)?add\s+(.+?)\s+to\s+(?:my\s+|the\s+)?(?:playlist\s+)?(.+)$/i)
  if (!match) return null
  const songs = splitTitles(unquote(match[1]))
  const playlist = unquote(match[2])
  if (!playlist || playlist.length > 120 || songs.length === 0 || songs.some(vagueTitle)) return null
  return { type: 'add_to_playlist', playlist, songs }
}

function parsePlaylist(message: string): ArchiveCommand | null {
  const leading = message.match(/^(?:please\s+)?(play|open|put on|start)\s+(?:the\s+|my\s+)?playlist\s+(.+)$/i)
  const trailing = message.match(/^(?:please\s+)?(play|open|put on|start)\s+(?:the\s+|my\s+)?(.+?)\s+playlist$/i)
  const match = leading ?? trailing
  if (!match) return null
  const name = unquote(match[2])
  if (!name || name.length > 120 || /^(?:a|an|my|the)$/i.test(name)) return null
  return { type: 'play_playlist', name, start: match[1].toLowerCase() !== 'open' }
}

function parseChart(message: string, genres: { slug: string; name: string }[]): ArchiveCommand | null {
  if (!/^(?:please\s+)?(?:open|show|go to|pull up)\b/i.test(message)) return null
  const yearFirst = message.match(/^(?:please\s+)?(?:open|show|go to|pull up)\s+(?:the\s+)?(\d{4})\s+(.+)$/i)
  const yearLast = message.match(/^(?:please\s+)?(?:open|show|go to|pull up)\s+(?:the\s+)?(.+?)\s+(\d{4})$/i)
  const year = Number(yearFirst?.[1] ?? yearLast?.[2])
  const phrase = (yearFirst?.[2] ?? yearLast?.[1] ?? '')
    .replace(/\bchart\b/gi, ' ')
    .replace(/\b(for|in|from|of|the)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!Number.isInteger(year) || year < 1490 || year > 2100) return null
  const genre = matchGenre(phrase, genres)
  if (!genre) return null
  return { type: 'open_chart', genre: genre.slug, genreName: genre.name, year }
}

function parseCounts(message: string, genres: { slug: string; name: string }[]): ArchiveCommand | null {
  const match = message.match(/^how many (songs|tracks|artists|playlists|recordings|charts)\b(.*)$/i)
  if (!match) return null
  if (matchGenre(match[2], genres) || /\bby\b/i.test(match[2])) return null
  const leftover = match[2]
    .replace(/\b(are there|are in the archive|are in the catalog|are in the database|do we have|in the archive|in the catalog|in the database|total|altogether|on record)\b/gi, ' ')
    .replace(/[?!.]/g, ' ')
    .trim()
  if (leftover) return null
  const subject = match[1].toLowerCase()
  if (subject === 'tracks' || subject === 'songs') return { type: 'catalog', kind: 'counts', subject: 'songs' }
  if (subject === 'artists') return { type: 'catalog', kind: 'counts', subject: 'artists' }
  if (subject === 'playlists') return { type: 'catalog', kind: 'counts', subject: 'playlists' }
  if (subject === 'recordings') return { type: 'catalog', kind: 'counts', subject: 'recordings' }
  return { type: 'catalog', kind: 'counts', subject: 'charts' }
}

function parseYears(message: string, genres: { slug: string; name: string }[]): ArchiveCommand | null {
  if (!/\b(?:which|what)\s+years\b/i.test(message)) return null
  if (!/\b(recording|recordings|chart|charts|songs?|archive)\b/i.test(message)) return null
  const genre = matchGenre(message, genres)
  if (!genre) return null
  return { type: 'catalog', kind: 'genre_years', genre: genre.slug, genreName: genre.name }
}

export function parseCommand(
  message: string,
  genres: { slug: string; name: string }[],
): ArchiveCommand | null {
  const text = message.trim().replace(/\s+/g, ' ').replace(/[?!.]+$/g, '').trim()
  if (!text) return null
  return parseCreate(text)
    ?? parseAdd(text)
    ?? parsePlaylist(text)
    ?? parseChart(text, genres)
    ?? parseCounts(text, genres)
    ?? parseList(text)
    ?? parseLookup(text)
    ?? parseYears(text, genres)
    ?? parseSearch(text)
}

function parseList(message: string): ArchiveCommand | null {
  if (/^(?:please\s+)?(?:list|show|what are|name)(?: me)?(?: all)?(?: of)?(?: my| the)? playlists$/i.test(message)) {
    return { type: 'catalog', kind: 'playlists' }
  }
  return null
}

function parseLookup(message: string): ArchiveCommand | null {
  const match = message.match(/^(?:is|are)\s+(.+?)\s+in the (?:archive|catalog|database)$/i)
    ?? message.match(/^do (?:you|we) have\s+(.+)$/i)
  const name = match ? unquote(match[1]) : ''
  if (!name || name.length > 80 || /\bhow many\b/i.test(name)) return null
  return match ? { type: 'catalog', kind: 'lookup', name } : null
}

function parseSearch(message: string): ArchiveCommand | null {
  const match = message.match(/^(?:please\s+)?(?:search|look up)\s+(?:for\s+)?(.+)$/i)
    ?? message.match(/^(?:please\s+)?find\s+(?:me\s+)?(?:the\s+)?(?:song|songs|artist|artists)\s+(.+)$/i)
  const text = match ? unquote(match[1]) : ''
  if (text.length < 2) return null
  return { type: 'search', text }
}

type ToolBody = {
  error?: string
  choices?: string[]
  playlist?: { id?: number; name?: string; entryCount?: number }
  added?: { title: string; artist: string }[]
  unresolved?: { query: string; reason: 'missing' | 'ambiguous'; options: { title: string; artist: string; year: number }[] }[]
  started?: boolean
  playable?: number
  songs?: number
  artists?: number
  playlists?: number
  recordings?: number
  chartsOnRecord?: number
  subject?: string
  total?: number
  truncated?: boolean
  genre?: string
  chartYears?: number[]
  recordingYears?: number[]
  query?: string
  artist?: { name: string; exact: boolean } | null
  results?: unknown[]
}

function bodyOf(value: unknown): ToolBody {
  return value && typeof value === 'object' ? value as ToolBody : {}
}

function listYears(years: number[]): string {
  if (years.length === 0) return 'none'
  if (years.length <= 12) return years.join(', ')
  return `${years.length} years, from ${years[0]} through ${years[years.length - 1]}`
}

function choiceSentence(item: { query: string; reason: 'missing' | 'ambiguous'; options: { title: string; artist: string }[] }): string {
  if (item.reason === 'missing') return `The archive does not have "${item.query}".`
  const options = item.options.slice(0, 4).map((option) => `"${option.title}" by ${option.artist}`)
  return `I found more than one match for "${item.query}". Did you mean ${options.join(', or ')}?`
}

function addedSentence(name: string, added: number, unresolved: ToolBody['unresolved'], created: boolean): string {
  const questions = (unresolved ?? []).map(choiceSentence)
  const lead = created
    ? added > 0
      ? `Created playlist ${name} and added ${added} ${added === 1 ? 'song' : 'songs'}.`
      : `Created playlist ${name}.`
    : added > 0
      ? `Added ${added} ${added === 1 ? 'song' : 'songs'} to ${name}.`
      : `${name} is unchanged.`
  return [lead, ...questions].join(' ')
}

export async function runCommand(
  db: PrismaClient,
  command: ArchiveCommand,
  ctx: ToolContext,
  writer: PrismaClient | null,
): Promise<{ answer: string; action?: UiAction }> {
  if (command.type === 'create_playlist') {
    const created = bodyOf(await executeTool(db, 'create_playlist', { name: command.name }, ctx, writer))
    if (created.error || !created.playlist?.id) return { answer: created.error || 'The playlist could not be created.', action: ctx.action }
    if (command.songs.length === 0) {
      return { answer: `Created playlist ${created.playlist.name}.`, action: ctx.action }
    }
    const added = bodyOf(await executeTool(db, 'add_songs_by_name', {
      playlist_id: created.playlist.id,
      songs: command.songs,
    }, ctx, writer))
    const count = added.added?.length ?? 0
    return {
      answer: addedSentence(created.playlist.name ?? command.name, count, added.unresolved, true),
      action: ctx.action,
    }
  }

  if (command.type === 'add_to_playlist') {
    const added = bodyOf(await executeTool(db, 'add_songs_by_name', {
      name: command.playlist,
      songs: command.songs,
    }, ctx, writer))
    if (added.choices?.length) {
      return { answer: `Which playlist did you mean: ${added.choices.join(', ')}?`, action: ctx.action }
    }
    if (added.error && !added.playlist) return { answer: added.error, action: ctx.action }
    const name = added.playlist?.name ?? command.playlist
    if (added.error && (added.added?.length ?? 0) === 0) {
      const extra = (added.unresolved ?? []).map(choiceSentence).join(' ')
      return { answer: extra ? `${added.error} ${extra}` : added.error, action: ctx.action }
    }
    return {
      answer: addedSentence(name, added.added?.length ?? 0, added.unresolved, false),
      action: ctx.action,
    }
  }

  if (command.type === 'play_playlist') {
    const played = bodyOf(await executeTool(db, 'play_playlist', {
      name: command.name,
      start: command.start,
    }, ctx, writer))
    if (played.choices?.length) return { answer: `Which playlist did you mean: ${played.choices.join(', ')}?` }
    if (played.error) return { answer: played.error }
    const name = played.playlist?.name ?? command.name
    if (played.started) return { answer: `Playing playlist ${name}.`, action: ctx.action }
    if ((played.playable ?? 0) === 0) return { answer: `Opened playlist ${name}. It has no recordings to play.`, action: ctx.action }
    return { answer: `Opened playlist ${name}.`, action: ctx.action }
  }

  if (command.type === 'open_chart') {
    const chart = bodyOf(await executeTool(db, 'get_chart', { genre: command.genre, year: command.year }, ctx, writer))
    if (chart.error) return { answer: chart.error }
    await executeTool(db, 'set_ui_action', { type: 'showChart', genre: command.genre, year: command.year }, ctx, writer)
    const charts = (chart as { charts?: unknown[] }).charts ?? []
    const answer = charts.length === 0
      ? `Opened ${command.genreName} ${command.year}. That year has no chart on record.`
      : `Opened the ${command.genreName} chart for ${command.year}.`
    return { answer, action: ctx.action }
  }

  if (command.type === 'search') {
    await executeTool(db, 'search_songs', { text: command.text, limit: 8 }, ctx, writer)
    const hits = ctx.lastSearch ?? []
    if (hits.length === 0) return { answer: `Nothing in the archive matched "${command.text}".` }
    await executeTool(db, 'set_ui_action', { type: 'showResults' }, ctx, writer)
    const first = hits[0]
    const more = hits.length === 1 ? '' : ` ${hits.length} matches in all.`
    return {
      answer: `Found "${first.title}" by ${first.artistName}${first.year ? `, ${first.year}` : ''}.${more}`,
      action: ctx.action,
    }
  }

  const facts = bodyOf(await executeTool(db, 'catalog', command.type === 'catalog' && command.kind === 'counts'
    ? { kind: 'counts', subject: command.subject }
    : command.type === 'catalog' && command.kind === 'genre_years'
      ? { kind: 'genre_years', genre: command.genre }
      : command.type === 'catalog' && command.kind === 'lookup'
        ? { kind: 'lookup', name: command.name }
        : { kind: 'playlists' }, ctx, writer))
  if (facts.error) return { answer: facts.error }

  if (command.type === 'catalog' && command.kind === 'counts') {
    if (command.subject === 'songs') return { answer: `The archive has ${facts.songs} songs.` }
    if (command.subject === 'artists') return { answer: `The archive has ${facts.artists} artists.` }
    if (command.subject === 'playlists') return { answer: `The archive has ${facts.playlists} playlists.` }
    if (command.subject === 'recordings') return { answer: `The archive has recordings for ${facts.recordings} songs.` }
    if (command.subject === 'charts') return { answer: `The archive has ${facts.chartsOnRecord} charts on record.` }
    return { answer: `The archive has ${facts.songs} songs, ${facts.artists} artists, and ${facts.playlists} playlists.` }
  }

  if (command.type === 'catalog' && command.kind === 'playlists') {
    const names = ((facts as { playlists?: { name: string }[] }).playlists ?? []).map((list) => list.name)
    if ((facts.total ?? 0) === 0) return { answer: 'You have no playlists yet.' }
    const shown = names.slice(0, 12)
    const extra = (facts.total ?? names.length) > shown.length ? `, and ${(facts.total ?? 0) - shown.length} more` : ''
    return { answer: `Your playlists: ${shown.join(', ')}${extra}.` }
  }

  if (command.type === 'catalog' && command.kind === 'genre_years') {
    const recordingYears = facts.recordingYears ?? []
    const chartYears = facts.chartYears ?? []
    if (recordingYears.length > 0) {
      return { answer: `${command.genreName} has recordings in ${listYears(recordingYears)}.` }
    }
    if (chartYears.length > 0) {
      return { answer: `${command.genreName} has charts in ${listYears(chartYears)}, and none of those songs have a recording yet.` }
    }
    return { answer: `${command.genreName} has no charts in the archive.` }
  }

  const songs = (facts as { songs?: { title: string; artist: string; year: number }[] }).songs ?? []
  if (facts.artist?.exact && songs.length === 0) return { answer: `${facts.artist.name} is in the archive.` }
  if (facts.artist?.exact && songs.length > 0) {
    const first = songs[0]
    return { answer: `${facts.artist.name} is in the archive, including "${first.title}"${first.year ? ` (${first.year})` : ''}.` }
  }
  if (songs.length === 1) return { answer: `The archive has "${songs[0].title}" by ${songs[0].artist}.` }
  if (songs.length > 1) {
    const sample = songs.slice(0, 3).map((song) => `"${song.title}" by ${song.artist}`).join(', ')
    return { answer: `The archive has ${songs.length} matches, including ${sample}.` }
  }
  if (facts.artist) return { answer: `${facts.artist.name} is the closest artist name in the archive.` }
  return { answer: `The archive does not have "${command.type === 'catalog' && command.kind === 'lookup' ? command.name : facts.query}".` }
}

export const OFFLINE_ANSWER = 'I can search the archive, create a playlist, add a song you name, play a playlist, open a genre and year, and say how many songs are here. Start the archivist model for anything more open.'
