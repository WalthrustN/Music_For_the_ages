import type { Prisma } from '@prisma/client'
import { GENRES, type GenreSlug } from './genres.js'

export type GuideEra = {
  years: string
  text: string
  openGenreSlug?: string
  openYear?: number
}

type GuideParent = {
  slug: string
  name: string
  sortOrder: number
  summary: string
  aliases?: string[]
  eras: GuideEra[]
}

type ChartGuide = {
  parentSlug?: string
  summary: string
  groupLabel?: string
  originYear?: number
  aliases?: string[]
  eras?: GuideEra[]
}

const SOUL_SUMMARY = 'Soul here runs from Clyde McPhatter’s first hit in 1950 and the “5” Royales through Billboard’s soul chart, which ends in June 1982. Early years are compiled from rhythm-and-blues top 10s and placed in the year the single was released. Charts after the 1982 rename are filed under R&B and rap.'

const CHART_GUIDE: Record<GenreSlug, ChartGuide> = {
  soul: {
    parentSlug: 'soul-rnb-funk',
    originYear: 1950,
    summary: SOUL_SUMMARY,
    eras: [
      {
        years: '1950–1953',
        text: 'Clyde McPhatter sings lead with the Dominoes, then forms the Drifters. The "5" Royales come out of gospel in Winston-Salem. These years hold their rhythm-and-blues top 10s, in the year each single came out. The rest of early rhythm and blues stays in that genre.',
        openGenreSlug: 'soul',
        openYear: 1950,
      },
      {
        years: '1954–1959',
        text: 'Ray Charles puts a gospel voice on rhythm-and-blues rhythm with “I Got a Woman.” Sam Cooke, James Brown, and Jackie Wilson follow. The year’s list is still a compiled set of singles, filed by release date.',
        openGenreSlug: 'soul',
        openYear: 1954,
      },
      {
        years: '1960–1968',
        text: 'The word soul spreads. Stax in Memphis and Atlantic carry southern and deep soul. Motown in Detroit makes a smoother pop-soul. Aretha Franklin’s 1967 Atlantic records are the peak of the classic era.',
        openGenreSlug: 'soul',
        openYear: 1960,
      },
      {
        years: '1969–1982',
        text: 'Billboard names the chart soul: Best Selling Soul Singles from August 1969, then Hot Soul Singles from July 1973 through June 1982. Philadelphia soul, Al Green, and Stevie Wonder sit in this stretch.',
        openGenreSlug: 'soul',
        openYear: 1969,
      },
      {
        years: 'After June 1982',
        text: 'Billboard renames the chart Hot Black Singles, then Hot R&B, then Hot R&B/Hip-Hop. The music widens into funk, contemporary R&B, and rap. Those later charts belong to the R&B and rap genres here, not to soul.',
      },
    ],
  },
  blues: {
    summary: 'Blues is the family of songs that grew out of the Black South in the early twentieth century: a singer, a guitar or a piano, and a line that turns and then turns again. This chart runs from the country-blues records of the 1920s through the electric bands that followed them north. Delta, Chicago, jump, and the other regional styles will be pages under this one.',
    eras: [
      {
        years: '1900s–1920s',
        text: 'Work songs and dance tunes in the rural South settle into the form singers later call blues. W. C. Handy publishes Memphis blues, and the first country-blues records follow in the 1920s. The archive’s early blues lists are compiled from those records.',
      },
      {
        years: '1930s–1940s',
        text: 'Piedmont fingerpickers, Texas and Memphis singers, and the boogie-woogie pianists. These years are listening lists, not one official chart.',
      },
      {
        years: '1940s–1960s',
        text: 'Amplifiers and the move to Chicago, along with jump blues and the West Coast, turn the music into a band style. British musicians take it up in the 1960s and carry it into rock. Blues rock will have one page, linked from Rock, when that style is written.',
      },
    ],
  },
  ragtime: {
    parentSlug: 'jazz',
    originYear: 1899,
    summary: 'Ragtime is the syncopated piano music of the 1890s and 1900s. It has its own chart, and it sits under jazz as the immediate predecessor. The archive runs from Joplin’s Maple Leaf Rag in 1899 through Eubie Blake’s Charleston Rag in 1917.',
    eras: [
      {
        years: '1899–1917',
        text: 'Classic ragtime, published for the piano and then recorded. These are the years on the ragtime chart. Later jazz lists do not absorb them.',
      },
    ],
  },
  jazz: {
    summary: 'Jazz is the improvised music that took shape in New Orleans around the start of the twentieth century and then kept splitting: swing, bebop, cool, modal, free, fusion, and the styles after those. Ragtime stays on its own chart and is filed here as the predecessor. The jazz chart itself is still sparse. Empty years stay empty.',
    eras: [
      {
        years: '1890s–1910s',
        text: 'Ragtime piano and the brass bands of New Orleans. Joplin’s rags stay on the ragtime chart.',
      },
      {
        years: '1920s–1940s',
        text: 'New Orleans small groups, then swing and the big bands. Ethel Waters and Duke Ellington are among the early recordings in this archive.',
      },
      {
        years: '1940s–1960s',
        text: 'Bebop, cool, hard bop, and modal jazz. The solo and the small group take the place of the dance orchestra.',
      },
      {
        years: '1960s onward',
        text: 'Free jazz, fusion, Latin jazz, and later scenes from ECM to the new wave of British jazz. Those styles will get their own pages. They do not yet have charts here.',
      },
    ],
  },
  'rap-hip-hop': {
    originYear: 1973,
    aliases: ['Rap', 'Rap/Hip-Hop'],
    summary: 'Hip-hop is the music built from rapping, DJing, and the break, starting in the Bronx in the 1970s. This chart is the archive’s rap and hip-hop list. East Coast, West Coast, the South, drill, grime, and the other regional styles belong under this family. Trap as a rap style lives here. The later electronic style of the same name will be a different page.',
    eras: [
      {
        years: '1973–1979',
        text: 'DJ Kool Herc extends the break at Bronx parties. MCing, dancing, and graffiti grow up around the same parties.',
      },
      {
        years: '1979–1986',
        text: 'The first rap singles, then the denser rhymes and sample-built tracks of the golden age.',
      },
      {
        years: '1990s',
        text: 'Regional scenes harden: New York boom bap, Los Angeles and G-funk, Houston, Atlanta, and Memphis.',
      },
      {
        years: '2000s onward',
        text: 'Southern trap becomes the mainstream rap sound. Drill, grime, and scenes outside the United States follow. This archive does not yet split those styles onto their own charts.',
      },
    ],
  },
  rnb: {
    parentSlug: 'soul-rnb-funk',
    originYear: 1945,
    aliases: ['Rhythm and blues'],
    summary: 'Rhythm and blues here is the jump-blues singles of the 1940s and 1950s, and the chart that continues after soul’s boundary. The early jump-blues sides live in this list. After Billboard renames the soul chart in June 1982, the later Black popular charts are filed as R&B.',
    eras: [
      {
        years: '1940s–1950s',
        text: 'Jump bands and the rhythm-and-blues singles. The archive’s early R&B lists are these records. Soul keeps the gospel-voiced line that starts with Clyde McPhatter in 1950.',
      },
      {
        years: 'After June 1982',
        text: 'Billboard’s renamed chart, from Hot Black Singles through Hot R&B and Hot R&B/Hip-Hop. The soul page stops at the rename. Later lists belong here, and rap that the archive files as hip-hop stays on the hip-hop chart.',
      },
    ],
  },
  'reggae-dancehall': {
    parentSlug: 'caribbean',
    groupLabel: 'Jamaica',
    originYear: 1968,
    aliases: ['Reggae', 'Dancehall'],
    summary: 'Reggae and dancehall share one chart: the Jamaican popular styles from ska and rocksteady through roots reggae, dub, and the digital dancehall that followed. Kompa has its own chart. Calypso, soca, and the other island styles will be pages under Caribbean.',
  },
  kompa: {
    parentSlug: 'caribbean',
    groupLabel: 'Haiti',
    originYear: 1955,
    aliases: ['Konpa', 'Konpa dirèk'],
    summary: 'Kompa, or konpa dirèk, is the Haitian dance-band style that took shape in the 1950s. This chart is the archive’s Haitian list. Mini-jazz, rara, twoubadou, and rasin will be described under Caribbean. They are not separate charts yet.',
  },
  japanese: {
    parentSlug: 'east-asia',
    groupLabel: 'Japan',
    summary: 'Japanese in this archive is a regional chart, not one style. Enka, city pop, J-pop, and the rest will be separate pages under East Asia. Until those pages exist, Japanese popular records stay on this list.',
  },
  'british-soul': {
    parentSlug: 'soul-rnb-funk',
    originYear: 1964,
    summary: 'British soul is the UK’s own take on American soul and R&B, from the 1960s bands and singers through the later voices that grew up on that music. Lovers rock, the Jamaican romantic style popular in Britain, will have its home under Caribbean. This chart is the British soul list.',
  },
  afrobeats: {
    parentSlug: 'african',
    groupLabel: 'West Africa',
    originYear: 2010,
    summary: 'Afrobeats is the West African pop of the 2000s and 2010s, sung in English, Pidgin, Yoruba, and other languages, and built from highlife, hiplife, and Nigerian pop. Afrobeat is Fela Kuti’s music from the 1970s. That style will have its own page under African. This chart is Afrobeats only.',
  },
  gospel: {
    parentSlug: 'gospel-and-religious',
    summary: 'Gospel in this archive is the hymn, the spiritual, and the Black gospel record, from the 1640 Bay Psalm Book onward. Music from outside that tradition will be separate pages under Gospel and religious. This chart stays the Christian and African American sacred list.',
  },
  classical: {
    summary: 'Classical here means the written concert tradition from medieval chant through the present: opera, symphony, chamber music, and the solo recital. A work is filed by the year of its premiere or first publication, starting with Heinrich Isaac in 1492. Baroque, Romantic, and later eras share this one chart until they have pages of their own.',
    eras: [
      {
        years: 'Before 1600',
        text: 'Medieval and Renaissance music. The archive’s earliest classical entries sit in these years, including Heinrich Isaac in 1492.',
      },
      {
        years: '1600–1750',
        text: 'Baroque opera, the concerto, and sacred music. Bach, Handel, and Vivaldi are filed by first performance or publication.',
      },
      {
        years: '1750–1900',
        text: 'The Classical era and the Romantics, from Haydn and Mozart through Johann Strauss II’s Blue Danube in 1867 and Tchaikovsky’s Waltz of the Flowers in 1892.',
      },
      {
        years: '1900 onward',
        text: 'Impressionism, modernism, minimalism, and music written for film. A film score stays with this chart until a soundtrack page exists.',
      },
    ],
  },
  country: {
    parentSlug: 'country-folk-americana',
    originYear: 1927,
    summary: 'Country is the commercial style that came out of the rural South and West: honky-tonk, the Nashville sound, outlaw, and the later radio styles. Old-time, bluegrass, and Americana will be pages under Country, folk and Americana. This chart is the country list.',
  },
  latin: {
    parentSlug: 'latin-american',
    groupLabel: 'Latin America',
    summary: 'Latin is the broad list for Latin American popular music outside the Brazilian chart: salsa, regional Mexican, Latin pop, and the styles filed with them. Brazilian music has its own chart. Caribbean styles that already have a chart, such as reggae and kompa, stay on those lists.',
  },
  brazilian: {
    parentSlug: 'latin-american',
    groupLabel: 'Brazil',
    summary: 'Brazilian is the listening list for samba, choro, baião, bossa nova, tropicália, MPB, pagode, axé, and later Brazilian pop. The archive treats these as one national chart for now. Each style will be described on its own page under Latin American. Bossa nova’s home will be that Brazilian page, with a link from jazz.',
  },
}

