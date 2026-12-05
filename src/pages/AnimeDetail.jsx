import { useState, useEffect, useCallback, useRef } from 'react';
import VideoPlayer from '../components/VideoPlayer';
import LibraryButton from '../components/LibraryButton';
import MangaReader from '../components/MangaReader';
import ImageViewer from '../components/ImageViewer';
import RelatedSections from '../components/RelatedSections';
import { searchMangaDex, getMangaDexChapters, getMangaDexPages } from '../lib/mangadex';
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
  BookOpen, ChevronDown, ChevronUp, AlertCircle, Share2
} from 'lucide-react';
import { addItem, updateItem, deleteItem, toggleFavorite, getSection, addNotification, isNotifEnabled, toggleNotifEnabled, isFavorite } from '../lib/storage';
import { getWorkNotifState, isComingSoon } from '../lib/workState';
import LibraryContextMenu from '../components/LibraryContextMenu';
import { getBestImage } from '../lib/imageUtils';
import { jikanGet } from '../lib/jikan';
import { getDisplayTitle } from '../lib/titleSystem';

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
  const [readerPages, setReaderPages]       = useState([]);
  const [readerOpen, setReaderOpen]         = useState(false);
  const [readerLoading, setReaderLoading]   = useState(false);
  const [readerError, setReaderError]       = useState(null);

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
        if (!isAnime && data?.title) {
          setLoadingChapters(true);
          searchMangaDex(data.title)
            .then(match => {
              if (!match) throw new Error('لم يُعثر على المانجا في MangaDex');
              setMdxId(match.id);
              return getMangaDexChapters(match.id);
            })
            .then(chapters => {
              setMdxChapters(chapters);
              setChaptersError(null);
            })
            .catch(err => setChaptersError(err.message || 'فشل تحميل الفصول'))
            .finally(() => setLoadingChapters(false));
        }
      })
      .catch(() => { setLoading(false); });

  }, [id, type, isAnime, retryKey]);

  // ── Open a MangaDex chapter ─────────────────────────────────────────────────
  const openChapter = useCallback(async (idx) => {
    const chapter = mdxChapters[idx];
    if (!chapter) return;
    setCurrentChapterIdx(idx);
    setReaderOpen(true);
    setReaderLoading(true);
    setReaderError(null);
    setReaderPages([]);
    try {
      const pages = await getMangaDexPages(chapter.id);
      if (!pages.length) throw new Error('لا توجد صفحات في هذا الفصل');
      setReaderPages(pages);
    } catch (err) {
      setReaderError(err.message || 'فشل تحميل صفحات الفصل');
    } finally {
      setReaderLoading(false);
    }
  }, [mdxChapters]);

  const retryChapter = useCallback(() => openChapter(currentChapterIdx), [openChapter, currentChapterIdx]);

  // ── Library actions ─────────────────────────────────────────────────────────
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

  const currentChapter = mdxChapters[currentChapterIdx];
  const chapterTitle = currentChapter
    ? `الفصل ${currentChapter.attributes?.chapter || currentChapterIdx + 1}${currentChapter.attributes?.title ? ' — ' + currentChapter.attributes.title : ''}`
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
            <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-40" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/75 to-background" />
          </>
        )}
        {!image && <div className="absolute inset-0 bg-background" />}

        <div className="relative z-10 max-w-3xl mx-auto px-4 pt-14 pb-5" dir="rtl">
          {/* Poster + Info side by side */}
          <div className="flex gap-4 items-start mb-4">
            {/* Poster */}
            <button
              onClick={() => image && setImageViewerOpen(true)}
              className="w-[140px] flex-shrink-0 rounded-2xl overflow-hidden border border-white/10 active:scale-95 transition-transform shadow-2xl no-callout"
              style={{ aspectRatio: '2/3', WebkitTouchCallout: 'none' }}
            >
              {image
                ? <img src={image} alt={item.title} className="w-full h-full object-cover" />
                : <div className="w-full h-full bg-muted/30 flex items-center justify-center"><span className="text-4xl text-muted-foreground/30">{item.title?.charAt(0)}</span></div>
              }
            </button>

            {/* Right side: title + meta + actions */}
            <div className="flex-1 min-w-0 pt-1">
              <h1 dir="auto"
                className="text-lg font-black text-white leading-snug mb-0.5 no-callout"
                style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                onTouchStart={startCopyTitle} onTouchEnd={cancelCopyTitle} onTouchMove={cancelCopyTitle}
                onMouseDown={startCopyTitle} onMouseUp={cancelCopyTitle} onMouseLeave={cancelCopyTitle}
                onContextMenu={(e) => { e.preventDefault(); const txt = getDisplayTitle(item) || item.title || ''; try { navigator.clipboard?.writeText(txt); } catch {} setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              >
                {getDisplayTitle(item)}
                {copied && <span className="mr-2 text-[10px] font-bold text-primary align-middle">تم النسخ</span>}
              </h1>
              {((item.title_english && item.title_english !== item.title) || item.title_japanese) && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 mb-2">
                  {item.title_english && item.title_english !== item.title && (
                    <span className="text-[11px] text-white/40">{item.title_english}</span>
                  )}
                  {item.title_japanese && (
                    <span className="text-[11px] text-white/25" dir="ltr">{item.title_japanese}</span>
                  )}
                </div>
              )}

              {/* Score + badges */}
              <div className="flex items-center gap-1.5 flex-wrap mb-3">
                {item.score && (
                  <div className="flex items-center gap-1 bg-yellow-500/15 rounded-full px-2 py-0.5">
                    <Star size={11} className="text-yellow-400" fill="currentColor" />
                    <span className="text-xs font-black text-yellow-400">{item.score}</span>
                  </div>
                )}
                {item.type && (() => {
                  const k = !isAnime ? mangaKind(item) : null;
                  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${k ? KIND_BADGE[k] : 'text-white/60 bg-white/10'}`}>{typeLabelAr(item)}</span>;
                })()}
                {item.season && item.year && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 px-2 py-0.5 rounded-full capitalize">{item.season} {item.year}</span>
                )}
              </div>

              {/* Watch Now button */}
              <button
                onClick={() => setActiveTab(isAnime ? 'episodes' : 'chapters')}
                disabled={item.status === 'Not yet aired'}
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-black transition-all disabled:opacity-40 disabled:cursor-not-allowed mb-3"
              >
                {isAnime ? '▶  شاهد الآن' : '📖  اقرأ الآن'}
              </button>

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
                    isFav ? 'bg-[#1c1c1c] border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-border/30 text-white/50'
                  }`}
                  aria-label="المفضلة"
                >
                  <Heart size={15} className={isFav ? 'fill-red-400' : ''} />
                </motion.button>
                <motion.button whileTap={{ scale: 0.88 }} onClick={handleNotif}
                  className={`flex flex-shrink-0 items-center justify-center px-2.5 py-2 rounded-xl border transition-all ${
                    notifOn ? 'bg-[#1c1c1c] border-primary/40 text-primary' : 'bg-[#1c1c1c] border-border/30 text-white/50'
                  }`}
                  aria-label="الإشعارات"
                >
                  <Bell size={15} className={notifOn ? 'fill-primary' : ''} />
                </motion.button>
              </div>
              {notifOn && !notifEligible && (
                <p className="text-[10px] text-primary/70 leading-tight mt-1">
                  {workComingSoon ? 'سيُفعّل عند صدور العمل' : 'يُفعّل عند بدء المشاهدة'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-8 max-w-3xl mx-auto" dir="rtl">

        {/* ── Tabs ── */}
        <div className="flex bg-[#1c1c1c] rounded-2xl p-1 mb-5 gap-1 overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === tab.key ? 'bg-red-600 text-white' : 'text-muted-foreground'
                }`}
              >
                <Icon size={12} /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── OVERVIEW ── */}
        {activeTab === 'overview' && (
          <div dir="rtl" className="space-y-5">

            {/* 1. Synopsis */}
            <div>
              <p className="text-xs font-bold text-red-400 mb-3">الملخص</p>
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
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {item.genres.map((g, i) => (
                    <button key={`${g.mal_id}-${g.name}`} disabled={!g.mal_id}
                      onClick={() => g.mal_id && navigate(`/discover?type=${isAnime ? 'anime' : 'manga'}&genreId=${g.mal_id}`)}
                      className={`text-[10px] px-2.5 py-1 rounded-full border font-bold transition-opacity hover:opacity-70 whitespace-nowrap ${GENRE_COLORS[i % GENRE_COLORS.length]}`}>
                      {g.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <WhereToWatch malId={id} isAnime={isAnime} />

            {/* 2. Information */}
            <div>
              <p className="text-xs font-bold text-red-400 mb-3">المعلومات</p>
              <div className="rounded-2xl bg-[#1a1a1a] overflow-hidden">
                {[
                  { icon: '📺', label: 'النوع',       value: typeLabelAr(item) },
                  { icon: '✅', label: 'الحالة',      value: item.status === 'Currently Airing' ? 'مستمر' : item.status === 'Finished Airing' ? 'منتهي' : item.status === 'Not yet aired' ? 'قريباً' : item.status === 'On Hiatus' ? 'منقطع' : item.status },
                  { icon: '🌸', label: 'الموسم',      value: item.season ? `${item.season} ${item.year || ''}` : null },
                  { icon: '📖', label: 'المصدر',      value: item.source },
                  { icon: '🎬', label: 'الاستوديو',   value: studios.join(', ') || null },
                  { icon: '⏱',  label: 'مدة الحلقة', value: item.duration ? (typeof item.duration === 'number' ? `${item.duration} min` : String(item.duration).replace(' per ep', '')) : null },
                  { icon: '🎞', label: 'الحلقات',     value: item.episodes ? String(item.episodes) : null },
                  { icon: '🔞', label: 'التصنيف',     value: item.rating },
                  { icon: '🏆', label: 'الرتبة',      value: item.rank ? `#${item.rank}` : null },
                  { icon: '💬', label: 'المتابعون',   value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ].filter(r => r.value).map((row, i, arr) => (
                  <div key={i} className={`flex items-center justify-between px-4 py-2.5 ${i < arr.length - 1 ? 'border-b border-border/15' : ''}`}>
                    <span className="text-xs text-white/65 font-medium">{row.value}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">{row.label}</span>
                      <span className="text-sm">{row.icon}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3–5. Related sections (seasons, related, recommendations) */}
            <RelatedSections malId={id} type={type} relations={relations} genres={item.genres} />
          </div>
        )}

        {/* ── EPISODES (Anime) ── */}
        {activeTab === 'episodes' && isAnime && (
          <div className="mb-8">
            <VideoPlayer
              malId={String(id)}
              animeTitle={item.title}
              totalEpisodes={item.episodes || null}
              episodeDuration={item.duration ? parseInt(item.duration) || 24 : 24}
              onBack={() => setActiveTab('overview')}
            />
          </div>
        )}

        {/* ── CHAPTERS (Manga/Manhwa/Manhua) ── */}
        {activeTab === 'chapters' && !isAnime && (
          <div className="mb-8">
            {loadingChapters ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-6 h-6 border-2 border-muted border-t-primary rounded-full animate-spin" />
                <p className="text-xs text-muted-foreground">جاري البحث عبر MangaDex...</p>
              </div>
            ) : chaptersError ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 bg-[#1c1c1c] rounded-2xl">
                <AlertCircle size={32} className="text-orange-400/60" />
                <p className="text-sm text-muted-foreground text-center px-6">{chaptersError}</p>
                <button
                  onClick={() => {
                    if (!item?.title) return;
                    setLoadingChapters(true);
                    setChaptersError(null);
                    searchMangaDex(item.title)
                      .then(match => { if (!match) throw new Error('لم يُعثر على المانجا'); setMdxId(match.id); return getMangaDexChapters(match.id); })
                      .then(chs => setMdxChapters(chs))
                      .catch(e => setChaptersError(e.message))
                      .finally(() => setLoadingChapters(false));
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/20 text-primary text-xs font-bold border border-primary/30"
                >
                  <RefreshCw size={12} /> إعادة المحاولة
                </button>
                <a href={`https://mangadex.org/search?q=${encodeURIComponent(item.title)}`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-xs text-blue-400 underline">
                  بحث يدوي في MangaDex ↗
                </a>
              </div>
            ) : mdxChapters.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16">
                <BookOpen size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">لا توجد فصول متاحة باللغة الإنجليزية</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs text-muted-foreground font-bold">{mdxChapters.length} فصل — MangaDex</p>
                  {item.chapters && <p className="text-xs text-primary font-bold">{item.chapters} إجمالي</p>}
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-[60vh] overflow-y-auto">
                  {mdxChapters.map((ch, idx) => {
                    const chNum   = ch.attributes?.chapter;
                    const chTitle = ch.attributes?.title;
                    const pubDate = ch.attributes?.publishAt ? new Date(ch.attributes.publishAt).toLocaleDateString('ar') : '';
                    return (
                      <button key={ch.id} onClick={() => openChapter(idx)}
                        className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#1c1c1c] border border-border/20 hover:border-primary/30 transition-all text-right">
                        <span className="text-[10px] text-muted-foreground">{pubDate}</span>
                        <div>
                          <p className="text-xs font-bold text-foreground">الفصل {chNum || idx + 1}</p>
                          {chTitle && <p className="text-[10px] text-muted-foreground line-clamp-1">{chTitle}</p>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
          totalChapters={mdxChapters.length}
          currentChapter={currentChapterIdx + 1}
          onClose={() => { setReaderOpen(false); setReaderPages([]); setReaderError(null); }}
          onNextChapter={currentChapterIdx < mdxChapters.length - 1 ? () => openChapter(currentChapterIdx + 1) : null}
          onPrevChapter={currentChapterIdx > 0 ? () => openChapter(currentChapterIdx - 1) : null}
          onRetry={retryChapter}
        />
      )}
    </div>
  );
}

function CharCard({ c }) {
  const navigate = useNavigate();
  const char = c.character;
  const va = c.voice_actors?.find(v => v.language === 'Japanese');
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      onClick={() => navigate(`/character/${char.mal_id}`)}
      className="flex gap-2 p-2.5 rounded-xl bg-[#1c1c1c] border border-border/20 cursor-pointer hover:bg-[#242424] transition-all"
    >
      <div className="w-12 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-muted/20">
        {char.images?.jpg?.image_url
          ? <img src={char.images.jpg.image_url} alt={char.name} className="w-full h-full object-cover" loading="lazy" />
          : <div className="w-full h-full flex items-center justify-center"><span className="text-muted-foreground/30 text-lg font-bold">{char.name?.charAt(0)}</span></div>
        }
      </div>
      <div className="flex-1 min-w-0 text-right">
        <p className="text-xs font-bold text-foreground line-clamp-1">{char.name}</p>
        <p className="text-[10px] text-red-400">{c.role === 'Main' ? 'أساسي' : 'ثانوي'}</p>
        {va && <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">{va.person?.name}</p>}
      </div>
    </motion.div>
  );
}