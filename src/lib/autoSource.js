/**
 * autoSource — chooses one source for the exact work and chapter.
 *
 * The resolver searches every source for the title in parallel, ranks the
 * matches by title similarity, then tries the best work from each source in
 * priority order. A source is used only when its chapter list contains the
 * requested number and its page yields readable media. If any step fails, the
 * next source is tried automatically.
 */

import {
  smartPage, findWorkLinks, findSiteEntry, findSearchFormUrl, findChapters,
  findAllChaptersUrl, findNextPage, extractMedia, markdownImages, titleScore,
  canFocusUrl,
} from './smartSource';
import { isBlocked } from './contentFilter';
import { resolveAnime4upStream } from './anime4up.js';
import { orderSourcesByScore, recordSourceOutcome, isSourceOpen } from './sourceHealth.js';

const BRIDGE = 'https://mangabridge.kh-m-ezzi2023.workers.dev/proxy?url=';

const withSignal = (opts, signal) => (signal ? { ...(opts || {}), signal } : (opts || {}));

const cleanNumber = (value) => {
  const n = Number(String(value ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
};

async function fetchJson(url, timeout = 12000) {
  const read = async (target, headers) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(target, { signal: ctrl.signal, headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      try { return JSON.parse(text); } catch { /* reader may wrap JSON in <pre> */ }
      const m = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
      if (m) return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
      throw new Error('استجابة غير صالحة');
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await read(url, { Accept: 'application/json' });
  } catch (directError) {
    try {
      return await read(`${BRIDGE}${encodeURIComponent(url)}`, { Accept: 'application/json' });
    } catch {
      try {
        return await read(`https://r.jina.ai/${url}`, { 'x-respond-with': 'text' });
      } catch {
        throw directError;
      }
    }
  }
}

function seasonOf(text) {
  const value = String(text || '').toLowerCase();
  const match = value.match(/\b(?:season|part)\s*(\d+)\b/) || value.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/);
  return match ? Number(match[1]) : null;
}

function rankWorks(works, titles) {
  const wanted = (Array.isArray(titles) ? titles : [titles]).filter(Boolean);
  const wantedSeason = wanted.map(seasonOf).find((n) => n != null) ?? null;
  const slugify = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-|-$/g, '');
  const wantedSlugs = wanted.map(slugify).filter(Boolean);
  const slugOf = (url) => {
    try {
      const last = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
      return slugify(decodeURIComponent(last));
    } catch { return ''; }
  };
  return works
    .map((work) => {
      const slug = slugOf(work.url);
      let score = 0;
      for (const title of wanted) score = Math.max(score, titleScore(title, work.title || ''));
      if (Number.isFinite(work.score)) score = Math.max(score, work.score);
      const exactSlug = wantedSlugs.some((wantedSlug) => slug === wantedSlug || slug === `${wantedSlug}-dub` || slug === `${wantedSlug}-sub`);
      const bestWords = Math.max(0, ...wantedSlugs.map((wantedSlug) => slug.split('-').length - wantedSlug.split('-').length));
      // A numbered parenthetical is usually a side story/one-shot, not the
      // main work the user asked for.
      const sideStory = /\(\s*(?:0*\d+|side|special|extra|omake)\s*\)/i.test(work.title || '')
        && !wanted.some((title) => /\(\s*0*\d+\s*\)/.test(title));
      const workSeason = seasonOf(work.title);
      const seasonBoost = wantedSeason == null ? 0
        : workSeason === wantedSeason ? 0.06
          : workSeason == null && wantedSeason > 1 ? -0.15 : -0.25;
      return {
        ...work,
        score,
        scoreAdjust: (exactSlug ? 0.08 : 0) + seasonBoost - Math.min(0.05, bestWords * 0.008) - (sideStory ? 0.2 : 0),
      };
    })
    .filter((work) => work.url && !isBlocked(work))
    .sort((a, b) => (b.score + b.scoreAdjust) - (a.score + a.scoreAdjust));
}

function keepWorkUrl(source, url) {
  if (!source.workPattern) return true;
  try { return source.workPattern.test(new URL(url).pathname); } catch { return false; }
}

function markdownChapters(markdown, base, kind) {
  const anchors = [...String(markdown || '').matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)]
    .filter((m) => /chapter|episode|watch/i.test(`${m[1]} ${m[2]}`))
    .map((m) => `<a href="${m[2].replace(/"/g, '&quot;')}">${m[1].replace(/</g, '&lt;')}</a>`)
    .join('');
  return findChapters(`<html><body>${anchors}</body></html>`, base, kind);
}

