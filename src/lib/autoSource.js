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

const cleanNumber = (value) => {
  const n = Number(String(value ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
};

async function fetchJson(url, timeout = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    try { return JSON.parse(text); } catch { /* reader may wrap JSON in <pre> */ }
    const m = text.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    if (m) return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    throw new Error('استجابة غير صالحة');
  } finally {
    clearTimeout(timer);
  }
}

function rankWorks(works, title) {
  return works
    .map((work) => ({
      ...work,
      score: Number.isFinite(work.score) ? work.score : titleScore(title, work.title || ''),
    }))
    .filter((work) => work.url)
    .sort((a, b) => b.score - a.score);
}

async function searchWorks(source, title) {
  if (source.searchApi) {
    const data = await fetchJson(source.searchApi(title));
    const works = (data?.results || []).map((item) => ({
      url: item.url,
      title: item.title || '',
      image: item.cover_image || '',
      slug: item.slug,
      score: titleScore(title, item.title || '') + (item.match === 'title' ? 0.08 : 0),
      sourceId: item.slug,
    }));
    return rankWorks(works, title);
  }

  const searchOpts = source.searchPageOpts || {};
  const html = await smartPage(source.url(title), searchOpts);
  let works;
  if (source.searchMode === 'markdown' || searchOpts.html === false) {
    const seen = new Set();
    works = [...String(html).matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)]
      .map((m) => ({ url: m[2], title: m[1].replace(/\s+/g, ' ').trim() }))
      .filter((w) => /\/title\//i.test(w.url) && !seen.has(w.url) && seen.add(w.url))
      .map((w) => ({ ...w, score: titleScore(title, w.title) }))
      .filter((w) => w.score >= 0.34);
  } else {
    works = findWorkLinks(html, source.url(title), title);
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

async function chaptersFor(source, work, kind, target, onStatus) {
  if (source.key === 'comix') {
    const html = await smartPage(work.url, { timeout: 30000 });
    const latest = Number((html.match(/"latestChapter"\s*:\s*([0-9.]+)/) || [])[1] || 0);
    const wanted = cleanNumber(target) ?? latest;
    const top = Math.max(latest, wanted, 1);
    const chapters = [];
    for (let n = Math.min(top, 400); n >= 1; n -= 1) {
      chapters.push({ url: `${work.url.replace(/\/$/, '')}/${n}-chapter-${n}`, label: `فصل ${n}`, number: n });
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
  if (allUrl && chapters.length < 80) {
    try {
      const allHtml = await smartPage(allUrl, source.workPageOpts || {});
      const all = findChapters(allHtml, allUrl, kind);
      const seen = new Set(chapters.map((chapter) => chapter.url));
      chapters = [...chapters, ...all.filter((chapter) => !seen.has(chapter.url))];
      pageUrl = allUrl;
      html = allHtml;
    } catch { /* keep the work page list */ }
  }

  const wanted = cleanNumber(target);
  let next = findNextPage(html, pageUrl);
  for (let i = 0; wanted != null && i < 4 && next && !chapters.some((c) => c.number === wanted); i += 1) {
    onStatus?.('أكمل قراءة قائمة الفصول…');
    pageUrl = next;
    html = await smartPage(pageUrl, source.workPageOpts || {});
    const more = findChapters(html, pageUrl, kind);
    const seen = new Set(chapters.map((c) => c.url));
    chapters = [...chapters, ...more.filter((c) => !seen.has(c.url))];
    next = findNextPage(html, pageUrl);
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
  return { kind: 'focus', url: chapter.url, pageUrl: chapter.url, focusOffset: source.focusOffset || 0 };
}

/**
 * Search all sources, then try their best matching work in priority order.
 * @returns {Promise<{source, work, chapter, media, chapters}|null>}
 */
export async function resolveAutoSource({ sources = [], title, kind = 'manga', target, onStatus } = {}) {
  const ordered = [...sources].sort((a, b) => (a.priority || 99) - (b.priority || 99));
  if (!ordered.length) return null;

  onStatus?.('أبحث عن العمل في المصادر…');
  const searches = await Promise.allSettled(
    ordered.map(async (source) => ({ source, works: await searchWorks(source, title) })),
  );

  const candidates = searches
    .filter((result) => result.status === 'fulfilled' && result.value.works.length)
    .map((result) => result.value)
    .sort((a, b) => {
      const priority = (a.source.priority || 99) - (b.source.priority || 99);
      return priority || (b.works[0]?.score || 0) - (a.works[0]?.score || 0);
    });

  for (const candidate of candidates) {
    const { source } = candidate;
    const work = candidate.works[0];
    if (!work || work.score < 0.42) continue;
    try {
      onStatus?.('أطابق الفصل المطلوب…');
      const chapters = await chaptersFor(source, work, kind, target, onStatus);
      const chapter = chooseChapter(chapters, target);
      if (!chapter) continue;
      onStatus?.('أجهّز المشغل أو القارئ…');
      const media = await mediaFor(source, chapter);
      if (!media || media.kind === 'none') continue;
      return { source, work, chapter, media, chapters };
    } catch { /* this source is not usable; try the next */ }
  }
  return null;
}
