import { useCallback } from 'react';
import LiveGrid from './LiveGrid';
import { matchesFilter } from '@/lib/filterMatch';
import ReleaseCard from './ReleaseCard';
import { recentAiredEpisodes } from '@/lib/anilist';
import { recentMangaChapters } from '@/lib/mangadex';
import { useLang } from '../../lib/i18n';

/**
 * Page 1 — newest episodes (anime) / newest chapters (manga).
 * Exactly one card per work, newest release first; a work that releases again
 * jumps back to the front with its updated number.
 */
export default function LatestEpisodesPage({ mediaType, filter }) {
  const { t } = useLang();
  const isAnime = mediaType === 'anime';

  const fetchFn = useCallback(
    (page) => (isAnime ? recentAiredEpisodes(48, page) : recentMangaChapters(48, page)),
    [isAnime],
  );

  const clientFilter = useCallback((it) => matchesFilter(it, filter), [filter]);

  const renderCard = (item, i) => {
    const num = isAnime
      ? (item.nextEpisode ?? null)
      : (item.latestChapter ?? item.releaseChapter ?? null);
    const workKey = item.workId || item.mal_id || item.malId || item.id;
    return (
      <ReleaseCard
        key={String(workKey)}
        item={item}
        index={i}
        section={mediaType}
        badgeKey={isAnime ? `ep_${workKey}_${num || 0}` : `ch_${workKey}_${num || 0}`}
      />
    );
  };

  return (
    <LiveGrid
      key={`eps-${mediaType}`}
      clientFilter={filter ? clientFilter : undefined}
      cacheKey={`latest:eps:${mediaType}:v3`}
      fetchFn={fetchFn}
      refreshMs={60000}
      renderCard={renderCard}
      emptyTitle={isAnime ? t('latestEpisodesPage.noNewEpisodes') : t('latestEpisodesPage.noNewChapters')}
      emptyHint={t('latestEpisodesPage.autoUpdateHint')}
    />
  );
}