async function searchWorks(source, title, wantedTitles = [title], signal = null) {
  if (source.searchWorkFromChapter) {
    // Madara search often lists chapter posts, not work pages. Map each
    // /manga/<slug>/<chapter>/ hit back to its work, and also try the clean
    // slug directly because older works no longer appear in search.
    const seen = new Set();
    const works = [];
    const slugify = (value) => String(value || '').toLowerCase().normalize('NFKD')
      .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    for (const candidate of (Array.isArray(wantedTitles) ? wantedTitles : [title]).slice(0, 6)) {
      const slug = slugify(candidate);
      if (!slug) continue;
      const workUrl = `${source.base}/manga/${slug}/`;
      if (seen.has(workUrl)) continue;
      seen.add(workUrl);
      try {
        const workHtml = await smartPage(workUrl, withSignal(source.workPageOpts, signal));
        if (findChapters(workHtml, workUrl, 'manga').length) {
          works.push({ url: workUrl, title: candidate, score: titleScore(title, candidate) });
          break;
        }
      } catch { /* not this slug */ }
    }
    if (!works.length) {
      const html = await smartPage(source.url(title), withSignal(source.searchPageOpts, signal));
      for (const match of String(html).matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        let url;
        try { url = new URL(match[1], source.base); } catch { continue; }
        const parts = url.pathname.match(/^\/manga\/([^/]+)\/\d+\/?$/i);
        if (!parts) continue;
        const workUrl = `${url.origin}/manga/${parts[1]}/`;
        if (seen.has(workUrl)) continue;
        seen.add(workUrl);
        const label = match[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
          .replace(/\s*[-–]\s*\d+.*$/, '').trim();
        works.push({ url: workUrl, title: label, score: titleScore(title, label) });
      }
    }
    return rankWorks(works, wantedTitles);
  }

  if (source.searchApi) {
    const data = await fetchJson(source.searchApi(title));
    const items = data?.results || data?.data || [];
    const works = items.map((item) => ({
      url: item.url || (item.slug && item.id ? `${source.base}/ar/${item.slug}-${item.id}` : ''),
      title: item.title || item.name || '',
      image: item.cover_image || item.thumbnail || '',
      slug: item.slug,
      score: titleScore(title, item.title || item.name || '') + (item.match === 'title' ? 0.08 : 0),
      sourceId: item.slug,
    })).filter((item) => item.url);
    return rankWorks(works, wantedTitles);
  }

  const searchOpts = withSignal(source.searchPageOpts, signal);
  const html = await smartPage(source.url(title), searchOpts);
  let works;
  if (source.searchMode === 'markdown' || searchOpts.html === false) {
    const seen = new Set();
    works = [...String(html).matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)]
      .map((m) => ({ url: m[2], title: m[1].replace(/\s+/g, ' ').trim() }))
      .filter((w) => w.url && !seen.has(w.url) && seen.add(w.url) && keepWorkUrl(source, w.url))
      .map((w) => ({ ...w, score: titleScore(title, w.title) }))
      .filter((w) => w.score >= 0.34 && keepWorkUrl(source, w.url));
  } else {
    works = findWorkLinks(html, source.url(title), title).filter((w) => keepWorkUrl(source, w.url));
  }

  if (!works.length) {
    const entry = findSiteEntry(html, source.url(title));
    if (entry) {
      const base = new URL(entry);
      const target = `${base.origin}${base.pathname}`;
      const targetHtml = await smartPage(target, withSignal(source.searchPageOpts, signal));
      works = findWorkLinks(targetHtml, target, title);
      if (!works.length) {
        const formUrl = findSearchFormUrl(targetHtml, target, title);
        if (formUrl) {
          const formHtml = await smartPage(formUrl, withSignal(source.searchPageOpts, signal));
          works = findWorkLinks(formHtml, formUrl, title);
        }
      }
    }
  }

  return rankWorks(works, wantedTitles);
}

