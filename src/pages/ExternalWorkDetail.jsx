import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2, ArrowRight, BookOpen, Heart, Bell } from 'lucide-react';
import { getWorkBundleByAniListId } from '../lib/anilistWork';
import { findMangaDexForMal, getMangaDexChaptersAll, getChapterPages } from '../lib/mangadex';
import { useLang } from '../lib/i18n';
import { aniListWorkId } from '../lib/workId';
import {
  addItem, getSection, updateItem, deleteItem,
  toggleFavorite, isFavorite, isNotifEnabled, toggleNotifEnabled, addNotification, useLibraryVersion,
} from '../lib/storage';
import { isAdultWork } from '../lib/contentFilter';
import LibraryButton from '../components/LibraryButton';
import { ensureContinue, saveContinue } from '../lib/continueStore';

const MangaReader = lazy(() => import('../components/MangaReader'));

// AniList's description(asHtml:false) still leaves stray <br> tags in some
// entries; strip simple markup so it reads as plain text in the UI.
function cleanDescription(desc) {
  if (!desc) return '';
  return desc.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?i>/gi, '').replace(/<[^>]+>/g, '').trim();
}

function workTitle(bundle) {
  if (!bundle) return '';
  const asian = bundle.type === 'MANGA' && ['KR', 'CN', 'TW'].includes(String(bundle.countryOfOrigin || ''));
  return (asian && bundle.title?.english) || bundle.title?.romaji || bundle.title?.english || bundle.title?.native || '';
}

/**
 * Read-only detail page for a work AniList knows about but MyAnimeList never
 * listed at all (e.g. "Magic Emperor" / "Mo Huang Da Guanjia") -- every
 * other detail page in the app (AnimeDetail.jsx) is keyed by a MAL id and
 * can't show these at all. Sourced directly from AniList (cover, synopsis,
 * counts) and, for manga, MangaDex (real chapter list + reading). No library
 * add, notifications, or continue-watching yet -- that's a later stage; this
 * page exists so the work can be found and actually read/seen at all.
 */
export default function ExternalWorkDetail() {
  const { type, id } = useParams(); // type: 'anime' | 'manga', id: AniList id
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const isManga = type === 'manga';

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

  // The canonical workId (al:<AniList id>) doubles as this item's stored
  // `malId` in the library/favorites/notifications stores -- see workId.js
  // for why every `/discover/...` path-builder in the app now goes through
  // detailPathFor() instead of assuming malId is numeric.
  const section = isManga ? 'manga' : 'anime';
  const workId = aniListWorkId(id);
  const favId = `mal_${workId}`;
  useLibraryVersion(); // re-render when storage.js's local cache changes (add/remove/fav/notif)
  const currentStatus = getSection(section).find(i => i.malId === workId)?.status || null;
  const isFav = isFavorite(favId, section);
  const notifOn = isNotifEnabled(favId, section);

  useEffect(() => {
    let on = true;
    setLoading(true); setError(false); setBundle(null); setChapters(null);
    getWorkBundleByAniListId(type, id).then(b => {
      if (!on) return;
      if (!b) { setError(true); setLoading(false); return; }
      setBundle(b);
      setLoading(false);
    }).catch(() => { if (on) { setError(true); setLoading(false); } });
    return () => { on = false; };
  }, [type, id]);

  // For manga, resolve the matching MangaDex entry by title and pull its
  // real chapter list -- no MAL id needed, same title-similarity matching
  // findMangaDexForMal() already uses for MAL-backed works.
  useEffect(() => {
    if (!isManga || !bundle) return;
    let on = true;
    const titles = [bundle.title?.romaji, bundle.title?.english, bundle.title?.native, ...(bundle.synonyms || [])].filter(Boolean);
    setChaptersLoading(true);
    findMangaDexForMal(null, titles).then(async match => {
      if (!on) return;
      if (!match) { setChapters([]); setChaptersLoading(false); return; }
      const list = await getMangaDexChaptersAll(match.id);
      if (!on) return;
      setChapters(list);
      setChaptersLoading(false);
    }).catch(() => { if (on) { setChapters([]); setChaptersLoading(false); } });
    return () => { on = false; };
  }, [isManga, bundle]);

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
  const year = bundle.title && bundle.startDate?.year;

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
          onNextChapter={readerIdx > 0 ? () => openChapter(readerIdx - 1) : undefined}
          onPrevChapter={readerIdx < (chapters?.length || 0) - 1 ? () => openChapter(readerIdx + 1) : undefined}
          onRetry={() => openChapter(readerIdx)}
          onPageChange={onReaderPageChange}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24" dir={dir}>
      <div className="relative">
        {cover && <div className="h-56 w-full overflow-hidden"><img src={cover} alt="" className="w-full h-full object-cover opacity-40" decoding="async" /></div>}
        <button onClick={() => navigate(-1)} className="absolute top-4 start-4 w-10 h-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white">
          <ArrowRight size={18} className="rtl:rotate-180" />
        </button>
      </div>
      <div className="px-4 -mt-16 relative flex gap-3 items-end">
        {cover && <img src={cover} alt="" className="w-28 h-40 rounded-xl object-cover border border-white/10 flex-shrink-0" decoding="async" />}
        <div className="pb-1 min-w-0">
          <h1 className="text-white font-black text-lg leading-tight" dir="auto">{title}</h1>
          <p className="text-white/50 text-xs mt-1">{[bundle.format, year].filter(Boolean).join(' • ')}</p>
        </div>
      </div>
      <p className="px-4 mt-3 text-[11px] text-amber-400/90 bg-amber-400/10 rounded-lg py-2 mx-4">{t('externalWork.noMalNotice')}</p>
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
        <p className="px-4 mt-3 text-sm text-white/70 leading-relaxed whitespace-pre-line">{cleanDescription(bundle.description)}</p>
      )}
      {isManga && (
        <div className="px-4 mt-5">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen size={14} className="text-white/50" />
            <p className="text-white/80 text-sm font-bold">{t('animeDetail.tabs.chapters')}</p>
          </div>
          {chaptersLoading && <Loader2 className="animate-spin text-white/40 mx-auto my-6" size={22} />}
          {!chaptersLoading && chapters?.length === 0 && <p className="text-white/40 text-xs py-4">{t('externalWork.noChapters')}</p>}
          {!chaptersLoading && chapters?.length > 0 && (
            <div className="space-y-1.5">
              {chapters.map((c, i) => (
                <button key={c.id} onClick={() => openChapter(i)} className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-start">
                  <span className="text-white text-xs font-bold">{t('animeDetail.chapterWord')} {c.chapter ?? c.num ?? i + 1}</span>
                  {c.title && <span className="text-white/40 text-[11px] truncate max-w-[50%]">{c.title}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!isManga && (
        <p className="px-4 mt-6 text-white/40 text-xs">{t('externalWork.animeComingSoon')}</p>
      )}
    </div>
  );
}
