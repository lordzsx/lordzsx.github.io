/** Kitsu search: broad title matching with MAL ids from its mapping table. */
const API = 'https://kitsu.io/api/edge';
const KIND = { anime: 'anime', manga: 'manga' };

const TYPE_MAP = {
  TV: 'TV', movie: 'Movie', OVA: 'OVA', ONA: 'ONA', special: 'Special',
  music: 'Music', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novel: 'Novel',
};

function yearOf(value) {
  const m = String(value || '').match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

const normalize = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function titleMatches(values, query) {
  const tokens = normalize(query).split(/\s+/).filter((token) => token.length > 1);
  if (!tokens.length) return true;
  const haystack = normalize(values.filter(Boolean).join(' '));
  return tokens.every((token) => haystack.includes(token));
}

export async function searchKitsuPage(q, type, page = 1, limit = 20, signal) {
  const kind = KIND[type] || 'anime';
  const offset = (Math.max(1, page) - 1) * limit;
  const params = new URLSearchParams({
    'filter[text]': q,
    'page[limit]': String(limit),
    'page[offset]': String(offset),
    include: 'mappings',
  });
  const res = await fetch(`${API}/${kind}?${params}`, {
    signal,
    headers: { Accept: 'application/vnd.api+json' },
  });
  if (!res.ok) throw new Error(`Kitsu ${res.status}`);
  const json = await res.json();
  const mappings = new Map(
    (json.included || [])
      .filter((entry) => entry.type === 'mappings')
      .map((entry) => [entry.id, entry]),
  );
  const items = (json.data || []).map((entry) => {
    const attrs = entry.attributes || {};
    const mal = (entry.relationships?.mappings?.data || [])
      .map((ref) => mappings.get(ref.id))
      .find((map) => map?.attributes?.externalSite === `myanimelist/${kind}`);
    if (!mal?.attributes?.externalId) return null;
    const title = attrs.canonicalTitle || attrs.titles?.en || attrs.titles?.en_jp || attrs.titles?.ja_jp;
    const synonyms = attrs.abbreviatedTitles || [];
    if (!titleMatches([title, ...synonyms, ...Object.values(attrs.titles || {})], q)) return null;
    return {
      mal_id: Number(mal.attributes.externalId),
      title,
      title_english: attrs.titles?.en || null,
      title_romaji: attrs.titles?.en_jp || null,
      title_japanese: attrs.titles?.ja_jp || null,
      title_synonyms: synonyms,
      type: TYPE_MAP[attrs.subtype] || (attrs.subtype ? attrs.subtype.toUpperCase() : null),
      rating: attrs.ageRating || null,
      isAdult: /R18|adult|hentai/i.test(`${attrs.ageRating || ''} ${attrs.nsfw ? 'nsfw' : ''}`),
      score: attrs.averageRating ? +(Number(attrs.averageRating) / 10).toFixed(2) : null,
      year: yearOf(attrs.startDate),
      episodes: attrs.episodeCount || null,
      chapters: attrs.chapterCount || null,
      images: {
        jpg: {
          image_url: attrs.posterImage?.medium || attrs.posterImage?.small || attrs.posterImage?.large || null,
          large_image_url: attrs.posterImage?.large || attrs.posterImage?.original || null,
        },
        webp: {
          image_url: attrs.posterImage?.medium || attrs.posterImage?.small || attrs.posterImage?.large || null,
          large_image_url: attrs.posterImage?.large || attrs.posterImage?.original || null,
        },
      },
    };
  }).filter(Boolean);
  const total = Number(json.meta?.count) || null;
  return {
    items,
    hasNext: total != null ? offset + items.length < total : items.length >= limit,
    total,
  };
}
