import { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import VideoPlayer from '../components/VideoPlayer';
import LibraryButton from '../components/LibraryButton';
import MangaReader from '../components/MangaReader';
import ImageViewer from '../components/ImageViewer';
import RelatedSections from '../components/RelatedSections';
import { findMangaDexForMal, getMangaDexChaptersAll, getChapterPages } from '../lib/mangadex';
import { saveContinue, getContinueFor } from '../lib/continueStore';
import { base44 } from '@/api/base44Client';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { mangaKind, typeLabelAr, KIND_BADGE } from '../lib/workKind';
import WhereToWatch from '../components/WhereToWatch';
import { toast } from '@/components/ui/use-toast';
import { addToActivityLog } from './ActivityLog';
import { getPreview } from '../lib/prefetch';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { motion } from 'framer-motion';
import {
  ArrowRight, Star, Heart, Bell,
  Info, Film, Users, RefreshCw,
  BookOpen, ChevronDown, ChevronUp, AlertCircle, Share2,
  PlayCircle, CheckCircle2, CalendarDays, Clapperboard,
  Clock3, Hash, ShieldHalf, Trophy, MessageCircle, Tag
} from 'lucide-react';
import { addItem, updateItem, deleteItem, toggleFavorite, getSection, addNotification, isNotifEnabled, toggleNotifEnabled, isFavorite } from '../lib/storage';
import { getWorkNotifState, isComingSoon } from '../lib/workState';
import LibraryContextMenu from '../components/LibraryContextMenu';
import { getBestImage } from '../lib/imageUtils';
import { jikanGet } from '../lib/jikan';
import { getDisplayTitle } from '../lib/titleSystem';
import MediaSourcePanel from '../components/media/MediaSourcePanel';
import { useMediaIndex } from '../lib/media/useMediaIndex';
import { openChapter as openIndexedChapter } from '../lib/media/playable';
import { completeItem, startItem } from '../lib/media/slidingWindow';
import { getCurrent as getMediaCurrent } from '../lib/media/progress';

// Release status in Arabic for both anime (Jikan "… Airing") and
// manga / manhwa / manhua (Jikan "Publishing", "Finished", …).
const STATUS_AR = {
  'currently airing': 'مستمر', 'publishing': 'مستمر',
  'finished airing': 'منتهي', 'finished': 'منتهي',
  'not yet aired': 'قريباً', 'not yet published': 'قريباً', 'upcoming': 'قريباً',
  'on hiatus': 'متوقف', 'hiatus': 'متوقف',
  'discontinued': 'متخلى عنه', 'cancelled': 'متخلى عنه',
};
const statusAr = (s) => STATUS_AR[String(s || '').toLowerCase()] || s || null;
const notReleased = (s) => /^not yet (aired|published)$/i.test(String(s || ''));
const yearOf = (iso) => (iso ? new Date(iso).getFullYear() : null);
const DEMO_AR = { Shounen: 'شونين', Shoujo: 'شوجو', Seinen: 'سينين', Josei: 'جوسي', Kids: 'أطفال' };

const GENRE_COLORS = [
  'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'bg-purple-500/20 text-purple-300 border-purple-500/30',
  'bg-orange-500/20 text-orange-300 border-orange-500/30',
  'bg-green-500/20 text-green-300 border-green-500/30',
  'bg-pink-500/20 text-pink-300 border-pink-500/30',
  'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  'bg-red-500/20 text-red-300 border-red-500/30',
  'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
];

function useScrollPreservation(key) {
  useEffect(() => {
    const saved = sessionStorage.getItem(`scroll_${key}`);
    if (saved) window.scrollTo(0, parseInt(saved));
    const onScroll = () => sessionStorage.setItem(`scroll_${key}`, String(window.scrollY));
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [key]);
}

export default function AnimeDetail() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isAnime = type === 'anime';

  useScrollPreservation(`detail_${type}_${id}`);

  const [item, setItem]                     = useState(null);
  const [characters, setCharacters]         = useState([]);
  const [loading, setLoading]               = useState(true);
  const [selectedStatus, setSelectedStatus] = useState(null);
  const [isFav, setIsFav]                   = useState(() => isFavorite(`mal_${id}`, type));
  const [notifOn, setNotifOn]               = useState(() => isNotifEnabled(`mal_${id}`, type));
  const [copied, setCopied]                 = useState(false);
  const copyTimer = useRef(null);
  const [arabicSynopsis, setArabicSynopsis] = useState(null);
  const [translating, setTranslating]       = useState(false);
  const [showOriginal, setShowOriginal]     = useState(false);

  // ── Translation cache helpers ───────────────────────────────────────────────
  const getCachedTranslation = (malId) => {
    try { return localStorage.getItem(`synopsis_ar_${malId}`) || null; } catch { return null; }
  };
  const setCachedTranslation = (malId, text) => {
    try { localStorage.setItem(`synopsis_ar_${malId}`, text); } catch {}
  };
  const [activeTab, setActiveTab]           = useState(location.state?.autoTab || 'overview');
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [relations, setRelations]           = useState([]);
  const [retryKey, setRetryKey]             = useState(0);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  // ── Manga reader state ──────────────────────────────────────────────────────
  const [mdxId, setMdxId]                   = useState(null);      // MangaDex UUID
  const [mdxChapters, setMdxChapters]       = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError]   = useState(null);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  const [chLang, setChLang] = useState(() => { try { return localStorage.getItem('zord_ch_lang') || 'all'; } catch { return 'all'; } });
  const [startPage, setStartPage] = useState(0);
  const [readerPages, setReaderPages]       = useState([]);
  const [readerOpen, setReaderOpen]         = useState(false);
  const [readerLoading, setReaderLoading]   = useState(false);
  const [readerError, setReaderError]       = useState(null);

  // ── The user's own files (folder / Google Drive / links) ───────────────────
  const mediaType = isAnime ? 'anime' : 'manga';
  const mediaTitles = item ? [getDisplayTitle(item), item.title, item.title_english, item.title_japanese, ...(item.title_synonyms || [])].filter(Boolean) : [];
  // Only once the page shows THIS work (the component is reused when moving
  // between works, so `item` can briefly still be the previous one).
  const itemIsCurrent = !!item?.title && (item.mal_id == null || String(item.mal_id) === String(id));
  const media = useMediaIndex(mediaType, id, mediaTitles, itemIsCurrent);
  const [requestedEp, setRequestedEp] = useState(null);           // { ep, n } for the player
  const [localReader, setLocalReader] = useState(null);           // { num, pages, loading, error, revoke }
  const localRevokeRef = useRef(null);
  const localReqRef = useRef(0);
  useEffect(() => () => { localRevokeRef.current?.(); }, []);

  // ── Main data fetch ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!location.state?.autoTab) window.scrollTo(0, 0);
    setLoading(true);
    setActiveTab(location.state?.autoTab || 'overview');
    setCharacters([]);
    setArabicSynopsis(null);
    setSynopsisExpanded(false);
    setSelectedStatus(null);
    setIsFav(isFavorite(`mal_${id}`, type));
    setNotifOn(isNotifEnabled(`mal_${id}`, type));
    setShowOriginal(false);
    setTranslating(false);
    setReaderOpen(false);
    setCurrentChapterIdx(0);
    setRequestedEp(null);
    setLocalReader(null);
    setRelations([]);
    setMdxId(null);
    setMdxChapters([]);
    setChaptersError(null);

    const endpoint = isAnime
      ? `/anime/${id}`
      : `/manga/${id}`;

    // Paint instantly from the tapped card, then replace with the full record.
    const preview = getPreview(type, id);
    if (preview) { setItem(preview); setLoading(false); }

    jikanGet(endpoint)
      .then(json => {
        const data = json.data;
        setItem(data);
        setLoading(false);
        // every opened work goes to the activity log (سجل النشاط)
        try {
          addToActivityLog({
            id: `${isAnime ? 'anime' : 'manga'}_${id}`, malId: String(id), section: isAnime ? 'anime' : 'manga',
            title: getDisplayTitle(data), imageUrl: getBestImage(data.images),
            genre: (data.genres || []).map(g => g.name).slice(0, 3).join(', '),
            score: data.score || null, status: data.status || null,
          });
        } catch { /* ignore */ }

        // Characters + relations only AFTER the main item is on screen — the
        // hero never waits behind secondary requests.
        jikanGet(`/${type}/${id}/characters`).then(j => setCharacters(j.data || [])).catch(() => {});
        jikanGet(`/${type}/${id}/relations`).then(j => setRelations(j.data || [])).catch(() => {});

        // Story summary in Arabic (shared server translation, cached on device)
        {
          const cachedAr = cachedSynopsisAr(type, id);
          if (cachedAr) setArabicSynopsis(cachedAr);
          else {
            setTranslating(true);
            getSynopsisAr(type, id)
              .then(ar => { if (ar) setArabicSynopsis(ar); })
              .catch(() => {})
              .finally(() => setTranslating(false));
          }
        }

        const section = isAnime ? 'anime' : 'manga';
        const existing = getSection(section).find(i => i.malId === String(id));
        if (existing) setSelectedStatus(existing.status);


        // ── MangaDex lookup for manga ──────────────────────────────────────────
        if (!isAnime && data?.title) loadChapters(data);
      })
      .catch(() => { setLoading(false); });

  }, [id, type, isAnime, retryKey]);

  // ── MangaDex chapters (Arabic + English) ───────────────────────────────────
  const loadChapters = useCallback((work) => {
    setLoadingChapters(true);
    setChaptersError(null);
    const titles = [work.title, work.title_english, ...(work.title_synonyms || []), work.title_japanese];
    findMangaDexForMal(id, titles)
      .then(match => {
        if (!match) throw new Error('لم يُعثر على هذا العمل في MangaDex');
        setMdxId(match.id);
        return getMangaDexChaptersAll(match.id, ['ar', 'en']);
      })
      .then(chapters => setMdxChapters(chapters))
      .catch(err => setChaptersError(err.message || 'فشل تحميل الفصول'))
      .finally(() => setLoadingChapters(false));
  }, [id]);

  // Chapters in reading order (oldest → newest) for the chosen language
  const readingList = useMemo(() => {
    const list = chLang === 'all' ? mdxChapters : mdxChapters.filter(c => c.lang === chLang);
    // with "all", keep one entry per chapter number (Arabic preferred)
    const byNum = new Map();
    for (const c of list) {
      const k = c.chapter ?? c.id;
      const cur = byNum.get(k);
      if (!cur || (chLang === 'all' && c.lang === 'ar' && cur.lang !== 'ar')) byNum.set(k, c);
    }
    return [...byNum.values()].sort((a, b) => (a.num - b.num));
  }, [mdxChapters, chLang]);

  // ── Open a chapter ──────────────────────────────────────────────────────────
  const openChapter = useCallback(async (idx, page = 0) => {
    const chapter = readingList[idx];
    if (!chapter) return;
    if (chapter.externalUrl || !chapter.pages) {
      if (chapter.externalUrl) window.open(chapter.externalUrl, '_blank', 'noopener');
      return;
    }
    setCurrentChapterIdx(idx);
    setStartPage(page);
    setReaderOpen(true);
    setReaderLoading(true);
    setReaderError(null);
    setReaderPages([]);
    try {
      const saver = localStorage.getItem('zord_data_saver') === 'true';
      const pages = await getChapterPages(chapter.id, saver);
      if (!pages.length) throw new Error('لا توجد صفحات في هذا الفصل');
      setReaderPages(pages);
    } catch (err) {
      setReaderError(err.message || 'فشل تحميل صفحات الفصل');
    } finally {
      setReaderLoading(false);
    }
  }, [readingList]);

  const retryChapter = useCallback(() => openChapter(currentChapterIdx), [openChapter, currentChapterIdx]);

  // ── Open a file from the user's own index ──────────────────────────────────
  const openIndexed = useCallback(async (entry) => {
    if (!entry) return;
    if (isAnime) {
      setActiveTab('episodes');
      setRequestedEp({ ep: entry.num, n: Date.now() });
      setTimeout(() => document.getElementById('zord-player-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      return;
    }
    const index = media.index;
    if (!index) return;
    localRevokeRef.current?.();
    localRevokeRef.current = null;
    setLocalReader({ num: entry.num, name: entry.name, pages: [], loading: true, error: null });
    // Opening the current item or a later one re-centres the offline window;
    // older chapters are read on demand and never stored.
    if (entry.num >= getMediaCurrent('manga', String(id))) startItem('manga', String(id), entry.num).catch(() => {});
    const req = ++localReqRef.current;
    try {
      const ch = await openIndexedChapter(index, entry, true);
      if (req !== localReqRef.current) { ch.revoke(); return; } // a newer chapter was opened meanwhile
      localRevokeRef.current = ch.revoke;
      setLocalReader(r => (r ? { ...r, pages: ch.pages, loading: false, offline: ch.offline } : r));
    } catch (e) {
      if (req !== localReqRef.current) return;
      setLocalReader(r => (r ? { ...r, loading: false, error: e?.message || 'تعذّر فتح الفصل' } : r));
    }
  }, [isAnime, media.index, id]);

  const localEntries = media.index?.entries || [];
  const localPos = localReader ? localEntries.findIndex(e => e.num === localReader.num) : -1;

  const handleAddToList = (status) => {
    if (!item) return;
    const section = isAnime ? 'anime' : 'manga';
    const image = getBestImage(item.images);
    const existing = getSection(section).find(i => i.malId === String(id));
    if (selectedStatus === status) {
      if (existing) deleteItem(section, existing.id);
      setSelectedStatus(null);
      return;
    }
    if (existing) {
      updateItem(section, existing.id, { status });
    } else {
      addItem(section, {
        title: getDisplayTitle(item),
        type: item.type || (isAnime ? 'تلفاز' : 'مانجا'),
        score: item.score || null,
        imageUrl: image,
        genre: item.genres?.map(g => g.name).join(', ') || '',
        status, notes: '',
        episodes: item.episodes || null,
        chapters: item.chapters || null,
        volumes: item.volumes || null,
        malId: String(id),
        airingStatus: item.status || null,
        releaseDate: item.aired?.from || item.published?.from || null,
        title_english: item.title_english || '',
        title_japanese: item.title_japanese || '',
        synonyms: (item.title_synonyms || []).join(','),
      });
      addNotification({ message: `تمت إضافة «${getDisplayTitle(item)}» إلى قائمة "${status}"` });
    }
    setSelectedStatus(status);
  };

  const handleFav = () => {
    if (!item) return;
    toggleFavorite({ id: `mal_${id}`, title: item.title, imageUrl: getBestImage(item.images), score: item.score }, type);
    setIsFav(isFavorite(`mal_${id}`, type)); // read back the real saved state
  };

  const handleNotif = () => {
    const next = toggleNotifEnabled(`mal_${id}`, type);
    setNotifOn(next);
  };

  // Notification eligibility — single source of truth (see lib/workState.js)
  const libItem = (id && type) ? getSection(type).find(i => i.malId === String(id)) : null;
  const notifEligible = notifOn && !!libItem && getWorkNotifState(libItem).eligible;
  const workComingSoon = isComingSoon(libItem || { airingStatus: item?.status });

  // Long-press the title → copy it to the clipboard with a tiny "Copied" hint.
  const startCopyTitle = () => {
    copyTimer.current = setTimeout(() => {
      const txt = getDisplayTitle(item) || item.title || '';
      try { navigator.clipboard?.writeText(txt); } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }, 500);
  };
  const cancelCopyTitle = () => clearTimeout(copyTimer.current);

  // ── Render guards ───────────────────────────────────────────────────────────
  // Skeleton of the hero + tabs, so the page has shape while it loads.
  if (loading) return (
    <div className="min-h-dvh pb-28 lg:pb-10">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-muted/10 animate-pulse" />
        <div className="relative z-10 max-w-3xl mx-auto px-4 pt-14 pb-5" dir="rtl">
          <div className="flex gap-4 items-start mb-4">
            <div className="w-[140px] flex-shrink-0 rounded-2xl bg-muted/25 animate-pulse" style={{ aspectRatio: '2/3' }} />
            <div className="flex-1 min-w-0 pt-1 space-y-2.5">
              <div className="h-5 w-3/4 rounded bg-muted/25 animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-muted/20 animate-pulse" />
              <div className="h-6 w-24 rounded-full bg-muted/20 animate-pulse" />
              <div className="h-9 w-full rounded-xl bg-muted/25 animate-pulse" />
              <div className="flex gap-2">
                <div className="h-9 flex-1 rounded-xl bg-muted/20 animate-pulse" />
                <div className="h-9 w-11 rounded-xl bg-muted/20 animate-pulse" />
                <div className="h-9 w-11 rounded-xl bg-muted/20 animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="px-4 lg:px-8 max-w-3xl mx-auto" dir="rtl">
        <div className="h-12 rounded-2xl bg-muted/15 animate-pulse mb-5" />
        <div className="space-y-2">
          <div className="h-3 w-24 rounded bg-muted/20 animate-pulse" />
          <div className="h-3 w-full rounded bg-muted/15 animate-pulse" />
          <div className="h-3 w-11/12 rounded bg-muted/15 animate-pulse" />
          <div className="h-3 w-10/12 rounded bg-muted/15 animate-pulse" />
        </div>
      </div>
    </div>
  );

  if (!item) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <p className="text-muted-foreground">تعذّر تحميل البيانات</p>
      <div className="flex gap-3">
        <button onClick={() => { setItem(null); setLoading(true); setRetryKey(k => k + 1); }} className="px-4 py-2 rounded-xl bg-red-600/20 text-red-400 text-sm font-bold border border-red-500/30">
          إعادة المحاولة
        </button>
        <button onClick={() => navigate(-1)} className="text-red-400 text-sm">رجوع</button>
      </div>
    </div>
  );

  const image = getBestImage(item.images);
  const studios = item.studios?.map(s => s.name) || item.authors?.map(a => a.name) || [];
  const mainChars    = characters.filter(c => c.role === 'Main');
  const supportChars = characters.filter(c => c.role === 'Supporting');
  // Arabic first (cached or freshly translated), fallback to English
  const synopsis = (showOriginal ? item.synopsis : (arabicSynopsis || item.synopsis)) || '';
  const synopsisShort = synopsis.length > 300 && !synopsisExpanded ? synopsis.slice(0, 300) + '...' : synopsis;

  const TABS = [
    { key: 'overview',   label: 'نظرة عامة', icon: Info },
    ...(isAnime  ? [{ key: 'episodes', label: 'الحلقات', icon: Film }] : []),
    ...(!isAnime ? [{ key: 'chapters', label: 'الفصول',  icon: BookOpen }] : []),
    { key: 'characters', label: 'الشخصيات',  icon: Users },
  ];

  const currentChapter = readingList[currentChapterIdx];
  const chapterTitle = currentChapter
    ? `${getDisplayTitle(item)} • الفصل ${currentChapter.chapter || currentChapterIdx + 1}${currentChapter.title ? ' — ' + currentChapter.title : ''}`
    : '';

  return (
    <div className="min-h-dvh pb-28 lg:pb-10">
      <button
        onClick={async () => {
          if (!item) return;
          const url = `${window.location.origin}/discover/${type}/${id}`;
          try {
            if (navigator.share) await navigator.share({ title: `${getDisplayTitle(item)} • My Zord`, url });
            else { await navigator.clipboard.writeText(url); toast({ title: 'تم نسخ رابط العمل' }); }
          } catch { /* cancelled */ }
        }}
        aria-label="مشاركة العمل"
        className="fixed left-4 z-50 p-2"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <Share2 size={22} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.4} />
      </button>
      <button onClick={() => navigate(-1)} className="fixed right-4 z-50 p-2" style={{ top: 'calc(var(--safe-top) + 12px)' }}>
        <ArrowRight size={26} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />
      </button>

      {/* ── Hero ── */}
      <div className="relative overflow-hidden">
        {image && (
          <>
            <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/80 to-background" />
            <div className="absolute inset-0 bg-gradient-to-t from-red-950/25 via-transparent to-transparent" />
          </>
        )}
        {!image && <div className="absolute inset-0 bg-background" />}

        <div className="relative z-10 max-w-3xl mx-auto px-4 pt-14 pb-6" dir="rtl">
          {/* Poster + Info side by side */}
          <div className="flex gap-4 items-start mb-5">
            {/* Poster */}
            <motion.button
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
              onClick={() => image && setImageViewerOpen(true)}
              className="relative w-[132px] flex-shrink-0 rounded-2xl overflow-hidden border border-white/15 active:scale-95 transition-transform shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)] no-callout"
              style={{ aspectRatio: '2/3', WebkitTouchCallout: 'none' }}
            >
              {image
                ? <img src={image} alt={item.title} className="w-full h-full object-cover" />
                : <div className="w-full h-full bg-muted/30 flex items-center justify-center"><span className="text-4xl text-muted-foreground/30">{item.title?.charAt(0)}</span></div>
              }
              <div className="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-2xl pointer-events-none" />
            </motion.button>

            {/* Right side: title + meta + actions */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.05 }}
              className="flex-1 min-w-0 pt-1">
              <h1 dir="auto"
                className="text-xl font-black text-white leading-snug mb-1 no-callout tracking-tight"
                style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                onTouchStart={startCopyTitle} onTouchEnd={cancelCopyTitle} onTouchMove={cancelCopyTitle}
                onMouseDown={startCopyTitle} onMouseUp={cancelCopyTitle} onMouseLeave={cancelCopyTitle}
                onContextMenu={(e) => { e.preventDefault(); const txt = getDisplayTitle(item) || item.title || ''; try { navigator.clipboard?.writeText(txt); } catch {} setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              >
                {getDisplayTitle(item)}
                {copied && <span className="mr-2 text-[10px] font-bold text-primary align-middle">تم النسخ</span>}
              </h1>
              {((item.title_english && item.title_english !== item.title) || item.title_japanese) && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 mb-2.5">
                  {item.title_english && item.title_english !== item.title && (
                    <span className="text-[11px] text-white/40">{item.title_english}</span>
                  )}
                  {item.title_japanese && (
                    <span className="text-[11px] text-white/25" dir="ltr">{item.title_japanese}</span>
                  )}
                </div>
              )}

              {/* Score + badges */}
              <div className="flex items-center gap-1.5 flex-wrap mb-3.5">
                {item.score && (
                  <div className="flex items-center gap-1 bg-yellow-500/15 border border-yellow-500/20 rounded-full px-2 py-0.5">
                    <Star size={11} className="text-yellow-400" fill="currentColor" />
                    <span className="text-xs font-black text-yellow-400">{item.score}</span>
                  </div>
                )}
                {item.type && (() => {
                  const k = !isAnime ? mangaKind(item) : null;
                  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/10 ${k ? KIND_BADGE[k] : 'text-white/60 bg-white/10'}`}>{typeLabelAr(item)}</span>;
                })()}
                {isAnime && item.season && item.year && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full capitalize">{item.season} {item.year}</span>
                )}
                {!isAnime && yearOf(item.published?.from) && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">{yearOf(item.published?.from)}</span>
                )}
              </div>

              {/* Watch Now button */}
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={() => setActiveTab(isAnime ? 'episodes' : 'chapters')}
                disabled={notReleased(item.status)}
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-gradient-to-l from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white text-sm font-black transition-all disabled:opacity-40 disabled:cursor-not-allowed mb-3 shadow-[0_8px_24px_-8px_rgba(220,38,38,0.65)]"
              >
                {isAnime ? <PlayCircle size={17} className="fill-white/15" /> : <BookOpen size={16} />}
                {isAnime ? 'شاهد الآن' : 'اقرأ الآن'}
              </motion.button>

              {/* Library + Favorite + Notifications + Share row */}
              <div className="flex gap-1.5">
                <div className="flex-1 min-w-0">
                  <LibraryButton
                    selectedStatus={selectedStatus}
                    section={isAnime ? 'anime' : 'manga'}
                    onSelect={handleAddToList}
                    onRemove={() => {
                      const section = isAnime ? 'anime' : 'manga';
                      const existing = getSection(section).find(i => i.malId === String(id));
                      if (existing) { deleteItem(section, existing.id); setSelectedStatus(null); }
                    }}
                  />
                </div>
                <motion.button whileTap={{ scale: 0.88 }} onClick={handleFav}
                  className={`flex flex-shrink-0 items-center justify-center px-2.5 py-2 rounded-xl border transition-all ${
                    isFav ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-white/10 text-white/50 hover:border-white/20'
                  }`}
                  aria-label="المفضلة"
                >
                  <Heart size={15} className={isFav ? 'fill-red-400' : ''} />
                </motion.button>
                <motion.button whileTap={{ scale: 0.88 }} onClick={handleNotif}
                  className={`flex flex-shrink-0 items-center justify-center px-2.5 py-2 rounded-xl border transition-all ${
                    notifOn ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-[#1c1c1c] border-white/10 text-white/50 hover:border-white/20'
                  }`}
                  aria-label="الإشعارات"
                >
                  <Bell size={15} className={notifOn ? 'fill-primary' : ''} />
                </motion.button>
              </div>
              {notifOn && !notifEligible && (
                <p className="text-[10px] text-primary/70 leading-tight mt-1.5">
                  {workComingSoon ? 'سيُفعّل عند صدور العمل' : 'يُفعّل عند بدء المشاهدة'}
                </p>
              )}
            </motion.div>
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-8 max-w-3xl mx-auto" dir="rtl">

        {/* ── Tabs ── */}
        <div className="relative flex bg-[#161616] border border-white/5 rounded-2xl p-1 mb-5 gap-1 overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  active ? 'text-white' : 'text-muted-foreground hover:text-white/70'
                }`}
              >
                {active && (
                  <motion.span layoutId="animedetail-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-l from-red-600 to-red-700 shadow-[0_6px_16px_-6px_rgba(220,38,38,0.7)]" />
                )}
                <Icon size={12} className="relative" /> <span className="relative">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── OVERVIEW ── */}
        {activeTab === 'overview' && (
          <div dir="rtl" className="space-y-5">

            {/* 1. Synopsis */}
            <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-red-400 mb-3">
                <Info size={13} /> الملخص
              </p>
              {(synopsis || item.synopsis) ? (
                <>
                  {translating && !arabicSynopsis && (
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-2">
                      <span className="w-3 h-3 border-2 border-muted border-t-red-500 rounded-full animate-spin" /> جاري الترجمة إلى العربية…
                    </p>
                  )}
                  <p className={`text-sm leading-7 whitespace-pre-line ${translating && !arabicSynopsis ? 'text-white/45' : 'text-white/80'}`} dir="auto">{synopsisShort}</p>
                  <div className="flex items-center gap-4 mt-3">
                    {synopsis.length > 300 && (
                      <button onClick={() => setSynopsisExpanded(e => !e)} className="flex items-center gap-1 text-[11px] text-primary font-bold">
                        {synopsisExpanded ? <><ChevronUp size={13} /> عرض أقل</> : <><ChevronDown size={13} /> عرض المزيد</>}
                      </button>
                    )}
                    {arabicSynopsis && item.synopsis && (
                      <button onClick={() => setShowOriginal(v => !v)} className="text-[11px] text-muted-foreground font-bold hover:text-foreground">
                        {showOriginal ? 'عرض الترجمة العربية' : 'عرض النص الأصلي'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">لا يوجد ملخص</p>
              )}
              {/* Genres */}
              {item.genres?.length > 0 && (
                <div className="mt-4 pt-4 border-t border-white/5 flex flex-wrap gap-1.5">
                  {item.genres.map((g, i) => (
                    <button key={`${g.mal_id}-${g.name}`} disabled={!g.mal_id}
                      onClick={() => g.mal_id && navigate(`/discover?type=${isAnime ? 'anime' : 'manga'}&genreId=${g.mal_id}`)}
                      className={`flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-full border font-bold transition-opacity hover:opacity-70 whitespace-nowrap ${GENRE_COLORS[i % GENRE_COLORS.length]}`}>
                      <Tag size={9} /> {g.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div id="where-to-watch">
              <WhereToWatch malId={id} isAnime={isAnime} />
            </div>

            {/* 2. Information */}
            <div>
              <p className="text-xs font-bold text-red-400 mb-3">المعلومات</p>
              <div className="grid grid-cols-2 gap-2">
                {(isAnime ? [
                  { icon: Film,          label: 'النوع',       value: typeLabelAr(item) },
                  { icon: CheckCircle2,  label: 'الحالة',      value: statusAr(item.status) },
                  { icon: CalendarDays,  label: 'الموسم',      value: item.season ? `${item.season} ${item.year || ''}` : null },
                  { icon: BookOpen,      label: 'المصدر',      value: item.source },
                  { icon: Clapperboard,  label: 'الاستوديو',   value: studios.join(', ') || null },
                  { icon: Clock3,        label: 'مدة الحلقة', value: item.duration ? (typeof item.duration === 'number' ? `${item.duration} min` : String(item.duration).replace(' per ep', '')) : null },
                  { icon: Hash,          label: 'الحلقات',     value: item.episodes ? String(item.episodes) : null },
                  { icon: ShieldHalf,    label: 'التصنيف',     value: item.rating },
                  { icon: Trophy,        label: 'الرتبة',      value: item.rank ? `#${item.rank}` : null },
                  { icon: MessageCircle, label: 'المتابعون',   value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ] : [
                  // Manga / manhwa / manhua have their own facts: author,
                  // chapters, volumes, publication years and magazine.
                  { icon: Film,          label: 'النوع',       value: typeLabelAr(item) },
                  { icon: CheckCircle2,  label: 'الحالة',      value: statusAr(item.status) },
                  { icon: CalendarDays,  label: 'سنوات النشر', value: (() => { const a = yearOf(item.published?.from), b = yearOf(item.published?.to); return a ? (b && b !== a ? `${a} – ${b}` : (item.publishing ? `${a} – الآن` : String(a))) : null; })() },
                  { icon: Users,         label: 'المؤلف',      value: studios.join('، ') || null },
                  { icon: Hash,          label: 'الفصول',      value: item.chapters ? String(item.chapters) : (item.publishing ? 'مستمر' : null) },
                  { icon: BookOpen,      label: 'المجلدات',    value: item.volumes ? String(item.volumes) : null },
                  { icon: Clapperboard,  label: 'المجلة',      value: (item.serializations || []).map(x => x.name).join('، ') || null },
                  { icon: ShieldHalf,    label: 'الفئة',       value: (item.demographics || []).map(d => DEMO_AR[d.name] || d.name).join('، ') || null },
                  { icon: Trophy,        label: 'الرتبة',      value: item.rank ? `#${item.rank}` : null },
                  { icon: MessageCircle, label: 'المتابعون',   value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ]).filter(r => r.value).map((row, i) => {
                  const Icon = row.icon;
                  return (
                    <div key={i} className="flex items-center gap-2.5 rounded-xl bg-[#161616] border border-white/5 px-3 py-2.5 min-w-0">
                      <span className="flex-shrink-0 w-8 h-8 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center">
                        <Icon size={14} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[10px] text-muted-foreground leading-none mb-1">{row.label}</span>
                        <span className="block text-xs text-white/85 font-bold leading-none truncate">{row.value}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3–5. Related sections (seasons, related, recommendations) */}
            <RelatedSections malId={id} type={type} relations={relations} genres={item.genres} />
          </div>
        )}

        {/* ── EPISODES (Anime) ── */}
        {activeTab === 'episodes' && isAnime && (
          <>
          <div id="zord-player-anchor" className="mb-5 rounded-3xl shadow-[0_18px_44px_-18px_rgba(0,0,0,0.85)]">
            <VideoPlayer
              mediaIndex={media.index}
              requestedEpisode={requestedEp}
              malId={String(id)}
              animeTitle={item.title}
              imageUrl={getBestImage(item.images)}
              totalEpisodes={item.episodes || null}
              episodeDuration={item.duration ? parseInt(item.duration) || 24 : 24}
              onBack={() => setActiveTab('overview')}
              onWatchOfficial={() => {
                setActiveTab('overview');
                setTimeout(() => document.getElementById('where-to-watch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
              }}
            />
          </div>
          <MediaSourcePanel type="anime" malId={String(id)} media={media} onOpen={openIndexed} accent="#7c3aed" />
          </>
        )}

        {/* ── CHAPTERS (Manga/Manhwa/Manhua) ── */}
        {activeTab === 'chapters' && !isAnime && (
          <div className="mb-8">
            <MediaSourcePanel type="manga" malId={String(id)} media={media} onOpen={openIndexed} accent="#DC143C" />
            {loadingChapters ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-6 h-6 border-2 border-muted border-t-primary rounded-full animate-spin" />
                <p className="text-xs text-muted-foreground">جاري البحث عبر MangaDex...</p>
              </div>
            ) : chaptersError ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 bg-card rounded-2xl border border-border/40">
                <AlertCircle size={32} className="text-orange-400/70" />
                <p className="text-sm text-muted-foreground text-center px-6">{chaptersError}</p>
                <button onClick={() => item && loadChapters(item)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/20 text-primary text-xs font-bold border border-primary/30">
                  <RefreshCw size={12} /> إعادة المحاولة
                </button>
                <a href={`https://mangadex.org/search?q=${encodeURIComponent(item.title)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 underline">البحث في MangaDex</a>
              </div>
            ) : mdxChapters.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <BookOpen size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">لا توجد فصول بالعربية أو الإنجليزية على MangaDex</p>
                <p className="text-muted-foreground/60 text-xs mt-1">جرّب المنصات الرسمية في صفحة نظرة عامة، أو افتح ملفاً من «ملفاتي»</p>
              </div>
            ) : (() => {
              const cont = getContinueFor('manga', String(id));
              const contIdx = cont ? readingList.findIndex(c => c.id === cont.chapterId || (c.chapter != null && c.chapter === cont.number)) : -1;
              const counts = { all: new Set(mdxChapters.map(c => c.chapter)).size, ar: mdxChapters.filter(c => c.lang === 'ar').length, en: mdxChapters.filter(c => c.lang === 'en').length };
              const shown = [...readingList].reverse(); // newest first
              return (
                <div className="space-y-3">
                  {contIdx >= 0 && (
                    <button onClick={() => openChapter(contIdx, cont.page || 0)}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-neon text-primary-foreground text-right">
                      <span className="text-sm font-black">تابع القراءة</span>
                      <span className="text-xs font-bold">الفصل {cont.number} • صفحة {(cont.page || 0) + 1}{cont.pages ? ` من ${cont.pages}` : ''}</span>
                    </button>
                  )}
                  <div className="flex items-center gap-1.5">
                    {[['all', 'الكل'], ['ar', 'العربية'], ['en', 'English']].map(([k, l]) => (
                      <button key={k} disabled={k !== 'all' && !counts[k]}
                        onClick={() => { setChLang(k); try { localStorage.setItem('zord_ch_lang', k); } catch { /* ignore */ } }}
                        className={`flex-1 h-9 rounded-xl text-xs font-bold border transition-all disabled:opacity-30 ${chLang === k ? 'bg-neon text-primary-foreground border-neon' : 'bg-muted/25 text-muted-foreground border-border/40'}`}>
                        {l} <span className="opacity-70">({counts[k]})</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between px-1">
                    <p className="text-xs text-muted-foreground font-bold">{readingList.length} فصل • الأحدث أولاً</p>
                    {readingList.length > 0 && (
                      <button onClick={() => openChapter(0)} className="text-xs font-bold text-primary">ابدأ من الفصل الأول</button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-[60vh] overflow-y-auto">
                    {shown.map((ch) => {
                      const idx = readingList.indexOf(ch);
                      const pub = ch.publishAt ? new Date(ch.publishAt).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                      const ext = ch.externalUrl || !ch.pages;
                      const isCont = cont && (cont.chapterId === ch.id);
                      return (
                        <button key={ch.id} onClick={() => openChapter(idx)}
                          className={`flex items-center gap-3 px-3.5 py-3 rounded-xl bg-card border transition-all text-right ${isCont ? 'border-neon/60' : 'border-border/30 hover:border-primary/40'}`}>
                          <span className={`flex-shrink-0 w-9 h-6 rounded-md text-[10px] font-black flex items-center justify-center ${ch.lang === 'ar' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'}`}>
                            {ch.lang === 'ar' ? 'AR' : 'EN'}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-xs font-black text-foreground">الفصل {ch.chapter ?? '—'}{ch.title ? <span className="font-medium text-muted-foreground"> — {ch.title}</span> : null}</span>
                            <span className="block text-[10px] text-muted-foreground truncate">{[ch.group, pub].filter(Boolean).join(' • ')}</span>
                          </span>
                          {ext && <span className="flex-shrink-0 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">رابط خارجي</span>}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-muted-foreground/70 text-center">الفصول من <a href={mdxId ? `https://mangadex.org/title/${mdxId}` : 'https://mangadex.org'} target="_blank" rel="noopener noreferrer" className="underline">MangaDex</a> وفرق الترجمة المذكورة بجانب كل فصل</p>
                </div>
              );
            })()}
          </div>
        )}

        {/* ── CHARACTERS ── */}
        {activeTab === 'characters' && (
          <div>
            {characters.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Users size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">لا توجد شخصيات متاحة</p>
              </div>
            ) : (
              <>
                {mainChars.length > 0 && (
                  <div className="mb-5">
                    <p className="text-xs font-bold text-red-400 mb-3">الشخصيات الرئيسية</p>
                    <div className="grid grid-cols-2 gap-2">
                      {mainChars.map((c, i) => <CharCard key={i} c={c} />)}
                    </div>
                  </div>
                )}
                {supportChars.length > 0 && (
                  <div className="mb-5">
                    <p className="text-xs font-bold text-muted-foreground mb-3">الشخصيات الثانوية</p>
                    <div className="grid grid-cols-2 gap-2">
                      {supportChars.slice(0, 20).map((c, i) => <CharCard key={i} c={c} />)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Modals ── */}
      <ImageViewer imageUrl={image} title={item.title} open={imageViewerOpen} onClose={() => setImageViewerOpen(false)} />

      {readerOpen && (
        <MangaReader
          pages={readerLoading ? [] : readerPages}
          loading={readerLoading}
          error={readerError}
          chapterTitle={chapterTitle}
          totalChapters={readingList.length}
          currentChapter={currentChapterIdx + 1}
          initialPage={startPage}
          attribution={currentChapter ? { source: 'MangaDex', group: currentChapter.group, lang: currentChapter.lang, url: `https://mangadex.org/chapter/${currentChapter.id}` } : null}
          onPageChange={(pg, total) => {
            if (!currentChapter) return;
            saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(item), imageUrl: getBestImage(item.images),
              unit: 'chapter', number: currentChapter.chapter, chapterId: currentChapter.id, lang: currentChapter.lang, page: pg, pages: total });
          }}
          onClose={() => { setReaderOpen(false); setReaderPages([]); setReaderError(null); }}
          onNextChapter={currentChapterIdx < readingList.length - 1 ? () => openChapter(currentChapterIdx + 1) : null}
          onPrevChapter={currentChapterIdx > 0 ? () => openChapter(currentChapterIdx - 1) : null}
          onRetry={retryChapter}
          onComplete={() => {
            const n = parseFloat(currentChapter?.chapter);
            if (!Number.isNaN(n)) completeItem('manga', String(id), n).catch(() => {});
          }}
          nextLabel={readingList[currentChapterIdx + 1] ? `الفصل ${readingList[currentChapterIdx + 1].chapter ?? ''}` : undefined}
        />
      )}

      {/* Reader for the user's own files */}
      {localReader && (
        <MangaReader
          pages={localReader.pages}
          loading={localReader.loading}
          error={localReader.error}
          chapterTitle={`${getDisplayTitle(item)} • الفصل ${localReader.num}`}
          totalChapters={localEntries.length}
          currentChapter={localPos + 1}
          attribution={{ source: localReader.offline ? 'محفوظ على الجهاز' : (media.index?.sourceLabel || 'ملفاتي'), name: localReader.name }}
          onPageChange={(pg, total) => {
            saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(item), imageUrl: getBestImage(item.images),
              unit: 'chapter', number: localReader.num, page: pg, pages: total });
          }}
          onComplete={() => completeItem('manga', String(id), localReader.num).catch(() => {})}
          onClose={() => { localReqRef.current++; localRevokeRef.current?.(); localRevokeRef.current = null; setLocalReader(null); }}
          onNextChapter={localPos >= 0 && localPos < localEntries.length - 1 ? () => openIndexed(localEntries[localPos + 1]) : null}
          onPrevChapter={localPos > 0 ? () => openIndexed(localEntries[localPos - 1]) : null}
          onRetry={() => { const e = localEntries[localPos]; if (e) openIndexed(e); }}
          nextLabel={localEntries[localPos + 1] ? `الفصل ${localEntries[localPos + 1].num}` : undefined}
        />
      )}
    </div>
  );
}

function CharCard({ c }) {
  const navigate = useNavigate();
  const char = c.character;
  const va = c.voice_actors?.find(v => v.language === 'Japanese');
  const isMain = c.role === 'Main';
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.97 }}
      onClick={() => navigate(`/character/${char.mal_id}`)}
      className="flex gap-2.5 p-2.5 rounded-xl bg-[#161616] border border-white/5 cursor-pointer hover:border-white/15 hover:bg-[#1d1d1d] transition-all"
    >
      <div className="relative w-12 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-muted/20 ring-1 ring-white/5">
        {char.images?.jpg?.image_url
          ? <img src={char.images.jpg.image_url} alt={char.name} className="w-full h-full object-cover" loading="lazy" />
          : <div className="w-full h-full flex items-center justify-center"><span className="text-muted-foreground/30 text-lg font-bold">{char.name?.charAt(0)}</span></div>
        }
      </div>
      <div className="flex-1 min-w-0 text-right">
        <p className="text-xs font-bold text-foreground line-clamp-1">{char.name}</p>
        <span className={`inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded-full mt-1 ${isMain ? 'bg-red-500/15 text-red-400' : 'bg-white/10 text-muted-foreground'}`}>
          {isMain ? 'أساسي' : 'ثانوي'}
        </span>
        {va && <p className="text-[10px] text-muted-foreground mt-1 line-clamp-1">{va.person?.name}</p>}
      </div>
    </motion.div>
  );
}