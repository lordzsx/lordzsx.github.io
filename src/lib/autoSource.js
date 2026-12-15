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
} from './smartSource';
import { isBlocked } from './contentFilter';

const cleanNumber = (value) => {
  const n = Number(String(value ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
};

async function fetchJson(url, timeout = 25000) {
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
      return await read(`https://r.jina.ai/${url}`, { 'x-respond-with': 'text' });
    } catch {
      throw directError;
    }
  }
}

function rankWorks(works, title) {
  const wantedSlug = String(title || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-|-$/g, '');
  const slugOf = (url) => {
    try {
      const last = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
      return decodeURIComponent(last).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-|-$/g, '');
    } catch { return ''; }
  };
  return works
    .map((work) => {
      const slug = slugOf(work.url);
      const exactSlug = wantedSlug && (slug === wantedSlug || slug === `${wantedSlug}-dub` || slug === `${wantedSlug}-sub`);
      const extraWords = Math.max(0, slug.split('-').length - wantedSlug.split('-').length);
      return {
        ...work,
        score: Number.isFinite(work.score) ? work.score : titleScore(title, work.title || ''),
        scoreAdjust: (exactSlug ? 0.08 : 0) - Math.min(0.05, extraWords * 0.008),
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

async function searchWorks(source, title) {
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
    return rankWorks(works, title);
  }

  const searchOpts = source.searchPageOpts || {};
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
      const targetHtml = await smartPage(target, source.searchPageOpts || {});
      works = findWorkLinks(targetHtml, target, title);
      if (!works.length) {
        const formUrl = findSearchFormUrl(targetHtml, target, title);
        if (formUrl) {
          const formHtml = await smartPage(formUrl, source.searchPageOpts || {});
          works = findWorkLinks(formHtml, formUrl, title);
        }
      }
    }
  }

  return rankWorks(works, title);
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

async function chaptersFor(source, work, kind, target, onStatus) {
  const wanted = cleanNumber(target);
  const wantAll = wanted == null;

  if (source.workMode === 'markdown') {
    let chapters = markdownChapters(await smartPage(work.url, source.workPageOpts || {}), work.url, kind);

    if (source.workPageParam && (wantAll || !chapters.some((c) => c.number === wanted))) {
      const latest = Math.max(0, ...chapters.map((c) => c.number).filter((n) => Number.isFinite(n)));
      const perPage = source.chaptersPerPage || 20;
      const firstGuess = wantAll ? 2 : Math.max(2, Math.ceil((latest - wanted) / perPage) + 1);
      const lastPage = wantAll
        ? Math.min(source.maxWorkPages || 40, 40)
        : Math.min(source.maxWorkPages || 200, firstGuess + 6);
      for (let page = Math.max(2, firstGuess - (wantAll ? 0 : 2)); page <= lastPage; page += 1) {
        onStatus?.(`جاري تحميل الفصول (صفحة ${page})…`);
        const pageUrl = new URL(work.url);
        pageUrl.searchParams.set(source.workPageParam, String(page));
        const next = markdownChapters(await smartPage(pageUrl.toString(), source.workPageOpts || {}), work.url, kind);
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
  let html = await smartPage(pageUrl, source.workPageOpts || {});
  let chapters = findChapters(html, pageUrl, kind);
  const allUrl = findAllChaptersUrl(html, pageUrl);
  if (allUrl && (wantAll || chapters.length < 80)) {
    try {
      const allHtml = await smartPage(allUrl, source.workPageOpts || {});
      const all = findChapters(allHtml, allUrl, kind);
      const seen = new Set(chapters.map((chapter) => chapter.url));
      chapters = [...chapters, ...all.filter((chapter) => !seen.has(chapter.url))];
      pageUrl = allUrl;
      html = allHtml;
    } catch { /* keep the work page list */ }
  }

  let next = findNextPage(html, pageUrl);
  const maxPages = wantAll ? Math.min(source.maxWorkPages || 40, 40) : 4;
  for (let i = 0; i < maxPages && next && (wantAll || !chapters.some((c) => c.number === wanted)); i += 1) {
    onStatus?.('أكمل قراءة قائمة الفصول…');
    pageUrl = next;
    html = await smartPage(pageUrl, source.workPageOpts || {});
    const more = findChapters(html, pageUrl, kind);
    const seen = new Set(chapters.map((c) => c.url));
    const before = chapters.length;
    chapters = [...chapters, ...more.filter((c) => !seen.has(c.url))];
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

async function mediaFor(source, chapter) {
  const opts = source.chapterPageOpts || {};
  const html = await smartPage(chapter.url, opts);
  if (opts.html === false || source.readerMode === 'markdown') {
    const pages = markdownImages(html);
    if (pages.length) return { kind: 'pages', pages, pageUrl: chapter.url };
  }
  const media = extractMedia(html, chapter.url, 'manga');
  if (media.kind !== 'none') return { ...media, pageUrl: chapter.url };
  if (source.key === 'prochan') {
    // The reader occasionally returns the site shell; one fresh pass usually
    // exposes the chapter images before falling back to the original page.
    await new Promise((resolve) => setTimeout(resolve, 600));
    const retryHtml = await smartPage(chapter.url, { ...opts, fresh: true });
    const retryPages = markdownImages(retryHtml);
    if (retryPages.length) return { kind: 'pages', pages: retryPages, pageUrl: chapter.url };
  }
  if (source.external) return { kind: 'external', url: chapter.url, pageUrl: chapter.url };
  return { kind: 'focus', url: chapter.url, pageUrl: chapter.url, focusOffset: source.focusOffset || 0 };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function searchWorksWithRetry(source, title) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const works = await searchWorks(source, title);
      if (works.length) return works;
    } catch (error) { lastError = error; }
    if (attempt === 0) await sleep(600);
  }
  if (lastError) throw lastError;
  return [];
}

function titleCandidates(title, titles = []) {
  return [...new Set([title, ...titles].map((item) => String(item || '').trim()).filter(Boolean))].slice(0, 5);
}

async function searchAnyTitle(source, candidates) {
  let lastError;
  for (const candidate of candidates) {
    try {
      const works = await searchWorksWithRetry(source, candidate);
      if (works.length) return works;
    } catch (error) { lastError = error; }
  }
  if (lastError) throw lastError;
  return [];
}

/**
 * Return the real chapter/episode lists from every source that has this work.
 * Used by the detail page so the visible catalogue comes from the source sites,
 * not only from AniList/Jikan counts or MangaDex.
 */
export async function findSourceChapters({ sources = [], title, titles = [], kind = 'manga', onStatus } = {}) {
  const ordered = [...sources].sort((a, b) => (a.priority || 99) - (b.priority || 99));
  if (!ordered.length) return [];
  const candidates = titleCandidates(title, titles);

  const groups = await Promise.all(ordered.map(async (source) => {
    try {
      onStatus?.(`أبحث عن ${kind === 'anime' ? 'حلقات' : 'فصول'} ${source.name}…`);
      const works = await searchAnyTitle(source, candidates);
      const work = works[0];
      if (!work || work.score < 0.42) return null;
      const chapters = await chaptersFor(source, work, kind, null, onStatus);
      return chapters.length ? { source, work, chapters } : null;
    } catch {
      return null;
    }
  }));

  return groups
    .filter(Boolean)
    .sort((a, b) => (a.source.priority || 99) - (b.source.priority || 99));
}

/**
 * Search all sources, then try their best matching work in priority order.
 * @returns {Promise<{source, work, chapter, media, chapters}|null>}
 */
export async function resolveAutoSource({ sources = [], title, titles = [], kind = 'manga', target, onStatus } = {}) {
  const ordered = [...sources].sort((a, b) => (a.priority || 99) - (b.priority || 99));
  if (!ordered.length) return null;
  const candidates = titleCandidates(title, titles);

  onStatus?.('أبحث عن العمل في المصادر…');
  const found = [];
  for (const source of ordered) {
    try {
      onStatus?.(`أبحث في ${source.name}…`);
      const works = await searchAnyTitle(source, candidates);
      if (works.length) found.push({ source, works });
    } catch { /* this source is unavailable; keep searching the rest */ }
  }

  const ranked = found
    .sort((a, b) => {
      const score = (b.works[0]?.score || 0) - (a.works[0]?.score || 0);
      return score || (a.source.priority || 99) - (b.source.priority || 99);
    });

  for (const candidate of ranked) {
    const { source } = candidate;
    const work = candidate.works[0];
    if (!work || work.score < 0.42) continue;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        onStatus?.('أطابق الفصل المطلوب…');
        const chapters = await chaptersFor(source, work, kind, target, onStatus);
        const chapter = chooseChapter(chapters, target);
        if (!chapter) break;
        onStatus?.('أجهّز المشغل أو القارئ…');
        const media = await mediaFor(source, chapter);
        if (!media || media.kind === 'none') break;
        return { source, work, chapter, media, chapters };
      } catch {
        if (attempt === 0) await sleep(800);
      }
    }
  }
  return null;
}
