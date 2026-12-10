import { PrismaClient, type Prisma } from '@prisma/client'
import { loadEnv } from '../src/env.js'
import { seedGenreGuide } from '../src/genre-guide.js'
import { GENRES } from '../src/genres.js'
import { linkRecordings } from '../src/recordings.js'
import { seedSoulListening } from '../src/soul-listening.js'

loadEnv()

const MOCK_ARTISTS = ['Mock Artist A', 'Mock Artist B', 'Mock Artist C'] as const

async function removeMockSongs(tx: Prisma.TransactionClient): Promise<number> {
  const songs = await tx.song.findMany({
    where: { title: { startsWith: 'Mock Song ' } },
    select: { id: true },
  })
  const songIds = songs.map((song) => song.id)
  const playlists = songIds.length === 0
    ? []
    : await tx.playlistEntry.findMany({
      where: { songId: { in: songIds } },
      select: { playlistId: true },
      distinct: ['playlistId'],
    })

  if (songIds.length > 0) {
    await tx.playlistEntry.deleteMany({ where: { songId: { in: songIds } } })
    await tx.chartEntry.deleteMany({ where: { songId: { in: songIds } } })
    await tx.song.deleteMany({ where: { id: { in: songIds } } })
  }

  await tx.chart.deleteMany({
    where: {
      OR: [
        { sourceName: { startsWith: 'Mock ' } },
        { methodologyNote: { startsWith: 'Synthetic mock data' } },
      ],
    },
  })
  await tx.artist.deleteMany({
    where: { name: { in: [...MOCK_ARTISTS] }, songs: { none: {} } },
  })

  for (const { playlistId } of playlists) {
    const entries = await tx.playlistEntry.findMany({
      where: { playlistId },
      orderBy: { position: 'asc' },
      select: { id: true, position: true },
    })
    const maxPosition = entries.reduce((max, entry) => Math.max(max, entry.position), 0)
    const offset = maxPosition + entries.length
    for (const [index, entry] of entries.entries()) {
      await tx.playlistEntry.update({
        where: { id: entry.id },
        data: { position: offset + index + 1 },
      })
    }
    for (const [index, entry] of entries.entries()) {
      await tx.playlistEntry.update({
        where: { id: entry.id },
        data: { position: index + 1 },
      })
    }
  }

  return songIds.length
}

async function main(): Promise<void> {
  const prisma = new PrismaClient()
  try {
    const removed = await prisma.$transaction(async (tx) => {
      for (const genre of GENRES) {
        await tx.genre.upsert({
          where: { slug: genre.slug },
          create: { slug: genre.slug, name: genre.name, sortOrder: genre.sortOrder },
          update: { name: genre.name, sortOrder: genre.sortOrder },
        })
      }
      const parents = await seedGenreGuide(tx)
      const removed = await removeMockSongs(tx)
      return { parents, removed }
    }, { timeout: 120_000 })
    console.log(`Seeded ${GENRES.length} chart genres and ${removed.parents} guide families.`)
    console.log(`Removed ${removed.removed} mock songs.`)
    await seedSoulListening(prisma)
    const linked = await linkRecordings(prisma)
    console.log(`Linked ${linked} songs that had no recording yet.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