const GUIDE_PARENTS: GuideParent[] = [
  {
    slug: 'soul-rnb-funk',
    name: 'Soul, R&B and funk',
    sortOrder: 35,
    summary: 'The Black popular music that runs from 1940s rhythm and blues through soul, funk, disco, and contemporary R&B. The archive does not put all of it on one chart. Soul, R&B, and British soul each keep their own year lists, and the soul list stops where Billboard stopped using that name.',
    eras: [
      {
        years: '1940s–1950s',
        text: 'Jump bands and vocal groups. The rhythm-and-blues chart holds those singles. Doo-wop shares the same radio and will be its own page when it is written.',
      },
      {
        years: '1950–1982',
        text: 'Soul, from Clyde McPhatter and the gospel-voiced singers through Stax, Motown, and Philadelphia. The soul chart in this archive ends in June 1982, when Billboard renames the list.',
      },
      {
        years: '1960s–1970s',
        text: 'Funk, then disco and boogie, from the same bands and labels. They do not yet have their own charts here.',
      },
      {
        years: 'After 1982',
        text: 'Contemporary R&B, new jack swing, and neo-soul. Those later Billboard lists are filed under R&B. Rap is filed under hip-hop.',
      },
    ],
  },
  {
    slug: 'gospel-and-religious',
    name: 'Gospel and religious',
    sortOrder: 45,
    summary: 'Sacred song, starting with the gospel chart this archive already keeps: Protestant hymns, spirituals, and Black gospel, from the 1640 Bay Psalm Book. Qawwali, nasheed, kirtan, and the other traditions will be separate pages under this family, each with one home.',
    eras: [
      {
        years: '1640 onward',
        text: 'English-language psalm books and hymns in North America. The gospel chart starts here, with the Bay Psalm Book.',
      },
      {
        years: 'Nineteenth century',
        text: 'Spirituals, shape-note singing, and the camp-meeting song.',
      },
      {
        years: '1920s–1960s',
        text: 'Black gospel quartets and soloists, and the singers who later carried that voice into soul.',
      },
      {
        years: 'Later',
        text: 'Urban contemporary gospel, CCM, and praise and worship. Styles from other traditions will be added as their own pages, not mixed into the gospel chart.',
      },
    ],
  },
  {
    slug: 'caribbean',
    name: 'Caribbean',
    sortOrder: 48,
    summary: 'The dance and song styles of the Caribbean. The islands kept trading musicians, so the family is geographic. Reggae and dancehall share a chart. Kompa has its own. Calypso, soca, merengue, bachata, and Cuban son will be added under this page. Lovers rock is Jamaican and will have its home here.',
    eras: [
      {
        years: 'Nineteenth century–1920s',
        text: 'Mento in Jamaica, Haitian meringue and twoubadou, Trinidadian calypso, and Cuban son and rumba. The later pop forms come out of these.',
      },
      {
        years: '1950s–1970s',
        text: 'Ska, rocksteady, then reggae and dub in Jamaica. Haitian kompa becomes the dance-band style. This archive charts reggae and dancehall together, and kompa on its own.',
      },
      {
        years: '1980s onward',
        text: 'Dancehall in Jamaica, soca in Trinidad, zouk in the French Antilles, and bachata and merengue from the Spanish-speaking islands. Reggaeton comes later, out of Panama and Puerto Rico.',
      },
    ],
  },
  {
    slug: 'latin-american',
    name: 'Latin American',
    sortOrder: 51,
    summary: 'Popular and regional music from Latin America, plus the Brazilian styles this archive already charts on their own. Salsa, tango, and regional Mexican belong here. The Latin chart and the Brazilian chart are the two year lists. Caribbean styles that already have a chart stay on the Caribbean page.',
    eras: [
      {
        years: 'Late nineteenth century–1930s',
        text: 'Tango in the Río de la Plata, and samba in Brazil. Cuban son feeds both the Caribbean pages and the later New York styles.',
      },
      {
        years: '1940s–1960s',
        text: 'Mambo and cha-cha-chá, mariachi and ranchera on record, and the start of bossa nova.',
      },
      {
        years: '1960s–1980s',
        text: 'Salsa in New York, MPB and tropicália in Brazil, and norteño and banda across Mexico and the border.',
      },
      {
        years: '1990s onward',
        text: 'Latin pop, funk carioca, sertanejo, and corridos tumbados. The Latin and Brazilian lists are compiled charts and listening lists. They are not a claim that every style already has a year-by-year chart.',
      },
    ],
  },
  {
    slug: 'african',
    name: 'African',
    sortOrder: 54,
    summary: 'A family for the popular styles of Africa. Afrobeats, the West African pop this archive charts, is one of them. Afrobeat is Fela Kuti’s 1970s music and will be a different page. Highlife, soukous, amapiano, and the rest will each get one row. A style that also belongs to electronic music or jazz keeps a single home, and the other family will link to it.',
    eras: [
      {
        years: '1920s–1950s',
        text: 'Highlife on the West African coast, and Congolese rumba from Cuban records played back across the Atlantic.',
      },
      {
        years: '1960s–1980s',
        text: 'Fela’s Afrobeat in Lagos, soukous in Kinshasa, mbalax in Dakar, and ethio-jazz in Addis Ababa. Raï moves from Oran toward Paris. Raï’s home will be Middle East and North Africa, with a link from this page.',
      },
      {
        years: '1990s–2000s',
        text: 'Kwaito in South Africa, and the hiplife and Afrobeats generation in Ghana and Nigeria. Afrobeats is the name on this archive’s chart.',
      },
      {
        years: '2010s onward',
        text: 'Amapiano from Johannesburg, gqom, and Afro-house. Many of these have no chart from before streaming. A list for them would have to be built from the years the records actually exist.',
      },
    ],
  },
  {
    slug: 'rock',
    name: 'Rock',
    sortOrder: 57,
    summary: 'Rock and roll and the guitar band that followed it, from the 1950s records through punk’s cousins, indie, and the scenes that stayed with the form. This archive does not yet keep a rock chart. Metal, punk, and hardcore have their own family pages. Blues rock will have one home and a link from the other family.',
    eras: [
      {
        years: '1950s',
        text: 'Rock and roll and rockabilly, out of rhythm and blues, country, and gospel.',
      },
      {
        years: '1960s',
        text: 'The British Invasion, folk rock, psychedelia, and the first hard rock.',
      },
      {
        years: '1970s–1980s',
        text: 'Punk and post-punk split off into their own family. Metal does the same. Album rock remains the mainstream.',
      },
      {
        years: '1980s–1990s',
        text: 'Alternative, indie, grunge, and Britpop. Later styles, from post-rock to J-rock, will be added as pages under this family. J-rock’s home will be East Asia, with a link from here.',
      },
    ],
  },
  {
    slug: 'metal',
    name: 'Metal',
    sortOrder: 63,
    summary: 'The loud, riff-built branch that starts with heavy metal at the end of the 1960s and then splits into thrash, death, black, doom, and the styles that followed. There is no metal chart in this archive yet. Visual kei will be filed with the Japanese pages and linked from here.',
    eras: [
      {
        years: 'Late 1960s–1970s',
        text: 'Heavy metal grows out of hard rock: louder riffs, higher voices, and a taste for the occult and the fantastic.',
      },
      {
        years: 'Late 1970s–1980s',
        text: 'The new wave of British heavy metal, then thrash and speed metal, and the first death and black metal.',
      },
      {
        years: '1990s',
        text: 'Groove metal, nu metal, and metalcore reach a wider audience. Symphonic and gothic metal build longer forms.',
      },
      {
        years: '2000s onward',
        text: 'Metalcore, deathcore, and djent. The older underground styles keep their own scenes beside them.',
      },
    ],
  },
  {
    slug: 'punk-and-hardcore',
    name: 'Punk and hardcore',
    sortOrder: 66,
    aliases: ['Punk', 'Hardcore'],
    summary: 'The short, fast reaction to arena rock, and the harder styles that came straight out of it. The 1970s punk bands, hardcore, Oi!, anarcho-punk, and riot grrrl belong here. There is no punk chart in this archive yet.',
    eras: [
      {
        years: '1974–1979',
        text: 'Punk in New York and London. The American bands are rougher. The British ones are a pop moment and a scandal at the same time.',
      },
      {
        years: '1980s',
        text: 'Hardcore in Los Angeles, Washington, D.C., and the north of England. Crust, Oi!, and anarcho-punk split off.',
      },
      {
        years: '1990s',
        text: 'Riot grrrl, skate punk, and post-hardcore. Pop punk becomes a radio style and can be linked from Pop when that page exists.',
      },
      {
        years: '2000s onward',
        text: 'The underground continues. Afro-punk names a scene and a festival more than a single sound.',
      },
    ],
  },
  {
    slug: 'pop',
    name: 'Pop',
    sortOrder: 69,
    summary: 'The song aimed at a wide audience: a chorus, a singer, and a production style that changes every decade. Tin Pan Alley, the teenage pop of the 1960s, synth-pop, and the idol industries of Korea, Japan, and elsewhere sit here. City pop, enka, and J-pop will have their home on the East Asia page, with a link from here. There is no general pop chart in this archive yet.',
    eras: [
      {
        years: '1900–1950',
        text: 'Tin Pan Alley, the crooners, and traditional pop. The song is written for the sheet-music counter and then for the radio.',
      },
      {
        years: '1960s–1970s',
        text: 'Teen pop and bubblegum, then soft rock. The singer-songwriter crosses the same charts.',
      },
      {
        years: '1980s–1990s',
        text: 'Synth-pop, Europop, and the global teen acts. J-pop, and later K-pop, build idol systems of their own.',
      },
      {
        years: '2010s onward',
        text: 'Streaming pop, bedroom pop, and hyperpop, plus C-pop, T-pop, V-pop, and OPM. Each of those will be its own page. T-pop, V-pop, and OPM keep their home in Southeast Asia and Oceania.',
      },
    ],
  },
  {
    slug: 'electronic-and-dance',
    name: 'Electronic and dance',
    sortOrder: 72,
    aliases: ['Dance', 'EDM'],
    summary: 'Music made for the dance floor, or for the studio as an instrument: house, techno, drum and bass, dubstep, and the styles around them. Trap in this family means the electronic style. Atlanta trap keeps its home under hip-hop. Amapiano, baile funk, and Afro-house will each keep a single page and be linked from here. There is no electronic chart in this archive yet.',
    eras: [
      {
        years: '1970s–early 1980s',
        text: 'Disco’s drum machines, then house in Chicago and techno in Detroit. Electro and early industrial sit alongside them.',
      },
      {
        years: 'Late 1980s–1990s',
        text: 'Acid house and rave in Britain, trance, jungle and drum and bass, and the ambient and IDM records made away from the club.',
      },
      {
        years: '2000s',
        text: 'Dubstep, the descendants of UK garage, and the festival sound, including the trap that borrowed rap drums for the drop.',
      },
      {
        years: '2010s onward',
        text: 'Club styles that traveled with the internet: footwork, ballroom, Jersey club, and Afro-house. Many have no pre-streaming chart. Jersey club can also be linked from hip-hop.',
      },
    ],
  },
  {
    slug: 'country-folk-americana',
    name: 'Country, folk and Americana',
    sortOrder: 75,
    summary: 'The rural and songwriter traditions of the United States, and the older British and Irish song they partly come from. Country is the chart this archive already keeps. Old-time, bluegrass, honky-tonk, the folk revival, and Americana will be pages under this family. Cajun and zydeco belong here too.',
    eras: [
      {
        years: 'Eighteenth–nineteenth century',
        text: 'Ballads and fiddle tunes in the Appalachians, and the dance music of rural communities.',
      },
      {
        years: '1920s–1940s',
        text: 'The first country records, old-time and early bluegrass, Western swing, and honky-tonk.',
      },
      {
        years: '1950s–1970s',
        text: 'The Nashville sound, the Bakersfield sound, outlaw country, and the American folk revival.',
      },
      {
        years: '1980s onward',
        text: 'Country pop, alt-country, and Americana as a name for the songwriter wing. Bro-country is the radio style of the 2010s. Celtic, Irish, Scottish, and English folk will sit beside these pages when they are written.',
      },
    ],
  },
  {
    slug: 'european-regional',
    name: 'European regional',
    sortOrder: 78,
    summary: 'Styles tied to a European language or city that are not already covered by classical, pop, or rock. Flamenco, fado, chanson, schlager, rebetiko, Balkan brass, and klezmer belong here. Klezmer is secular instrumental music. A religious page may point to it, and its home is here. There is no chart for this family yet.',
    eras: [
      {
        years: 'Older traditional forms',
        text: 'Flamenco in Andalusia, fado in Lisbon, rebetiko in the Greek ports, and klezmer in Ashkenazi communities.',
      },
      {
        years: 'Twentieth-century song',
        text: 'French chanson and yé-yé, German schlager, Italian canzone, and the Neapolitan song.',
      },
      {
        years: 'Late twentieth century',
        text: 'Balkan brass, turbo-folk, Eurodance, and Hi-NRG. The dance styles overlap electronic music and can be linked from that page.',
      },
      {
        years: 'Present',
        text: 'The same regional styles on record and on streaming, often without a historical trade-paper chart to import.',
      },
    ],
  },
  {
    slug: 'middle-east-and-north-africa',
    name: 'Middle East and North Africa',
    sortOrder: 81,
    summary: 'Arabic, Turkish, Persian, and nearby classical and popular styles. Tarab, raï, arabesk, and the national pop industries belong here. Raï’s home is this page. The African family will link to it. There is no chart for this family yet. A style such as mahraganat, widely recorded only from the 2000s, would need a list built from those years forward.',
    eras: [
      {
        years: 'Classical traditions',
        text: 'Arabic tarab, Turkish classical music, and Persian classical music: modal systems with their own instruments and forms.',
      },
      {
        years: 'Twentieth-century song',
        text: 'Egyptian and Levantine Arabic pop, Turkish arabesk, and Persian pop.',
      },
      {
        years: 'Late twentieth century',
        text: 'Raï from Oran, dabke as a dance across the Levant, and Mizrahi music in Israel.',
      },
      {
        years: '2000s onward',
        text: 'Shaabi and mahraganat in Egypt, and khaleeji pop from the Gulf. Mahraganat is a streaming-era style. There is no older chart to copy.',
      },
    ],
  },
  {
    slug: 'south-asia',
    name: 'South Asia',
    sortOrder: 84,
    summary: 'The classical systems of the subcontinent, and the film and popular music most people actually hear. Hindustani and Carnatic music, Bollywood, ghazal, bhangra, and the regional film industries belong here. Qawwali will have one page, and Gospel and religious can link to it. There is no South Asian chart in this archive yet.',
    eras: [
      {
        years: 'Classical traditions',
        text: 'Hindustani music in the north and Carnatic music in the south, taught through lineages and ragas.',
      },
      {
        years: 'Twentieth century',
        text: 'Film song becomes the popular music of India. Ghazal and qawwali circulate on record beside it.',
      },
      {
        years: 'Late twentieth century',
        text: 'Bhangra and Punjabi pop, in South Asia and then in Britain. Tamil and Telugu film music are industries of their own.',
      },
      {
        years: '2000s onward',
        text: 'Desi hip-hop and the streaming pop of the diaspora. Those styles can be linked from hip-hop without a second row.',
      },
    ],
  },
  {
    slug: 'east-asia',
    name: 'East Asia',
    sortOrder: 87,
    summary: 'Traditional and popular music of Japan, Korea, China, and nearby. This archive already keeps a Japanese chart, which is a regional list rather than a single style. Enka, city pop, J-pop, K-pop, Mandopop, and Cantopop will be separate pages. A style that is also pop or rock, such as city pop or J-rock, keeps its home here.',
    eras: [
      {
        years: 'Court and folk',
        text: 'Japanese gagaku and min’yō, Korean pansori, and Chinese opera. These are not what the Japanese chart holds.',
      },
      {
        years: 'Twentieth century',
        text: 'Enka and kayōkyoku in Japan, trot in Korea, and Mandarin and Cantonese popular song from Shanghai and Hong Kong.',
      },
      {
        years: '1970s–1990s',
        text: 'City pop, J-pop, and Cantopop as modern studio styles. The Japanese chart is where those records go until the styles are split.',
      },
      {
        years: '1990s onward',
        text: 'K-pop as a global industry, C-pop, and Taiwanese Hokkien pop. Anime songs and Vocaloid will be their own pages under this family.',
      },
    ],
  },
  {
    slug: 'southeast-asia-and-oceania',
    name: 'Southeast Asia and Oceania',
    sortOrder: 93,
    summary: 'Popular and traditional music from Southeast Asia and the Pacific, including Australia’s own rock tradition. Gamelan, dangdut, luk thung, OPM, Hawaiian slack-key, and Aboriginal Australian music belong here. T-pop and V-pop will have one home. The pop family can link to them. There is no chart for this family yet.',
    eras: [
      {
        years: 'Court and village',
        text: 'Javanese and Balinese gamelan, Filipino kundiman, and Hawaiian song from before the tourist era.',
      },
      {
        years: 'Twentieth century',
        text: 'Kroncong and dangdut in Indonesia, luk thung and mor lam in Thailand, and OPM in the Philippines.',
      },
      {
        years: 'Late twentieth century',
        text: 'Australian pub rock, Pinoy hip-hop, and the national pop industries.',
      },
      {
        years: '2010s onward',
        text: 'T-pop and V-pop on streaming. A chart for these would start in the years the music is documented, not in an invented early history.',
      },
    ],
  },
  {
    slug: 'other',
    name: 'Other',
    sortOrder: 200,
    summary: 'Recorded music that is not a style family: soundtracks, musical theatre, video game music, children’s music, holiday records, comedy, new age, spoken word, and field recordings. Each of these will be its own page. Film scores that are also concert works stay with classical until a soundtrack page exists. None of these have a chart in this archive yet.',
    eras: [
      {
        years: 'Early twentieth century',
        text: 'Musical theatre beside Tin Pan Alley. Marching band and national anthems are music for an occasion, and they will have their own pages.',
      },
      {
        years: 'Mid-century',
        text: 'Film scores, exotica, and easy listening as studio genres of their own.',
      },
      {
        years: 'Later',
        text: 'Video game music, new age, spoken word, and the comedy or novelty record. Children’s music and holiday records are lists for an age or a season.',
      },
      {
        years: 'Present',
        text: 'Sleep and ASMR recordings, and field recordings published as albums. They are filed here so the style families stay about music people play for its own sake.',
      },
    ],
  },
]

