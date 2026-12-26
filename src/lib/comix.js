/**
 * comix.js — public Comix (comix.st) metadata reader.
 *
 * Comix renders its catalog in the browser and blocks cross-site reads, so the
 * pages are read through Jina Reader, which runs the page and returns markdown.
 * Only public title/chapter metadata is read: nothing is written to Comix and no
 * chapter image is touched.
 *
 * Used for:
 *  - the newest chapter number of a work (Comix is usually ahead of MAL);
 *  - a "latest manga updates" feed so manhwa/manhua releases appear on Latest
 *    even when MangaDex has no Arabic/English upload for them;
 */
const BASE = 'https://comix.st';
const READER = 'https://r.jina.ai/';
const CACHE_PREFIX = 'zord_comix_';
const SEARCH_TTL = 10 * 60 * 1000;
const LATEST_TTL = 5 * 60 * 1000;
const FETCH_TIMEOUT = 15000;

const norm = (s = '') => String(s)
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const isLatin = (s = '') => /[A-Za-z]/.test(s) && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

const TYPES = ['MANHWA', 'MANHUA', 'MANGA', 'OTHER'];
const STATUSES = ['RELEASING', 'FINISHED', 'COMPLETED', 'HIATUS', 'CANCELLED', 'ONGOING', 'UPCOMING'];
const AGO_LINE = /^(just now|\d+\s*(?:m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|week|weeks|mo|month|months|y|year|years)\s+ago)$/i;
const CARD_HEAD = /\[!\[[^\]]*\]\(([^)\s]+)[^)]*\)\]\(([^)\s]+)\)/;
const CARD_COVER = /\[!\[[^\]]*\]\(([^)\s]+)[^)]*\)\]/;

function absolute(href = '') {
  try { return new URL(href, BASE).href; } catch { return ''; }
}

