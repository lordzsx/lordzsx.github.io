import { useCallback, useEffect, useRef, useState } from 'react';
import { typeLabelAr } from '@/lib/workKind';
import { useNavigate } from 'react-router-dom';
import { getBestImage } from '@/lib/imageUtils';
import { jikanGet } from '@/lib/jikan';
import { getDisplayTitle } from '@/lib/titleSystem';
import { useNewBadge } from '@/lib/newBadge';
import { openQuickActions } from '@/lib/quickActions';
import { prefetchDetail } from '@/lib/prefetch';
import PosterCard from '@/components/media/PosterCard';
import { useLang } from '../../lib/i18n';
import { detailPathFor } from '@/lib/workId';
import { formatRelativeTime, formatReleaseDate } from '@/lib/relativeTime';
import { labelForRelease, labelText, seasonNumberFromTitles } from '@/lib/releaseLabels';
import { getCustomLabelText } from '@/lib/customLabels';

async function anilistCoverFor(item, section) {
  const title = getDisplayTitle(item) || (typeof item.title === 'string' ? item.title : '');
  if (!title) return null;
  const [{ searchAllNamesIncludingNonMal }, { collectSearchTitles, normalizeForSearch }] = await Promise.all([
    import('@/lib/anilistWork'),
    import('@/lib/titleSystem'),
  ]);
  const res = await searchAllNamesIncludingNonMal(title, section, 5, 1);
  const target = normalizeForSearch(title);
  const hit = (res?.items || []).find(it => collectSearchTitles(it).some(t => normalizeForSearch(t) === target))
    || res?.items?.[0];
  return getBestImage(hit?.images)
    || (typeof hit?.cover === 'string' ? hit.cover : null)
    || null;
}

/**
 * The card used by every Latest page (episodes, new works, following).
 * It is the shared PosterCard, so it looks identical to Home / Discover / Seasons,
 * with the latest chapter/episode number stamped on the cover and the release
 * date + age under the title.
 */