function uniqueChapters(list) {
  const out = [];
  const seen = new Set();
  for (const chapter of list || []) {
    const raw = chapter?.number;
    if (raw === null || raw === undefined || raw === '') continue;
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    const key = String(n);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(chapter);
  }
  return out;
}

function mergeChapters(...groups) {
  const byUrl = new Map();
  const byNumber = new Map();
  for (const chapter of groups.flat()) {
    if (!chapter?.url) continue;
    if (chapter.number != null) {
      const current = byNumber.get(chapter.number);
      if (!current || chapter.url.length < current.url.length) byNumber.set(chapter.number, chapter);
    } else {
      byUrl.set(chapter.url, chapter);
    }
  }
  return [...byNumber.values(), ...byUrl.values()].sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
}

async function chaptersFor(source, work, kind, target, onStatus, signal = null) {
  const wanted = cleanNumber(target);
  const wantAll = wanted == null;

  if (source.generatedChapters) {
    const html = await smartPage(work.url, withSignal(source.workPageOpts, signal));
    const found = findChapters(html, work.url, kind).filter((c) => c.number != null);
    if (!found.length) return [];
    const latest = Math.max(...found.map((c) => c.number));
    const first = Math.min(...found.map((c) => c.number));
    const cap = Math.max(1, source.maxGeneratedChapters || 1500);
    const start = Math.max(1, first, latest - cap + 1);
    const base = work.url.replace(/\/$/, '');
    return Array.from({ length: latest - start + 1 }, (_, i) => {
      const number = latest - i;
      return { url: `${base}/${number}/`, label: `${kind === 'manga' ? 'فصل' : 'حلقة'} ${number}`, number };
    });
  }

  if (source.workMode === 'markdown') {
    let chapters = markdownChapters(await smartPage(work.url, withSignal(source.workPageOpts, signal)), work.url, kind);

    if (source.workPageParam && (wantAll || !chapters.some((c) => c.number === wanted))) {
      const latest = Math.max(0, ...chapters.map((c) => c.number).filter((n) => Number.isFinite(n)));
      const perPage = source.chaptersPerPage || 20;
      const firstGuess = wantAll ? 2 : Math.max(2, Math.ceil((latest - wanted) / perPage) + 1);
      const lastPage = wantAll
        ? Math.min(source.maxWorkPages || 12, FULL_LIST_PAGES)
        : Math.min(source.maxWorkPages || 200, firstGuess + 6);
      const stopAt = Date.now() + FULL_LIST_MS;
      for (let page = Math.max(2, firstGuess - (wantAll ? 0 : 2)); page <= lastPage && Date.now() < stopAt; page += 1) {
        onStatus?.(`جاري تحميل الفصول (صفحة ${page})…`);
        const pageUrl = new URL(work.url);
        pageUrl.searchParams.set(source.workPageParam, String(page));
        const next = markdownChapters(await smartPage(pageUrl.toString(), withSignal(source.workPageOpts, signal)), work.url, kind);
        if (!next.length) break;
        const before = chapters.length;
        chapters = mergeChapters(chapters, next);
        if (!wantAll && chapters.some((c) => c.number === wanted)) break;
        if (wantAll && chapters.length === before) break;
      }
    }
    return chapters;
  }

  if (source.chaptersApi) {
    const data = await fetchJson(source.chaptersApi(work));
    return (data?.chapters || []).map((chapter) => ({
      url: chapter.url,
      label: chapter.title ? `فصل ${chapter.number} — ${chapter.title}` : `فصل ${chapter.number}`,
      number: cleanNumber(chapter.number),
    }));
  }

  let pageUrl = work.url;
  let html = await smartPage(pageUrl, withSignal(source.workPageOpts, signal));
  let chapters = findChapters(html, pageUrl, kind);
  const allUrl = findAllChaptersUrl(html, pageUrl);
  if (allUrl && kind !== 'anime' && (wantAll || chapters.length < 80)) {
    try {
      const allHtml = await smartPage(allUrl, withSignal(source.workPageOpts, signal));
      const all = findChapters(allHtml, allUrl, kind);
      const seen = new Map(chapters.map((chapter) => [chapter.url, chapter]));
      for (const chapter of all) {
        const prev = seen.get(chapter.url);
        if (!prev) { chapters.push(chapter); seen.set(chapter.url, chapter); }
        else if (prev.number == null && chapter.number != null) Object.assign(prev, chapter);
      }
      pageUrl = allUrl;
      html = allHtml;
    } catch { /* keep the work page list */ }
  }

  let next = findNextPage(html, pageUrl);
  const knownNumbers = chapters.map((c) => c.number).filter((n) => Number.isFinite(n));
  const latest = knownNumbers.length ? Math.max(...knownNumbers) : 0;
  const perPage = Math.max(knownNumbers.length, 20);
  const neededPages = wantAll ? 12 : Math.ceil((latest - wanted + 1) / perPage) + 1;
  const maxPages = Math.min(source.maxWorkPages || 12, wantAll ? FULL_LIST_PAGES : Math.max(4, neededPages));
  const stopAt = Date.now() + FULL_LIST_MS;
  for (let i = 0; i < maxPages && next && Date.now() < stopAt && (wantAll || !chapters.some((c) => c.number === wanted)); i += 1) {
    onStatus?.('أكمل قراءة قائمة الفصول…');
    pageUrl = next;
    html = await smartPage(pageUrl, withSignal(source.workPageOpts, signal));
    const more = findChapters(html, pageUrl, kind);
    const seen = new Map(chapters.map((c) => [c.url, c]));
    const before = chapters.length;
    for (const chapter of more) {
      const prev = seen.get(chapter.url);
      if (!prev) { chapters.push(chapter); seen.set(chapter.url, chapter); }
      // The first page can link the first episode as a generic "watch now"
      // card with no number; a later page has the same URL with the number.
      else if (prev.number == null && chapter.number != null) Object.assign(prev, chapter);
    }
    next = findNextPage(html, pageUrl);
    if (wantAll && chapters.length === before) break;
  }

  return chapters;
}

