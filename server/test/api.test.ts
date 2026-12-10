import { PrismaClient } from '@prisma/client'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import { parseCommand, runCommand } from '../src/llm/commands.js'
import { executeTool, type ToolContext } from '../src/llm/tools.js'
import { clearMixPlaylist, createMixPlaylist, renameMixPlaylist, reorderMixPlaylist } from '../src/playlists.js'

const reader = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL_READONLY })

describe('read API', () => {
  let base = ''
  const appPromise = buildApp({ db: reader, whisperUrl: null, llm: null })

  beforeAll(async () => {
    const app = await appPromise
    await app.listen({ port: 0, host: '127.0.0.1' })
    const address = app.server.address() as AddressInfo
    base = `http://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    const app = await appPromise
    await app.close()
  })

  async function get(path: string) {
    const response = await fetch(base + path)
    const body = await response.json()
    return { status: response.status, body }
  }

  it('lists the seeded genres', async () => {
    const response = await get('/api/genres')
    expect(response.status).toBe(200)
    expect(response.body.genres.map((genre: { slug: string }) => genre.slug)).toContain('rap-hip-hop')
    expect(response.body.genres.map((genre: { slug: string }) => genre.slug)).toContain('rnb')
  })

  it('keeps guide families off the chart strip and serves the soul timeline', async () => {
    const strip = await get('/api/genres')
    expect(strip.status).toBe(200)
    expect(strip.body.genres.map((genre: { slug: string }) => genre.slug)).toEqual([
      'soul',
      'blues',
      'ragtime',
      'jazz',
      'rap-hip-hop',
      'rnb',
      'reggae-dancehall',
      'kompa',
      'japanese',
      'british-soul',
      'afrobeats',
      'gospel',
      'classical',
      'country',
      'latin',
      'brazilian',
    ])
    expect(strip.body.genres.find((genre: { slug: string }) => genre.slug === 'rap-hip-hop').name).toBe('Hip-hop')
    expect(strip.body.genres.map((genre: { slug: string }) => genre.slug)).not.toContain('rock')

    const index = await get('/api/genres/guide')
    expect(index.status).toBe(200)
    expect(index.body.genres.map((genre: { slug: string }) => genre.slug)).toEqual([
      'blues',
      'jazz',
      'soul-rnb-funk',
      'rap-hip-hop',
      'gospel-and-religious',
      'caribbean',
      'latin-american',
      'african',
      'rock',
      'metal',
      'punk-and-hardcore',
      'pop',
      'electronic-and-dance',
      'country-folk-americana',
      'european-regional',
      'middle-east-and-north-africa',
      'south-asia',
      'east-asia',
      'southeast-asia-and-oceania',
      'classical',
      'other',
    ])

    const soul = await get('/api/genres/soul/guide')
    expect(soul.status).toBe(200)
    expect(soul.body.parent).toMatchObject({ slug: 'soul-rnb-funk' })
    expect(soul.body.summary).toContain('June 1982')
    expect(soul.body.eras).toHaveLength(5)
    expect(soul.body.eras[0]).toMatchObject({ openGenreSlug: 'soul', openYear: 1950 })
    expect(soul.body.eras[4].openYear).toBeNull()
    expect(soul.body.guideOnly).toBe(false)

    const jazz = await get('/api/genres/jazz/guide')
    expect(jazz.body.children.map((child: { slug: string }) => child.slug)).toEqual(['ragtime'])

    const missing = await get('/api/genres/not-a-genre/guide')
    expect(missing.status).toBe(404)
  })

  it('returns a coverage cell for the missing jazz chart and the short soul chart', async () => {
    const response = await get('/api/coverage')
    expect(response.status).toBe(200)
    const rows = response.body.coverage as { genreSlug: string; year: number; entryCount: number; isOfficial: boolean | null }[]
    const jazz = rows.find((row) => row.genreSlug === 'jazz' && row.year === 1972)
    const soul = rows.find((row) => row.genreSlug === 'soul' && row.year === 1972)
    expect(jazz).toMatchObject({ entryCount: 0, isOfficial: null })
    expect(soul).toMatchObject({ entryCount: 10, isOfficial: true })
    expect(rows.some((row) => row.year === 1925)).toBe(true)
  })

  it('returns the soul 1972 chart in rank order', async () => {
    const response = await get('/api/charts/soul/1972')
    expect(response.status).toBe(200)
    expect(response.body.charts).toHaveLength(1)
    expect(response.body.charts[0].entryCount).toBe(10)
    expect(response.body.charts[0].sourceName).toBe('Billboard year-end Best Selling Soul Singles')
    expect(response.body.charts[0].isOfficial).toBe(true)
    expect(response.body.songs).toHaveLength(10)
    expect(response.body.songs[0].bestRank).toBe(1)
    expect(response.body.songs[0].song.title).toBe("Let's Stay Together")
    expect(response.body.songs[0].artist.name).toBe('Al Green')
    expect(response.body.songs[0].song).toHaveProperty('youtubeVideoId')
    expect(response.body.songs.at(-1).bestRank).toBe(10)
  })

  it('returns an empty chart for a year with no list', async () => {
    const response = await get('/api/charts/jazz/1972')
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ charts: [], songs: [] })
  })

  it('rejects a search limit above 50 and finds a charted title', async () => {
    const tooMany = await get('/api/search?q=stay&limit=51')
    expect(tooMany.status).toBe(400)
    const found = await get("/api/search?q=Let%27s%20Stay%20Together&limit=5")
    expect(found.status).toBe(200)
    expect(found.body.results.length).toBeGreaterThan(0)
    expect(found.body.results[0].title).toBe("Let's Stay Together")
  })

  it('returns song and artist history', async () => {
    const chart = await get('/api/charts/blues/1965')
    const songId = chart.body.songs[0].song.id as number
    const artistId = chart.body.songs[0].artist.id as number
    const song = await get(`/api/songs/${songId}`)
    expect(song.status).toBe(200)
    expect(song.body.appearances.length).toBeGreaterThan(0)
    const artist = await get(`/api/artists/${artistId}/history`)
    expect(artist.status).toBe(200)
    expect(artist.body.artist.name).toBe('Son House')
  })

  it('answers 501 when whisper is not configured', async () => {
    const response = await fetch(base + '/api/transcribe', { method: 'POST' })
    const body = await response.json()
    expect(response.status).toBe(501)
    expect(body.error).toBe('Voice fallback not configured — type instead')
  })
})

describe('read-only tools', () => {
  it('refuses inserts from chart_reader', async () => {
    await expect(reader.genre.create({
      data: { slug: 'not-allowed', name: 'Not allowed', sortOrder: 999 },
    })).rejects.toThrow()
  })

  it('compares two soul charts from tool results only', async () => {
    const ctx: ToolContext = { lastSearch: null }
    const result = await executeTool(reader, 'compare_years', {
      genre: 'soul',
      year_a: 1972,
      year_b: 1980,
    }, ctx) as { common: unknown[]; added: unknown[]; missing: unknown[] }
    expect(result.missing).toEqual([])
    expect(result.common.length + result.added.length).toBe(10)
  })

  it('reports the missing jazz year instead of inventing entries', async () => {
    const result = await executeTool(reader, 'get_chart', { genre: 'jazz', year: 1972 }, { lastSearch: null })
    expect(result).toMatchObject({ charts: [], songs: [] })
  })
})

describe('recording link', () => {
  const writer = new PrismaClient()
  let base = ''
  let songId = 0
  let previous: string | null = null
  const appPromise = buildApp({ db: reader, writer, whisperUrl: null, llm: null })

  beforeAll(async () => {
    const app = await appPromise
    await app.listen({ port: 0, host: '127.0.0.1' })
    const address = app.server.address() as AddressInfo
    base = `http://127.0.0.1:${address.port}`
    const chart = await fetch(`${base}/api/charts/soul/1972`)
    const body = await chart.json() as { songs: { song: { id: number } }[] }
    songId = body.songs[0].song.id
    const row = await writer.song.findUnique({ where: { id: songId } })
    previous = row?.youtubeVideoId ?? null
  })

  afterAll(async () => {
    if (songId) await writer.song.update({ where: { id: songId }, data: { youtubeVideoId: previous } })
    const app = await appPromise
    await app.close()
    await writer.$disconnect()
  })

  async function patch(youtubeVideoId: string | null) {
    const response = await fetch(`${base}/api/songs/${songId}/recording`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ youtubeVideoId }),
    })
    const body = await response.json()
    return { status: response.status, body }
  }

  it('stores a YouTube link and rejects a bad one', async () => {
    const bad = await patch('nope')
    expect(bad.status).toBe(400)
    const saved = await patch('https://www.youtube.com/watch?v=jNQXAC9IVRw')
    expect(saved.status).toBe(200)
    expect(saved.body.youtubeVideoId).toBe('jNQXAC9IVRw')
    const song = await fetch(`${base}/api/songs/${songId}`)
    const detail = await song.json() as { song: { youtubeVideoId: string | null } }
    expect(detail.song.youtubeVideoId).toBe('jNQXAC9IVRw')
    const cleared = await patch(null)
    expect(cleared.status).toBe(200)
    expect(cleared.body.youtubeVideoId).toBeNull()
  })
})

