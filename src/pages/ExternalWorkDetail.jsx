import { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight, BookOpen, Heart, Bell, ExternalLink } from 'lucide-react';
import { getWorkBundleByAniListId, airedEpisodes, episodeTitles } from '../lib/anilistWork';
import { findMangaDexForMal, getMangaDexChaptersAll, getChapterPages, getMangaDexManga } from '../lib/mangadex';
import { useLang } from '../lib/i18n';
import { aniListWorkId, mangaDexWorkId } from '../lib/workId';
import { getDisplayTitle } from '../lib/titleSystem';
import {
  addItem, getSection, updateItem, deleteItem,
  toggleFavorite, isFavorite, isNotifEnabled, toggleNotifEnabled, addNotification, useLibraryVersion,
} from '../lib/storage';
import { isAdultWork } from '../lib/contentFilter';
import LibraryButton from '../components/LibraryButton';
import { ensureContinue, saveContinue, getContinueFor } from '../lib/continueStore';
import { getMarks, toggleMark, markUpTo, clearMarks, markMany } from '../lib/readMarks';
import { buildChapterLabels, hasSequelRelation } from '../lib/releaseLabels';
import ChapterPanel from '../components/work/ChapterPanel';
import EpisodeGrid from '../components/EpisodeGrid';
import WorkTitles from '../components/work/WorkTitles';

const MangaReader = lazy(() => import('../components/MangaReader'));