function chooseChapter(chapters, target) {
  const wanted = cleanNumber(target);
  if (wanted == null) return chapters[0] || null;
  const exact = chapters.filter((chapter) => chapter.number === wanted);
  if (!exact.length) return null;
  // Prefer the main chapter over side stories / specials that reuse the number.
  const main = exact.find((chapter) => {
    const url = String(chapter.url || '');
    if (/side[-_ ]?story|special|extra|omake/i.test(url)) return false;
    return new RegExp(`(?:chapter|episode|watch)[-_/]?${wanted}(?:[-_/]|$)`, 'i').test(url);
  });
  return main || exact[0];
}

async function mediaFor(source, chapter, kind = 'manga', signal = null) {
  // Anime4up's direct VnxPlayer route is tried before this point. When it has
  // no mapping for the work, the episode page still exists; hand it to the
  // explicit open-on-source fallback instead of dropping the whole result.
  if (kind === 'anime' && source.key === 'anime4up') {
    return { kind: 'external', url: chapter.url, pageUrl: chapter.url, source: 'anime4up', episodeFallback: true };
  }
  const opts = source.chapterPageOpts || {};
  const html = await smartPage(chapter.url, withSignal(opts, signal));
  if (kind !== 'anime' && (opts.html === false || source.readerMode === 'markdown')) {
    const pages = markdownImages(html);
    if (pages.length) return { kind: 'pages', pages, pageUrl: chapter.url };
  }
  const media = extractMedia(html, chapter.url, kind);
  if (media.kind !== 'none') return { ...media, pageUrl: chapter.url };
  if (source.key === 'prochan') {
    // The reader occasionally returns the site shell; one fresh pass usually
    // exposes the chapter images before falling back to the original page.
    await new Promise((resolve) => setTimeout(resolve, 600));
    const retryHtml = await smartPage(chapter.url, withSignal({ ...opts, fresh: true }, signal));
    const retryPages = markdownImages(retryHtml);
    if (retryPages.length) return { kind: 'pages', pages: retryPages, pageUrl: chapter.url };
  }
  // Sites whose player we can crop reliably stay in-app even when a plain
  // fetch exposes nothing: a cropped frame still beats a browser jump.
  if (kind === 'anime' && canFocusUrl(chapter.url)) {
    return { kind: 'focus', url: chapter.url, pageUrl: chapter.url, focusOffset: source.focusOffset || 0 };
  }
  if (source.external) return { kind: 'external', url: chapter.url, pageUrl: chapter.url };
  return { kind: 'focus', url: chapter.url, pageUrl: chapter.url, focusOffset: source.focusOffset || 0 };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function searchWorksWithRetry(source, title, wantedTitles = [title], signal = null) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const works = await searchWorks(source, title, wantedTitles, signal);
      return works;
    } catch (error) { lastError = error; }
    if (attempt === 0) await sleep(500);
  }
  if (lastError) throw lastError;
  return [];
}

