import { useCallback } from 'react';
import { Play, BookMarked } from 'lucide-react';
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

  const renderCard = (item, i) => {
    const num = isAnime ? (item.nextEpisode || item.episodes) : (item.latestChapter || item.chapters);
    return (
      <ReleaseCard
        key={String(item.mal_id)}
        item={item}
        index={i}
        section={mediaType}
        badgeKey={isAnime ? `ep_${item.mal_id}_${num || 0}` : `ch_${item.mal_id}_${num || 0}`}
        badge={isAnime
          ? <><Play size={9} className="text-crimson" fill="currentColor" /><span className="text-[10px] font-bold text-crimson">{num ? `EP ${num}` : 'EP'}</span></>
          : <><BookMarked size={9} className="text-crimson" /><span className="text-[10px] font-bold text-crimson">{num ? `CH ${num}` : 'CH'}</span></>}
      />
    );
  };

  return (
    <LiveGrid
      key={`eps-${mediaType}`}
      clientFilter={filter ? (it) => matchesFilter(it, filter) : undefined}
      cacheKey={`latest:eps:${mediaType}`}
      fetchFn={fetchFn}
      refreshMs={60000}
      renderCard={renderCard}
      emptyTitle={isAnime ? t('latestEpisodesPage.noNewEpisodes') : t('latestEpisodesPage.noNewChapters')}
      emptyHint={t('latestEpisodesPage.autoUpdateHint')}
    />
  );
}