/** Cross-listings for a style whose home is another family. Empty until those styles have rows. */
export const GUIDE_LINKS: { fromSlug: string; toSlug: string }[] = []

export async function seedGenreGuide(tx: Prisma.TransactionClient): Promise<number> {
  for (const parent of GUIDE_PARENTS) {
    await tx.genre.upsert({
      where: { slug: parent.slug },
      create: {
        slug: parent.slug,
        name: parent.name,
        sortOrder: parent.sortOrder,
        summary: parent.summary,
        guideOnly: true,
      },
      update: {
        name: parent.name,
        sortOrder: parent.sortOrder,
        summary: parent.summary,
        guideOnly: true,
        groupLabel: null,
        originYear: null,
        parentId: null,
      },
    })
  }

  const slugs = [...GENRES.map((genre) => genre.slug), ...GUIDE_PARENTS.map((parent) => parent.slug)]
  const rows = await tx.genre.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  })
  const idBySlug = new Map(rows.map((row) => [row.slug, row.id]))

  for (const genre of GENRES) {
    const guide = CHART_GUIDE[genre.slug]
    let parentId: number | null = null
    if (guide.parentSlug) {
      parentId = idBySlug.get(guide.parentSlug) ?? null
      if (parentId == null) throw new Error(`Unknown parent "${guide.parentSlug}" for ${genre.slug}`)
    }
    await tx.genre.update({
      where: { slug: genre.slug },
      data: {
        summary: guide.summary,
        guideOnly: false,
        groupLabel: guide.groupLabel ?? null,
        originYear: guide.originYear ?? null,
        parentId,
      },
    })
  }

  const ids = rows.map((row) => row.id)
  await tx.genreAlias.deleteMany({ where: { genreId: { in: ids } } })
  await tx.genreEra.deleteMany({ where: { genreId: { in: ids } } })
  await tx.genreLink.deleteMany({
    where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] },
  })

  const aliases: { genreId: number; name: string }[] = []
  const eras: {
    genreId: number
    sortOrder: number
    years: string
    text: string
    openGenreSlug: string | null
    openYear: number | null
  }[] = []

  function collect(slug: string, aliasesFor: string[] | undefined, eraList: GuideEra[] | undefined) {
    const genreId = idBySlug.get(slug)
    if (!genreId) return
    for (const name of aliasesFor ?? []) aliases.push({ genreId, name })
    for (const [index, era] of (eraList ?? []).entries()) {
      eras.push({
        genreId,
        sortOrder: index,
        years: era.years,
        text: era.text,
        openGenreSlug: era.openGenreSlug ?? null,
        openYear: era.openYear ?? null,
      })
    }
  }

  for (const genre of GENRES) {
    const guide = CHART_GUIDE[genre.slug]
    collect(genre.slug, guide.aliases, guide.eras)
  }
  for (const parent of GUIDE_PARENTS) collect(parent.slug, parent.aliases, parent.eras)

  if (aliases.length > 0) await tx.genreAlias.createMany({ data: aliases })
  if (eras.length > 0) await tx.genreEra.createMany({ data: eras })

  const links = GUIDE_LINKS.flatMap((link) => {
    const fromId = idBySlug.get(link.fromSlug)
    const toId = idBySlug.get(link.toSlug)
    if (!fromId || !toId || fromId === toId) return []
    return [{ fromId, toId }]
  })
  if (links.length > 0) await tx.genreLink.createMany({ data: links })

  return GUIDE_PARENTS.length
}