function titleCandidates(title, titles = []) {
  const raw = [title, ...titles].map((item) => String(item || '').trim()).filter(Boolean);
  const variants = [];
  const add = (value) => {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (text.length > 1 && !variants.includes(text)) variants.push(text);
  };
  // Exact titles first, in the caller's order. Stripped variants come after
  // them so a season-1 base title cannot win before the season-2 synonym.
  for (const item of raw) add(item);
  for (const item of raw) {
    // Source search engines often miss the long marketing subtitle. Try the
    // clean base title and a few progressively shorter forms as well.
    add(item.replace(/\s*[\(\[].*?[\)\]]\s*/g, ' '));
    add(item.replace(/[×✕]/g, 'x').replace(/[^\p{L}\p{N}\s]/gu, ' '));
    add(item.split(/\s*[:–—]\s*|\s+-\s+/)[0]);
    add(item.replace(/\b(?:season|part)\s*\d+\b/ig, ' ').replace(/\b\d+(?:st|nd|rd|th)\s+season\b/ig, ' '));
    add(item.replace(/\b(?:the\s+)?final\s+season\b/ig, ' '));
    add(item.replace(/\b(?:sub|dub|english|arabic)\b/ig, ' '));
    add(item.split(/\s+/).slice(0, 4).join(' '));
    add(item.split(/\s+/).slice(0, 3).join(' '));
  }
  return variants.slice(0, 12);
}

