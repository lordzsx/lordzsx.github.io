// AniList GraphQL client: one data source for anime, manga, manhwa and manhua.
// Responses are cached in memory and in sessionStorage, and rate limits (429)
// are retried after the delay AniList asks for.

const ENDPOINT = 'https://graphql.anilist.co'
const memCache = new Map()
const TTL = 10 * 60 * 1000

function cacheKey(query, variables) {
  return query.replace(/\s+/g, ' ').slice(0, 120) + JSON.stringify(variables || {})
}

// at most 2 requests in flight, so pages never burst past AniList's limits
let active = 0
const waiting = []
async function slot() {
  if (active < 2) { active++; return }
  await new Promise((r) => waiting.push(r))
  active++
}
function release() { active--; waiting.shift()?.() }

const inflight = new Map()

export function gql(query, variables = {}, opts = {}) {
  const key = cacheKey(query, variables)
  if (inflight.has(key)) return inflight.get(key)
  const p = gqlInner(query, variables, opts).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

async function gqlInner(query, variables, { ttl = TTL } = {}) {
  const key = cacheKey(query, variables)
  const now = Date.now()
  const hit = memCache.get(key)
  if (hit && now - hit.t < ttl) return hit.data
  try {
    const raw = sessionStorage.getItem('al:' + key)
    if (raw) {
      const s = JSON.parse(raw)
      if (now - s.t < ttl) { memCache.set(key, s); return s.data }
    }
  } catch { /* storage unavailable */ }

  let lastErr
  await slot()
  try {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
      })
      if (res.status === 429) {
        const wait = Number(res.headers.get('Retry-After') || 3)
        await new Promise((r) => setTimeout(r, Math.min(wait, 10) * 1000))
        continue
      }
      const json = await res.json()
      if (json.errors && !json.data) throw new Error(json.errors[0]?.message || 'AniList error')
      const entry = { t: Date.now(), data: json.data }
      memCache.set(key, entry)
      try { sessionStorage.setItem('al:' + key, JSON.stringify(entry)) } catch { /* full */ }
      return json.data
    } catch (e) {
      lastErr = e
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }
  } finally { release() }
  throw lastErr || new Error('تعذّر الاتصال بمصدر البيانات')
}

export const CARD_FIELDS = `
  id idMal type format status episodes chapters averageScore meanScore popularity
  countryOfOrigin seasonYear season isAdult
  title { romaji english native userPreferred }
  synonyms
  coverImage { large extraLarge color }
  bannerImage
  genres
  nextAiringEpisode { episode airingAt timeUntilAiring }
`

const PAGE = (args) => `
  query ($page: Int, $perPage: Int ${args.vars || ''}) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage currentPage }
      media(${args.filter}) { ${CARD_FIELDS} }
    }
  }`

// ---- lists -------------------------------------------------------------

export function kindToFilter(kind) {
  switch (kind) {
    case 'manga': return { type: 'MANGA', country: 'JP' }
    case 'manhwa': return { type: 'MANGA', country: 'KR' }
    case 'manhua': return { type: 'MANGA', country: 'CN' }
    default: return { type: 'ANIME', country: null }
  }
}

export async function browse({
  kind = 'anime', page = 1, perPage = 24, search, genre, format, status,
  sort = 'TRENDING_DESC', season, seasonYear, year,
} = {}) {
  const { type, country } = kindToFilter(kind)
  const v = { page, perPage, type, sort: [sort], isAdult: false }
  const vars = ['$type: MediaType', '$sort: [MediaSort]', '$isAdult: Boolean']
  const f = ['type: $type', 'sort: $sort', 'isAdult: $isAdult']
  if (country) { v.country = country; vars.push('$country: CountryCode'); f.push('countryOfOrigin: $country') }
  if (search) { v.search = search; vars.push('$search: String'); f.push('search: $search') }
  if (genre) { v.genre = genre; vars.push('$genre: String'); f.push('genre: $genre') }
  if (format) { v.format = format; vars.push('$format: MediaFormat'); f.push('format: $format') }
  if (status) { v.status = status; vars.push('$status: MediaStatus'); f.push('status: $status') }
  if (season) { v.season = season; vars.push('$season: MediaSeason'); f.push('season: $season') }
  if (seasonYear) { v.seasonYear = seasonYear; vars.push('$seasonYear: Int'); f.push('seasonYear: $seasonYear') }
  if (year) { v.yearLike = `${year}%`; vars.push('$yearLike: String'); f.push('startDate_like: $yearLike') }
  const data = await gql(PAGE({ vars: ', ' + vars.join(', '), filter: f.join(', ') }), v)
  return { items: data.Page.media, hasNext: data.Page.pageInfo.hasNextPage }
}