describe('mix playlists', () => {
  const writer = new PrismaClient()
  const created: number[] = []

  afterAll(async () => {
    if (created.length > 0) await writer.playlist.deleteMany({ where: { id: { in: created } } })
    await writer.$disconnect()
  })

  it('saves a playlist, adds an archive song, and draws a random one from soul', async () => {
    const ctx: ToolContext = { lastSearch: null }
    const named = `Mix ${Date.now()}`
    const made = await executeTool(reader, 'create_playlist', { name: named }, ctx, writer) as {
      playlist?: { id: number; entryCount: number }
      error?: string
    }
    if (made.playlist?.id) created.push(made.playlist.id)
    expect(made.error).toBeUndefined()
    expect(made.playlist?.entryCount).toBe(0)
    expect(ctx.action).toEqual({ type: 'showPlaylist', playlistId: made.playlist?.id })

    const chart = await reader.chart.findFirst({
      where: { year: 1972, genre: { slug: 'soul' } },
      include: { entries: { take: 1 } },
    })
    const songId = chart?.entries[0]?.songId
    expect(songId).toBeTypeOf('number')
    const added = await executeTool(reader, 'add_to_playlist', {
      playlist_id: made.playlist?.id,
      song_ids: [songId],
    }, { lastSearch: null }, writer) as { playlist?: { entryCount: number }; added?: { title: string }[]; error?: string }
    expect(added.error).toBeUndefined()
    expect(added.playlist?.entryCount).toBe(1)
    expect(added.added).toHaveLength(1)

    const randomCtx: ToolContext = { lastSearch: null }
    const random = await executeTool(reader, 'random_playlist', {
      genres: ['Soul'],
      count: 4,
      name: `Random ${Date.now()}`,
    }, randomCtx, writer) as {
      playlist?: { id: number; entryCount: number; name: string }
      songs?: { title: string; artist: string }[]
      error?: string
    }
    if (random.playlist?.id) created.push(random.playlist.id)
    expect(random.error).toBeUndefined()
    expect(random.playlist?.entryCount).toBe(4)
    expect(random.songs).toHaveLength(4)
    expect(randomCtx.action).toEqual({ type: 'showPlaylist', playlistId: random.playlist?.id })

    const unknown = await executeTool(reader, 'random_playlist', {
      genres: ['not-a-genre'],
      name: 'Nope',
    }, { lastSearch: null }, writer) as { error?: string }
    expect(unknown.error).toMatch(/Unknown genre/)
  })

  it('creates a named playlist and answers from the catalog without a model', async () => {
    const genres = [{ slug: 'soul', name: 'Soul' }]
    const name = `Night drive ${Date.now()}`
    const command = parseCommand(`Create playlist ${name} with Let's Stay Together`, genres)
    expect(command?.type).toBe('create_playlist')
    const ctx: ToolContext = { lastSearch: null }
    const made = await runCommand(reader, command!, ctx, writer)
    const playlistId = ctx.action?.type === 'showPlaylist' ? ctx.action.playlistId : 0
    if (playlistId) created.push(playlistId)
    expect(made.answer).toContain(`Created playlist ${name}.`)
    expect(made.answer).toContain('more than one match')
    expect(made.answer).not.toContain('added')
    expect(ctx.action).toMatchObject({ type: 'showPlaylist', playlistId })

    const addedCtx: ToolContext = { lastSearch: null }
    const added = await runCommand(
      reader,
      parseCommand(`Add Let's Stay Together by Al Green to ${name}`, genres)!,
      addedCtx,
      writer,
    )
    expect(added.answer).toBe(`Added 1 song to ${name}.`)
    expect(addedCtx.action).toMatchObject({ type: 'showPlaylist', playlistId })

    const songs = await reader.song.count()
    const counted = await runCommand(
      reader,
      parseCommand('how many songs are in the archive', genres)!,
      { lastSearch: null },
      null,
    )
    expect(counted.answer).toBe(`The archive has ${songs} songs.`)

    const artist = await runCommand(
      reader,
      parseCommand('is Al Green in the archive', genres)!,
      { lastSearch: null },
      null,
    )
    expect(artist.answer).toMatch(/Al Green is in the archive/)

    const chartCtx: ToolContext = { lastSearch: null }
    const opened = await runCommand(reader, parseCommand('open soul 1972', genres)!, chartCtx, null)
    expect(opened.answer).toBe('Opened the Soul chart for 1972.')
    expect(chartCtx.action).toEqual({ type: 'showChart', genre: 'soul', year: 1972 })
  })

  it('renames, reorders, and clears a mix playlist', async () => {
    const chart = await writer.chart.findFirst({
      where: { year: 1972, genre: { slug: 'soul' } },
      include: { entries: { take: 2, orderBy: { rank: 'asc' } } },
    })
    const songIds = chart?.entries.map((entry) => entry.songId) ?? []
    expect(songIds).toHaveLength(2)

    const made = await createMixPlaylist(writer, `Order ${Date.now()}`)
    if ('playlist' in made) created.push(made.playlist.id)
    expect('error' in made).toBe(false)
    if (!('playlist' in made)) return

    await executeTool(reader, 'add_to_playlist', {
      playlist_id: made.playlist.id,
      song_ids: songIds,
    }, { lastSearch: null }, writer)

    const renamed = await renameMixPlaylist(writer, made.playlist.id, `Renamed ${Date.now()}`)
    expect('playlist' in renamed && renamed.playlist.name.startsWith('Renamed')).toBe(true)

    const reordered = await reorderMixPlaylist(writer, made.playlist.id, [...songIds].reverse())
    expect('playlist' in reordered).toBe(true)
    if ('playlist' in reordered) {
      expect(reordered.playlist.entries.map((entry) => entry.song.id)).toEqual([...songIds].reverse())
    }

    const mismatch = await reorderMixPlaylist(writer, made.playlist.id, [songIds[0]])
    expect('error' in mismatch && mismatch.error).toMatch(/already on this playlist/)

    const cleared = await clearMixPlaylist(writer, made.playlist.id)
    expect('playlist' in cleared && cleared.playlist.entryCount).toBe(0)
  })
})

afterAll(async () => {
  await reader.$disconnect()
})
