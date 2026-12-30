import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import LiveGrid from './LiveGrid';
import { matchesFilter } from '@/lib/filterMatch';
import ReleaseCard from './ReleaseCard';
import { recentAiredEpisodes } from '@/lib/anilist';
import { recentMangaChapters, recentMangaUpdates } from '@/lib/mangadex';
import { recentComixUpdates } from '@/lib/comix';
import { onlyAllowedTitles } from '@/lib/adultCheck';
import { normalizeForSearch } from '@/lib/titleSystem';
import { withinFreshness } from '@/lib/latestFilters';
import { useLang } from '../../lib/i18n';

/**
 * Page 1 — newest episodes (anime) / newest chapters (manga).
 * Exactly one card per work, newest release first; a work that releases again
 * jumps back to the front with its updated number.
 */
export default function LatestEpisodesPage({ mediaType, filter, freshness = 'all', sort = 'newest' }) {
  const { t } = useLang();
  const navigate = useNavigate();
  const isAnime = mediaType === 'anime';

  const fetchFn = useCallback(async (page) => {
    if (isAnime) return recentAiredEpisodes(48, page);
    const comixPromise = page === 1 ? recentComixUpdates(32).then((rows) => onlyAllowedTitles(rows, 'manga')).catch(() => []) : Promise.resolve([]);
    const [md, cx] = await Promise.allSettled([
      recentMangaChapters(48, page).catch(() => ({ items: [], hasNext: false })),
      page === 1
        ? Promise.race([
            comixPromise,
            new Promise((resolve) => setTimeout(() => resolve([]), 9000)),
          ])
        : Promise.resolve([]),
    ]);
    let mdItems = md.status === 'fulfilled' ? (md.value?.items || []) : [];
    let cxItems = cx.status === 'fulfilled' ? (cx.value || []) : [];
    // MangaDex can be empty/blocked while Comix is merely slow. Wait for the
    // real Comix result only in that case, so a working MangaDex feed never
    // sits behind the slower reader fallback.
    if (page === 1 && mdItems.length < 12) {
      const fill = await recentMangaUpdates(48).then((r) => r.items || []).catch(() => []);
      const known = new Set(mdItems.map((it) => normalizeForSearch(it.title || '')));
      mdItems = [...mdItems, ...fill.filter((it) => {
        const key = normalizeForSearch(it.title || '');
        return key && !known.has(key);
      })];
    }
    if (page === 1 && mdItems.length === 0 && cxItems.length === 0) {
      cxItems = await comixPromise.catch(() => []);
    }
    // MangaDex is the preferred record (it has a MAL id and a reader), so a
    // Comix row only fills a gap when the same work is not already present.
    if (!mdItems.length && !cxItems.length && md.status === 'rejected') throw md.reason;
    const seen = new Set(mdItems.map((it) => normalizeForSearch(it.title || '')));
    const merged = [
      ...mdItems,
      ...cxItems.filter((it) => {
        const k = normalizeForSearch(it.title || '');
        return k && !seen.has(k);
      }),
    ];
    const ts = (v) => (typeof v === 'number' ? v : (Date.parse(v || '') || 0));
    merged.sort((a, b) => ts(b.releasedAt) - ts(a.releasedAt));
    return { items: merged, hasNext: md.status === 'fulfilled' ? !!md.value?.hasNext : false };
  }, [isAnime]);

  const clientFilter = useCallback((it) => matchesFilter(it, filter) && withinFreshness(it, freshness), [filter, freshness]);

  const renderCard = (item, i) => {
    const num = isAnime
      ? (item.nextEpisode ?? null)
      : (item.latestChapter ?? item.releaseChapter ?? null);
    const workKey = item.workId || item.mal_id || item.malId || item.id;
    const released = item.releasedAt || item.publishAt || item.readableAt || item.airedAt;
    const releasedMs = typeof released === 'number' ? released : (Date.parse(released || '') || 0);
    const fresh = releasedMs > 0 && Date.now() - releasedMs < 6 * 60 * 60 * 1000;
    return (
      <ReleaseCard
        key={String(workKey)}
        item={item}
        index={i}
        section={mediaType}
        badgeKey={isAnime ? `ep_${workKey}_${num || 0}` : `ch_${workKey}_${num || 0}`}
        badge={fresh ? <span className="hidden rounded-full bg-primary sm:inline-block px-1.5 py-0.5 text-[8px] font-black text-primary-foreground">NEW</span> : null}
        onClick={item._source === 'comix' ? () => navigate(`/discover?type=manga&q=${encodeURIComponent(item.title || '')}`) : undefined}
      />
    );
  };

  return (
    <LiveGrid
      key={`eps-${mediaType}`}
      section={mediaType}
      clientFilter={filter || freshness !== 'all' ? clientFilter : undefined}
      sort={sort}
      cacheKey={`latest:eps:${mediaType}:v9`}
      fetchFn={fetchFn}
      refreshMs={60000}
      renderCard={renderCard}
      emptyTitle={isAnime ? t('latestEpisodesPage.noNewEpisodes') : t('latestEpisodesPage.noNewChapters')}
      emptyHint={t('latestEpisodesPage.autoUpdateHint')}
    />
  );
}