// ---- home feed: all rails in one request ------------------------------------

export async function homeFeed({ cur, nxt }) {
  const block = (alias, filter) => `${alias}: Page(perPage: 15) { media(${filter}, isAdult: false) { ${CARD_FIELDS} description(asHtml: false) } }`
  const q = `query {
    ${block('trending', 'type: ANIME, sort: [TRENDING_DESC]')}
    ${block('airing', `type: ANIME, season: ${cur.season}, seasonYear: ${cur.year}, sort: [POPULARITY_DESC]`)}
    ${block('upcoming', `type: ANIME, season: ${nxt.season}, seasonYear: ${nxt.year}, sort: [POPULARITY_DESC]`)}
    ${block('manga', 'type: MANGA, countryOfOrigin: JP, sort: [TRENDING_DESC]')}
    ${block('manhwa', 'type: MANGA, countryOfOrigin: KR, sort: [TRENDING_DESC]')}
    ${block('manhua', 'type: MANGA, countryOfOrigin: CN, sort: [TRENDING_DESC]')}
    ${block('top', 'type: ANIME, sort: [SCORE_DESC]')}
  }`
  const d = await gql(q)
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.media]))
}

// ---- detail --------------------------------------------------------------

const DETAIL = `
query ($id: Int) {
  Media(id: $id) {
    ${CARD_FIELDS}
    description(asHtml: false)
    volumes duration source
    startDate { year month day } endDate { year month day }
    studios(isMain: true) { nodes { id name } }
    trailer { id site }
    externalLinks { id url site type language icon color }
    tags { name rank isMediaSpoiler }
    rankings { rank type allTime context season year }
    characters(sort: [ROLE, RELEVANCE], perPage: 30) {
      edges { role node { id name { full native } image { large } } voiceActors(language: JAPANESE) { id name { full } } }
    }
    relations {
      edges { relationType(version: 2) node { ${CARD_FIELDS} startDate { year } } }
    }
    recommendations(sort: RATING_DESC, perPage: 12) {
      nodes { mediaRecommendation { ${CARD_FIELDS} } }
    }
  }
}`

export async function getMedia(id) {
  const data = await gql(DETAIL, { id: Number(id) })
  return data.Media
}

const CHARACTER = `
query ($id: Int) {
  Character(id: $id) {
    id name { full native alternative } image { large }
    description(asHtml: false) gender age dateOfBirth { month day } bloodType favourites
    media(sort: POPULARITY_DESC, perPage: 20) {
      edges { characterRole node { ${CARD_FIELDS} } }
    }
  }
}`

export async function getCharacter(id) {
  const data = await gql(CHARACTER, { id: Number(id) })
  return data.Character
}

// ---- airing --------------------------------------------------------------

const AIRING = `
query ($page: Int, $from: Int, $to: Int, $sort: [AiringSort]) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: $sort) {
      id episode airingAt
      media { ${CARD_FIELDS} }
    }
  }
}`

export async function airingBetween(from, to, sort = 'TIME') {
  let page = 1, all = []
  while (page <= 4) {
    const d = await gql(AIRING, { page, from, to, sort: [sort] }, { ttl: 5 * 60 * 1000 })
    all = all.concat(d.Page.airingSchedules)
    if (!d.Page.pageInfo.hasNextPage) break
    page++
  }
  return all.filter((a) => a.media && !a.media.isAdult)
}

// ---- helpers ---------------------------------------------------------------

export function displayTitle(m) {
  if (!m?.title) return ''
  // Korean / Chinese works: always the English official name when known.
  if (m.countryOfOrigin === 'KR' || m.countryOfOrigin === 'CN') {
    return m.title.english || m.title.romaji || m.title.native
  }
  return m.title.english || m.title.romaji || m.title.native
}

