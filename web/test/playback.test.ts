import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChartSong } from '../src/types.ts'
import {
  catalogYears,
  rotateToSong,
  stationLabel,
  stationYearCandidates,
  tracksFromChart,
  yearAfter,
} from '../src/playback.ts'

function song(id: number, title: string, videoId: string | null): ChartSong {
  return {
    bestRank: id,
    song: { id, title, featuredArtists: null, releaseYear: null, youtubeVideoId: videoId },
    artist: { id, name: `Artist ${id}` },
    charts: [],
  }
}

describe('genre station order', () => {
  const cells = [
    { genreSlug: 'soul', year: 1972, entryCount: 3 },
    { genreSlug: 'soul', year: 1970, entryCount: 2 },
    { genreSlug: 'soul', year: 1974, entryCount: 1 },
    { genreSlug: 'soul', year: 1973, entryCount: 0 },
    { genreSlug: 'funk', year: 1968, entryCount: 4 },
  ]

  it('lists the years a genre actually has, oldest first', () => {
    assert.deepEqual(catalogYears(cells, 'soul'), [1970, 1972, 1974])
  })

  it('moves to the next catalog year and wraps to the oldest', () => {
    const years = [1970, 1972, 1974]
    assert.equal(yearAfter(years, 1970), 1972)
    assert.equal(yearAfter(years, 1972), 1974)
    assert.equal(yearAfter(years, 1974), 1970)
    assert.equal(yearAfter(years, 1971), 1972)
  })

  it('plays the chosen song, then the rest of that year, before leaving it', () => {
    const tracks = tracksFromChart([
      song(1, 'One', 'a'),
      song(2, 'Two', null),
      song(3, 'Three', 'c'),
      song(4, 'Four', 'd'),
    ], 1972)
    assert.deepEqual(tracks.map((track) => track.title), ['One', 'Three', 'Four'])
    assert.deepEqual(rotateToSong(tracks, 3).map((track) => track.songId), [3, 4, 1])
  })

  it('after the newest year, offers the oldest year before replaying the year just heard', () => {
    const years = [1970, 1972, 1974]
    assert.deepEqual(stationYearCandidates(years, 1972, false), [1974, 1970])
    assert.deepEqual(stationYearCandidates(years, 1974, false), [1970, 1972])
    assert.deepEqual(stationYearCandidates(years, 1974, true), [1970, 1972, 1974])
    assert.deepEqual(stationYearCandidates([1972], 1972, false), [])
    assert.deepEqual(stationYearCandidates([1972], 1972, true), [1972])
  })

  it('labels the player with the genre and the year now playing', () => {
    assert.equal(stationLabel('Soul', 1972), 'Soul · 1972')
  })
})
