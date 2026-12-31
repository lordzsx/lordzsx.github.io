import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import LiveGrid from './LiveGrid';
import { matchesFilter } from '@/lib/filterMatch';
import ReleaseCard from './ReleaseCard';
import { getSection } from '@/lib/storage';
import { favoriteWorks } from '@/lib/favoriteWorks';
import { allRecentEpisodes } from '@/lib/anilist';
import { recentMangaChapters } from '@/lib/mangadex';
import { latestChapters } from '@/lib/chapterFeed';
import { normalizeLibraryId } from '@/lib/libraryKey';
import { useLang } from '../../lib/i18n';
import { airedFromLibrary, withinFreshness } from '@/lib/latestFilters';

const WATCHING = {
  anime: ['يشاهد حالياً'],
  manga: ['يقرأ حالياً', 'يشاهد حالياً'],
};

const EMPTY = {
  following: ['noAnimeWatching', 'noMangaReading'],
  favorites: ['noAnimeFavorites', 'noMangaFavorites'],
};

// Every name a work is known by. A feed may say "md:..." or an AniList id
// where the library saved its MyAnimeList number, or the other way round.
const namesOf = (item) => [
  item.workId, item.malId, item.mal_id,
  item.mangaDexId && `md:${item.mangaDexId}`,
  (item._anilist_id || item.aniListId) && `al:${item._anilist_id || item.aniListId}`,
].filter(Boolean).map(normalizeLibraryId);

function ownWorks(mediaType, favorites) {
  const own = favorites ? favoriteWorks(mediaType) : getSection(mediaType)
    .filter((it) => WATCHING[mediaType].includes(it.status));
  return own.map((it) => ({
    ...it,
    ...(mediaType === 'anime' ? airedFromLibrary(it) : {}),
    workId: it.workId || it.malId || it.mal_id || '',
    images: it.images || (it.imageUrl ? { jpg: { image_url: it.imageUrl, large_image_url: it.imageUrl } } : undefined),
  }));
}

/**
 * Pages 3 and 4 — a plain library view: every work in the user's own library
 * that is being watched / read right now, or every work in the favourites. The latest feed is used only to enrich a
 * card with its newest episode/chapter; it never decides which works appear.
 * Chapter numbers come from the server's own check of every library work.
 * Works with a fresh release come first (new cards land top-right in RTL), the
 * rest follow in library order.
 */
export default function FollowingPage({ source = 'following', mediaType, filter, freshness = 'all', sort = 'newest' }) {
  const navigate = useNavigate();
  const { t } = useLang();
  const isAnime = mediaType === 'anime';
  const favorites = source === 'favorites';
  const clientFilter = useCallback((it) => matchesFilter(it, filter) && withinFreshness(it, freshness), [filter, freshness]);

  const seed = useCallback(() => ownWorks(mediaType, favorites), [mediaType, favorites]);

  const fetchFn = useCallback(async () => {
    const lib = ownWorks(mediaType, favorites);
    if (!lib.length) return { items: [], hasNext: false };
    const [feed, counts] = await Promise.all([
      (isAnime ? allRecentEpisodes() : recentMangaChapters(72, 1).then((r) => r.items || [])).catch(() => []),
      isAnime ? new Map() : latestChapters(lib.map((it) => normalizeLibraryId(it.workId))).catch(() => new Map()),
    ]);
    const releases = new Map();
    for (const f of feed) for (const name of namesOf(f)) if (!releases.has(name)) releases.set(name, f);

    const items = lib.map((own) => {
      const f = namesOf(own).map((name) => releases.get(name)).find(Boolean);
      const item = f ? {
        ...own,
        images: f.images || own.images,
        score: f.score ?? own.score,
        year: f.year || own.year,
        type: f.type || own.type,
        nextEpisode: f.nextEpisode ?? own.nextEpisode,
        latestChapter: f.latestChapter ?? own.latestChapter,
        chapterLang: f.chapterLang,
        episodes: f.episodes ?? own.episodes,
        chapters: f.chapters ?? own.chapters,
        releasedAt: f.releasedAt || own.releasedAt,
      } : own;
      // The server may know a later chapter than the one just uploaded.
      const seen = counts.get(normalizeLibraryId(own.workId));
      if (seen?.number > (Number(item.latestChapter) || 0)) {
        return { ...item, latestChapter: seen.number, chapterLang: null, releasedAt: seen.risenAt || item.releasedAt };
      }
      return item;
    });
    return { items, hasNext: false };
  }, [isAnime, mediaType, favorites]);

  const renderCard = (item, i) => (
    <ReleaseCard
      key={String(item.workId || item.id)}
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
      refreshMs={isAnime ? 60000 : 120000}
      refreshOnLibrary
      seed={seed}
      days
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