import { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import VideoPlayer from '../components/VideoPlayer';
import LibraryButton from '../components/LibraryButton';
import MangaReader from '../components/MangaReader';
import ImageViewer from '../components/ImageViewer';
import RelatedSections from '../components/RelatedSections';
import { findMangaDexForMal, getMangaDexChaptersAll, getChapterPages, pickExtraLang } from '../lib/mangadex';
import { saveContinue, ensureContinue, getContinueFor } from '../lib/continueStore';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { mangaKind, typeLabelAr, KIND_BADGE } from '../lib/workKind';
import WhereToWatch from '../components/WhereToWatch';
import OfficialWatch from '../components/OfficialWatch';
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
import { getWorkNotifState, isComingSoon, isAiringNow } from '../lib/workState';
import { getBestImage } from '../lib/imageUtils';
import { isBlocked, isAdultWork } from '../lib/contentFilter';
import { jikanGet } from '../lib/jikan';
import { getDisplayTitle } from '../lib/titleSystem';
import { otherSourcesFor } from '../lib/sources';
import { findSourceChapters } from '../lib/autoSource';
import { prefetchChapter, cachedChapter, finishItem, purgeWork } from '../lib/media/silentCache';
import { Search, ArrowUpDown } from 'lucide-react';
import { chapterLang, chapterLangPref } from '../lib/chapterLang';
import { useAuth } from '../lib/AuthContext';
import WorkStats from '../components/work/WorkStats';
import CharactersTab from '../components/work/CharactersTab';
import EpisodeList from '../components/work/EpisodeList';
import SmartSource from '../components/SmartSource';
import { useFranchise, FranchiseSection, FranchiseAddDialog } from '../components/work/Franchise';
import { getWorkBundle, airedEpisodes, episodeTitles } from '../lib/anilistWork';
import { getWorkCharacters } from '../lib/characters';
import { latestChapterNumber } from '../lib/chapterCount';
import { getMarks, toggleMark, setMark, markUpTo, clearMarks, MARKS_EVENT } from '../lib/readMarks';
import { orderSources, sourceChapterMap, sourceForChapter, sourceOptionsForChapter } from '../lib/sourcePick';
import { BarChart3, Check, Languages, ListChecks, X } from 'lucide-react';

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

const SOURCE_CATALOG_TTL = 10 * 60 * 1000;
const sourceCatalogCache = new Map();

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
  const { user } = useAuth();
  const deepParams = new URLSearchParams(location.search);
  const deepEpisode = Number(deepParams.get('ep')) > 0 ? Number(deepParams.get('ep')) : null;
  const deepChapter = Number(deepParams.get('chapter')) > 0 ? Number(deepParams.get('chapter')) : null;
  const deepEpisodeOpened = useRef(false);
  const deepChapterOpened = useRef(false);

  useEffect(() => {
    deepEpisodeOpened.current = false;
    deepChapterOpened.current = false;
  }, [id, type, deepEpisode, deepChapter]);

  useScrollPreservation(`detail_${type}_${id}`);

  // Auth can resolve after the first render; the owner account must switch to
  // Arabic sources even when the stored preference was English/auto.
  useEffect(() => {
    const next = chapterLang();
    setChLang(prev => (prev === next ? prev : next));
  }, [user?.email]);

  const [item, setItem]                     = useState(null);
  const [blocked, setBlocked]               = useState(false);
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
  const [activeTab, setActiveTab]           = useState(deepEpisode ? 'episodes' : deepChapter ? 'chapters' : (location.state?.autoTab || 'overview'));
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [bundle, setBundle]                 = useState(null);   // AniList: latest cover, counts, trailer, titles
  const [pictures, setPictures]             = useState([]);     // all official pictures (newest first)
  const [latestCh, setLatestCh]             = useState(0);      // true latest chapter number
  const [marks, setMarksState]              = useState(() => getMarks(type, id));
  const [franchiseAsk, setFranchiseAsk]     = useState(null);   // status just chosen → popup
  const [curEp, setCurEp]                   = useState(deepEpisode || 1);
  const [requestedEp, setRequestedEp]       = useState(deepEpisode ? { ep: deepEpisode, n: Date.now() } : null);
  const franchise = useFranchise(type, id);
  const [relations, setRelations]           = useState([]);
  const [retryKey, setRetryKey]             = useState(0);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  // ── Manga reader state ──────────────────────────────────────────────────────
  const [mdxId, setMdxId]                   = useState(null);      // MangaDex UUID
  const [mdxChapters, setMdxChapters]       = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError]   = useState(null);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  // Chapter language: chosen inside the reader / Settings; "auto" follows the app language.
  const [chLang, setChLang] = useState(chapterLang);
  const [chSearch, setChSearch] = useState('');
  const [chNewestFirst, setChNewestFirst] = useState(true);
  const [chShown, setChShown] = useState(80);
  const [chapterSourceFilter, setChapterSourceFilter] = useState('auto');
  const [chapterSourcePick, setChapterSourcePick] = useState(null);
  const [mangaBulkOpen, setMangaBulkOpen] = useState(false);
  const [mangaBulkNum, setMangaBulkNum] = useState('');
  const [startPage, setStartPage] = useState(0);
  const [readerPages, setReaderPages]       = useState([]);
  const [readerOpen, setReaderOpen]         = useState(false);
  const [readerLoading, setReaderLoading]   = useState(false);
  const [readerError, setReaderError]       = useState(null);
  const readerReqRef = useRef(0);
  const readerRevokeRef = useRef(null);
  const readerFinishedRef = useRef(false);
  const readerChainRef = useRef(0);      // last chapter appended to the reader
  const readerPosRef = useRef({ page: 0, total: 0 });
  // The chapter that is actually on screen (follows the continuous scroll) and
  // the language of the chapter that was opened.
  const [readerActive, setReaderActive] = useState(null);
  const [readerLang, setReaderLang] = useState('en');
  // Official page for a chapter that only exists as an external link.
  const [readerExternal, setReaderExternal] = useState(null);
  // Real chapter/episode lists scraped from the public sources.
  const [sourceGroups, setSourceGroups] = useState([]);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourcesReady, setSourcesReady] = useState(false);
  const [sourceStatus, setSourceStatus] = useState('');
  const [sourceOpen, setSourceOpen] = useState(null);
  const sourceAbortRef = useRef(null);
  const [sourceRetryKey, setSourceRetryKey] = useState(0);
  // A poster URL that 404s must show a placeholder, not a black rectangle.
  const [posterBroken, setPosterBroken] = useState(false);

  const posterSrc = bundle?.coverImage?.extraLarge || getBestImage(item?.images);
  useEffect(() => { setPosterBroken(false); }, [posterSrc, id]);

  // ── Main data fetch ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!location.state?.autoTab) window.scrollTo(0, 0);
    setLoading(true);
    setActiveTab(deepEpisode ? 'episodes' : deepChapter ? 'chapters' : (location.state?.autoTab || 'overview'));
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
    setChSearch('');
    setChShown(80);
    setChapterSourceFilter('auto');
    setChapterSourcePick(null);
    setRelations([]);
    setMdxId(null);
    setMdxChapters([]);
    setChaptersError(null);

    const endpoint = isAnime
      ? `/anime/${id}`
      : `/manga/${id}`;
    setBlocked(false);

    // Paint instantly from the tapped card, then replace with the full record.
    const preview = getPreview(type, id);
    if (preview && !isBlocked(preview)) { setItem(preview); setLoading(false); }

    // A detail page must never sit on the black skeleton forever: if neither
    // Jikan nor the AniList backup answers, show the retry screen instead.
    let settled = false;
    const watchdog = setTimeout(() => { if (!settled) setLoading(false); }, 18000);

    jikanGet(endpoint)
      .then(json => {
        settled = true;
        clearTimeout(watchdog);
        const data = json.data;
        if (isBlocked(data)) {
          setBlocked(true);
          setItem(null);
          setLoading(false);
          return;
        }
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
        getWorkCharacters(type, id).then(setCharacters).catch(() => {});
        jikanGet(`/${type}/${id}/relations`).then(j => setRelations(Array.isArray(j?.data) ? j.data : [])).catch(() => {});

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
      .catch(() => { settled = true; clearTimeout(watchdog); setLoading(false); });

    return () => { settled = true; clearTimeout(watchdog); };

  }, [id, type, isAnime, retryKey]);

  // ── AniList bundle, official pictures, true chapter count, read marks ──────
  useEffect(() => {
    let on = true;
    setBundle(null); setPictures([]); setLatestCh(0); setMarksState(getMarks(type, id)); setCurEp(1);
    getWorkBundle(type, id).then(b => { if (on) setBundle(b); }).catch(() => {});
    jikanGet(`/${type}/${id}/pictures`).then(j => {
      if (!on) return;
      const urls = (Array.isArray(j?.data) ? j.data : []).map(p => p?.jpg?.large_image_url || p?.webp?.large_image_url || p?.jpg?.image_url).filter(Boolean);
      setPictures(urls.reverse()); // MyAnimeList lists the oldest first
    }).catch(() => {});
    const onMarks = (e) => { if (!e.detail || (e.detail.type === type && String(e.detail.malId) === String(id))) setMarksState(getMarks(type, id)); };
    window.addEventListener(MARKS_EVENT, onMarks);
    return () => { on = false; window.removeEventListener(MARKS_EVENT, onMarks); };
  }, [type, id]);

  const sourceTitles = useMemo(() => [...new Set([
    item?.title, item?.title_english, item?.title_romaji,
    ...(Array.isArray(item?.title_synonyms) ? item.title_synonyms : []),
    ...(Array.isArray(bundle?.synonyms) ? bundle.synonyms : []),
    getDisplayTitle(item || {}), item?.title_japanese,
  ].filter(Boolean))], [item, bundle]);

  useEffect(() => {
    if (isAnime || !item?.title) return;
    let on = true;
    const year = item.published?.from ? new Date(item.published.from).getFullYear() : null;
    latestChapterNumber({ malId: id, titles: [item.title_english, item.title, ...(item.title_synonyms || [])], year, anilistCount: bundle?.chapters || item.chapters || 0 })
      .then(n => { if (on) setLatestCh(n); }).catch(() => {});
    return () => { on = false; };
  }, [isAnime, id, item?.title, bundle?.chapters]);  

  // ── MangaDex chapters (Arabic + English) ───────────────────────────────────
  const loadChapters = useCallback((work) => {
    setLoadingChapters(true);
    setChaptersError(null);
    const titles = [work.title, work.title_english, ...(work.title_synonyms || []), work.title_japanese];
    findMangaDexForMal(id, titles)
      .then(match => {
        if (!match) throw new Error('لم يُعثر على هذا العمل في MangaDex');
        setMdxId(match.id);
        return getMangaDexChaptersAll(match.id, ['ar', 'en']).then(async (chapters) => {
          const readable = chapters.some(c => c.pages > 0 && !c.externalUrl);
          if (readable) return chapters;
          // Licensed titles often have no ar/en upload with pages, only official
          // links. Use any language MangaDex does have: the reader translates it
          // into Arabic inside the artwork, so the work stays readable.
          const lang = pickExtraLang(match);
          if (!lang) return chapters;
          try {
            const extra = await getMangaDexChaptersAll(match.id, [lang]);
            return extra.some(c => c.pages > 0 && !c.externalUrl) ? [...chapters, ...extra] : chapters;
          } catch { return chapters; }
        });
      })
      .then(chapters => setMdxChapters(chapters))
      .catch(err => setChaptersError(err.message || 'فشل تحميل الفصول'))
      .finally(() => setLoadingChapters(false));
  }, [id]);

  // ── Source catalogue: chapters/episodes exactly as the source sites list them ──
  useEffect(() => {
    if (!item?.title) return;
    const tab = isAnime ? 'episodes' : 'chapters';
    if (activeTab !== tab) return;
    const key = `${isAnime ? 'anime' : 'manga'}:${id}`;
    const hit = sourceCatalogCache.get(key);
    if (hit && Date.now() - hit.at < SOURCE_CATALOG_TTL) {
      setSourceGroups(hit.groups);
      setSourceLoading(false);
      setSourceStatus('');
      setSourcesReady(true);
      return;
    }
    let on = true;
    const ctrl = new AbortController();
    sourceAbortRef.current = ctrl;
    setSourceGroups([]);
    setSourceLoading(true);
    setSourcesReady(false);
    setSourceStatus('جاري البحث في المصادر…');
    findSourceChapters({
      sources: otherSourcesFor(isAnime ? 'anime' : 'manga'),
      title: getDisplayTitle(item),
      titles: sourceTitles,
      kind: isAnime ? 'anime' : 'manga',
      signal: ctrl.signal,
      onStatus: (message) => { if (on && !ctrl.signal.aborted) setSourceStatus(message); },
      onGroup: (group) => {
        if (!on) return;
        setSourceGroups((prev) => {
          const next = [...prev.filter((g) => g.source.key !== group.source.key), group]
            .sort((a, b) => (a.source.priority || 99) - (b.source.priority || 99));
          return next;
        });
        setSourceLoading(false);
        setSourceStatus('');
        if (!deepChapter || (group.chapters || []).some((ch) => String(ch.number) === String(deepChapter))) {
          setSourcesReady(true);
        }
      },
    })
      .then((groups) => {
        if (!on || ctrl.signal.aborted) return;
        if (groups.length) sourceCatalogCache.set(key, { at: Date.now(), groups });
        setSourceGroups(groups);
      })
      .catch(() => { if (on && !ctrl.signal.aborted) setSourceGroups([]); })
      .finally(() => { if (on && !ctrl.signal.aborted) { setSourceLoading(false); setSourceStatus(''); setSourcesReady(true); } });
    return () => { on = false; ctrl.abort(); };
  }, [activeTab, isAnime, id, item?.title, sourceTitles, sourceRetryKey, deepChapter]);

  // Public-source chapters keyed by number, ordered by the user's reading language.
  const animeSourceMap = useMemo(() => sourceChapterMap(sourceGroups, chLang), [sourceGroups, chLang]);
  const mangaSourceMap = useMemo(() => sourceChapterMap(sourceGroups, chLang), [sourceGroups, chLang]);
  const chapterSourceOptions = useMemo(() => {
    const map = new Map();
    const numbers = new Set(sourceGroups.flatMap((group) => (group.chapters || []).map((chapter) => Number(chapter.number))));
    for (const number of numbers) {
      if (Number.isFinite(number)) map.set(number, sourceOptionsForChapter(sourceGroups, number, chLang));
    }
    return map;
  }, [sourceGroups, chLang]);

  useEffect(() => {
    window.__zordSourceGroups = sourceGroups.map(g => ({
      name: g.source?.name, lang: g.source?.lang, chapters: g.chapters?.length, work: g.work?.url,
    }));
  }, [sourceGroups]);

  const mangaSourceFilters = useMemo(() => {
    const filters = [];
    const readable = new Set(
      mdxChapters
        .filter((chapter) => chapter.pages > 0 && !chapter.externalUrl && Number.isFinite(chapter.num))
        .map((chapter) => Math.floor(chapter.num)),
    );
    if (readable.size) filters.push({ key: 'mangadex', name: 'MangaDex', lang: 'md', count: readable.size });
    for (const group of orderSources(sourceGroups.map((item) => item.source).filter(Boolean), chLang)) {
      const entry = sourceGroups.find((item) => item.source?.key === group.key);
      if (!entry?.chapters?.length) continue;
      filters.push({ key: group.key, name: group.name, lang: group.lang, count: entry.chapters.length });
    }
    return filters;
  }, [sourceGroups, mdxChapters, chLang]);

  // A readable MangaDex chapter in another language must not hide the source
  // edition in the language the reader actually selected.
  const shouldOpenSource = (chapter, src) => Boolean(src) && (
    !chapter?.pages
    || Boolean(chapter?.externalUrl)
    || chapter?.lang !== chLang
  );

  // One entry per chapter number, oldest → newest: the chosen language when it
  // exists, otherwise the other one, so the list runs from the first chapter
  // to the last without gaps caused by a missing translation. Source-only
  // chapters are real, readable entries — not dimmed placeholders.
  const readingList = useMemo(() => {
    const other = chLang === 'ar' ? 'en' : 'ar';
    // Readability dominates: a chapter you can actually open beats an
    // official-link-only entry in the preferred language.
    const rank = (c) => ((c.pages > 0 && !c.externalUrl) ? 0 : 100) + (c.lang === chLang ? 0 : c.lang === other ? 1 : 3);
    const byNum = new Map();
    for (const c of mdxChapters) {
      const k = c.chapter ?? `x-${c.id}`;
      const cur = byNum.get(k);
      if (!cur || rank(c) < rank(cur)) byNum.set(k, c);
    }
    const known = [...byNum.values()];
    const sourceNums = [...mangaSourceMap.keys()];
    const maxNum = Math.max(0, Number(item?.chapters) || 0, latestCh || 0, ...sourceNums,
      ...known.map(c => (Number.isFinite(c.num) ? Math.floor(c.num) : 0)));
    const have = new Set(known.filter(c => Number.isFinite(c.num)).map(c => Math.floor(c.num)));
    if (maxNum <= 5000) {
      for (let n = 1; n <= maxNum; n++) {
        if (have.has(n)) continue;
        const source = mangaSourceMap.get(n);
        if (source) {
          known.push({
            id: `src-${source.group.source.key}-${n}`, chapter: String(n), num: n, title: '',
            pages: 0, externalUrl: null, gap: false, sourceGroup: source.group, sourceChapter: source.chapter,
          });
        } else {
          known.push({ id: `gap-${n}`, chapter: String(n), num: n, title: '', pages: 0, externalUrl: null, gap: true });
        }
      }
    }
    return known.sort((a, b) => (a.num - b.num));
  }, [mdxChapters, chLang, item?.chapters, latestCh, mangaSourceMap]);

  // Only show chapters that have a real source (MangaDex pages, an official
  // publisher link, or a public source). Numbering holes stay out of the list.
  const availableChapters = useMemo(
    () => readingList.filter((c) => c.pages > 0 || c.externalUrl || mangaSourceMap.has(Number(c.num ?? c.chapter))),
    [readingList, mangaSourceMap],
  );

  // After the chapter language changes inside the reader, reopen the same
  // chapter number in the new language.
  const reopenNumRef = useRef(null);
  useEffect(() => {
    const r = reopenNumRef.current;
    if (r == null || !readerOpen) return;
    reopenNumRef.current = null;
    const i = readingList.findIndex(c => c.num === r.num);
    if (i >= 0) openChapter(i, r.frac);
  }, [readingList]);  

  const changeChapterLang = useCallback((lang) => {
    try { localStorage.setItem('zord_ch_lang', lang); } catch { /* ignore */ }
    setChLang(chapterLang());
  }, []);

  const openSourceChapter = useCallback((group, chapter) => {
    const ordered = orderSources(otherSourcesFor(isAnime ? 'anime' : 'manga'), chLang);
    // The chapter URL belongs to this source, so keep it first; every other
    // source stays available as the automatic fallback.
    const sources = group?.source
      ? [group.source, ...ordered.filter(s => s.key !== group.source.key)]
      : ordered;
    sourceAbortRef.current?.abort();
    setSourceOpen({
      source: group.source,
      sources,
      target: chapter.number,
      chapterUrl: chapter.url,
      chapters: [...(group.chapters || [])].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9)),
    });
  }, [isAnime, chLang]);

  // One tap on an episode: resolve the exact number in the public sources,
  // prefer the in-app player/reader, and only fall back to an external page.
  const openEpisode = useCallback((n) => {
    ensureContinue({
      type: 'anime', malId: String(id), title: getDisplayTitle(item || {}),
      imageUrl: getBestImage(item?.images), unit: 'episode', number: n, time: 0,
      duration: item?.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60,
    });
    setCurEp(n);
    setRequestedEp({ ep: n, n: Date.now() });
    const match = animeSourceMap.get(Number(n));
    const ordered = orderSources(otherSourcesFor('anime'), chLang);
    const sources = match?.group?.source
      ? [match.group.source, ...ordered.filter(s => s.key !== match.group.source.key)]
      : ordered;
    setSourceOpen({
      source: match?.group?.source || null,
      sources,
      target: n,
      chapterUrl: match?.chapter?.url || '',
      chapters: match ? [...(match.group.chapters || [])].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9)) : [],
    });
  }, [animeSourceMap, chLang]);

  useEffect(() => {
    if (!deepEpisode || deepEpisodeOpened.current) return;
    deepEpisodeOpened.current = true;
    openEpisode(deepEpisode);
  }, [deepEpisode, openEpisode]);

  // MangaDex often has a chapter row with no pages (DMCA / missing upload).
  // In that case, read the same numbered chapter from the public sources
  // instead of showing a dead-end error in the reader.
  const openSourceFallback = useCallback((chapter) => {
    const num = chapter?.num ?? chapter?.chapter;
    const wanted = Number(num);
    const match = Number.isFinite(wanted) ? sourceForChapter(sourceGroups, wanted, chLang) : null;

    setReaderOpen(false);
    setReaderPages([]);
    setReaderError(null);
    if (match) {
      openSourceChapter(match.group, match.chapter);
      return true;
    }
    if (Number.isFinite(wanted)) {
      setSourceOpen({
        sources: orderSources(otherSourcesFor('manga'), chLang),
        target: wanted,
        chapterUrl: '',
      });
      return true;
    }
    return false;
  }, [sourceGroups, openSourceChapter, chLang]);

  // ── Open a chapter ──────────────────────────────────────────────────────────
  const openChapter = useCallback(async (idx, page = 0, forceMdx = false) => {
    const chapter = readingList[idx];
    if (!chapter) return;
    ensureContinue({
      type: 'manga', malId: String(id), title: getDisplayTitle(item || {}),
      imageUrl: getBestImage(item?.images), unit: 'chapter',
      number: chapter.chapter ?? chapter.num, page: 0, pages: chapter.pages || 1,
    });
    const sourceMatch = Number.isFinite(Number(chapter.num ?? chapter.chapter))
      ? sourceForChapter(sourceGroups, chapter.num ?? chapter.chapter, chLang)
      : null;
    if (!forceMdx && sourceMatch && shouldOpenSource(chapter, sourceMatch)) {
      openSourceChapter(sourceMatch.group, sourceMatch.chapter);
      return;
    }
    if (chapter.externalUrl) {
      setCurrentChapterIdx(idx);
      setReaderActive(idx);
      setReaderLang(chapter.lang || chLang);
      setReaderExternal(chapter.externalUrl);
      setReaderOpen(true);
      setReaderLoading(false);
      setReaderPages([]);
      setReaderError('هذا الفصل رسمي فقط ويُقرأ على منصة الناشر');
      return;
    }
    // No readable MangaDex pages: use the source catalogue for this number.
    if (chapter.gap || !chapter.pages) {
      setCurrentChapterIdx(idx);
      setReaderActive(idx);
      if (openSourceFallback(chapter)) return;
      setReaderLang(chapter.lang || chLang);
      setReaderExternal(null);
      setReaderOpen(true);
      setReaderLoading(false);
      setReaderPages([]);
      setReaderError('هذا الفصل غير متاح للقراءة حالياً');
      return;
    }
    setCurrentChapterIdx(idx);
    setReaderActive(idx);
    setReaderLang(chapter.lang || chLang);
    setReaderExternal(null);
    setStartPage(page);
    setReaderOpen(true);
    setReaderLoading(true);
    setReaderError(null);
    setReaderPages([]);
    readerFinishedRef.current = false;
    readerChainRef.current = idx;
    const req = ++readerReqRef.current;
    readerRevokeRef.current?.();
    readerRevokeRef.current = null;
    // Quietly get the NEXT chapter ready while this one is read ("يقرأ حالياً" only).
    const next = readingList[idx + 1];
    if (next && next.pages && !next.externalUrl) prefetchChapter(id, next.num, next.id, getDisplayTitle(item || {}));
    try {
      const num = chapter.num;
      const cached = await cachedChapter(id, num);
      if (req !== readerReqRef.current) { cached?.revoke(); return; }
      const toPage = (n) => (page > 0 && page < 1 ? Math.round(page * (n - 1)) : page);
      if (cached) {
        readerRevokeRef.current = cached.revoke;
        setStartPage(toPage(cached.pages.length));
        setReaderPages(cached.pages);
        return;
      }
      const saver = localStorage.getItem('zord_data_saver') === 'true';
      const pages = await getChapterPages(chapter.id, saver);
      if (req !== readerReqRef.current) return;
      if (!pages.length) {
        if (openSourceFallback(chapter)) return;
        throw new Error('هذا الفصل غير متاح للقراءة حالياً');
      }
      setStartPage(toPage(pages.length));
      setReaderPages(pages);
    } catch (err) {
      if (req !== readerReqRef.current) return;
      if (openSourceFallback(chapter)) return;
      setReaderError(err.message || 'فشل تحميل صفحات الفصل');
    } finally {
      setReaderLoading(false);
    }
  }, [readingList, id, item, openSourceFallback, sourceGroups, chLang, openSourceChapter]);

  useEffect(() => {
    if (isAnime || !deepChapter || deepChapterOpened.current || !readingList.length || sourceLoading || !sourcesReady) return;
    const idx = readingList.findIndex((c) => String(c.num ?? c.chapter) === String(deepChapter));
    if (idx < 0) return;
    const chapter = readingList[idx];
    const src = sourceForChapter(sourceGroups, deepChapter, chLang);
    deepChapterOpened.current = true;
    setActiveTab('chapters');
    if (shouldOpenSource(chapter, src)) openSourceChapter(src.group, src.chapter);
    else openChapter(idx);
  }, [isAnime, deepChapter, readingList, sourceLoading, sourcesReady, sourceGroups, openChapter, openSourceChapter, chLang]);

  // One reader, many chapters: the reader asks for the next chapter as the
  // reader reaches the bottom and appends its pages instead of switching, so
  // reading runs on without pressing anything. Returns null when the series has
  // no readable chapter left.
  const loadNextChapterForReader = useCallback(async () => {
    let idx = readerChainRef.current + 1;
    // Skip chapters that are only numbered (no pages available) so a numbering
    // hole never stops the scroll.
    while (idx < readingList.length) {
      const c = readingList[idx];
      if (c && !c.gap && !c.externalUrl && c.pages) break;
      idx++;
    }
    const ch = readingList[idx];
    if (!ch) return null;
    readerChainRef.current = idx;
    const meta = { number: String(ch.chapter ?? ch.num), lang: ch.lang || chLang, listIndex: idx };
    try {
      const cached = await cachedChapter(id, ch.num);
      if (cached?.pages?.length) return { ...meta, pages: cached.pages };
      const saver = localStorage.getItem('zord_data_saver') === 'true';
      const pages = await getChapterPages(ch.id, saver);
      if (!pages.length) { readerChainRef.current = idx - 1; return undefined; }
      return { ...meta, pages };
    } catch {
      readerChainRef.current = idx - 1;
      return undefined;
    }
  }, [readingList, id, chLang]);

  // Closing the reader before the chapter is finished drops this work's cache.
  // One primary button: read/watch now, or continue where the user stopped
  const contAll = getContinueFor(isAnime ? 'anime' : 'manga', String(id));
  const hasProgress = marks.size > 0 || !!contAll;
  const pendingCont = useRef(false);
  useEffect(() => {
    if (!pendingCont.current || isAnime || !readingList.length) return;
    pendingCont.current = false;
    const c = getContinueFor('manga', String(id));
    const i = c ? readingList.findIndex(x => x.id === c.chapterId || (x.chapter != null && String(x.chapter) === String(c.number))) : -1;
    openChapter(i >= 0 ? i : Math.max(0, readingList.findIndex(x => !x.gap && x.pages)), i >= 0 ? (c.page || 0) : 0);
  }, [readingList]); // eslint-disable-line react-hooks/exhaustive-deps
  const onPrimary = () => {
    if (isAnime) { setActiveTab('episodes'); return; }
    setActiveTab('chapters');
    if (readingList.length) { pendingCont.current = true; setTimeout(() => { pendingCont.current = false; const c = getContinueFor('manga', String(id)); const i = c ? readingList.findIndex(x => x.id === c.chapterId || (x.chapter != null && String(x.chapter) === String(c.number))) : -1; openChapter(i >= 0 ? i : Math.max(0, readingList.findIndex(x => !x.gap && x.pages)), i >= 0 ? (c.page || 0) : 0); }, 0); }
    else pendingCont.current = true;
  };

  const closeReader = useCallback(() => {
    readerReqRef.current++;
    readerRevokeRef.current?.();
    readerRevokeRef.current = null;
    if (!readerFinishedRef.current) purgeWork('manga', id);
    setReaderOpen(false); setReaderPages([]); setReaderError(null);
    try { localStorage.removeItem('zord_reader_resume'); } catch { /* ignore */ }
  }, [id]);

  // If the system reloads the app while reading (leaving and coming back), reopen
  // the same chapter on the same page instead of dropping the reader.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current || readerOpen || !readingList.length || type !== 'manga') return;
    try {
      const r = JSON.parse(localStorage.getItem('zord_reader_resume') || 'null');
      if (!r || String(r.id) !== String(id) || Date.now() - r.t > 30 * 60 * 1000) return;
      const i = readingList.findIndex(c => String(c.num) === String(r.num));
      resumedRef.current = true;
      if (i >= 0) openChapter(i, r.page || 0);
    } catch { /* ignore */ }
  }, [readingList]);  
  const readerOpenRef = useRef(false);
  readerOpenRef.current = readerOpen;
  useEffect(() => () => {
    readerRevokeRef.current?.();
    if (readerOpenRef.current && !readerFinishedRef.current) purgeWork('manga', id);
  }, [id]);

  const retryChapter = useCallback(() => openChapter(currentChapterIdx), [openChapter, currentChapterIdx]);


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
        genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
        rating: item.rating || null,
        isAdult: isAdultWork(item),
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
      // Offer the rest of the series (anime ⇄ manga ⇄ movies) right away
      setFranchiseAsk(status);
    }
    setSelectedStatus(status);
  };

  const handleFav = () => {
    if (!item) return;
    toggleFavorite({
      id: `mal_${id}`,
      title: item.title,
      genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
      rating: item.rating || null,
      isAdult: isAdultWork(item),
      imageUrl: getBestImage(item.images),
      score: item.score,
    }, type);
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
  const workFinished = !!libItem && !workComingSoon && !isAiringNow(libItem);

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
        <div className="absolute inset-0 bg-white/[0.03] animate-pulse" />
        <div className="relative z-10 max-w-3xl mx-auto px-4 pt-14 pb-5" dir="rtl">
          <div className="flex gap-4 items-start mb-4">
            <div className="w-[140px] flex-shrink-0 rounded-2xl bg-white/[0.09] animate-pulse" style={{ aspectRatio: '2/3' }} />
            <div className="flex-1 min-w-0 pt-1 space-y-2.5">
              <div className="h-5 w-3/4 rounded bg-white/[0.09] animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-white/[0.07] animate-pulse" />
              <div className="h-6 w-24 rounded-full bg-white/[0.07] animate-pulse" />
              <div className="h-9 w-full rounded-xl bg-white/[0.09] animate-pulse" />
              <div className="flex gap-2">
                <div className="h-9 flex-1 rounded-xl bg-white/[0.07] animate-pulse" />
                <div className="h-9 w-11 rounded-xl bg-white/[0.07] animate-pulse" />
                <div className="h-9 w-11 rounded-xl bg-white/[0.07] animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="px-4 lg:px-8 max-w-3xl mx-auto" dir="rtl">
        <div className="h-12 rounded-2xl bg-white/[0.05] animate-pulse mb-5" />
        <div className="space-y-2">
          <div className="h-3 w-24 rounded bg-white/[0.07] animate-pulse" />
          <div className="h-3 w-full rounded bg-white/[0.05] animate-pulse" />
          <div className="h-3 w-11/12 rounded bg-white/[0.05] animate-pulse" />
          <div className="h-3 w-10/12 rounded bg-white/[0.05] animate-pulse" />
        </div>
      </div>
    </div>
  );

  if (blocked) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center" dir="rtl">
      <p className="text-muted-foreground">هذا العمل مخفي حسب إعدادات المحتوى.</p>
      <button onClick={() => navigate(-1)} className="text-red-400 text-sm">رجوع</button>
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

  const image = bundle?.coverImage?.extraLarge || getBestImage(item.images);
  const gallery = [...new Set([image, ...pictures].filter(Boolean))];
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
    { key: 'stats',      label: 'الإحصائيات', icon: BarChart3 },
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
          <div className="flex gap-4 items-start mb-4">
            {/* Poster */}
            <motion.button
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
              onClick={() => image && setImageViewerOpen(true)}
              className="relative w-[132px] flex-shrink-0 rounded-2xl overflow-hidden border border-white/15 active:scale-95 transition-transform shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)] no-callout"
              style={{ aspectRatio: '2/3', WebkitTouchCallout: 'none' }}
            >
              {image && !posterBroken
                ? <img src={image} alt={item.title} className="w-full h-full object-cover" onError={() => setPosterBroken(true)} />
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
              {(item.title_english && item.title_english !== getDisplayTitle(item)) && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 mb-2.5">
                  {item.title_english && item.title_english !== getDisplayTitle(item) && (
                    <span className="text-[11px] text-white/40">{item.title_english}</span>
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

            </motion.div>
          </div>
          {/* Actions: full width so the status button always shows completely */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={onPrimary}
                disabled={notReleased(item.status)}
                className="flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-1.5 px-3 rounded-xl bg-gradient-to-l from-red-600 to-red-700 text-white font-black disabled:opacity-40 shadow-[0_8px_24px_-8px_rgba(220,38,38,0.65)]">
                <span className="flex items-center gap-2 text-sm">
                  {isAnime ? <PlayCircle size={17} className="fill-white/15" /> : <BookOpen size={16} />}
                  {hasProgress ? (isAnime ? 'تابع المشاهدة' : 'تابع القراءة') : (isAnime ? 'شاهد الآن' : 'ابدأ القراءة')}
                  {contAll?.number != null && <span className="text-[11px] font-bold text-white/85">• {isAnime ? 'الحلقة' : 'الفصل'} {contAll.number}</span>}
                </span>
                {contAll?.pages > 0 && (
                  <span className="block w-full h-1 rounded-full bg-black/30 overflow-hidden" dir="rtl">
                    <span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round(((contAll.page || 0) + 1) / contAll.pages * 100))}%` }} />
                  </span>
                )}
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleFav} aria-label="المفضلة"
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${isFav ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Heart size={17} className={isFav ? 'fill-red-400' : ''} />
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleNotif} aria-label="الإشعارات"
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${notifOn ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Bell size={17} className={notifOn ? 'fill-primary' : ''} />
              </motion.button>
            </div>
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
            {notifOn && !notifEligible && (
              <p className="text-[10px] text-primary/70 leading-tight">
                {workComingSoon ? 'سيُفعّل عند صدور العمل' : workFinished ? 'العمل منتهٍ — لا تنبيهات لحلقات جديدة' : 'يُفعّل عند بدء المشاهدة'}
              </p>
            )}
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

            {isAnime && (
              <div id="where-to-watch">
                <WhereToWatch malId={id} isAnime title={getDisplayTitle(item)} target={curEp}
                  imageUrl={image} episodeDuration={item.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60}
                  preferLang={chLang}
                  onComplete={(unit, number) => {
                    if (number == null || number === '') return;
                    setMark(unit, id, number, true);
                    finishItem(unit, id, number);
                  }} />
              </div>
            )}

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
            <FranchiseSection type={type} malId={id} list={franchise} />
            <RelatedSections malId={id} type={type} relations={relations} genres={item.genres} />
          </div>
        )}

        {/* ── EPISODES (Anime) ── */}
        {activeTab === 'episodes' && isAnime && (() => {
          const aired = airedEpisodes(bundle, item.status === 'Finished Airing' ? item.episodes : 0) || (item.status === 'Finished Airing' ? item.episodes || 0 : 0);
          return (
            <div className="mb-8">
              <div id="zord-player-anchor" className="rounded-3xl shadow-[0_18px_44px_-18px_rgba(0,0,0,0.85)]">
                <VideoPlayer
                  malId={String(id)}
                  animeTitle={item.title}
                  genre={item.genres?.map(g => g.name).join(', ') || item.genre || ''}
                  imageUrl={image}
                  totalEpisodes={aired || item.episodes || null}
                  episodeDuration={item.duration ? parseInt(item.duration) || 24 : 24}
                  trailer={bundle?.trailer || null}
                  requestedEpisode={requestedEp}
                  onEpisodeChange={setCurEp}
                  onBack={() => setActiveTab('overview')}
                />
              </div>
              <EpisodeList malId={String(id)} aired={aired} titles={episodeTitles(bundle)} current={curEp}
                onPlay={openEpisode}
                sourceLoading={sourceLoading} sourceStatus={sourceStatus}
                onRetrySources={() => { sourceCatalogCache.delete(`anime:${id}`); setSourceRetryKey(k => k + 1); }} />
              <OfficialWatch malId={String(id)} title={getDisplayTitle(item)} episodeCount={aired || item.episodes || null} />
            </div>
          );
        })()}

        {/* ── CHAPTERS (Manga/Manhwa/Manhua) ── */}
        {activeTab === 'chapters' && !isAnime && (
          <div className="mb-8">
            {loadingChapters ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-6 h-6 border-2 border-muted border-t-primary rounded-full animate-spin" />
                <p className="text-xs text-muted-foreground">جاري البحث عبر MangaDex...</p>
              </div>
            ) : chaptersError && sourceGroups.length === 0 && !sourceLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 bg-card rounded-2xl border border-border/40">
                <AlertCircle size={32} className="text-orange-400/70" />
                <p className="text-sm text-muted-foreground text-center px-6">{chaptersError}</p>
                <button onClick={() => item && loadChapters(item)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/20 text-primary text-xs font-bold border border-primary/30">
                  <RefreshCw size={12} /> إعادة المحاولة
                </button>
                <a href={`https://mangadex.org/search?q=${encodeURIComponent(item.title)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 underline">البحث في MangaDex</a>
              </div>
            ) : mdxChapters.length === 0 && sourceGroups.length === 0 && !sourceLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <BookOpen size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">لا توجد فصول متاحة لهذا العمل حالياً</p>
                <p className="text-muted-foreground/60 text-xs mt-1">جرّب المنصات الرسمية في صفحة نظرة عامة</p>
              </div>
            ) : (() => {
              const cont = getContinueFor('manga', String(id));
              const q = chSearch.trim().toLowerCase();
              const sourceFiltered = chapterSourceFilter === 'auto'
                ? availableChapters
                : chapterSourceFilter === 'mangadex'
                  ? availableChapters.filter(c => c.pages > 0 && !c.externalUrl && !c.gap)
                  : availableChapters.filter(c => (chapterSourceOptions.get(Number(c.num ?? c.chapter)) || [])
                    .some(item => item.group.source?.key === chapterSourceFilter));
              const ordered = chNewestFirst ? [...sourceFiltered].reverse() : sourceFiltered;
              const filtered = q ? ordered.filter(c => String(c.chapter ?? '').startsWith(q) || (c.title || '').toLowerCase().includes(q)) : ordered;
              const visible = filtered.slice(0, chShown);
              const anyReadable = availableChapters.some(c => c.pages > 0 && !c.externalUrl && !c.gap);
              const hasPublicSource = mangaSourceMap.size > 0;
              const readCount = availableChapters.filter(c => c.chapter != null && marks.has(String(c.chapter))).length;
              const contIdx = cont ? readingList.findIndex(c => c.id === cont.chapterId || (c.chapter != null && String(c.chapter) === String(cont.number))) : -1;
              const chapterNums = availableChapters.map(c => Number(c.chapter)).filter(Number.isFinite);
              const minCh = chapterNums.length ? Math.min(...chapterNums) : 1;
              const maxCh = chapterNums.length ? Math.max(...chapterNums) : 1;
              const bulkValue = Math.max(0, parseInt(mangaBulkNum, 10) || 0);
              return (
                <div className="space-y-3">
                  {/* Sources are grouped by language. Pick one to filter the
                      chapter list; «تلقائي» keeps the best readable source. */}
                  <div className="rounded-2xl bg-card border border-border/40 px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-white/70">
                        <Languages size={12} /> مصادر الفصول
                        <span className="text-[10px] font-medium text-white/35">({mangaSourceFilters.length})</span>
                      </p>
                      <span className="text-[9px] text-white/30">اختر مصدراً لتصفية الفصول</span>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <button onClick={() => { setChapterSourceFilter('auto'); setChShown(80); }}
                        className={`flex-shrink-0 flex items-center gap-1 h-7 px-2.5 rounded-full text-[10.5px] font-bold border transition-all ${chapterSourceFilter === 'auto' ? 'border-primary/60 bg-primary/15 text-primary' : 'border-white/10 bg-white/[0.04] text-white/80 hover:border-primary/50'}`}>
                        تلقائي
                        <span className="text-[8.5px] font-medium opacity-60">{availableChapters.length}</span>
                      </button>
                      {mangaSourceFilters.map((filter) => (
                        <button key={filter.key} onClick={() => { setChapterSourceFilter(filter.key); setChShown(80); }}
                          className={`flex-shrink-0 flex items-center gap-1 h-7 px-2.5 rounded-full text-[10.5px] font-bold border transition-all ${chapterSourceFilter === filter.key ? 'border-primary/60 bg-primary/15 text-primary' : 'border-white/10 bg-white/[0.04] text-white/80 hover:border-primary/50'}`}>
                          {filter.name}
                          <span className="text-[8.5px] font-medium opacity-60">{filter.lang === 'ar' ? 'عربي' : filter.lang === 'md' ? 'MD' : 'EN'}</span>
                          <span className="text-[8.5px] font-medium opacity-40">{filter.count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {!anyReadable && hasPublicSource && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                      <CheckCircle2 size={15} className="text-emerald-300 flex-shrink-0 mt-0.5" />
                      <p className="text-[11.5px] leading-relaxed text-emerald-100/90">
                        الفصول المتاحة من المصادر العامة تعمل داخل قارئ My Zord. اضغط أي فصل ليُفتح مباشرة.
                      </p>
                    </div>
                  )}
                  {!anyReadable && !hasPublicSource && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-orange-500/10 border border-orange-500/25">
                      <AlertCircle size={15} className="text-orange-300 flex-shrink-0 mt-0.5" />
                      <p className="text-[11.5px] leading-relaxed text-orange-100/90">
                        هذا العمل منشور رسمياً فقط، فلا توجد فصول للقراءة داخل التطبيق. اضغط أي فصل لعرض رابط الناشر الرسمي.
                      </p>
                    </div>
                  )}
                  {/* One bar: search + order + start */}
                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl bg-[#161616] border border-white/10">
                      <Search size={14} className="text-white/50 flex-shrink-0" />
                      <input value={chSearch} onChange={e => { setChSearch(e.target.value); setChShown(80); }} inputMode="search"
                        placeholder={`ابحث في ${sourceFiltered.length} فصل`}
                        className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/45" />
                    </label>
                    <button onClick={() => setChNewestFirst(v => !v)} aria-label="ترتيب الفصول"
                      className="flex items-center gap-1 h-10 px-3 rounded-xl bg-[#161616] border border-white/10 text-white/85 text-[11px] font-bold flex-shrink-0">
                      <ArrowUpDown size={13} /> {chNewestFirst ? 'الأحدث' : 'الأقدم'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1">
                    <p className="flex-1 min-w-0 text-[11px] text-white/45">قرأت <span className="text-white/80 font-black">{readCount}</span> من {availableChapters.length}</p>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button onClick={() => { setMangaBulkOpen(v => !v); setMangaBulkNum(String(readCount || '')); }}
                        className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-[10.5px] font-bold text-white/75">
                        <ListChecks size={12} /> تحديد القراءة
                      </button>
                    </div>
                  </div>
                  {mangaBulkOpen && (
                    <div className="rounded-xl bg-[#161616] border border-white/10 p-2.5 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <input value={mangaBulkNum} onChange={e => setMangaBulkNum(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric"
                          placeholder={`رقم الفصل (${minCh}–${maxCh})`}
                          className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-xs text-white outline-none placeholder:text-white/30" />
                        <button onClick={() => { if (bulkValue) markUpTo('manga', id, availableChapters.map(c => c.chapter), bulkValue); setMangaBulkOpen(false); }}
                          disabled={!bulkValue}
                          className="h-9 px-3 rounded-lg bg-primary text-black text-[11px] font-black disabled:opacity-35">
                          تم حتى {bulkValue || '…'}
                        </button>
                        <button onClick={() => setMangaBulkOpen(false)} aria-label="إغلاق" className="w-9 h-9 rounded-lg bg-white/[0.06] text-white/60 flex items-center justify-center"><X size={14} /></button>
                      </div>
                      <div className="flex gap-1.5">
                        <button onClick={() => { markUpTo('manga', id, availableChapters.map(c => c.chapter), availableChapters[availableChapters.length - 1]?.chapter); setMangaBulkOpen(false); }}
                          className="flex-1 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[10.5px] font-bold">تمّت كل الفصول</button>
                        <button onClick={() => { clearMarks('manga', id); setMangaBulkOpen(false); }}
                          className="flex-1 h-8 rounded-lg bg-white/[0.05] border border-white/10 text-white/55 text-[10.5px] font-bold">مسح الكل</button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-1.5">
                    {visible.map((ch) => {
                      const idx = readingList.indexOf(ch);
                      const number = Number(ch.num ?? ch.chapter);
                      const src = mangaSourceMap.get(number);
                      const options = chapterSourceOptions.get(number) || [];
                      const ext = !ch.pages && !ch.externalUrl && !src;
                      const isCont = cont && (cont.chapterId === ch.id || (ch.chapter != null && String(ch.chapter) === String(cont.number)));
                      const read = ch.chapter != null && marks.has(String(ch.chapter));
                      const picked = chapterSourceFilter !== 'auto' && chapterSourceFilter !== 'mangadex'
                        ? options.find(item => item.group.source?.key === chapterSourceFilter)
                        : null;
                      const openRow = () => {
                        if (chapterSourceFilter === 'mangadex') { openChapter(idx, 0, true); return; }
                        if (picked) { openSourceChapter(picked.group, picked.chapter); return; }
                        if (shouldOpenSource(ch, src)) openSourceChapter(src.group, src.chapter);
                        else openChapter(idx);
                      };
                      return (
                        <div key={ch.id} className={`flex items-center gap-2 pr-4 pl-2 h-12 rounded-xl bg-[#161616] border transition-colors ${isCont ? 'border-red-500/60' : 'border-white/5'} ${ext ? 'opacity-45' : ''}`}>
                          <button onClick={openRow} className="flex-1 min-w-0 h-full flex items-center gap-3 text-right">
                            <span className={`flex-shrink-0 text-[13px] font-black tabular-nums ${read ? 'text-white/45' : 'text-white'}`}>الفصل {ch.chapter ?? 'خاص'}</span>
                            <span className={`flex-1 min-w-0 truncate text-[12px] ${read ? 'text-white/35' : 'text-white/60'}`} dir="auto">{ch.title || ''}</span>
                            {ch.externalUrl && !src && (
                              <span className="flex-shrink-0 px-1.5 h-4 rounded text-[8.5px] font-bold bg-white/10 text-white/65">رسمي</span>
                            )}
                            {ch.lang && !['ar', 'en'].includes(ch.lang) && !ext && (
                              <span className="flex-shrink-0 px-1.5 h-4 rounded text-[9px] font-bold uppercase bg-white/10 text-white/70">{ch.lang}</span>
                            )}
                          </button>
                          {options.length > 0 && (
                            <button onClick={() => setChapterSourcePick({ number, chapter: ch, index: idx, options, mangaDex: ch.pages > 0 && !ch.externalUrl && !ch.gap })}
                              aria-label="اختيار مصدر الفصل" title="اختيار مصدر الفصل"
                              className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white/45 hover:text-primary hover:bg-white/5">
                              <Languages size={13} />
                            </button>
                          )}
                          {ch.chapter != null && (
                            <button onClick={() => toggleMark('manga', id, ch.chapter)} aria-label={read ? 'مقروء' : 'غير مقروء'} title={read ? 'مقروء' : 'غير مقروء'}
                              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${read ? 'bg-emerald-500 text-black' : 'border border-white/20 text-transparent hover:border-white/40'}`}>
                              <Check size={14} strokeWidth={3} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {filtered.length === 0 && <p className="text-center text-xs text-white/50 py-6">لا يوجد فصل بهذا الرقم</p>}
                    {filtered.length > visible.length && <InfiniteSentinel onHit={() => setChShown(n => n + 150)} />}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ── CHARACTERS ── */}
        {activeTab === 'characters' && <CharactersTab type={type} malId={id} characters={characters} item={item} />}

        {/* ── STATISTICS ── */}
        {activeTab === 'stats' && <WorkStats type={type} malId={id} item={item} />}
      </div>

      {/* ── Modals ── */}
      <ImageViewer images={gallery} title={getDisplayTitle(item)} open={imageViewerOpen} onClose={() => setImageViewerOpen(false)} />
      {franchiseAsk && <FranchiseAddDialog type={type} malId={id} addedStatus={franchiseAsk} onClose={() => setFranchiseAsk(null)} />}

      {sourceOpen && (
        <SmartSource
          open
          auto
          source={sourceOpen.source}
          sources={sourceOpen.sources || (sourceOpen.source ? [sourceOpen.source] : [])}
          target={sourceOpen.target}
          chapterUrl={sourceOpen.chapterUrl}
          chapters={sourceOpen.chapters || []}
          kind={isAnime ? 'anime' : 'manga'}
          preferLang={chLang}
          title={getDisplayTitle(item)}
          titles={sourceTitles}
          malId={String(id)}
          imageUrl={image}
          episodeDuration={item.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60}
          onComplete={(unit, number) => {
            if (number == null || number === '') return;
            setMark(unit, id, number, true);
            finishItem(unit, id, number);
          }}
          onClose={() => setSourceOpen(null)}
        />
      )}

      {readerOpen && (
        <MangaReader
          pages={readerLoading ? [] : readerPages}
          genres={item.genres}
          loading={readerLoading}
          error={readerError}
          externalUrl={readerExternal}
          workTitle={getDisplayTitle(item)}
          chapterTitle={chapterTitle}
          totalChapters={readingList.length}
          currentChapter={currentChapterIdx + 1}
          activeChapterIndex={(readerActive ?? currentChapterIdx) + 1}
          chapterNumber={currentChapter?.chapter ?? ''}
          lastChapterNumber={readingList[readingList.length - 1]?.chapter ?? ''}
          chapters={readingList.map((c, i) => ({ key: i, number: c.chapter ?? 'خاص', title: c.title, external: !!(c.externalUrl || !c.pages) }))}
          onSelectChapter={(i) => openChapter(i)}
          chapterLangCode={readerLang}
          onChapterChange={(i) => {
            if (i == null || i === (readerActive ?? currentChapterIdx)) return;
            const prev = readingList[readerActive ?? currentChapterIdx];
            const next = readingList[i];
            setReaderActive(i);
            setCurrentChapterIdx(i);
            if (prev?.chapter != null) setMark('manga', id, prev.chapter, true);
            if (next) {
              try { localStorage.setItem('zord_reader_resume', JSON.stringify({ id: String(id), num: next.num, page: 0, t: Date.now() })); } catch { /* full */ }
              saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(item), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '', imageUrl: getBestImage(item.images),
                unit: 'chapter', number: next.chapter, chapterId: next.id, lang: next.lang, page: 0, pages: 1 });
            }
          }}
          chapterLang={chapterLangPref()}
          onChapterLangChange={(lang) => {
            const pos = readerPosRef.current;
            reopenNumRef.current = currentChapter ? { num: currentChapter.num, frac: pos.total > 1 ? Math.min(0.999, pos.page / (pos.total - 1)) : 0 } : null;
            changeChapterLang(lang);
          }}
          initialPage={startPage}
          attribution={currentChapter ? { source: 'MangaDex', group: currentChapter.group, url: `https://mangadex.org/chapter/${currentChapter.id}` } : null}
          onPageChange={(pg, total) => {
            readerPosRef.current = { page: pg, total };
            if (!currentChapter) return;
            if ((readerActive ?? currentChapterIdx) !== currentChapterIdx) return;
            try { localStorage.setItem('zord_reader_resume', JSON.stringify({ id: String(id), num: currentChapter.num, page: pg, t: Date.now() })); } catch { /* full */ }
            saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(item), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '', imageUrl: getBestImage(item.images),
              unit: 'chapter', number: currentChapter.chapter, chapterId: currentChapter.id, lang: currentChapter.lang, page: pg, pages: total });
          }}
          onClose={closeReader}
          onNextChapter={currentChapterIdx < readingList.length - 1 ? () => openChapter(currentChapterIdx + 1) : null}
          onPrevChapter={currentChapterIdx > 0 ? () => openChapter(currentChapterIdx - 1) : null}
          onRetry={retryChapter}
          onComplete={() => {
            readerFinishedRef.current = true;
            if (currentChapter) {
              finishItem('manga', id, currentChapter.num);
              if (currentChapter.chapter != null) setMark('manga', id, currentChapter.chapter, true);
            }
          }}
          nextLabel={readingList[currentChapterIdx + 1] ? `الفصل ${readingList[currentChapterIdx + 1].chapter ?? ''}` : undefined}
          loadNextChapter={loadNextChapterForReader}
        />
      )}


      {chapterSourcePick && (
        <div className="fixed inset-0 z-[185] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3" dir="rtl"
          onClick={() => setChapterSourcePick(null)}>
          <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/10 p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between gap-4 mb-1">
              <p className="text-sm font-black text-white">مصادر الفصل {chapterSourcePick.chapter?.chapter ?? chapterSourcePick.number}</p>
              <button onClick={() => setChapterSourcePick(null)} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-white/5 text-white/60 flex items-center justify-center">
                <X size={15} />
              </button>
            </div>
            <p className="text-[11px] text-white/45 mb-3">اختر نسخة عربية أولاً إذا كانت متاحة، أو اقرأ من MangaDex.</p>
            <div className="space-y-1.5">
              {chapterSourcePick.mangaDex && (
                <button onClick={() => {
                  const pick = chapterSourcePick;
                  setChapterSourcePick(null);
                  openChapter(pick.index, 0, true);
                }} className="w-full flex items-center gap-3 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 text-right hover:border-primary/50">
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-black text-white">MangaDex</span>
                    <span className="block text-[10px] text-white/45">نسخة MangaDex الحالية</span>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300">MD</span>
                </button>
              )}
              {chapterSourcePick.options.map(({ group, chapter }) => (
                <button key={group.source?.key} onClick={() => {
                  setChapterSourcePick(null);
                  openSourceChapter(group, chapter);
                }} className="w-full flex items-center gap-3 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2.5 text-right hover:border-primary/50">
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-black text-white">{group.source?.name}</span>
                    <span className="block text-[10px] text-white/45">{chapter?.label || 'الفصل المطلوب'}</span>
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${group.source?.lang === 'ar' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/60'}`}>
                    {group.source?.lang === 'ar' ? 'عربي' : 'EN'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

function InfiniteSentinel({ onHit }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new IntersectionObserver((es) => { if (es[0].isIntersecting) onHit(); }, { rootMargin: '700px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [onHit]);
  return <div ref={ref} className="h-6" />;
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