export function kindOf(m) {
  if (!m) return 'anime'
  if (m.type === 'ANIME') return 'anime'
  if (m.countryOfOrigin === 'KR') return 'manhwa'
  if (m.countryOfOrigin === 'CN') return 'manhua'
  return 'manga'
}

export function score10(m) {
  const s = m?.averageScore ?? m?.meanScore
  return s ? (s / 10).toFixed(1) : null
}

export function cleanDescription(text) {
  if (!text) return ''
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\(Source:[^)]*\)/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const KIND_LABEL = { anime: 'أنمي', manga: 'مانجا', manhwa: 'مانهوا', manhua: 'مانها' }

export const FORMAT_LABEL = {
  TV: 'تلفزيوني', TV_SHORT: 'تلفزيوني قصير', MOVIE: 'فيلم', SPECIAL: 'خاصة', OVA: 'أوفا',
  ONA: 'أونا', MUSIC: 'موسيقي', MANGA: 'مانجا', NOVEL: 'رواية', ONE_SHOT: 'ون شوت',
}

export const STATUS_LABEL = {
  RELEASING: 'مستمر', FINISHED: 'منتهي', NOT_YET_RELEASED: 'قريباً',
  CANCELLED: 'متخلى عنه', HIATUS: 'متوقف',
}

export const STATUS_COLOR = {
  RELEASING: 'text-emerald-400', FINISHED: 'text-sky-400', NOT_YET_RELEASED: 'text-amber-400',
  CANCELLED: 'text-red-400', HIATUS: 'text-orange-400',
}

export const SEASON_LABEL = { WINTER: 'شتاء', SPRING: 'ربيع', SUMMER: 'صيف', FALL: 'خريف' }

export const GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha',
  'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
]

export const GENRE_LABEL = {
  Action: 'أكشن', Adventure: 'مغامرة', Comedy: 'كوميديا', Drama: 'دراما', Ecchi: 'إيتشي', Fantasy: 'فانتازيا',
  Horror: 'رعب', 'Mahou Shoujo': 'فتيات سحريات', Mecha: 'ميكا', Music: 'موسيقى', Mystery: 'غموض',
  Psychological: 'نفسي', Romance: 'رومانسي', 'Sci-Fi': 'خيال علمي', 'Slice of Life': 'شريحة من الحياة',
  Sports: 'رياضة', Supernatural: 'خارق للطبيعة', Thriller: 'تشويق',
}

export const RELATION_LABEL = {
  PREQUEL: 'الجزء السابق', SEQUEL: 'الجزء التالي', PARENT: 'العمل الأصلي', SIDE_STORY: 'قصة جانبية',
  SPIN_OFF: 'عمل مشتق', ALTERNATIVE: 'نسخة بديلة', SUMMARY: 'ملخص', ADAPTATION: 'اقتباس',
  SOURCE: 'المصدر', CHARACTER: 'شخصيات مشتركة', COMPILATION: 'تجميعة', CONTAINS: 'يحتوي', OTHER: 'أخرى',
}

export const FORMAT_ORDER = ['TV', 'TV_SHORT', 'MOVIE', 'ONA', 'OVA', 'SPECIAL', 'MUSIC', 'MANGA', 'NOVEL', 'ONE_SHOT']

export function currentSeason(date = new Date()) {
  const m = date.getMonth()
  const season = m < 3 ? 'WINTER' : m < 6 ? 'SPRING' : m < 9 ? 'SUMMER' : 'FALL'
  return { season, year: date.getFullYear() }
}

export function formatCountdown(seconds) {
  if (seconds == null) return ''
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d} يوم ${h} ساعة`
  if (h > 0) return `${h} ساعة ${m} دقيقة`
  return `${m} دقيقة`
}

export function timeAgo(unix) {
  const s = Math.floor(Date.now() / 1000) - unix
  if (s < 60) return 'الآن'
  if (s < 3600) return `قبل ${Math.floor(s / 60)} دقيقة`
  if (s < 86400) return `قبل ${Math.floor(s / 3600)} ساعة`
  return `قبل ${Math.floor(s / 86400)} يوم`
}