// AniList's description(asHtml:false) still leaves stray <br> tags in some
// entries; strip simple markup so it reads as plain text in the UI.
function cleanDescription(desc) {
  if (!desc) return '';
  return desc
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?i>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function descriptionParagraphs(desc) {
  return cleanDescription(desc)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/**
 * MangaDex returns one row per (chapter, language), plus duplicate uploads
 * from different scanlation groups. Keep one readable row per chapter number,
 * preferring Arabic, then English, then any other language.
 */
function dedupeChapters(list = []) {
  const rank = (c) => ((c.pages > 0 && !c.externalUrl) ? 0 : 100)
    + (c.lang === 'ar' ? 0 : c.lang === 'en' ? 1 : 3);
  const byNumber = new Map();
  for (const c of list) {
    const key = c.chapter ?? `x-${c.id}`;
    const cur = byNumber.get(key);
    if (!cur || rank(c) < rank(cur)) byNumber.set(key, c);
  }
  return [...byNumber.values()].sort((a, b) => {
    const an = Number(a.num ?? a.chapter);
    const bn = Number(b.num ?? b.chapter);
    if (!Number.isFinite(an) && !Number.isFinite(bn)) return 0;
    if (!Number.isFinite(an)) return 1;
    if (!Number.isFinite(bn)) return -1;
    return an - bn;
  });
}

function workTitle(bundle) {
  if (!bundle) return '';
  const country = String(bundle.countryOfOrigin || '');
  const type = bundle.type === 'ANIME'
    ? 'Anime'
    : country === 'KR' ? 'Manhwa' : ['CN', 'TW'].includes(country) ? 'Manhua' : 'Manga';
  return getDisplayTitle({
    title: bundle.title?.romaji || bundle.title,
    title_english: bundle.title?.english,
    title_romaji: bundle.title?.romaji,
    title_japanese: bundle.title?.native,
    title_synonyms: bundle.synonyms || [],
    altTitles: bundle.synonyms || [],
    type,
    countryOfOrigin: country,
  });
}

function titleItemFrom(bundle, isManga) {
  if (!bundle) return {};
  const country = bundle.countryOfOrigin || '';
  const animeType = {
    TV: 'TV', TV_SHORT: 'TV Short', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA',
    SPECIAL: 'Special', MUSIC: 'Music',
  }[bundle.format] || 'TV';
  const type = isManga
    ? (country === 'KR' ? 'Manhwa' : ['CN', 'TW'].includes(country) ? 'Manhua' : 'Manga')
    : animeType;
  return {
    title: bundle.title?.romaji || bundle.title || '',
    title_english: bundle.title?.english || bundle.title_english || '',
    title_romaji: bundle.title?.romaji || '',
    title_japanese: bundle.title?.native || '',
    title_synonyms: bundle.synonyms || [],
    altTitles: bundle.synonyms || [],
    countryOfOrigin: country,
    type,
  };
}

/**
 * Detail page for a work that has no MyAnimeList id:
 *   source="al" -- AniList-only (e.g. "Magic Emperor" / Mo Huang Da Guanjia)
 *   source="md" -- MangaDex-only (surfaced by the Latest chapter feed)
 *
 * It shares the same chapter browser, read marks, continue-reading, library,
 * favorites and notifications as MAL-backed works; the only difference is
 * where the metadata comes from.
 */
export default function ExternalWorkDetail({ source = 'al' }) {
  const { type, id } = useParams(); // type: 'anime' | 'manga'
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const isManga = type === 'manga';
  const isMangaDex = source === 'md';

  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [chapters, setChapters] = useState(null); // null = not loaded yet, [] = none found
  const [chaptersLoading, setChaptersLoading] = useState(false);

  const [readerOpen, setReaderOpen] = useState(false);
  const [readerIdx, setReaderIdx] = useState(0);
  const [readerPages, setReaderPages] = useState([]);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState(null);

  const section = isManga ? 'manga' : 'anime';
  const workId = isMangaDex ? mangaDexWorkId(id) : aniListWorkId(id);
  const favId = `mal_${workId}`;
  useLibraryVersion();
  const currentStatus = getSection(section).find(i => i.malId === workId)?.status || null;
  const isFav = isFavorite(favId, section);
  const notifOn = isNotifEnabled(favId, section);

  const [marks, setMarks] = useState(() => getMarks('manga', workId));
  const [animeMarks, setAnimeMarks] = useState(() => getMarks('anime', workId));
  const [epNotice, setEpNotice] = useState(false);
  useEffect(() => {
    setMarks(getMarks('manga', workId));
    setAnimeMarks(getMarks('anime', workId));
    setEpNotice(false);
  }, [workId]);

  useEffect(() => {
    let on = true;
    setLoading(true); setError(false); setBundle(null); setChapters(null);
    const request = isMangaDex
      ? getMangaDexManga(id).then((m) => (m ? {
        ...m,
        title: { english: m.title_english, romaji: m.title, native: m.title_japanese },
        synonyms: m.title_synonyms || [],
        type: 'MANGA',
        format: 'MANGA',
        averageScore: null,
        startDate: { year: m.year || null },
        episodes: null,
      } : null))
      : getWorkBundleByAniListId(type, id);
    request.then((b) => {
      if (!on) return;
      if (!b) { setError(true); setLoading(false); return; }
      setBundle(b);
      setLoading(false);
    }).catch(() => { if (on) { setError(true); setLoading(false); } });
    return () => { on = false; };
  }, [type, id, isMangaDex]);

  useEffect(() => {
    if (!isManga || !bundle) return undefined;
    let on = true;
    setChaptersLoading(true);
    const load = isMangaDex
      ? getMangaDexChaptersAll(id)
      : (() => {
        const titles = [bundle.title?.romaji, bundle.title?.english, bundle.title?.native, ...(bundle.synonyms || [])].filter(Boolean);
        return findMangaDexForMal(null, titles, { aniListId: bundle.id })
          .then((match) => (match ? getMangaDexChaptersAll(match.id) : []));
      })();
    load.then((list) => {
      if (!on) return;
      setChapters(dedupeChapters(list || []));
      setChaptersLoading(false);
    }).catch(() => { if (on) { setChapters([]); setChaptersLoading(false); } });
    return () => { on = false; };
  }, [isManga, bundle, isMangaDex, id]);

  const handleAddToList = useCallback((status) => {
    if (!bundle) return;
    const existing = getSection(section).find(i => i.malId === workId);
    if (existing?.status === status) { deleteItem(section, existing.id); return; }
    if (existing) { updateItem(section, existing.id, { status }); return; }
    const genre = (bundle.genres || []).join(', ');
    addItem(section, {
      title: workTitle(bundle),
      type: bundle.format ? bundle.format.charAt(0) + bundle.format.slice(1).toLowerCase().replace('_', ' ') : (isManga ? 'مانجا' : 'تلفاز'),
      score: bundle.averageScore ? +(bundle.averageScore / 10).toFixed(2) : null,
      imageUrl: bundle.coverImage?.extraLarge || bundle.coverImage?.large || null,
      genre,
      rating: null,
      isAdult: isAdultWork({ isAdult: bundle.isAdult, genre }),
      status, notes: '',
      episodes: bundle.episodes || null,
      chapters: bundle.chapters || null,
      volumes: bundle.volumes || null,
      malId: workId,
      airingStatus: bundle.status || null,
      releaseDate: bundle.startDate?.year ? `${bundle.startDate.year}-01-01` : null,
      title_english: bundle.title?.english || '',
      title_japanese: bundle.title?.native || '',
      synonyms: (bundle.synonyms || []).join(','),
    });
    addNotification({ message: t('animeDetail.toast.addedToList', { title: workTitle(bundle), status }) });
  }, [bundle, section, workId, isManga, t]);

  const handleRemove = useCallback(() => {
    const existing = getSection(section).find(i => i.malId === workId);
    if (existing) deleteItem(section, existing.id);
  }, [section, workId]);

  const handleFav = useCallback(() => {
    if (!bundle) return;
    toggleFavorite({
      id: favId,
      title: workTitle(bundle),
      genre: (bundle.genres || []).join(', '),
      rating: null,
      isAdult: isAdultWork({ isAdult: bundle.isAdult }),
      imageUrl: bundle.coverImage?.extraLarge || bundle.coverImage?.large || null,
      score: bundle.averageScore ? +(bundle.averageScore / 10).toFixed(2) : null,
    }, section);
  }, [bundle, favId, section]);

  const handleNotif = useCallback(() => toggleNotifEnabled(favId, section), [favId, section]);

  const openChapter = useCallback(async (idx) => {
    const ch = chapters?.[idx];
    if (!ch || !bundle) return;
    setReaderIdx(idx); setReaderOpen(true); setReaderLoading(true); setReaderError(null); setReaderPages([]);
    const cover = bundle.coverImage?.extraLarge || bundle.coverImage?.large || null;
    const title = workTitle(bundle);
    ensureContinue({ type: 'manga', malId: workId, title, imageUrl: cover, unit: 'chapter', number: ch.chapter ?? ch.num, page: 0, pages: 1 });
    try {
      const pages = await getChapterPages(ch.id);
      if (!pages.length) { setReaderError(t('animeDetail.reader.unavailable')); setReaderLoading(false); return; }
      setReaderPages(pages); setReaderLoading(false);
      saveContinue({ type: 'manga', malId: workId, title, imageUrl: cover, unit: 'chapter', number: ch.chapter ?? ch.num, page: 0, pages: pages.length });
    } catch { setReaderError(t('animeDetail.reader.unavailable')); setReaderLoading(false); }
  }, [chapters, t, bundle, workId]);

  const onReaderPageChange = useCallback((page) => {
    const ch = chapters?.[readerIdx];
    if (!ch || !bundle) return;
    saveContinue({
      type: 'manga', malId: workId, title: workTitle(bundle),
      imageUrl: bundle.coverImage?.extraLarge || bundle.coverImage?.large || null,
      unit: 'chapter', number: ch.chapter ?? ch.num, page, pages: readerPages.length || 1,
    });
  }, [chapters, readerIdx, bundle, workId, readerPages.length]);

  const titleItem = useMemo(() => titleItemFrom(bundle, isManga), [bundle, isManga]);
  const chapterLabels = useMemo(() => (isManga
    ? buildChapterLabels({ chapters: chapters || [], total: bundle?.chapters || 0, status: bundle?.status || '', hasSequel: hasSequelRelation(bundle) })
    : new Map()), [isManga, chapters, bundle]);
  const latestNumber = useMemo(() => {
    const nums = (chapters || []).map(c => Number(c.chapter ?? c.num)).filter(Number.isFinite);
    return nums.length ? Math.max(...nums) : null;
  }, [chapters]);
  const cont = isManga ? getContinueFor('manga', workId) : null;
  const epAired = !isManga ? airedEpisodes(bundle) : 0;
  const epMeta = useMemo(() => (!isManga ? episodeTitles(bundle) : {}), [isManga, bundle]);
  const episodeList = useMemo(() => (
    !isManga
      ? Array.from({ length: epAired }, (_, i) => {
        const n = i + 1;
        const meta = epMeta[n] || {};
        return { mal_id: n, title: meta.title || '', url: meta.url || null, site: meta.site || null };
      })
      : []
  ), [isManga, epAired, epMeta]);

  const openAnimeEpisode = useCallback((n) => {
    const meta = epMeta[n] || {};
    if (meta.url) { window.open(meta.url, '_blank', 'noopener,noreferrer'); return; }
    setEpNotice(true);
  }, [epMeta]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><Loader2 className="animate-spin text-white/40" size={28} /></div>;
  }
  if (error || !bundle) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background text-white/70 px-6 text-center" dir={dir}>
        <p>{t('externalWork.notFound')}</p>
        <button onClick={() => navigate(-1)} className="text-primary text-sm font-bold">{t('franchise.close')}</button>
      </div>
    );
  }

  const title = workTitle(bundle);
  const cover = bundle.coverImage?.extraLarge || bundle.coverImage?.large;
  const year = bundle.startDate?.year;
  const sourceUrl = isMangaDex ? `https://mangadex.org/title/${id}` : `https://anilist.co/${isManga ? 'manga' : 'anime'}/${id}`;

  if (readerOpen) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-background"><Loader2 className="animate-spin text-white/40" size={28} /></div>}>
        <MangaReader
          pages={readerPages}
          loading={readerLoading}
          error={readerError}
          chapterNumber={chapters?.[readerIdx]?.chapter ?? chapters?.[readerIdx]?.num ?? ''}
          chapters={(chapters || []).map(c => ({ key: c.id, number: c.chapter ?? c.num, title: c.title || '' }))}
          currentChapter={readerIdx + 1}
          onSelectChapter={(i) => openChapter(i)}
          attribution={{ source: 'MangaDex' }}
          onClose={() => setReaderOpen(false)}
          onNextChapter={readerIdx < (chapters?.length || 0) - 1 ? () => openChapter(readerIdx + 1) : undefined}
          onPrevChapter={readerIdx > 0 ? () => openChapter(readerIdx - 1) : undefined}
          onRetry={() => openChapter(readerIdx)}
          onPageChange={onReaderPageChange}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24" dir={dir}>
      <div className="relative">
        {cover && (
          <div className="relative h-64 sm:h-80 w-full overflow-hidden">
            <img src={cover} alt="" className="w-full h-full object-cover opacity-45" decoding="async" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/45 to-transparent" />
          </div>
        )}
        <button onClick={() => navigate(-1)} className="absolute top-4 start-4 w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center text-white active:scale-95">
          <ArrowRight size={18} className="rtl:rotate-180" />
        </button>
      </div>
      <div className={`px-4 relative flex gap-3 items-end ${cover ? '-mt-20 sm:-mt-24' : 'mt-4'}`}>
        {cover && <img src={cover} alt="" className="w-28 h-40 sm:w-32 sm:h-44 rounded-xl object-cover border border-white/15 shadow-2xl flex-shrink-0" decoding="async" />}
        <div className="pb-1 min-w-0 flex-1">
          <WorkTitles item={titleItem} type={section} titleClassName="text-lg sm:text-xl" />
          <p className="text-white/50 text-xs mt-1">{[bundle.format, year].filter(Boolean).join(' • ')}</p>
        </div>
      </div>

      <div className="px-4 mt-3 flex items-center gap-2 text-[10px] font-bold text-white/45">
        <span className="rounded-full bg-white/[0.06] border border-white/10 px-2 py-1">
          {isMangaDex ? t('externalWork.sourceMangaDex') : t('externalWork.sourceAniList')}
        </span>
        <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary/90">
          <ExternalLink size={11} /> {t('externalWork.openSource')}
        </a>
      </div>

      <p className="mt-3 text-[11px] text-amber-400/90 bg-amber-400/10 rounded-lg py-2 px-3 mx-4">{t('externalWork.noMalNotice')}</p>
      <div className="px-4 mt-3 flex items-center gap-2">
        <div className="flex-1"><LibraryButton selectedStatus={currentStatus} section={section} onSelect={handleAddToList} onRemove={handleRemove} /></div>
        <button onClick={handleFav} aria-label={t('animeDetail.aria.favorite')}
          className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${isFav ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
          <Heart size={17} className={isFav ? 'fill-red-400' : ''} />
        </button>
        <button onClick={handleNotif} aria-label={t('animeDetail.aria.notifications')}
          className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${notifOn ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
          <Bell size={17} className={notifOn ? 'fill-primary' : ''} />
        </button>
      </div>
      {bundle.description && (
        <div className="px-4 mt-3 space-y-2 text-sm text-white/70 leading-relaxed" dir="auto">
          {descriptionParagraphs(bundle.description).map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
      )}
      {isManga && (
        <div className="px-4 mt-5">
          {chaptersLoading && <Loader2 className="animate-spin text-white/40 mx-auto my-6" size={22} />}
          {!chaptersLoading && chapters?.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-5 text-center">
              <p className="text-white/60 text-xs">{t('externalWork.noChapters')}</p>
              <p className="text-white/35 text-[11px] mt-1 leading-relaxed">{t('externalWork.noChaptersHint')}</p>
              <a
                href={`https://mangadex.org/search?q=${encodeURIComponent(title)}`}
                target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-3 text-[11px] font-bold text-primary border border-primary/30 rounded-full px-3 py-1.5"
              >
                <ExternalLink size={11} /> {t('externalWork.searchMangaDex')}
              </a>
            </div>
          )}
          {!chaptersLoading && chapters?.length > 0 && (
            <ChapterPanel
              chapters={chapters}
              marks={marks}
              labels={chapterLabels}
              continueChapter={cont}
              latestNumber={latestNumber}
              workTitle={title}
              cover={cover}
              emptyText={t('externalWork.noChapters')}
              onOpen={(_ch, i) => openChapter(i)}
              onToggleMark={(ch) => {
                toggleMark('manga', workId, ch.chapter);
                setMarks(getMarks('manga', workId));
              }}
              onBulkUpTo={(n) => {
                markUpTo('manga', workId, chapters.map(c => c.chapter), n);
                setMarks(getMarks('manga', workId));
              }}
              onClearMarks={() => {
                clearMarks('manga', workId);
                setMarks(getMarks('manga', workId));
              }}
            />
          )}
        </div>
      )}
      {!isManga && (
        <div className="px-4 mt-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-black text-white/85">{t('externalWork.episodes')}</p>
            <p className="text-[10px] font-bold text-white/40 tabular-nums">{epAired} {t('animeDetail.episodeWord')}</p>
          </div>
          {epAired === 0
            ? <p className="text-white/40 text-xs py-4">{t('externalWork.noEpisodes')}</p>
            : <EpisodeGrid
              episodeList={episodeList}
              totalEpisodes={epAired}
              watchedEps={[...animeMarks].map(Number)}
              onSelect={openAnimeEpisode}
              onMarkAllWatched={(ids) => {
                markMany('anime', workId, ids);
                setAnimeMarks(getMarks('anime', workId));
              }}
            />}
          <p className="mt-3 flex items-center gap-1.5 text-white/40 text-[11px]">
            <BookOpen size={13} /> {t('externalWork.animeComingSoon')}
          </p>
          {epNotice && <p className="mt-1.5 text-[11px] font-bold text-amber-300/90">{t('externalWork.episodeAired')}: {t('externalWork.openSource')}</p>}
        </div>
      )}
    </div>
  );
}
