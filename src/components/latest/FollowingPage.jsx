import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, BookMarked } from 'lucide-react';
import LiveGrid from './LiveGrid';
import { matchesFilter } from '@/lib/filterMatch';
import ReleaseCard from './ReleaseCard';
import { getSection } from '@/lib/storage';
import { recentAiredEpisodes } from '@/lib/anilist';
import { recentMangaChapters } from '@/lib/mangadex';
import { useLang } from '../../lib/i18n';

const WATCHING = {
  anime: ['يشاهد حالياً'],
  manga: ['يقرأ حالياً', 'يشاهد حالياً'],
};

const itemKeys = (item) => [item.workId, item.malId, item.mal_id, item.id]
  .filter((v) => v !== null && v !== undefined && v !== '')
  .map(String);

/**
 * Page 3 — a plain library view: every work in the user's own library that is
 * being watched / read right now. The latest feed is used only to enrich a
 * card with its newest episode/chapter; it never decides which works appear.
 * Works with a fresh release come first (new cards land top-right in RTL), the
 * rest follow in library order.
 */
export default function FollowingPage({ mediaType, filter }) {
  const navigate = useNavigate();
  const { t } = useLang();
  const isAnime = mediaType === 'anime';
  const clientFilter = useCallback((it) => matchesFilter(it, filter), [filter]);

  const fetchFn = useCallback(async () => {
    const lib = getSection(mediaType)
      .filter((it) => WATCHING[mediaType].includes(it.status))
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
        const res = isAnime ? await recentAiredEpisodes(72, 1) : await recentMangaChapters(72, 1);
        feed = res.items || [];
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
  }, [isAnime, mediaType]);

  const renderCard = (item, i) => {
    const num = isAnime ? (item.nextEpisode || item.episodes) : (item.latestChapter || item.chapters);
    return (
      <ReleaseCard
        key={String(item.mal_id || item.malId || item.id)}
        item={item}
        index={i}
        section={mediaType}
        badgeKey={num ? (isAnime ? `ep_${item.mal_id}_${num}` : `ch_${item.mal_id}_${num}`) : null}
        badge={num ? (isAnime
          ? <><Play size={9} className="text-crimson" fill="currentColor" /><span className="text-[10px] font-bold text-crimson">EP {num}</span></>
          : <><BookMarked size={9} className="text-crimson" /><span className="text-[10px] font-bold text-crimson">CH {num}</span></>) : null}
      />
    );
  };

  return (
    <LiveGrid
      key={`following-${mediaType}`}
      clientFilter={filter ? clientFilter : undefined}
      fetchFn={fetchFn}
      refreshMs={60000}
      refreshOnLibrary
      renderCard={renderCard}
      emptyTitle={isAnime ? t('followingPage.noAnimeWatching') : t('followingPage.noMangaReading')}
      emptyHint={isAnime
        ? t('followingPage.addAnimeWatchingHint')
        : t('followingPage.addMangaReadingHint')}
      emptyAction={(
        <button
          onClick={() => navigate('/library')}
          className="mt-1 px-4 py-2 rounded-xl text-[11px] font-black text-white active:scale-95"
          style={{ background: '#DC143C' }}
        >
          {t('followingPage.openLibrary')}
        </button>
      )}
    />
  );
}