export default function ReleaseCard({ item, section = 'anime', badge = null, badgeKey, index = 0, onClick }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  const workId = item.workId || item.mal_id || item.malId;
  const image = getBestImage(item.images) || item.imageUrl;
  // MangaDex's image host sometimes refuses the request (or the feed row has
  // no cover at all), so each failed image walks a chain of alternate sources:
  // MAL/Jikan -> MangaDex by id -> AniList title search. The tried set stops
  // the chain from retrying a URL that already failed.
  const [imgSrc, setImgSrc] = useState(image);
  const imgSrcRef = useRef(image);
  const triedRef = useRef(new Set(image ? [image] : []));
  const retriedMdRef = useRef(false);
  const blobUrlsRef = useRef([]);
  useEffect(() => {
    setImgSrc(image);
    imgSrcRef.current = image;
    triedRef.current = new Set(image ? [image] : []);
    retriedMdRef.current = false;
  }, [image]);

  useEffect(() => () => {
    for (const url of blobUrlsRef.current) URL.revokeObjectURL(url);
    blobUrlsRef.current = [];
  }, [image]);

  const tryFallback = useCallback(async () => {
    const accept = (url) => {
      if (!url || triedRef.current.has(url)) return false;
      triedRef.current.add(url);
      imgSrcRef.current = url;
      setImgSrc(url);
      return true;
    };
    // MangaDex sometimes has no .512 cover even though .256 or the original
    // file exists; walk those variants before switching to a different source.
    const current = String(imgSrcRef.current || '');
    for (const variant of [
      current.replace(/\.512\.jpg$/i, '.256.jpg'),
      current.replace(/\.512\.jpg$/i, ''),
    ]) {
      if (variant !== current && accept(variant)) return;
    }
    // The MangaDex CDN rate-limits bursts of cover requests from a feed page.
    // Retry the original once after the burst before switching to a slower
    // metadata lookup.
    if (!retriedMdRef.current && current.includes('uploads.mangadex.org')) {
      retriedMdRef.current = true;
      setTimeout(() => {
        const retry = `${current}${current.includes('?') ? '&' : '?'}retry=${Date.now()}`;
        imgSrcRef.current = retry;
        setImgSrc(retry);
      }, 1200);
      return;
    }
    if (/uploads\.mangadex\.org/i.test(current)) {
      const { mangadexCoverObjectUrl } = await import('@/lib/imageProxy');
      const relayed = await mangadexCoverObjectUrl(current.replace(/[?&]retry=\d+$/, ''));
      if (relayed) {
        blobUrlsRef.current.push(relayed);
        if (accept(relayed)) return;
      }
    }
    if (/^\d+$/.test(String(workId || ''))) {
      try {
        const json = await jikanGet(`/${section === 'manga' ? 'manga' : 'anime'}/${workId}`);
        if (accept(getBestImage(json?.data?.images))) return;
      } catch { /* next source */ }
    }
    if (item.mangaDexId) {
      try {
        const { getMangaDexManga } = await import('@/lib/mangadex');
        const m = await getMangaDexManga(item.mangaDexId);
        if (accept(m?.coverImage?.extraLarge || m?.coverImage?.large)) return;
      } catch { /* next source */ }
    }
    try { accept(await anilistCoverFor(item, section)); } catch { /* next source */ }
    // Kitsu often has a cover for the obscure MangaDex titles AniList has not
    // linked yet. It runs last so it never delays a working cover.
    try {
      const title = getDisplayTitle(item) || (typeof item.title === 'string' ? item.title : '');
      if (title) {
        const { searchKitsuPage } = await import('@/lib/kitsu');
        const k = await searchKitsuPage(title, section, 1, 5);
        const hit = (k?.items || [])[0];
        if (accept(getBestImage(hit?.images) || hit?.images?.jpg?.large_image_url)) return;
      }
    } catch { /* keep placeholder */ }
  }, [item, section, workId]);

  useEffect(() => {
    if (!image) tryFallback();
  }, [image, tryFallback]);

  const isNew = useNewBadge(badgeKey);
  // "3 hours ago" would otherwise freeze until some unrelated state change.
  const [, setMinuteTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMinuteTick((v) => v + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const open = () => {
    if (onClick) return onClick(item);
    if (workId) {
      navigate(detailPathFor(section, workId), {
        state: { autoTab: section === 'anime' ? 'episodes' : 'chapters' },
      });
    }
  };

  const meta = [typeLabelAr(item, lang), item.year, item._source === 'comix' ? (lang === 'en' ? 'Comix' : 'كوميكس') : null].filter(Boolean).join(' • ');
  const releasedAt = item.releasedAt
    || item.publishAt
    || item.readableAt
    || item.airedAt
    || (item._airedAt ? item._airedAt * 1000 : null);
  const number = item.nextEpisode ?? item.latestChapter ?? item.chapter ?? null;
  // Labels come from the same deterministic rules as the detail page. The
  // feed carries the total/status for most works, so a finished series can
  // show "Series finale" on its card too; when it does not, no label is safer
  // than a guessed one.
  const unit = section === 'anime' ? 'episode' : 'chapter';
  const customLabel = number != null ? getCustomLabelText(unit, workId, number) : '';
  const specialLabel = number != null
    ? labelForRelease({
      unit,
      number,
      title: item.releaseTitle || item.chapterTitle || item.episodeTitle || '',
      total: item.episodes || item.chapters || 0,
      status: item.status || item.airingStatus || '',
      seasonNumber: item.seasonNumber || seasonNumberFromTitles([item.title, item.title_english, item.title_romaji]),
      hasSequel: item.hasSequel || false,
      stillAiring: !!item.nextAiringEpisode?.episode,
    })
    : null;
  const release = number != null && number !== ''
    ? {
      unit: section === 'anime' ? 'EP' : 'CH',
      number,
      date: formatReleaseDate(releasedAt, lang),
      relative: formatRelativeTime(releasedAt, lang),
      label: item.releaseLabel || customLabel || labelText(specialLabel, lang),
      tone: item.releaseTone || specialLabel?.tone || '',
    }
    : (releasedAt ? { date: formatReleaseDate(releasedAt, lang), relative: formatRelativeTime(releasedAt, lang) } : null);

  return (
    <PosterCard
      index={index}
      image={imgSrc}
      onImageError={tryFallback}
      title={getDisplayTitle(item) || item.title}
      meta={meta}
      score={item.score}
      topRight={badge || null}
      topLeft={release?.relative || null}
      release={release}
      isNew={isNew}
      onPointerDown={() => { if (workId) prefetchDetail(section, workId); }}
      onClick={open}
      onLongPress={item._source === 'comix' ? undefined : () => openQuickActions(item, section)}
      selectItem={item._source === 'comix' ? undefined : item}
      contextItem={item}
      selectSection={section}
      libraryId={workId}
      librarySection={section}
    />
  );
}