/** "#1116 MANHWA 2023 RELEASING CH.107 22,579 7.2" → the fields we keep. */
function parseMetaLine(meta = '') {
  const idMatch = meta.match(/#(\d+)/);
  const type = TYPES.find((t) => new RegExp(`\\b${t}\\b`).test(meta)) || null;
  const status = STATUSES.find((t) => new RegExp(`\\b${t}\\b`).test(meta)) || null;
  const chapterMatch = meta.match(/\bCH\.\s*(\d+(?:\.\d+)?)/i);
  const yearMatch = meta.match(/\b(19|20)\d{2}\b/);
  const numbers = meta.replace(/#\d+/g, ' ').match(/\d[\d,]*(?:\.\d+)?/g) || [];
  return {
    comixId: idMatch ? Number(idMatch[1]) : null,
    type,
    status,
    chapter: chapterMatch ? Number(chapterMatch[1]) : null,
    year: yearMatch ? Number(yearMatch[0]) : null,
    score: numbers.length ? Number(numbers[numbers.length - 1].replace(/,/g, '')) || null : null,
  };
}

/**
 * Parse a browse page as the reader returns it. Each card looks like:
 *
 *   [![Image 1](https://comix.st/images/covers/…@280.jpg)](https://comix.st/title/<slug>)
 *
 *   ### [Post-Possession Damage Control](https://comix.st/title/<slug>)
 *   #1116 MANHWA 2023 RELEASING CH.107 22,579 7.2
 *
 *   Seven years ago, Kanna was thrown into…
 *
 *   57m ago
 */
export function parseComixRows(text = '') {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const rows = [];
  const titleLine = /^\s*###\s*\[([^\]]+)\]\(([^)\s]+)\)/;

  for (let i = 0; i < lines.length; i += 1) {
    const title = lines[i].match(titleLine);
    if (!title) continue;

    let cover = '';
    for (let back = i - 1; back >= 0 && back >= i - 3; back -= 1) {
      const line = lines[back].trim();
      if (!line) continue;
      const image = line.match(CARD_COVER);
      if (image) cover = absolute(image[1]);
      break;
    }

    let metaAt = i + 1;
    while (metaAt < lines.length && !lines[metaAt].trim()) metaAt += 1;

    const description = [];
    let ago = '';
    for (let k = metaAt + 1; k < lines.length; k += 1) {
      const line = lines[k].trim();
      if (!line) continue;
      if (titleLine.test(line) || CARD_HEAD.test(line) || /^#{2,3}\s/.test(line)) break;
      if (AGO_LINE.test(line)) { ago = line; break; }
      if (description.join(' ').length < 600) description.push(line);
    }

    rows.push({
      title: title[1].trim(),
      href: absolute(title[2]),
      cover,
      ...parseMetaLine((lines[metaAt] || '').trim()),
      description: description.join(' ').slice(0, 600),
      ago,
    });
    i = metaAt;
  }

  return rows;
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

async function fetchComix(path, { fresh = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  try {
    const r = await fetch(`${READER}${BASE}${path}`, {
      signal: ctrl.signal,
      cache: fresh ? 'reload' : 'default',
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
 * @returns {Promise<{latest:number,title:string,url:string,status:string,type:string,year:number,score:number,cover:string,description:string,ago:string}|null>}
 */
/** One Comix search, reused by the search page so a query costs a single read. */
export async function searchComix(query, { fresh = false, limit = 12 } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const key = `s:${norm(q)}`;
  if (!fresh) {
    const cached = readCache(key);
    if (cached !== null) return cached;
  }
  try {
    const rows = parseComixRows(await fetchComix(`/browse?q=${encodeURIComponent(q)}`, { fresh }));
    const value = rows
      .filter((row) => row.title && row.href)
      .slice(0, limit)
      .map((row) => ({
        title: row.title,
        href: row.href,
        cover: row.cover,
        chapter: row.chapter,
        status: row.status,
        type: row.type,
        year: row.year,
        ago: row.ago,
      }));
    writeCache(key, value, SEARCH_TTL);
    return value;
  } catch {
    return [];
  }
}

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
    const rows = parseComixRows(await fetchComix(`/browse?q=${encodeURIComponent(query)}`, { fresh }));
    const wantedKeys = new Set(wanted.map(norm));
    let best = null;
    let bestScore = 0;
    for (const row of rows) {
      const name = norm(row.title);
      let score = wantedKeys.has(name) ? 100 : 0;
      if (!score && [...wantedKeys].some((w) => w.length > 6 && (name.includes(w) || w.includes(name)))) score = 45;
      if (year && row.year && Number(row.year) === Number(year)) score += 12;
      if (row.chapter) score += 2;
      if (score > bestScore) { bestScore = score; best = row; }
    }
    if (!best || bestScore < 45 || !best.chapter) {
      writeCache(key, null, SEARCH_TTL);
      return null;
    }
    const value = {
      latest: best.chapter,
      title: best.title,
      url: best.href,
      status: best.status,
      type: best.type,
      year: best.year,
      score: best.score,
      cover: best.cover,
      description: best.description,
      ago: best.ago,
      updatedAt: parseComixAgo(best.ago),
    };
    writeCache(key, value, SEARCH_TTL);
    return value;
  } catch {
    // Do not cache a network failure; the next visit should retry.
    return null;
  }
}

const seenAt = (value) => {
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) return num;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Which library works to ask Comix about: never checked, or checked hours ago. */
export function selectComixCandidates(items = [], now = Date.now(), limit = 6, recheckMs = 6 * 60 * 60 * 1000) {
  return items
    .filter((item) => item?.title)
    .map((item) => ({ item, seen: seenAt(item.chaptersCheckedAt) }))
    .filter(({ seen }) => now - seen >= recheckMs)
    .sort((a, b) => a.seen - b.seen)
    .slice(0, limit)
    .map(({ item }) => item);
}

const KIND_BY_TYPE = { MANHWA: 'manhwa', MANHUA: 'manhua', MANGA: 'manga' };
const COUNTRY_BY_TYPE = { MANHWA: 'KR', MANHUA: 'CN', MANGA: 'JP' };

/** Newest Comix updates, already shaped like the rest of the Latest feed. */
export async function recentComixUpdates(limit = 24) {
  const key = 'latest';
  const cached = readCache(key);
  if (cached) return cached.slice(0, limit);
  try {
    const rows = parseComixRows(await fetchComix('/browse', {}));
    const now = Date.now();
    const items = rows
      .filter((row) => row.title && row.chapter)
      .map((row) => {
        const kind = KIND_BY_TYPE[row.type] || 'manga';
        return {
          id: `comix:${(row.href.match(/\/title\/([^/?#]+)/) || [])[1] || norm(row.title)}`,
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
