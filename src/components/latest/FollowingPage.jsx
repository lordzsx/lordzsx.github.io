import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import LiveGrid from './LiveGrid';
import { matchesFilter } from '@/lib/filterMatch';
import ReleaseCard from './ReleaseCard';
import { getSection } from '@/lib/storage';
import { favoriteWorks } from '@/lib/favoriteWorks';
import { recentAiredEpisodes } from '@/lib/anilist';
import { recentMangaChapters, recentMangaUpdates } from '@/lib/mangadex';
import { useLang } from '../../lib/i18n';
import { withinFreshness } from '@/lib/latestFilters';

const WATCHING = {
  anime: ['يشاهد حالياً'],
  manga: ['يقرأ حالياً', 'يشاهد حالياً'],
};

const EMPTY = {
  following: ['noAnimeWatching', 'noMangaReading'],
  favorites: ['noAnimeFavorites', 'noMangaFavorites'],
};

const itemKeys = (item) => [item.workId, item.malId, item.mal_id, item.id]
  .filter((v) => v !== null && v !== undefined && v !== '')
  .map(String);

/**
 * Pages 3 and 4 — a plain library view: every work in the user's own library
 * that is being watched / read right now, or every work in the favourites. The latest feed is used only to enrich a
 * card with its newest episode/chapter; it never decides which works appear.
 * Works with a fresh release come first (new cards land top-right in RTL), the
 * rest follow in library order.
 */
export default function FollowingPage({ source = 'following', mediaType, filter, freshness = 'all', sort = 'newest' }) {
  const navigate = useNavigate();
  const { t } = useLang();
  const isAnime = mediaType === 'anime';
  const favorites = source === 'favorites';
  const clientFilter = useCallback((it) => matchesFilter(it, filter) && withinFreshness(it, freshness), [filter, freshness]);

  const fetchFn = useCallback(async () => {
    const own = favorites ? favoriteWorks(mediaType) : getSection(mediaType)
      .filter((it) => WATCHING[mediaType].includes(it.status));
    const lib = own
      .map((it) => ({
        ...it,
        workId: it.workId || it.malId || it.mal_id || '',
        images: it.images || (it.imageUrl ? { jpg: { image_url: it.imageUrl, large_image_url: it.imageUrl } } : undefined),
      }));
    const libById = new Map();
    lib.forEach((it) => itemKeys(it).forEach((key) => libById.set(key, it)));
    const feedKeys = (it) => [it.workId, it.malId, it.mal_id]
      .filter((v) => v !== null && v !== undefined && v !== '')
      .map(String);

    let feed = [];
    if (lib.length) {
      try {
        if (isAnime) {
          feed = (await recentAiredEpisodes(72, 1)).items || [];
        } else {
          const [chapters, updates] = await Promise.allSettled([
            recentMangaChapters(72, 1),
            recentMangaUpdates(72),
          ]);
          feed = chapters.status === 'fulfilled' ? (chapters.value?.items || []) : [];
          if (updates.status === 'fulfilled') {
            const seen = new Set(feed.map((it) => String(it.workId || it.mal_id || it.id)));
            for (const it of updates.value?.items || []) {
              const key = String(it.workId || it.mal_id || it.id);
              if (!key || seen.has(key)) continue;
              seen.add(key);
              feed.push(it);
            }
          }
        }
      } catch { /* offline — show the library cards as they are */ }
    }

    const merged = [];
    const used = new Set();
    feed.forEach((f) => {
      const libItem = feedKeys(f).map((key) => libById.get(key)).find(Boolean);
      if (!libItem || used.has(libItem)) return;
      used.add(libItem);
      merged.push({
        ...libItem,
        mal_id: libItem.malId || libItem.mal_id,
        images: f.images || libItem.images,
        title: libItem.title || f.title,
        score: f.score ?? libItem.score,
        year: f.year,
        type: f.type || libItem.type,
        nextEpisode: f.nextEpisode ?? libItem.nextEpisode,
        latestChapter: f.latestChapter ?? libItem.latestChapter,
        episodes: f.episodes ?? libItem.episodes,
        chapters: f.chapters ?? libItem.chapters,
        releasedAt: f.releasedAt || f.airedAt || libItem.releasedAt,
      });
    });

    const rest = lib.filter((it) => !used.has(it));
    return { items: [...merged, ...rest], hasNext: false };
  }, [isAnime, mediaType, favorites]);

  const renderCard = (item, i) => (
    <ReleaseCard
      key={String(item.mal_id || item.malId || item.id)}
      item={item}
      index={i}
      section={mediaType}
    />
  );

  return (
    <LiveGrid
      key={`${source}-${mediaType}`}
      section={mediaType}
      clientFilter={filter || freshness !== 'all' ? clientFilter : undefined}
      sort={sort}
      fetchFn={fetchFn}
      refreshMs={60000}
      refreshOnLibrary
      renderCard={renderCard}
      emptyTitle={t(`followingPage.${EMPTY[source][isAnime ? 0 : 1]}`)}
      emptyHint={t(`followingPage.${favorites ? 'favoritesHint' : isAnime ? 'addAnimeWatchingHint' : 'addMangaReadingHint'}`)}
      emptyAction={(
        <button
          type="button"
          onClick={() => navigate(favorites ? '/discover' : '/library')}
          className="mt-2 min-h-11 rounded-xl bg-primary px-5 text-[12.5px] font-black text-primary-foreground transition-transform active:scale-[.97]"
        >
          {t(favorites ? 'followingPage.browse' : 'followingPage.openLibrary')}
        </button>
      )}
    />
  );
}