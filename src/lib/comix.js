/**
 * comix.js — public Comix (comix.li) metadata reader.
 *
 * Comix blocks direct browser requests, so the server-rendered browse pages
 * are read through Jina Reader (the same reader fallback used by smartSource).
 * Nothing is written to Comix and only public title/chapter metadata is read.
 *
 * Used for:
 *  - the newest chapter number of a work (Comix is usually ahead of MAL);
 *  - a "latest manga updates" feed so manhwa/manhua releases appear on Latest
 *    even when MangaDex has no Arabic/English upload for them.
 */
const BASE = 'https://comix.li';
const READER = 'https://r.jina.ai/';
const CACHE_PREFIX = 'zord_comix_';
const SEARCH_TTL = 6 * 60 * 60 * 1000;
const LATEST_TTL = 5 * 60 * 1000;
const FETCH_TIMEOUT = 12000;

const norm = (s = '') => String(s)
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const isLatin = (s = '') => /[A-Za-z]/.test(s) && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

function decodeEntities(s = '') {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ');
}

function textOf(html = '') {
  return decodeEntities(String(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function firstMatch(html, re) {
  const m = String(html).match(re);
  return m ? m[1] : '';
}

/** Parse the `.lrow` cards Comix renders on /browse. */
export function parseComixRows(html = '') {
  return String(html)
    .split('<div class="lrow">')
    .slice(1)
    .map((chunk) => {
      const title = textOf(firstMatch(chunk, /<h3[^>]*class="lrow__title"[^>]*>([\s\S]*?)<\/h3>/i));
      if (!title) return null;
      const href = firstMatch(chunk, /<a[^>]+class="lrow__title-link"[^>]+href="([^"]+)"/i)
        || firstMatch(chunk, /<a[^>]+href="([^"]+)"[^>]*class="lrow__poster"/i);
      const cover = firstMatch(chunk, /<img[^>]+src="([^"]+)"/i);
      const chapterText = textOf(firstMatch(chunk, /<span[^>]*class="lrow__ch"[^>]*>([\s\S]*?)<\/span>/i));
      const chapterMatch = chapterText.match(/(\d+(?:\.\d+)?)/);
      const agoText = textOf(firstMatch(chunk, /<div[^>]*class="lrow__foot[^"]*"[^>]*>([\s\S]*?)<\/div>/i));
      const scoreText = textOf(firstMatch(chunk, /<span[^>]*class="lrow__rating"[^>]*>([\s\S]*?)<\/span>/i));
      const scoreMatch = scoreText.match(/(\d+(?:\.\d+)?)\s*$/);
      return {
        title,
        href: href ? new URL(href, BASE).href : '',
        cover: cover ? new URL(decodeEntities(cover), BASE).href : '',
        chapter: chapterMatch ? Number(chapterMatch[1]) : null,
        status: textOf(firstMatch(chunk, /<span[^>]*class="lrow__status[^"]*"[^>]*>([\s\S]*?)<\/span>/i)).toUpperCase() || null,
        type: textOf(firstMatch(chunk, /<span[^>]*class="lrow__type"[^>]*>([\s\S]*?)<\/span>/i)).toUpperCase() || null,
        year: Number(textOf(firstMatch(chunk, /<span[^>]*class="lrow__year"[^>]*>([\s\S]*?)<\/span>/i))) || null,
        score: scoreMatch ? Number(scoreMatch[1]) : null,
        ago: agoText || '',
        description: textOf(firstMatch(chunk, /<p[^>]*class="lrow__desc"[^>]*>([\s\S]*?)<\/p>/i)) || '',
      };
    })
    .filter(Boolean);
}

/** "15m ago" / "2h ago" / "3d ago" → timestamp; null when unreadable. */
export function parseComixAgo(text, now = Date.now()) {
  const s = String(text || '').toLowerCase().replace(/,/g, '').trim();
  if (!s) return null;
  if (/just now|now|less than a minute/.test(s)) return now;
  const m = s.match(/(\d+)\s*(m|min|minute|minutes|h|hr|hour|hours|d|day|days|w|week|weeks|mo|month|months|y|year|years)\s*ago/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2];
  const ms = unit.startsWith('m') && !unit.startsWith('mo') ? 60_000
    : unit.startsWith('h') ? 3_600_000
      : unit.startsWith('d') ? 86_400_000
        : unit.startsWith('w') ? 604_800_000
          : unit.startsWith('mo') ? 2_592_000_000
            : 31_536_000_000;
  return now - n * ms;
}

async function fetchComixHtml(path, { fresh = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  try {
    const r = await fetch(`${READER}${BASE}${path}`, {
      signal: ctrl.signal,
      cache: fresh ? 'reload' : 'default',
      headers: {
        'x-respond-with': 'html',
      },
    });
    if (!r.ok) throw new Error(`comix ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

function readCache(key) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_PREFIX + key) || 'null');
    return c && Date.now() - c.at < (c.ttl || 0) ? c.value : null;
  } catch { return null; }
}

function writeCache(key, value, ttl) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ value, at: Date.now(), ttl })); } catch { /* full */ }
}

/**
 * Find a work on Comix and return its newest chapter.
 * @returns {Promise<{latest:number,title:string,url:string,status:string}|null>}
 */
export async function latestComixChapter({ titles = [], year = null, fresh = false } = {}) {
  const wanted = [...new Set(titles.map((x) => String(x || '').trim()).filter(Boolean))];
  if (!wanted.length) return null;
  const query = wanted.find(isLatin) || wanted[0];
  const key = `ch:${norm(query)}:${year || ''}`;
  if (!fresh) {
    const cached = readCache(key);
    if (cached !== null) return cached;
  }
  try {
    const rows = parseComixRows(await fetchComixHtml(`/browse?q=${encodeURIComponent(query)}`, { fresh }));
    const wantedKeys = new Set(wanted.map(norm));
    let best = null;
    let bestScore = 0;
    for (const row of rows) {
      const keyName = norm(row.title);
      let score = wantedKeys.has(keyName) ? 100 : 0;
      if (!score && [...wantedKeys].some((w) => w.length > 6 && (keyName.includes(w) || w.includes(keyName)))) score = 45;
      if (year && row.year && Number(row.year) === Number(year)) score += 12;
      if (row.chapter) score += 2;
      if (score > bestScore) { bestScore = score; best = row; }
    }
    if (!best || bestScore < 45 || !best.chapter) {
      writeCache(key, null, SEARCH_TTL);
      return null;
    }
    const value = { latest: best.chapter, title: best.title, url: best.href, status: best.status };
    writeCache(key, value, SEARCH_TTL);
    return value;
  } catch {
    // Do not cache a network failure; the next visit should retry.
    return null;
  }
}

const KIND_BY_TYPE = { MANHWA: 'manhwa', MANHUA: 'manhua', MANGA: 'manga' };
const COUNTRY_BY_TYPE = { MANHWA: 'KR', MANHUA: 'CN', MANGA: 'JP' };

/** Newest Comix updates, already shaped like the rest of the Latest feed. */
export async function recentComixUpdates(limit = 24) {
  const key = 'latest';
  const cached = readCache(key);
  if (cached) return cached.slice(0, limit);
  try {
    const rows = parseComixRows(await fetchComixHtml('/browse', {}));
    const now = Date.now();
    const items = rows
      .filter((row) => row.title && row.chapter)
      .map((row) => {
        const kind = KIND_BY_TYPE[row.type] || 'manga';
        return {
          id: `comix:${row.href.split('/').pop() || norm(row.title)}`,
          workId: null,
          mal_id: null,
          comixUrl: row.href,
          comixTitle: row.title,
          title: row.title,
          title_english: row.title,
          title_synonyms: [],
          latestChapter: String(row.chapter),
          releaseChapter: String(row.chapter),
          releasedAt: parseComixAgo(row.ago, now),
          images: row.cover
            ? { jpg: { large_image_url: row.cover, image_url: row.cover }, webp: { large_image_url: row.cover, image_url: row.cover } }
            : { jpg: {}, webp: {} },
          type: row.type || kind,
          countryOfOrigin: COUNTRY_BY_TYPE[row.type] || null,
          status: row.status || null,
          score: row.score || null,
          description: row.description || '',
          year: row.year || null,
          _source: 'comix',
        };
      });
    writeCache(key, items, LATEST_TTL);
    return items.slice(0, limit);
  } catch {
    return [];
  }
}

export const COMIX_BASE = BASE;
