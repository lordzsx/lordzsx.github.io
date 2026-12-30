import { useCallback } from 'react';
import LiveGrid from './LiveGrid';
import ReleaseCard from './ReleaseCard';
import { jikanList } from '@/lib/jikan';
import { announcedWorks } from '@/lib/announced';
import { matchesFilter } from '@/lib/filterMatch';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '../../lib/i18n';
import { withinFreshness } from '@/lib/latestFilters';

// Each feed is capped, so one slow endpoint can never hold the whole page on
// skeletons — whatever arrived is shown, the rest is skipped.
const FEED_CAP_MS = 7000;
const capFeed = (p) => Promise.race([
  p,
  new Promise((resolve) => setTimeout(() => resolve(null), FEED_CAP_MS)),
]);

/**
 * Page 2 — every work that is new to the database or not released yet.
 * Upcoming titles (nearest first) lead the list, then the newest ids.
 * One card per work; scrolling keeps loading until both feeds are exhausted.
 */
export default function NewWorksPage({ mediaType, filter, freshness = 'all', sort = 'newest' }) {
  const { t } = useLang();
  const clientFilter = useCallback((it) => matchesFilter(it, filter) && withinFreshness(it, freshness), [filter, freshness]);
  const fetchFn = useCallback(async (page) => {
    const isAnime = mediaType === 'anime';
    const upcomingPath = isAnime
      ? `/seasons/upcoming?limit=18&page=${page}`
      : `/manga?status=upcoming&order_by=popularity&sort=desc&limit=18&page=${page}`;

    const [up, fresh, ann] = await Promise.allSettled([
      capFeed(jikanList(upcomingPath)),
      capFeed(jikanList(`/${mediaType}?order_by=mal_id&sort=desc&limit=18&page=${page}`)),
      capFeed(announcedWorks(mediaType, page)),
    ]);

    const upRes = up.status === 'fulfilled' ? up.value : null;
    const freshRes = fresh.status === 'fulfilled' ? fresh.value : null;

    // Both feeds failed (or timed out) → let the grid show its error + retry
    // instead of a false "no new works".
    const annRes = ann.status === 'fulfilled' ? ann.value : null;
    if (!upRes && !freshRes && !annRes) {
      throw (up.reason || fresh.reason || new Error(t('newWorksPage.loadFailed')));
    }

    // Fresh announcements (new sequels / adaptations) lead, then upcoming, then newest ids
    const items = filterItems([
      ...(annRes?.items || []),
      ...(upRes?.items || []),
      ...(freshRes?.items || []),
    ]);

    const seen = new Set();
    const merged = [];
    items.forEach((it) => {
      const key = String(it.workId ?? it.mal_id ?? it.malId ?? '');
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(it);
    });

    return { items: merged, hasNext: !!(upRes?.hasNext || freshRes?.hasNext || annRes?.hasNext) };
  }, [mediaType, t]);

  const renderCard = (item, i) => {
    return (
      <ReleaseCard
        key={String(item.workId ?? item.mal_id)}
        item={item}
        index={i}
        section={mediaType}
      />
    );
  };

  return (
    <LiveGrid
      key={`new-${mediaType}`}
      cacheKey={`latest:new5:${mediaType}`}
      section={mediaType}
      clientFilter={filter || freshness !== 'all' ? clientFilter : undefined}
      sort={sort}
      fetchFn={fetchFn}
      refreshMs={180000}
      renderCard={renderCard}
      emptyTitle={t('newWorksPage.noNewWorks')}
      emptyHint={t('newWorksPage.newWorksHint')}
    />
  );
}