/** Search engines such as Mgeko only autocomplete a short prefix. */
function candidatesFor(source, candidates) {
  if (source.key !== 'mgeko') return candidates;
  const base = candidates.slice(0, 3);
  const queryWords = (title) => String(title)
    .replace(/[’']s\b/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 1)
    .slice(0, 6);
  const wordLists = base.map(queryWords);
  // Try the full title first, then a two-word prefix, then the distinctive
  // first word ("Blink" for "Blink Master of the Magic Academy").
  const out = [...base];
  for (const words of wordLists) if (words.length > 2) out.push(words.slice(0, 2).join(' '));
  for (const words of wordLists) if (words[0]) out.push(words[0]);
  for (const words of wordLists) if (words.length > 3) out.push(words.slice(0, 3).join(' '));
  return [...new Set(out)].slice(0, 12);
}

async function searchAnyTitle(source, candidates, signal = null) {
  let lastError;
  let best = [];
  let bestScore = 0;
  const matchScore = (work) => (work?.score || 0) + (work?.scoreAdjust || 0);
  for (const candidate of candidatesFor(source, candidates)) {
    try {
      const works = await searchWorksWithRetry(source, candidate, [candidate, ...candidates], signal);
      if (works.length && matchScore(works[0]) > bestScore) {
        best = works;
        bestScore = matchScore(works[0]);
        // A near-exact match is enough; keep trying shorter/variant queries
        // until then. Breaking at 0.84 used to lock onto season 1 when the
        // viewer asked for season 2 (the season word is ignored by the scorer).
        if (bestScore >= 0.94) break;
      }
    } catch (error) { lastError = error; }
  }
  if (best.length) return best;
  if (lastError) throw lastError;
  return [];
}

/**
 * Return the real chapter/episode lists from every source that has this work.
 * Used by the detail page so the visible catalogue comes from the source sites,
 * not only from AniList/Jikan counts or MangaDex.
 */
// One stuck or currently-down site (its own timeout can run 12-18s) must never
// hold back every other source: each source gets this long to contribute a
// group, after which it's treated as unavailable for this pass — the other
// sources' groups (already in or on the way in via onGroup) are unaffected.
// Results stream in through onGroup, so a slow source (direct, then proxies)
// can be given time without holding back the fast ones.
const SOURCE_BUDGET_MS = 30000;
const FULL_LIST_PAGES = 60;
const FULL_LIST_MS = 18000;

export async function findSourceChapters({ sources = [], title, titles = [], kind = 'manga', onStatus, onGroup, signal = null } = {}) {
  const ordered = orderSourcesByScore(sources, { preferLang: 'ar' });
  if (!ordered.length) return [];
  const candidates = titleCandidates(title, titles);

  const groups = await Promise.all(ordered.map(async (source) => {
    try {
      if (signal?.aborted) return null;
      onStatus?.(`جاري تجهيز ${kind === 'anime' ? 'الحلقات' : 'الفصول'}…`);
      const attempt = (async () => {
        const works = await searchAnyTitle(source, candidates, signal);
        if (signal?.aborted) return null;
        const work = works[0];
        if (!work || work.score + (work.scoreAdjust || 0) < 0.8) return null;
        const chapters = uniqueChapters(await chaptersFor(source, work, kind, null, onStatus, signal));
        if (signal?.aborted || !chapters.length) return null;
        return { source, work, chapters };
      })();
      const group = await Promise.race([
        attempt,
        new Promise((resolve) => setTimeout(() => resolve(null), SOURCE_BUDGET_MS)),
      ]);
      if (!group) return null;
      onGroup?.(group);
      return group;
    } catch {
      return null;
    }
  }));

  return groups
    .filter(Boolean)
    .sort((a, b) => (a.source.priority || 99) - (b.source.priority || 99));
}

function firstResult(promises) {
  const list = promises.filter(Boolean);
  return new Promise((resolve) => {
    let pending = list.length;
    if (!pending) resolve(null);
    list.forEach((promise) => promise.then((value) => {
      pending -= 1;
      if (value || !pending) resolve(value || null);
    }));
  });
}

/**
 * Search all sources, then try their best matching work in priority order.
 * @returns {Promise<{source, work, chapter, media, chapters}|null>}
 */
export async function resolveAutoSource({ sources = [], title, titles = [], kind = 'manga', target, malId = '', knownChapters = [], onStatus, preferLang = 'ar', signal = null } = {}) {
  const ordered = orderSourcesByScore(sources, { preferLang });
  const candidates = titleCandidates(title, titles);

  // Anime4up's VnxPlayer route is server-rendered and yields the final HLS
  // URL. Try it first: it avoids the unframeable episode page and the opaque
  // POST-only provider endpoint, and usually answers in about a second.
  if (kind === 'anime' && malId && target != null && !isSourceOpen({ key: 'anime4up' })) {
    const started = Date.now();
    const direct = await resolveAnime4upStream({ malId, episode: target, signal, onStatus });
    if (direct) {
      const tracks = direct.subtitleTracks || [];
      recordSourceOutcome('anime4up', {
        ok: true,
        ttfb: Date.now() - started,
        soft: tracks.length > 0,
        hasAr: tracks.some((track) => /^ar/i.test(String(track.lang || ''))),
        hasEn: tracks.some((track) => /^en/i.test(String(track.lang || ''))),
      });
      const source = ordered.find((item) => item.key === 'anime4up')
        || { key: 'anime4up', name: 'Anime4up', lang: 'ar', base: 'https://animee4up.com', external: true };
      const chapter = { url: direct.pageUrl, number: Number(target), label: String(target) };
      const chapters = Array.isArray(knownChapters) && knownChapters.length ? knownChapters : [chapter];
      return {
        source,
        work: { url: direct.pageUrl, title: title || '', score: 1 },
        chapter,
        media: direct,
        chapters,
      };
    }
  }

  if (!ordered.length) return null;

  // The detail page often already knows the exact episode/chapter URL from its
  // catalogue scan. Use it before any search: this survives a rate-limited or
  // temporarily broken source search page and opens the episode immediately.
  const knownChapter = chooseChapter(knownChapters, target);
  if (knownChapter?.url) {
    let host = '';
    try { host = new URL(knownChapter.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    const source = ordered.find((item) => {
      try { return new URL(item.base).hostname.replace(/^www\./, '') === host; } catch { return false; }
    }) || ordered[0];
    try {
      const media = await mediaFor(source, knownChapter, kind, signal);
      if (media && media.kind !== 'none') {
        return {
          source,
          work: { url: knownChapter.url, title: title || '', score: 1 },
          chapter: knownChapter,
          media,
          chapters: Array.isArray(knownChapters) ? knownChapters : [],
        };
      }
    } catch { /* fall through to the normal search */ }
  }

  onStatus?.('جاري تجهيز الجزء المطلوب…');

  const rank = (source) => (String(source.lang || '').toLowerCase().startsWith(preferLang) ? 0 : String(source.lang || '').toLowerCase().startsWith('en') ? 1 : 2);
  const preferred = ordered.filter((source) => rank(source) === 0);
  const fallback = ordered.filter((source) => rank(source) !== 0);

  const searchBatch = (batch) => new Promise((resolve) => {
    if (!batch.length) { resolve(null); return; }
    let pending = batch.length;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    for (const source of batch) {
      (async () => {
        const started = Date.now();
        try {
          if (isSourceOpen(source)) return;
          const works = await searchAnyTitle(source, candidates, signal);
          const work = works[0];
          if (!work || work.score + (work.scoreAdjust || 0) < 0.8) return;
          const chapters = uniqueChapters(await chaptersFor(source, work, kind, target, onStatus, signal));
          const chapter = chooseChapter(chapters, target);
          if (!chapter) return;
          const media = await mediaFor(source, chapter, kind, signal);
          if (!media || media.kind === 'none') return;
          const tracks = media.subtitleTracks || [];
          recordSourceOutcome(source.key || source.id, {
            ok: true,
            ttfb: Date.now() - started,
            soft: tracks.length > 0,
            hasAr: tracks.some((track) => /^ar/i.test(String(track.lang || ''))),
            hasEn: tracks.some((track) => /^en/i.test(String(track.lang || ''))),
          });
          finish({ source, work, chapter, media, chapters });
        } catch (error) {
          recordSourceOutcome(source.key || source.id, { ok: false, error: error?.message || 'source failed' });
          /* this source is unavailable; the other sources keep working */
        } finally {
          pending -= 1;
          if (pending === 0) finish(null);
        }
      })();
    }
  });

  // Try the requested language first. If its sites are slow, fall back after
  // two seconds so the episode/chapter still opens instead of hanging. Keep
  // the original promise: a slow first source can still be the only one that
  // has the work, and discarding its late answer was a dead-end for long
  // episode lists such as Hunter x Hunter.
  const preferredPromise = preferred.length ? searchBatch(preferred) : null;
  if (preferredPromise) {
    const result = await Promise.race([
      preferredPromise,
      new Promise((resolve) => setTimeout(() => resolve(null), 2200)),
    ]);
    if (result) return result;
  }
  // Whichever batch finds a playable result first wins, so a finished
  // preferred source is never left waiting on slow fallback sources.
  const late = await firstResult([preferredPromise, fallback.length ? searchBatch(fallback) : null]);
  if (late) return late;

  // Last line of defence: never leave the viewer on a dead error screen when
  // the source's own search page is known. The exact episode link is used when
  // the caller already has it; otherwise the source search is one tap away.
  const source = ordered[0];
  if (!source) return null;
  const known = chooseChapter(knownChapters, target);
  let searchUrl = '';
  try { searchUrl = source.url?.(title) || source.base || ''; } catch { searchUrl = source.base || ''; }
  const url = known?.url || searchUrl;
  if (!url) return null;
  return {
    source,
    work: { url, title: title || '', score: 1 },
    chapter: known || { url, number: cleanNumber(target), label: String(target ?? '') },
    media: { kind: 'external', url, pageUrl: url, source: source.key, searchFallback: !known },
    chapters: Array.isArray(knownChapters) ? knownChapters : [],
  };
}
