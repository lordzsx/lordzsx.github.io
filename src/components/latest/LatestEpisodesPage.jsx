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
    // MangaDex is drawn as soon as it answers. Comix is slower and joins the
    // list when it comes (`more`); it is only waited for when nothing else came.
    const comixPromise = page === 1 ? recentComixUpdates(32).then((rows) => onlyAllowedTitles(rows, 'manga')).catch(() => []) : null;
    let failure = null;
    const md = await recentMangaChapters(48, page).catch((err) => { failure = err; return { items: [], hasNext: false }; });
    if (failure && page > 1) throw failure;
    let mdItems = md.items || [];
    if (page === 1 && mdItems.length < 12) {
      const fill = await recentMangaUpdates(48).then((r) => r.items || []).catch(() => []);
      const known = new Set(mdItems.map((it) => normalizeForSearch(it.title || '')));
      mdItems = [...mdItems, ...fill.filter((it) => {
        const key = normalizeForSearch(it.title || '');
        return key && !known.has(key);
      })];
    }
    if (page === 1 && !mdItems.length) {
      const items = await comixPromise;
      if (!items.length && failure) throw failure;
      return { items, hasNext: !!md.hasNext };
    }
    return { items: mdItems, hasNext: !!md.hasNext, more: comixPromise };
  }, [isAnime]);

  const clientFilter = useCallback((it) => matchesFilter(it, filter) && withinFreshness(it, freshness), [filter, freshness]);

  const renderCard = (item, i) => {
    const workKey = item.workId || item.mal_id || item.malId || item.id;
    return (
      <ReleaseCard
        key={String(workKey)}
        item={item}
        index={i}
        section={mediaType}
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
      cacheKey={`latest:eps:${mediaType}:v10`}
      days
      fetchFn={fetchFn}
      refreshMs={isAnime ? 60000 : 120000}
      renderCard={renderCard}
      emptyTitle={isAnime ? t('latestEpisodesPage.noNewEpisodes') : t('latestEpisodesPage.noNewChapters')}
      emptyHint={t('latestEpisodesPage.autoUpdateHint')}
    />
  );
}