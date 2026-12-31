import { genreNameIn } from '@/lib/genres';
import { scopedMigrate } from '@/lib/accountScope';
import TopShade from '@/components/work/TopShade';
import { useMemo, useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import RateWork from '../components/rating/RateWork';
import LibraryButton from '../components/LibraryButton';
import ImageViewer from '../components/ImageViewer';
import RelatedSections from '../components/RelatedSections';
import { findMangaDexForMal, getMangaDexChaptersFull, getChapterPages, prefetchChapterPages, warmChapterPages, mangaTitles } from '../lib/mangadex';
import { getContinue, removeContinue, saveContinue, ensureContinue, getContinueFor } from '../lib/continueStore';
import { useParams, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { typeLabelAr, normalizeWorkType } from '../lib/workKind';
import { seasonName } from '../lib/seasonName';
import PlaybackUnavailable from '../components/work/PlaybackUnavailable';
import OverlayBoundary, { OverlayLoading } from '../components/OverlayBoundary';
import { toast } from '@/components/ui/use-toast';
import { addToActivityLog } from './ActivityLog';
import { getPreview } from '../lib/prefetch';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { motion } from 'framer-motion';
import {
  ArrowRight, Star, Heart, Bell,
  Info, Film, Users,
  BookOpen, ChevronDown, ChevronUp, AlertCircle, Share2, Images,
  PlayCircle, CalendarDays, Clapperboard,
  Clock3, Hash, ShieldHalf, Trophy, MessageCircle, Tag
} from 'lucide-react';
import { addItem, updateItem, deleteItem, toggleFavorite, getSection, addNotification, isNotifEnabled, toggleNotifEnabled, isFavorite, useLibraryVersion } from '../lib/storage';
import { getWorkNotifState, isComingSoon, isAiringNow } from '../lib/workState';
import { getBestImage } from '../lib/imageUtils';
import { shareWork, prepareShareCard } from '../lib/shareCard';
import { shareWorkWith } from '../lib/share';
import { useLang } from '../lib/i18n';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { isBootPath } from '../lib/bootPath';
import { isNotStarted, planStatusFor } from '../lib/smartStatus';

// Heavy, on-demand parts of the work page load as separate chunks.
const loadVideoPlayer = () => import('../components/VideoPlayer');
const loadMangaReader = () => import('../components/MangaReader');
const loadSmartSource = () => import('../components/SmartSource');
const VideoPlayer = lazy(loadVideoPlayer);
const MangaReader = lazy(loadMangaReader);
const SmartSource = lazy(loadSmartSource);
const OverlayFallback = ({ onClose }) => <OverlayLoading onClose={onClose} />;
const PlayerFallback = () => <div className="w-full aspect-video rounded-3xl shimmer" />;

/** Text + artwork for the share card of a work page. */
function buildShareOpts({ item, bundle, type, id, isAnime, t, path }) {
  const score = item.score ? `⭐ ${Number(item.score).toFixed(1)}` : '';
  const count = isAnime
    ? (item.episodes ? t('animeDetail.share.episodesCount', { n: item.episodes }) : '')
    : (item.chapters ? t('animeDetail.share.chaptersCount', { n: item.chapters }) : '');
  return {
    title: getDisplayTitle(item),
    url: `${window.location.origin}${path || `/discover/${type}/${id}`}`,
    imageUrl: bundle?.coverImage?.extraLarge || getBestImage(item.images),
    kindLabel: isAnime ? t('animeDetail.share.kindAnime') : t('animeDetail.share.kindManga'),
    meta: [score, count].filter(Boolean).join(' • '),
    genres: (item.genres || []).map((g) => g?.name || g).filter(Boolean),
    hook: isAnime ? t('animeDetail.share.hookAnime') : t('animeDetail.share.hookManga'),
  };
}
import { isBlocked, isAdultWork, sourceName } from '../lib/contentFilter';
import { jikanGet } from '../lib/jikan';
import { getDisplayTitle } from '../lib/titleSystem';
import { GENRE_COLORS } from '../lib/genreColors';
import { otherSourcesFor } from '../lib/sources';
import { findSourceChapters } from '../lib/autoSource';
import { prefetchChapter, cachedChapter, finishItem, purgeWork } from '../lib/media/silentCache';
import { prefetchAnimeEpisode, prefetchInstantSource } from '../lib/media/instantOpen';
import { chapterLang, chapterLangPref } from '../lib/chapterLang';
import { getPref, setPref } from '../lib/prefs';
import { useAuth } from '../lib/AuthContext';
import WorkStats from '../components/work/WorkStats';
import ReleaseCountdown from '@/components/media/Countdown';
import { workMoment } from '@/lib/countdown';
import WorkStatusBadge, { WorkTypeBadge } from '../components/work/WorkStatusBadge';
import CharactersTab from '../components/work/CharactersTab';
import EpisodeList from '../components/work/EpisodeList';
import TalkCard from '../components/talk/TalkCard';
import ChapterPanel from '../components/work/ChapterPanel';
import WorkTitles from '../components/work/WorkTitles';
import WorkCovers from '../components/work/WorkCovers';
import AutoRetry from '../components/AutoRetry';
import LoadFailed from '../components/media/LoadFailed';
import ReportProblem from '../components/work/ReportProblem';
import WorkPageSkeleton, { ChapterRowsSkeleton } from '../components/work/WorkPageSkeleton';
import TrailerModal from '../components/TrailerModal';
import { useFranchise, FranchiseSection, FranchiseAddDialog } from '../components/work/Franchise';
import { movieRuntime } from '@/lib/movieMeta';
import { episodeCountLabel } from '@/lib/episodeCount';
import { getWorkBundle, getWorkStaff, airedEpisodes, episodeTitles, episodeSources } from '../lib/anilistWork';
import { buildFullChapterList, resolveContinueChapter } from '../lib/chapterAvailability';
import { buildEpisodeAvailability } from '../lib/episodeAvailability';
import { getOfficialPlatformLinks } from '../lib/officialLinks';
import { getWorkCharacters } from '../lib/characters';
import { latestChapterNumber, latestChapterSource } from '../lib/chapterCount';
import { resolveWorkStatus, latestReleaseTimestamp } from '../lib/workStatus';
import { getMarks, hydrateMarks, toggleMark, setMark, markUpTo, clearMarks, MARKS_EVENT } from '../lib/readMarks';
import { orderSources, sourceChapterMap, sourceForChapter, langRank } from '../lib/sourcePick';
import { BarChart3 } from 'lucide-react';
import { buildChapterLabels, buildEpisodeLabels, hasSequelRelation, resolveSeasonNumber } from '../lib/releaseLabels';
import { useBackClose } from '@/hooks/useBackClose';

const notReleased = (s) => /^not yet (aired|published)$/i.test(String(s || ''));

const exitPlayerFullscreen = () => {
  try {
    if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
  } catch { /* ignore */ }
};
const yearOf = (iso) => (iso ? new Date(iso).getFullYear() : null);
// Demographic label, also a pure display mapping -- translated via t().
const demoLabel = (name, t) => {
  const dict = {
    Shounen: t('animeDetail.demo.shounen'), Shoujo: t('animeDetail.demo.shoujo'),
    Seinen: t('animeDetail.demo.seinen'), Josei: t('animeDetail.demo.josei'), Kids: t('animeDetail.demo.kids'),
  };
  return dict[name] || name;
};

const SOURCE_CATALOG_TTL = 10 * 60 * 1000;
const sourceCatalogCache = new Map();

const WORK_CACHE_PREFIX = 'zord_work_cache:';
const WORK_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;

function readWorkCache(type, id) {
  try {
    const key = `${WORK_CACHE_PREFIX}${type === 'manga' ? 'manga' : 'anime'}_${id}`;
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached?.item?.title && Date.now() - cached.at < WORK_CACHE_TTL) return cached.item;
  } catch { /* ignore */ }
  return null;
}

function writeWorkCache(type, id, item) {
  if (!item?.title) return;
  try {
    const key = `${WORK_CACHE_PREFIX}${type === 'manga' ? 'manga' : 'anime'}_${id}`;
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), item }));
  } catch { /* ignore */ }
}

const routeNumber = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export default function AnimeDetail({ immersive = null, cinema = false }) {
  const params = useParams();
  const type = immersive ? (immersive === 'read' ? 'manga' : 'anime') : cinema ? 'anime' : params.type;
  const id = params.id;
  const navigate = useNavigate();
  const location = useLocation();
  const isAnime = type === 'anime';
  const detailPath = cinema ? `/movies/${id}` : `/discover/${type}/${id}`;
  const { user } = useAuth();
  const { t, dir, lang } = useLang();
  const deepParams = new URLSearchParams(location.search);
  const routeEpisode = immersive === 'watch' ? routeNumber(params.episode) : null;
  const routeChapter = immersive === 'read' ? routeNumber(params.chapter) : null;
  const deepEpisode = routeEpisode ?? (routeNumber(deepParams.get('ep')) || null);
  const deepChapter = routeChapter ?? (routeNumber(deepParams.get('chapter')) ?? null);
  const coldEntry = location.state?.restoredRoute || isBootPath(`${location.pathname}${location.search}`);
  // A remembered restricted id is enough to reject a cold-start URL before the
  // network request, so the user never sits on the hidden-work screen.
  const coldHiddenWork = coldEntry && isBlocked({
    mal_id: id,
    section: type === 'manga' ? 'manga' : 'anime',
  });
  const deepEpisodeOpened = useRef(false);
  const deepChapterOpened = useRef(false);

  useEffect(() => {
    deepEpisodeOpened.current = false;
    deepChapterOpened.current = false;
  }, [id, type, deepEpisode, deepChapter]);

  // A data retry for the same work must not tear down a player that the deep
  // link already opened. Only a real work change closes it.
  useEffect(() => {
    setSourceOpen(null);
  }, [id, type]);


  // Back/close from /read or /watch must tear down the overlay even when the
  // browser restored the detail page without remounting this component.
  const wasImmersive = useRef(!!immersive);
  useEffect(() => {
    if (wasImmersive.current && !immersive) {
      setReaderOpen(false);
      setReaderPages([]);
      setReaderError(null);
      setSourceOpen(null);
    }
    wasImmersive.current = !!immersive;
  }, [immersive]);

  useScrollRestoration(`detail_${type}_${id}`);


  // Auth can resolve after the first render; the owner account must switch to
  // Arabic sources even when the stored preference was English/auto.
  useEffect(() => {
    const next = chapterLang();
    setChLang(prev => (prev === next ? prev : next));
  }, [user?.email]);

  // Re-render whenever the library changes anywhere (another tab/page, the
  // franchise strip below, a bulk edit) so this page's own "in library"
  // badge, notify-eligibility and status picker never lag behind.
  const libVersion = useLibraryVersion();
  const [item, setItem]                     = useState(null);
  const [blocked, setBlocked]               = useState(false);
  const [characters, setCharacters]         = useState([]);
  const [staff, setStaff]                   = useState([]);
  const [loading, setLoading]               = useState(true);
  const [isFav, setIsFav]                   = useState(() => isFavorite(`mal_${id}`, type));
  const [notifOn, setNotifOn]               = useState(() => isNotifEnabled(`mal_${id}`, type));
  const [copied, setCopied]                 = useState(false);
  const copyTimer = useRef(null);
  const [arabicSynopsis, setArabicSynopsis] = useState(null);
  const [translating, setTranslating]       = useState(() => lang === 'ar');
  const [showOriginal, setShowOriginal]     = useState(false);

  // Start the Arabic summary immediately, in parallel with the work request,
  // instead of waiting for the English synopsis to arrive first. Cached text
  // paints on the first frame; a cold cache shows an Arabic skeleton, never the
  // English text.
  useEffect(() => {
    let on = true;
    if (lang !== 'ar') {
      setArabicSynopsis(null);
      setTranslating(false);
      return undefined;
    }
    const cached = cachedSynopsisAr(type, id);
    if (cached) {
      setArabicSynopsis(cached);
      setTranslating(false);
      return undefined;
    }
    setArabicSynopsis(null);
    setTranslating(true);
    getSynopsisAr(type, id)
      .then((ar) => { if (on && ar) setArabicSynopsis(ar); })
      .catch(() => {})
      .finally(() => { if (on) setTranslating(false); });
    return () => { on = false; };
  }, [type, id, lang]);

  const [activeTab, setActiveTab]           = useState(deepEpisode ? 'episodes' : deepChapter !== null ? 'chapters' : (location.state?.autoTab || 'overview'));
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [imageViewerStart, setImageViewerStart] = useState(0);
  const [coversOpen, setCoversOpen] = useState(false);
  const [bundle, setBundle]                 = useState(null);   // AniList: latest cover, counts, trailer, titles
  const [trailerOpen, setTrailerOpen]        = useState(false);
  const isMovie = isAnime && (item?.type === 'Movie' || bundle?.format === 'MOVIE');

  useEffect(() => {
    if (cinema && isMovie && activeTab === 'episodes') setActiveTab('overview');
  }, [cinema, isMovie, activeTab]);

  useEffect(() => {
    if (!cinema && !immersive && isMovie) navigate(`/movies/${id}`, { replace: true });
  }, [cinema, immersive, isMovie, id, navigate]);
  const [pictures, setPictures]             = useState([]);     // all official pictures (newest first)
  const [latestCh, setLatestCh]             = useState(0);      // true latest chapter number
  const [comixInfo, setComixInfo]           = useState(null);   // newest Comix chapter: number, page, status, date
  const [seasonNumber, setSeasonNumber]     = useState(null);   // anime season number (for finale labels)
  const [marks, setMarksState]              = useState(() => getMarks(type, id));
  const [franchiseAsk, setFranchiseAsk]     = useState(null);   // status just chosen → popup
  const [curEp, setCurEp]                   = useState(deepEpisode || 1);
  const [requestedEp, setRequestedEp]       = useState(deepEpisode ? { ep: deepEpisode, n: Date.now() } : null);
  const franchise = useFranchise(type, id);
  const [relations, setRelations]           = useState([]);
  const [retryKey, setRetryKey]             = useState(0);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  // ── Manga reader state ──────────────────────────────────────────────────────
  const [, setMdxId]                   = useState(null);      // MangaDex UUID
  const [mdxTitle, setMdxTitle]             = useState('');        // MangaDex's popular English title
  const [mdxChapters, setMdxChapters]       = useState([]);
  const [mdxStatus, setMdxStatus]           = useState(null);     // MangaDex: ongoing / completed / hiatus / cancelled
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError]   = useState(null);
  const [officialLinks, setOfficialLinks] = useState([]);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  // Chapter language: chosen inside the reader / Settings; "auto" follows the app language.
  const [chLang, setChLang] = useState(chapterLang);
  const [startPage, setStartPage] = useState(0);
  const [startRatio, setStartRatio] = useState(0);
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
    setActiveTab(deepEpisode ? 'episodes' : deepChapter !== null ? 'chapters' : (location.state?.autoTab || 'overview'));
    setCharacters([]);
    setStaff([]);
    setSynopsisExpanded(false);
    setIsFav(isFavorite(`mal_${id}`, type));
    setNotifOn(isNotifEnabled(`mal_${id}`, type));
    setShowOriginal(false);
    setReaderOpen(false);
    setCurrentChapterIdx(0);
    setRelations([]);
    setMdxId(null);
    setMdxTitle('');
    setMdxChapters([]);
    setChaptersError(null);

    const endpoint = isAnime
      ? `/anime/${id}`
      : `/manga/${id}`;
    setBlocked(false);

    // Paint instantly from the last visit or the tapped card, then replace
    // with the full record. This keeps a work page usable when Jikan/AniList
    // are briefly rate-limited or offline.
    const cachedWork = readWorkCache(type, id);
    if (cachedWork && !isBlocked(cachedWork)) { setItem(cachedWork); setLoading(false); }
    const preview = getPreview(type, id);
    if (!cachedWork && preview && !isBlocked(preview)) { setItem(preview); setLoading(false); }

    // A detail page must never sit on the black skeleton forever: if neither
    // Jikan nor the AniList backup answers, show the retry screen instead.
    let settled = false;
    const watchdog = setTimeout(() => { if (!settled) setLoading(false); }, 12000);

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
        writeWorkCache(type, id, data);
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
        if (isAnime && data?.type === 'Movie') {
          jikanGet(`/anime/${id}/staff`)
            .then(j => {
              const rows = (j?.data || []).slice(0, 8);
              if (rows.length) setStaff(rows);
              else return getWorkStaff('anime', id).then(setStaff);
              return null;
            })
            .catch(() => getWorkStaff('anime', id).then(setStaff).catch(() => {}));
        }
        jikanGet(`/${type}/${id}/relations`).then(j => setRelations(Array.isArray(j?.data) ? j.data : [])).catch(() => {});


        // ── MangaDex lookup for manga ──────────────────────────────────────────
        // Not released yet: never download or search for chapters, just say so.
        if (!isAnime && data?.title && !notReleased(data.status)) loadChapters(data);
      })
      .catch(async () => {
        settled = true;
        clearTimeout(watchdog);
        // Jikan and its AniList backup can both be unavailable for a moment.
        // Keep the work page usable from the device cache or the AniList
        // bundle instead of showing a dead-end error screen.
        const cached = readWorkCache(type, id);
        if (cached && !isBlocked(cached)) { setItem(cached); setLoading(false); return; }
        const b = await getWorkBundle(type, id, { allowStale: true }).catch(() => null);
        if (b && isBlocked({ mal_id: id, section: type, format: b.format, isAdult: b.isAdult, genres: b.genres })) { setBlocked(true); setLoading(false); return; }
        if (b?.title) {
          const cover = b.coverImage?.extraLarge || b.coverImage?.large || '';
          setItem({
            mal_id: Number(id), format: b.format || null,
            type: isAnime ? (normalizeWorkType({ format: b.format }, 'anime') || 'TV') : 'Manga',
            title: b.title?.english || b.title?.romaji || b.title?.native || '',
            title_english: b.title?.english || null,
            title_romaji: b.title?.romaji || null,
            title_japanese: b.title?.native || null,
            title_synonyms: b.synonyms || [],
            images: { jpg: { large_image_url: cover, image_url: cover } },
            synopsis: null, isAdult: b.isAdult === true, genres: (b.genres || []).map((name) => ({ name })), status: b.status || null,
            episodes: b.episodes || null, chapters: b.chapters || null,
            score: b.averageScore ? b.averageScore / 10 : null,
          });
        }
        setLoading(false);
      });

    return () => { settled = true; clearTimeout(watchdog); };

  }, [id, type, isAnime, retryKey]);

  // ── AniList bundle, official pictures, true chapter count, read marks ──────
  useEffect(() => {
    let on = true;
    setBundle(null); setPictures([]); setLatestCh(0); setMdxStatus(null); setMarksState(getMarks(type, id)); setCurEp(1);
    getWorkBundle(type, id).then(b => { if (on) setBundle(b); }).catch(() => {});
    jikanGet(`/${type}/${id}/pictures`).then(j => {
      if (!on) return;
      const urls = (Array.isArray(j?.data) ? j.data : []).map(p => p?.jpg?.large_image_url || p?.webp?.large_image_url || p?.jpg?.image_url).filter(Boolean);
      setPictures(urls.reverse()); // MyAnimeList lists the oldest first
    }).catch(() => {});
    const refreshBundle = () => {
      if (document.visibilityState !== 'visible') return;
      getWorkBundle(type, id, { fresh: true }).then(b => { if (on && b) setBundle(b); }).catch(() => {});
    };
    const timer = setInterval(refreshBundle, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshBundle);
    window.addEventListener('focus', refreshBundle);
    const onMarks = (e) => { if (!e.detail || (e.detail.type === type && String(e.detail.malId) === String(id))) setMarksState(getMarks(type, id)); };
    window.addEventListener(MARKS_EVENT, onMarks);
    hydrateMarks(type, id).catch(() => {});
    return () => {
      on = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshBundle);
      window.removeEventListener('focus', refreshBundle);
      window.removeEventListener(MARKS_EVENT, onMarks);
    };
  }, [type, id]);

  const sourceTitles = useMemo(() => [...new Set([
    item?.title, item?.title_english, item?.title_romaji,
    ...(Array.isArray(item?.title_synonyms) ? item.title_synonyms : []),
    ...(Array.isArray(bundle?.synonyms) ? bundle.synonyms : []),
    getDisplayTitle(item || {}, { mangaDexTitle: mdxTitle }), item?.title_japanese,
  ].filter(Boolean))], [item, bundle, mdxTitle]);

  // Merge AniList's authoritative titles into the MAL record before display,
  // so a Chinese/Korean work always shows its English/popular name while the
  // MAL title stays available as an alternate.
  const titleItem = useMemo(() => (item ? {
    ...item,
    title: bundle?.title?.romaji || item.title,
    title_english: bundle?.title?.english || item.title_english,
    title_romaji: bundle?.title?.romaji || item.title_romaji,
    title_japanese: bundle?.title?.native || item.title_japanese,
    title_synonyms: [...new Set([...(item.title_synonyms || []), ...(bundle?.synonyms || [])])],
    countryOfOrigin: bundle?.countryOfOrigin || item.countryOfOrigin || item._country,
    format: bundle?.format || item.format || null,
    type: bundle?.type === 'MANGA'
      ? (bundle?.countryOfOrigin === 'KR' ? 'Manhwa' : ['CN', 'TW'].includes(bundle?.countryOfOrigin) ? 'Manhua' : item.type)
      : (normalizeWorkType({ type: item.type, format: bundle?.format || item.format }, 'anime') || item.type),
  } : item), [item, bundle]);

  useEffect(() => {
    let on = true;
    setSeasonNumber(null);
    if (!isAnime || !bundle) return () => { on = false; };
    resolveSeasonNumber(bundle).then(n => { if (on) setSeasonNumber(n); }).catch(() => {});
    return () => { on = false; };
  }, [isAnime, bundle]);

  useEffect(() => {
    if (isAnime || !item?.title || notReleased(item.status)) return;
    let on = true;
    const year = item.published?.from ? new Date(item.published.from).getFullYear() : null;
    const titles = [item.title_english, item.title, ...(item.title_synonyms || [])].filter(Boolean);
    latestChapterNumber({ malId: id, titles, year, anilistCount: bundle?.chapters || item.chapters || 0 })
      .then(n => { if (on) setLatestCh(n); }).catch(() => {});
    latestChapterSource({ titles, year })
      .then(src => { if (on && src?.url) setComixInfo(src); }).catch(() => {});
    return () => { on = false; };
  }, [isAnime, id, item?.title, bundle?.chapters]);  

  // ── MangaDex chapters (Arabic + English) ───────────────────────────────────
  const chaptersFor = useRef(null);
  const loadChapters = useCallback((work, { silent = false } = {}) => {
    if (!silent) setLoadingChapters(true);
    if (!silent) setChaptersError(null);
    const current = () => chaptersFor.current === id;
    chaptersFor.current = id;
    const titles = [work.title, work.title_english, ...(work.title_synonyms || []), work.title_japanese];
    findMangaDexForMal(id, titles)
      .then(match => {
        // Not on MangaDex: the numbered list and the official links still show.
        if (!match || !current()) return [];
        setMdxId(match.id);
        setMdxTitle(mangaTitles(match.attributes).primary);
        setMdxStatus(match?.attributes?.status || null);
        // MangaDex publishes the official last chapter even when it has no
        // upload for every number. Use it as a floor for the complete list.
        const last = Number(match?.attributes?.lastChapter);
        if (Number.isFinite(last) && last > 0) {
          setLatestCh(prev => Math.max(Number(prev) || 0, last));
        }
        return getMangaDexChaptersFull(match, (first) => { if (current()) { setMdxChapters((prev) => (prev.length > first.length ? prev : first)); if (!silent) setLoadingChapters(false); } });
      })
      .then(chapters => { if (current()) { setMdxChapters(chapters); setChaptersError(null); } })
      .catch(err => { if (!silent && current()) setChaptersError(err.message || t('animeDetail.chapters.loadFailed')); })
      .finally(() => { if (!silent && current()) setLoadingChapters(false); });
  }, [id]);

  // New chapters can appear while the page stays open. Refresh silently on a
  // timer and whenever the tab becomes visible again; never replace the list
  // with a spinner or an error once the reader is already browsing it.
  useEffect(() => {
    if (isAnime || !item?.title || notReleased(item.status)) return undefined;
    // One Comix read a minute for the work on screen — cheap enough to call the
    // newest chapter current. The chapter list and the slower sources move far
    // less often, so they keep a five-minute beat instead of being hammered.
    let ticks = 0;
    const readComix = () => latestChapterSource({
      titles: [item.title_english, item.title, ...(item.title_synonyms || [])].filter(Boolean),
      year: item.published?.from ? new Date(item.published.from).getFullYear() : null,
      fresh: true,
    }).then((src) => {
      if (!src) return;
      setComixInfo(src);
      setLatestCh((prev) => Math.max(prev || 0, Number(src.number) || 0));
    }).catch(() => {});

    const slowSources = () => {
      loadChapters(item, { silent: true });
      latestChapterNumber({
        malId: id,
        titles: [item.title_english, item.title, ...(item.title_synonyms || [])],
        year: item.published?.from ? new Date(item.published.from).getFullYear() : null,
        anilistCount: bundle?.chapters || item.chapters || 0,
        fresh: true,
      }).then(n => setLatestCh(prev => Math.max(prev || 0, n || 0))).catch(() => {});
    };

    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      ticks += 1;
      readComix();
      if (ticks % 5 === 1) slowSources();
    };
    const timer = setInterval(refresh, 60 * 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [isAnime, item, bundle?.chapters, id, loadChapters]);

  // ── Source catalogue: chapters/episodes exactly as the source sites list them ──
  // Not released yet: never search public sources, just say so.
  useEffect(() => {
    if (!item?.title || notReleased(item.status)) return;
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
    setSourceStatus(t('animeDetail.chapters.preparingList'));
    findSourceChapters({
      sources: otherSourcesFor(isAnime ? 'anime' : 'manga'),
      title: getDisplayTitle(titleItem),
      titles: sourceTitles,
      kind: isAnime ? 'anime' : 'manga',
      signal: ctrl.signal,
      onStatus: (message) => { if (on && !ctrl.signal.aborted) setSourceStatus(message); },
      onGroup: (group) => {
        if (!on) return;
        setSourceGroups((prev) => {
          const next = [...prev.filter((g) => g.source.key !== group.source.key), group];
          // Keep the live-fetch display order consistent with the rest of the
          // page: the account's preferred language first, then each source's
          // own priority -- not raw priority alone, which ignored chLang.
          return next.sort((a, b) => (
            langRank(a.source?.lang, chLang) - langRank(b.source?.lang, chLang)
            || (a.source?.priority || 99) - (b.source?.priority || 99)
          ));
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
  }, [isAnime, id, item?.title, sourceTitles, sourceRetryKey, deepChapter]);

  // Public-source chapters keyed by number, ordered by the user's reading language.
  const animeSourceMap = useMemo(() => sourceChapterMap(sourceGroups, chLang, false), [sourceGroups, chLang]);
  const mangaSourceMap = useMemo(() => sourceChapterMap(sourceGroups, chLang, false), [sourceGroups, chLang]);
  useEffect(() => {
    window.__zordSourceGroups = sourceGroups.map(g => ({
      name: g.source?.name, lang: g.source?.lang, chapters: g.chapters?.length, work: g.work?.url,
    }));
  }, [sourceGroups]);

  // A readable MangaDex chapter in another language must not hide the source
  // edition in the language the reader actually selected -- but only when
  // that source edition is actually IN the selected language. Since the
  // fallback lookup itself can now also return a non-preferred-language
  // match (so a chapter missing entirely from the preferred language still
  // opens instead of looking unavailable), a readable MangaDex chapter must
  // stay the default whenever the "fallback" isn't actually any closer to
  // the preferred language than MangaDex already is.
  const shouldOpenSource = (chapter, src) => Boolean(src) && (
    !chapter?.pages
    || Boolean(chapter?.externalUrl)
    || (chapter?.lang !== chLang && src.group?.source?.lang === chLang)
  );

  // One entry per chapter number, oldest → newest. Every number in the
  // official run stays in the list: a chapter with no in-app upload becomes an
  // explicit "official link" or "not available yet" row, never a silent gap.
  const chapterStats = useMemo(() => {
    const sourceRows = [];
    for (const [n, source] of mangaSourceMap) {
      sourceRows.push({
        id: `src-${source.group.source.key}-${n}`, chapter: String(n), num: Number(n), title: '',
        pages: 0, externalUrl: null, gap: false, sourceGroup: source.group, sourceChapter: source.chapter,
      });
    }
    const sourceNums = [...mangaSourceMap.keys()];
    const maxNum = Math.max(0, Number(bundle?.chapters) || 0, Number(item?.chapters) || 0, latestCh || 0, ...sourceNums);
    return buildFullChapterList({
      chapters: [...mdxChapters, ...sourceRows],
      maxChapter: maxNum,
      preferredLang: chLang,
    });
  }, [mdxChapters, chLang, bundle?.chapters, item?.chapters, latestCh, mangaSourceMap]);
  const readingList = chapterStats.list;
  const missingChapterCount = chapterStats.missing;

  const episodeIntentTimer = useRef(null);
  const chapterIntentTimer = useRef(null);

  const prefetchEpisodeSource = useCallback((n) => {
    const ep = Number(n);
    if (!Number.isFinite(ep) || ep < 1) return;
    clearTimeout(episodeIntentTimer.current);
    episodeIntentTimer.current = setTimeout(() => {
      const sources = orderSources(otherSourcesFor('anime'), chLang);
      const match = animeSourceMap.get(ep);
      const known = match ? [...(match.group.chapters || [])].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9)) : [];
      prefetchAnimeEpisode({
        malId: id,
        episode: ep,
        source: sources.find((src) => src.key === 'anime4up') || null,
        knownChapters: known,
        preferLang: chLang,
      }).then((fast) => {
        if (fast) return;
        prefetchInstantSource({
          sources,
          title: getDisplayTitle(titleItem),
          titles: sourceTitles,
          kind: 'anime',
          target: ep,
          malId: String(id),
          knownChapters: known,
          preferLang: chLang,
        });
      });
    }, 120);
  }, [animeSourceMap, chLang, id, sourceTitles, titleItem]);

  const prefetchChapterSource = useCallback((chapter) => {
    if (!chapter) return;
    clearTimeout(chapterIntentTimer.current);
    chapterIntentTimer.current = setTimeout(() => {
      const target = Number(chapter.num ?? chapter.chapter);
      if (chapter.pages && !chapter.externalUrl && chapter.id) {
        const saver = getPref('dataSaver', false) === true;
        prefetchChapterPages(chapter.id, saver).then((pages) => warmChapterPages(pages, 2));
        return;
      }
      if (!sourceGroups.length || !Number.isFinite(target)) return;
      const match = sourceForChapter(sourceGroups, target, chLang, false);
      if (!match) return;
      prefetchInstantSource({
        sources: orderSources(otherSourcesFor('manga'), chLang),
        title: getDisplayTitle(titleItem),
        titles: sourceTitles,
        kind: 'manga',
        target,
        malId: String(id),
        knownChapters: [...(match.group.chapters || [])].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9)),
        preferLang: chLang,
      });
    }, 120);
  }, [chLang, id, sourceGroups, sourceTitles, titleItem]);

  useEffect(() => () => {
    clearTimeout(episodeIntentTimer.current);
    clearTimeout(chapterIntentTimer.current);
  }, []);

  // Warm the player/reader chunk before the first tap so opening an episode or
  // chapter never waits on a lazy import.
  useEffect(() => {
    loadSmartSource().catch(() => {});
    if (isAnime) loadVideoPlayer().catch(() => {});
  }, [id, isAnime]);

  useEffect(() => {
    if (!isAnime || !item || notReleased(item.status)) return;
    const cont = getContinueFor('anime', String(id));
    const target = Number(deepEpisode || curEp || cont?.number || 1);
    if (Number.isFinite(target) && target > 0) prefetchEpisodeSource(target);
  }, [curEp, deepEpisode, id, isAnime, item?.status, prefetchEpisodeSource]);

  useEffect(() => {
    if (isAnime || !item || !readingList.length || notReleased(item.status)) return;
    const cont = getContinueFor('manga', String(id));
    const wanted = Number(cont?.number);
    let idx = Number.isFinite(wanted)
      ? readingList.findIndex((chapter) => Number(chapter.num ?? chapter.chapter) === wanted)
      : -1;
    if (idx < 0) idx = readingList.findIndex((chapter) => !chapter.gap && chapter.pages);
    if (idx < 0) idx = 0;
    prefetchChapterSource(readingList[idx]);
  }, [id, isAnime, item?.status, prefetchChapterSource, readingList]);


  const lastChapterReleaseAt = useMemo(() => latestReleaseTimestamp(mdxChapters), [mdxChapters]);
  const workStatus = useMemo(() => resolveWorkStatus({
    type, item, bundle, mangaDexStatus: mdxStatus, lastReleaseAt: lastChapterReleaseAt,
  }), [type, item, bundle, mdxStatus, lastChapterReleaseAt]);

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
    setPref('chLang', lang);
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
    const ep = Number(n);
    if (!Number.isFinite(ep) || ep < 1) return;
    // Play inside the app player. Entering browser fullscreen is the viewer's
    // choice from the player controls, not a side effect of picking an episode.
    // Start downloading the player before the route state is committed, so a
    // tap never leaves the old screen behind.
    loadVideoPlayer().catch(() => {});
    loadSmartSource().catch(() => {});
    const match = animeSourceMap.get(ep);
    const ordered = orderSources(otherSourcesFor('anime'), chLang);
    const sources = match?.group?.source
      ? [match.group.source, ...ordered.filter(s => s.key !== match.group.source.key)]
      : ordered;
    // Mount the overlay before any library/route work. A storage failure or a
    // route transition must never swallow the tap and leave the detail page
    // looking as if nothing happened.
    setSourceOpen({
      source: match?.group?.source || null,
      sources,
      target: ep,
      chapterUrl: match?.chapter?.url || '',
      chapters: match ? [...(match.group.chapters || [])].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9)) : [],
    });
    setCurEp(ep);
    setRequestedEp({ ep, n: Date.now() });
    try {
      if (immersive) {
        const nextPath = `/watch/${id}/${encodeURIComponent(String(ep))}`;
        if (window.location.pathname !== nextPath) window.history.replaceState(window.history.state, '', nextPath);
      } else {
        // Stay on the work page: the episode opens in the inline player. The
        // query keeps a reload on the same episode without a full-screen route.
        const url = new URL(window.location.href);
        url.searchParams.set('ep', String(ep));
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      }
      ensureContinue({
        type: 'anime', malId: String(id), title: getDisplayTitle(item || {}),
        imageUrl: getBestImage(item?.images), unit: 'episode', number: ep, time: 0,
        duration: item?.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60,
        episodesTotal: item?.episodes || undefined,
      });
      // Starting an episode is the library's "Watching" signal. Existing
      // planned/coming-soon entries move to Watching; completed entries stay
      // completed so replaying an old episode does not reset progress.
      if (isAnime && item) {
        const existing = getSection('anime').find(i => String(i.malId) === String(id));
        if (!existing) {
          addItem('anime', {
            title: getDisplayTitle(item), type: item.type || 'تلفاز', score: item.score || null,
            imageUrl: getBestImage(item.images), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
            rating: item.rating || null, isAdult: isAdultWork(item), status: 'يشاهد حالياً', notes: '',
            episodes: item.episodes || null, malId: String(id), airingStatus: item.status || null,
            releaseDate: item.aired?.from || null,
          });
        } else if (['مشاهدة لاحقاً', 'قريباً'].includes(existing.status)) {
          updateItem('anime', existing.id, { status: 'يشاهد حالياً' });
        }
      }
    } catch { /* the player is already open; library sync is best-effort */ }
  }, [animeSourceMap, chLang, id, navigate, immersive, isAnime, item]);

  useEffect(() => {
    if (!sourceOpen) exitPlayerFullscreen();
  }, [sourceOpen]);

  // The inline player only lives in the anime Episodes tab. Leaving the tab
  // must stop playback instead of falling back to the full-screen overlay.
  useEffect(() => {
    if (!immersive && activeTab !== 'episodes' && sourceOpen) setSourceOpen(null);
  }, [activeTab, immersive, sourceOpen]);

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
    const match = Number.isFinite(wanted) ? sourceForChapter(sourceGroups, wanted, chLang, false) : null;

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
  const comixUrl = comixInfo?.url || '';

  const waitingChapter = useRef(null);
  const officialUrl = isAnime ? '' : (officialLinks[0]?.url || '');
  const openChapter = useCallback(async (idx, page = 0, forceMdx = false, scrollRatio = 0) => {
    const chapter = readingList[idx];
    if (!chapter) return;
    setStartRatio(scrollRatio || 0);
    const routeChapterNumber = chapter.chapter ?? chapter.num;
    if (routeChapterNumber != null && routeChapterNumber !== '') {
      const nextPath = `/read/${id}/${encodeURIComponent(String(routeChapterNumber))}`;
      if (window.location.pathname !== nextPath) {
        if (immersive) window.history.replaceState(window.history.state, '', nextPath);
        else navigate(nextPath, { state: { fromWork: true } });
      }
    }
    ensureContinue({
      type: 'manga', malId: String(id), title: getDisplayTitle(item || {}),
      imageUrl: getBestImage(item?.images), unit: 'chapter',
      number: chapter.chapter ?? chapter.num, page: 0, pages: chapter.pages || 1,
      chaptersTotal: readingList.length || undefined,
    });
    const sourceMatch = Number.isFinite(Number(chapter.num ?? chapter.chapter))
      ? sourceForChapter(sourceGroups, chapter.num ?? chapter.chapter, chLang, false)
      : null;
    if (!forceMdx && sourceMatch && shouldOpenSource(chapter, sourceMatch)) {
      openSourceChapter(sourceMatch.group, sourceMatch.chapter);
      return;
    }
    const officialChapterUrl = chapter.externalUrl || chapter.officialUrl || null;
    if (officialChapterUrl) {
      setCurrentChapterIdx(idx);
      setReaderActive(idx);
      setReaderLang(chapter.lang || chLang);
      setReaderExternal(officialChapterUrl);
      setReaderOpen(true);
      setReaderLoading(false);
      setReaderPages([]);
      setReaderError(t('animeDetail.reader.officialOnly'));
      return;
    }
    // No readable MangaDex pages: use the source catalogue for this number.
    if (chapter.gap || !chapter.pages) {
      // Sources are still answering: wait for them instead of giving up.
      if (!sourcesReady && !sourceMatch) {
        waitingChapter.current = idx;
        setCurrentChapterIdx(idx);
        setReaderActive(idx);
        setReaderExternal(null);
        setReaderPages([]);
        setReaderError(null);
        setReaderLoading(true);
        setReaderOpen(true);
        return;
      }
      setCurrentChapterIdx(idx);
      setReaderActive(idx);
      if (openSourceFallback(chapter)) return;
      if (!officialUrl && comixUrl) { window.open(comixUrl, '_blank', 'noopener,noreferrer'); return; }
      setReaderLang(chapter.lang || chLang);
      setReaderExternal(officialUrl || null);
      setReaderOpen(true);
      setReaderLoading(false);
      setReaderPages([]);
      setReaderError(t('animeDetail.reader.unavailable'));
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
    const saver = getPref('dataSaver', false) === true;
    // Quietly get the NEXT chapter ready while this one is read ("يقرأ حالياً" only).
    const next = readingList[idx + 1];
    if (next && next.pages && !next.externalUrl) {
      prefetchChapter(id, next.num, next.id, getDisplayTitle(item || {}));
      prefetchChapterPages(next.id, saver).then((urls) => warmChapterPages(urls, 2));
    }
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
      const pages = await getChapterPages(chapter.id, saver);
      if (req !== readerReqRef.current) return;
      if (!pages.length) {
        if (openSourceFallback(chapter)) return;
        throw new Error(t('animeDetail.reader.unavailable'));
      }
      setStartPage(toPage(pages.length));
      setReaderPages(pages);
      warmChapterPages(pages, 2);
    } catch (err) {
      if (req !== readerReqRef.current) return;
      if (openSourceFallback(chapter)) return;
      setReaderError(err.message || t('animeDetail.reader.loadFailed'));
    } finally {
      setReaderLoading(false);
    }
  }, [readingList, id, item, openSourceFallback, sourceGroups, chLang, openSourceChapter, navigate, immersive, comixUrl, officialUrl, sourcesReady]);

  useEffect(() => {
    const idx = waitingChapter.current;
    if (idx === null) return;
    if (!readerOpen) { waitingChapter.current = null; return; }
    const chapter = readingList[idx];
    const arrived = chapter && sourceForChapter(sourceGroups, chapter.num ?? chapter.chapter, chLang, false);
    if (!sourcesReady && !arrived) return;
    waitingChapter.current = null;
    setReaderLoading(false);
    openChapter(idx);
  }, [sourcesReady, sourceGroups, readerOpen, readingList, chLang, openChapter]);

  useEffect(() => {
    if (isAnime || deepChapter === null || deepChapterOpened.current || !readingList.length || sourceLoading || !sourcesReady) return;
    const idx = readingList.findIndex((c) => String(c.num ?? c.chapter) === String(deepChapter));
    if (idx < 0) return;
    const chapter = readingList[idx];
    const src = sourceForChapter(sourceGroups, deepChapter, chLang, false);
    deepChapterOpened.current = true;
    setActiveTab('chapters');
    let savedPage = 0;
    let savedRatio = 0;
    try {
      const r = JSON.parse(localStorage.getItem(scopedMigrate('zord_reader_resume')) || 'null');
      if (r && String(r.id) === String(id) && String(r.num) === String(chapter.num)) {
        savedPage = r.page || 0;
        savedRatio = r.ratio || 0;
      }
    } catch { /* ignore */ }
    if (shouldOpenSource(chapter, src)) openSourceChapter(src.group, src.chapter);
    else openChapter(idx, savedPage, false, savedRatio);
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
      const saver = getPref('dataSaver', false) === true;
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
  }, [readingList]);
  const onPrimary = () => {
    if (isAnime) {
      if (!isMovie) setActiveTab('episodes');
      openEpisode(contAll?.number != null ? contAll.number : 1);
      return;
    }
    setActiveTab('chapters');
    if (readingList.length) { pendingCont.current = true; setTimeout(() => { pendingCont.current = false; const c = getContinueFor('manga', String(id)); const i = c ? readingList.findIndex(x => x.id === c.chapterId || (x.chapter != null && String(x.chapter) === String(c.number))) : -1; openChapter(i >= 0 ? i : Math.max(0, readingList.findIndex(x => !x.gap && x.pages)), i >= 0 ? (c.page || 0) : 0); }, 0); }
    else setSourceOpen({ sources: [], target: null, chapterUrl: '' });
  };

  // The work page is usually right behind the player or reader: step back to it
  // instead of putting a second copy of it on top, which made back need two presses.
  const fromWork = !!location.state?.fromWork;
  const leaveImmersive = useCallback(() => {
    if (fromWork) navigate(-1);
    else navigate(detailPath, { replace: true });
  }, [fromWork, detailPath, navigate]);

  const closeReader = useCallback(() => {
    readerReqRef.current++;
    readerRevokeRef.current?.();
    readerRevokeRef.current = null;
    if (!readerFinishedRef.current) purgeWork('manga', id);
    setReaderOpen(false); setReaderPages([]); setReaderError(null);
    try { localStorage.removeItem(scopedMigrate('zord_reader_resume')); } catch { /* ignore */ }
    if (immersive) leaveImmersive();
  }, [id, immersive, leaveImmersive]);

  // On /read and /watch the page itself is the entry back removes. Elsewhere the
  // reader and the full-screen source are windows over the work page.
  useBackClose(readerOpen && !immersive, closeReader);
  const inPage = isAnime && activeTab === 'episodes' && (sourceOpen?.sources?.length || sourceOpen?.source);
  useBackClose(sourceOpen && !inPage && !immersive, () => setSourceOpen(null));
  // Leaving the reader with the phone's back button is a real exit too; without
  // this the work page took it for a reload and opened the chapter again.
  useEffect(() => (immersive === 'read' ? () => {
    try { localStorage.removeItem(scopedMigrate('zord_reader_resume')); } catch { /* ignore */ }
  } : undefined), [immersive]);

  // If the system reloads the app while reading (leaving and coming back), reopen
  // the same chapter on the same page instead of dropping the reader.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current || readerOpen || !readingList.length || type !== 'manga') return;
    try {
      const r = JSON.parse(localStorage.getItem(scopedMigrate('zord_reader_resume')) || 'null');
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
    // Unreleased works are filed under the plan tab until they actually start,
    // so they automatically move from «قريباً» to watch/read later on release.
    const nextStatus = isNotStarted(item) ? planStatusFor({ section }) : status;
    const existing = getSection(section).find(i => i.malId === String(id));
    if (existing?.status === status) {
      deleteItem(section, existing.id);
      toast({ title: t('animeDetail.toast.removedFromList') });
      return;
    }
    if (existing) {
      updateItem(section, existing.id, { status: nextStatus });
      toast({ title: t('animeDetail.toast.statusChanged') });
    } else {
      addItem(section, {
        title: getDisplayTitle(titleItem),
        type: item.type || (isAnime ? 'تلفاز' : 'مانجا'),
        score: item.score || null,
        imageUrl: image,
        genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
        rating: item.rating || null,
        isAdult: isAdultWork(item),
        status: nextStatus, notes: '',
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
      addNotification({ message: t('animeDetail.toast.addedToList', { title: getDisplayTitle(titleItem), status: nextStatus }) });
      // Offer the rest of the series (anime ⇄ manga ⇄ movies) right away
      setFranchiseAsk(nextStatus);
    }
  };

  const handleFav = () => {
    if (!item) return;
    const next = toggleFavorite({
      id: `mal_${id}`,
      title: item.title,
      genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
      rating: item.rating || null,
      isAdult: isAdultWork(item),
      imageUrl: getBestImage(item.images),
      score: item.score,
    }, type);
    setIsFav(isFavorite(`mal_${id}`, type)); // read back the real saved state
    toast({ title: next ? t('animeDetail.toast.favoriteAdded') : t('animeDetail.toast.favoriteRemoved') });
  };

  const handleNotif = () => {
    const next = toggleNotifEnabled(`mal_${id}`, type);
    setNotifOn(next);
    toast({ title: next ? t('animeDetail.toast.notifOn') : t('animeDetail.toast.notifOff') });
  };

  // Notification eligibility — single source of truth (see lib/workState.js)
  const libItem = useMemo(
    () => ((id && type) ? getSection(type).find(i => i.malId === String(id)) : null),
    [id, type, libVersion],
  );
  // Derived straight from storage (not a separate useState) so the status
  // picker can never drift out of sync with what's actually saved -- any
  // library write anywhere re-renders this page via useLibraryVersion() above,
  // and this just reads the fresh value each time.
  const currentStatus = libItem?.status || null;
  const notifEligible = notifOn && !!libItem && getWorkNotifState(libItem).eligible;
  const workComingSoon = isComingSoon(libItem || { airingStatus: item?.status });
  const workFinished = !!libItem && !workComingSoon && !isAiringNow(libItem);

  // Long-press the title → copy it to the clipboard with a tiny "Copied" hint.
  const startCopyTitle = () => {
    copyTimer.current = setTimeout(() => {
      const txt = getDisplayTitle(titleItem) || item.title || '';
      try { navigator.clipboard?.writeText(txt); } catch {}
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }, 500);
  };
  const cancelCopyTitle = () => clearTimeout(copyTimer.current);

  // ── Render guards ───────────────────────────────────────────────────────────
  // Skeleton of the hero + tabs, so the page has shape while it loads.
  // Warm the on-demand player/reader chunks immediately. This is what keeps
  // the first tap on an episode from looking like a dead button while the
  // overlay chunk downloads.
  useEffect(() => {
    if (!item?.title) return undefined;
    const conn = navigator.connection;
    if (conn && conn.saveData) return undefined;
    const h = setTimeout(() => {
      (isAnime ? loadVideoPlayer() : loadMangaReader()).catch(() => {});
      loadSmartSource().catch(() => {});
    }, 0);
    return () => clearTimeout(h);
  }, [item?.title, isAnime]);

  // Pre-render the share card once the work is loaded, so tapping "share"
  // opens the share sheet instantly with the image attached.
  useEffect(() => {
    if (!item?.title) return undefined;
    const timer = setTimeout(() => { try { prepareShareCard(buildShareOpts({ item, bundle, type, id, isAnime, t, path: detailPath })); } catch { /* ignore */ } }, 1500);
    return () => clearTimeout(timer);
  }, [item, bundle, type, id, isAnime, t]);

  // Finale / prologue labels are computed from verified numbers only. These
  // walk the whole chapter/episode list, so keep them out of unrelated renders
  // (tab switches, library marks, scroll-driven state) on long works. They are
  // above the early returns so the hook order never changes.
  const hasSequel = useMemo(() => hasSequelRelation(bundle), [bundle]);
  const chapterTotal = Math.max(
    Number(bundle?.chapters) || 0,
    Number(item?.chapters) || 0,
    Number(latestCh) || 0,
  );
  const chapterLabels = useMemo(() => (
    !isAnime
      ? buildChapterLabels({ chapters: readingList, total: chapterTotal, status: bundle?.status || item?.status, hasSequel })
      : new Map()
  ), [isAnime, readingList, chapterTotal, bundle?.status, item?.status, hasSequel]);
  const airedCount = useMemo(() => {
    if (!isAnime) return 0;
    const scheduled = airedEpisodes(bundle, item?.status === 'Finished Airing' ? item?.episodes : 0);
    if (scheduled > 0) return scheduled;
    // A malformed/missing airing window must not make the whole episode list
    // disappear. A released work always has at least the episodes the metadata
    // knows about; a currently-airing work has at least one.
    const known = Number(bundle?.episodes) || Number(item?.episodes) || 0;
    if (known > 0 && item?.status !== 'Not yet aired') return known;
    return item?.status === 'Currently Airing' ? 1 : 0;
  }, [isAnime, bundle, item?.status, item?.episodes]);
  const episodeTotal = Number(bundle?.episodes) || Number(item?.episodes) || airedCount;
  const episodeCountText = episodeCountLabel(airedCount, episodeTotal);

  // Official platform pages only. YouTube videos are promotional trailers,
  // never episode sources; episode playback stays inside SmartSource.
  useEffect(() => {
    setOfficialLinks([]);
    if (!id) return undefined;
    let on = true;
    getOfficialPlatformLinks(id, isAnime ? 'anime' : 'manga').then((links) => { if (on) setOfficialLinks(links); }).catch(() => {});
    return () => { on = false; };
  }, [isAnime, id]);

  const episodeAvailability = useMemo(() => buildEpisodeAvailability({
    total: episodeTotal,
    platformEpisodes: episodeSources(bundle),
    platformLinks: officialLinks,
    inAppFallback: true,
  }), [episodeTotal, bundle, officialLinks]);
  const episodeLabels = useMemo(() => (
    isAnime
      ? buildEpisodeLabels({
        total: episodeTotal,
        status: bundle?.status || item?.status,
        seasonNumber,
        hasSequel,
        titles: episodeTitles(bundle),
      })
      : {}
  ), [isAnime, episodeTotal, bundle, item?.status, seasonNumber, hasSequel]);

  if (coldHiddenWork) return <Navigate to="/" replace />;

  if (loading) return <WorkPageSkeleton />;

  // AniList's own adult flag is a second opinion: MAL rates some +18 works R+.
  const bannedByAniList = !!bundle && isBlocked({ mal_id: id, section: type, format: bundle.format, isAdult: bundle.isAdult, genres: bundle.genres });

  if (blocked || bannedByAniList) {
    // A cold launch can restore the last work URL directly (browser/PWA
    // session restore) instead of going through StartPage. In that case the
    // hidden-work screen is the first thing the user sees — go home instead.
    if (coldEntry) return <Navigate to="/" replace />;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center" dir={dir}>
        <p className="text-muted-foreground">{t('animeDetail.blocked.message')}</p>
        <button onClick={() => navigate(-1)} className="text-primary text-sm">{t('animeDetail.back')}</button>
      </div>
    );
  }

  if (!item) return (
    <LoadFailed
      id={`anime-detail:${id}`}
      message={t('animeDetail.error.loadFailed')}
      onRetry={() => { setItem(null); setLoading(true); setRetryKey(k => k + 1); }}
      pending={loading}
      onBack={() => navigate(-1)}
    />
  );

  const image = bundle?.coverImage?.extraLarge || getBestImage(item.images);
  const gallery = [...new Set([image, ...pictures].filter(Boolean))];
  const studios = item.studios?.map(s => s.name) || item.authors?.map(a => a.name) || [];
  // Arabic first (cached or freshly translated), fallback to English
  const originalSynopsis = item.synopsis || String(bundle?.description || '').replace(/<[^>]+>/g, ' ') || '';
  const isArabic = lang === 'ar';
  const synopsis = isArabic
    ? (showOriginal ? originalSynopsis : (arabicSynopsis || ''))
    : originalSynopsis;
  const synopsisShort = synopsis.length > 300 && !synopsisExpanded ? synopsis.slice(0, 300) + '...' : synopsis;
  const synopsisWaitingAr = isArabic && !showOriginal && !arabicSynopsis;

  const cont = !isAnime ? getContinueFor('manga', String(id)) : null;

  // The Continue button must always do something visible. If the saved
  // chapter disappeared from the list, open the nearest usable chapter and
  // say so; if the saved chapter is official-only, open its official page.
  const openContinue = () => {
    const action = resolveContinueChapter({
      chapters: readingList,
      savedNumber: cont?.number,
      savedPage: cont?.page || 0,
    });
    if (!action.chapter) {
      toast({ title: t('animeDetail.chapters.continueFallback') });
      return;
    }
    if (action.reason === 'nearest') toast({ title: t('animeDetail.chapters.continueFallback') });
    openChapter(action.index, action.page || 0);
  };

  const TABS = [
    { key: 'overview',   label: t('animeDetail.tabs.overview'), icon: Info },
    ...(isAnime && !isMovie ? [{ key: 'episodes', label: t('animeDetail.tabs.episodes'), icon: Film }] : []),
    ...(!isAnime ? [{ key: 'chapters', label: t('animeDetail.tabs.chapters'), icon: BookOpen }] : []),
    { key: 'characters', label: t('animeDetail.tabs.characters'), icon: Users },
    { key: 'stats',      label: t('animeDetail.tabs.stats'), icon: BarChart3 },
  ];

  const currentChapter = readingList[currentChapterIdx];
  const chapterTitle = currentChapter
    ? `${getDisplayTitle(titleItem)} • ${t('animeDetail.chapterWord')} ${currentChapter.chapter || currentChapterIdx + 1}${currentChapter.title ? ' — ' + currentChapter.title : ''}`
    : '';
  const handleSourceComplete = (unit, number) => {
    if (number == null || number === '') return;
    setMark(unit, id, number, true);
    finishItem(unit, id, number);
    if (unit !== 'anime' || !isAnime) return;
    const n = Number(number);
    const lastReleased = Math.max(1, Number(airedCount) || Number(episodeTotal) || 1);
    if (n < lastReleased) {
      // The primary detail button must point at N+1 after the end card
      // (and after a reload), not back at the episode just finished.
      saveContinue({
        type: 'anime', malId: String(id), title: getDisplayTitle(item || {}),
        imageUrl: getBestImage(item?.images), unit: 'episode', number: n + 1, time: 0,
        duration: item?.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60,
        episodesTotal: episodeTotal || undefined,
      });
      return;
    }
    // Airing shows have a last *released* episode but are not complete.
    if (!workFinished) return;
    const existing = getSection('anime').find(i => String(i.malId) === String(id));
    if (existing) updateItem('anime', existing.id, { status: 'مكتمل' });
    else if (item) {
      addItem('anime', {
        title: getDisplayTitle(item), type: item.type || 'تلفاز', score: item.score || null,
        imageUrl: getBestImage(item.images), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '',
        rating: item.rating || null, isAdult: isAdultWork(item), status: 'مكتمل', notes: '',
        episodes: episodeTotal || item.episodes || null, malId: String(id), airingStatus: item.status || null,
        releaseDate: item.aired?.from || null,
      });
    }
  };

  const hasOpenSource = !!(sourceOpen && (sourceOpen.sources?.length || sourceOpen.source));
  const inlinePlayer = !immersive && isAnime && activeTab === 'episodes' && hasOpenSource;

  return (
    <div className="min-h-dvh pb-28 lg:pb-10">
      <TopShade />
      <button
        onClick={() => {
          if (!item) return;
          const opts = buildShareOpts({ item, bundle, type, id, isAnime, t, path: detailPath });
          shareWorkWith({ type: cinema ? 'movie' : type, id, title: opts.title, cover: opts.imageUrl }, async () => {
            const result = await shareWork(opts);
            if (result === 'copied') toast({ title: t('animeDetail.toast.linkCopied') });
          });
        }}
        aria-label={t('animeDetail.aria.share')}
        className="fixed left-4 z-50 p-2"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <Share2 size={22} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.4} />
      </button>
      <button
        onClick={() => {
          const idx = Number(window.history.state?.idx) || 0;
          navigate(idx > 0 ? -1 : '/', idx > 0 ? undefined : { replace: true });
        }}
        aria-label={t('animeDetail.back')}
        className="fixed right-4 z-[75] p-2"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <ArrowRight size={26} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />
      </button>

      {/* ── Hero ── */}
      <div className="relative overflow-hidden">
        {image && (
          <>
            <img decoding="async" src={image} alt="" className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/80 to-background" />
            <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.07] to-transparent" />
          </>
        )}
        {!image && <div className="absolute inset-0 bg-background" />}

        <div className="relative z-10 max-w-3xl lg:max-w-6xl mx-auto px-4 pt-14 pb-6 work-hero" dir={dir}>
          {/* Poster + Info side by side */}
          <div className="work-hero-top flex gap-4 items-start mb-4">
            {/* Poster */}
            <div className="work-hero-cover w-[132px] flex-shrink-0">
              <motion.button
                data-work-cover
                onClick={() => { if (image) { setImageViewerStart(0); setImageViewerOpen(true); } }}
                className="relative w-full rounded-2xl overflow-hidden border border-white/15 active:scale-95 transition-transform shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)] no-callout"
                style={{ aspectRatio: '2/3', WebkitTouchCallout: 'none' }}
              >
                {image && !posterBroken
                  ? <img decoding="async" src={image} alt={item.title} className="w-full h-full object-cover" onError={() => setPosterBroken(true)} />
                  : <div className="w-full h-full bg-muted/30 flex items-center justify-center"><span className="text-4xl text-muted-foreground/30">{item.title?.charAt(0)}</span></div>
                }
                <div className="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-2xl pointer-events-none" />
              </motion.button>
              {gallery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCoversOpen(true)}
                  aria-label={t('workCovers.title')}
                  className="mt-2 w-full h-8 rounded-lg flex items-center justify-center gap-1.5 border border-white/10 bg-white/[0.04] text-[10px] font-bold text-white/60 hover:text-white active:scale-95 transition-transform"
                >
                  <Images size={12} className="text-primary" />
                  <span className="truncate">{t('workCovers.button', { n: gallery.length })}</span>
                </button>
              )}
            </div>

            {/* Right side: title + meta + actions */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.05 }}
              className="work-hero-info flex-1 min-w-0 pt-1">
              <div
                className="mb-2.5 no-callout"
                style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                onTouchStart={startCopyTitle} onTouchEnd={cancelCopyTitle} onTouchMove={cancelCopyTitle}
                onMouseDown={startCopyTitle} onMouseUp={cancelCopyTitle} onMouseLeave={cancelCopyTitle}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const txt = getDisplayTitle(titleItem) || item.title || '';
                  try { navigator.clipboard?.writeText(txt); } catch { /* clipboard unavailable */ }
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {workStatus && <div className="mb-1.5"><WorkStatusBadge status={workStatus} /></div>}
                <WorkTitles item={titleItem} type={type} mangaDexTitle={mdxTitle} titleClassName="text-xl lg:text-[34px] lg:!leading-tight" />
                {copied && <span className="text-[10px] font-bold text-primary">{t('animeDetail.copied')}</span>}
              </div>

              {/* Score + badges */}
              <div className="flex items-center gap-1.5 flex-wrap mb-3.5">
                {item.score && (
                  <div className="flex items-center gap-1 bg-yellow-500/15 border border-yellow-500/20 rounded-full px-2 py-0.5">
                    <Star size={11} className="text-yellow-400" fill="currentColor" />
                    <span className="text-xs font-black text-yellow-400">{item.score}</span>
                  </div>
                )}
                {item.type && <WorkTypeBadge label={typeLabelAr(item, lang)} item={item} section={type} />}
                {isAnime && !isMovie && item.season && item.year && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">{seasonName(item.season, t)} {item.year}</span>
                )}
                {isMovie && item.duration && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">
                    <Clock3 size={10} /> {movieRuntime(item.duration, lang)}
                  </span>
                )}
                {isMovie && item.aired?.from && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">
                    {String(item.aired.from).slice(0, 10)}
                  </span>
                )}
                {!isAnime && yearOf(item.published?.from) && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">{yearOf(item.published?.from)}</span>
                )}
              </div>

            </motion.div>
          </div>
          {/* Actions: full width so the status button always shows completely */}
          <div className="work-hero-actions space-y-2">
            <ReleaseCountdown moment={workMoment(item, bundle)} kind={isMovie ? 'movie' : isAnime ? 'anime' : 'manga'} />
            <div className="flex gap-2">
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={onPrimary}
                disabled={notReleased(item.status)}
                className="flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-1.5 px-3 rounded-xl bg-gradient-to-l from-primary to-primary/80 text-primary-foreground font-black disabled:opacity-40 shadow-[0_8px_24px_-8px_rgb(var(--neon-rgb)/0.65)]">
                <span className="flex items-center gap-2 text-sm">
                  {isAnime ? <PlayCircle size={17} className="fill-white/15" /> : <BookOpen size={16} />}
                  {isMovie ? t('animeDetail.primary.watchMovie') : hasProgress ? (isAnime ? t('animeDetail.primary.continueWatching') : t('animeDetail.primary.continueReading')) : (isAnime ? t('animeDetail.primary.startWatching') : t('animeDetail.primary.startReading'))}
                  {contAll?.number != null && <span className="text-[11px] font-bold opacity-85">• {isAnime ? t('animeDetail.episodeWord') : t('animeDetail.chapterWord')} {contAll.number}</span>}
                </span>
                {contAll?.pages > 0 && (
                  <span className="block w-full h-1 rounded-full bg-black/30 overflow-hidden" dir={dir}>
                    <span className="block h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round(((contAll.page || 0) + 1) / contAll.pages * 100))}%` }} />
                  </span>
                )}
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleFav} aria-label={t('animeDetail.aria.favorite')} aria-pressed={isFav}
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${isFav ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Heart size={17} className={isFav ? 'fill-red-400' : ''} />
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleNotif} aria-label={t('animeDetail.aria.notifications')} aria-pressed={notifOn}
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${notifOn ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Bell size={17} className={notifOn ? 'fill-primary' : ''} />
              </motion.button>
            </div>
            <RateWork work={{ section: isAnime ? 'anime' : 'manga', id: String(id), title: getDisplayTitle(titleItem), image, genres: (item.genres || []).map((g) => g.name).join(', ') }}
              finished={currentStatus === 'مكتمل'} released={!notReleased(item.status)}>
              <LibraryButton
                selectedStatus={currentStatus}
                section={isAnime ? 'anime' : 'manga'}
                onSelect={handleAddToList}
                onRemove={() => {
                  const section = isAnime ? 'anime' : 'manga';
                  const existing = getSection(section).find(i => i.malId === String(id));
                  if (existing) deleteItem(section, existing.id);
                }}
              />
            </RateWork>
            {notifOn && !notifEligible && (
              <p className={`text-[11px] leading-relaxed ${workComingSoon ? 'soon-text' : 'text-white/60'}`}>
                {workComingSoon ? t('animeDetail.notifHint.comingSoon') : workFinished ? t('animeDetail.notifHint.finished') : t(isAnime ? 'animeDetail.notifHint.eligible' : 'animeDetail.notifHint.eligibleManga')}
              </p>
            )}
            <ReportProblem type={type} id={id} title={getDisplayTitle(titleItem)} film={isMovie}
              number={isAnime ? (activeTab === 'episodes' ? curEp : null) : (contAll?.number ?? null)} />
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-8 max-w-3xl lg:max-w-6xl mx-auto" dir={dir}>

        {/* ── Tabs ── */}
        <div className="relative flex bg-[#161616] border border-white/5 rounded-2xl p-1 mb-5 gap-1 overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-white/70'
                }`}
              >
                {active && (
                  <motion.span layoutId="animedetail-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-l from-primary to-primary/80 shadow-[0_6px_16px_-6px_rgb(var(--neon-rgb)/0.7)]" />
                )}
                <Icon size={12} className="relative max-[400px]:hidden" /> <span className="relative">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── OVERVIEW ── */}
        {activeTab === 'overview' && (
          <div dir={dir} className="space-y-5">

            {/* 1. Synopsis */}
            <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-3">
                <Info size={13} /> {t('animeDetail.synopsis.title')}
              </p>
              {synopsisWaitingAr ? (
                translating ? (
                  <div className="space-y-2" aria-busy="true">
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="w-3 h-3 border-2 border-muted border-t-primary rounded-full animate-spin" /> {t('animeDetail.synopsis.translating')}
                    </p>
                    <span className="block h-3 rounded-full shimmer w-full" />
                    <span className="block h-3 rounded-full shimmer w-[92%]" />
                    <span className="block h-3 rounded-full shimmer w-[76%]" />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs leading-6 text-white/55">{t('animeDetail.synopsis.arUnavailable')}</p>
                    {originalSynopsis && (
                      <button onClick={() => setShowOriginal(true)} className="text-[11px] text-muted-foreground font-bold hover:text-foreground">
                        {t('animeDetail.synopsis.showOriginal')}
                      </button>
                    )}
                  </div>
                )
              ) : (synopsis || originalSynopsis) ? (
                <>
                  <p className="text-sm leading-7 whitespace-pre-line text-white/80" dir="auto">{synopsisShort}</p>
                  <div className="flex items-center gap-4 mt-3">
                    {synopsis.length > 300 && (
                      <button onClick={() => setSynopsisExpanded(e => !e)} className="flex items-center gap-1 text-[11px] text-primary font-bold">
                        {synopsisExpanded ? <><ChevronUp size={13} /> {t('animeDetail.synopsis.showLess')}</> : <><ChevronDown size={13} /> {t('animeDetail.synopsis.showMore')}</>}
                      </button>
                    )}
                    {arabicSynopsis && originalSynopsis && (
                      <button onClick={() => setShowOriginal(v => !v)} className="text-[11px] text-muted-foreground font-bold hover:text-foreground">
                        {showOriginal ? t('animeDetail.synopsis.showTranslation') : t('animeDetail.synopsis.showOriginal')}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">{t('animeDetail.synopsis.empty')}</p>
              )}
              {/* Genres */}
              {item.genres?.length > 0 && (
                <div className="mt-4 pt-4 border-t border-white/5 flex flex-wrap gap-1.5">
                  {item.genres.map((g, i) => (
                    <button key={`${g.mal_id}-${g.name}`} disabled={!g.mal_id}
                      onClick={() => g.mal_id && navigate(`/discover?type=${isAnime ? 'anime' : 'manga'}&genreId=${g.mal_id}`)}
                      className={`flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-full border font-bold transition-opacity hover:opacity-70 whitespace-nowrap ${GENRE_COLORS[i % GENRE_COLORS.length]}`}>
                      <Tag size={9} /> {genreNameIn(g.name, lang)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isMovie && bundle?.trailer?.id && bundle?.trailer?.site === 'youtube' && (
              <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-3">
                  <Film size={13} /> {t('animeDetail.trailer.title')}
                </p>
                <button type="button" onClick={() => setTrailerOpen(true)}
                  className="group relative w-full overflow-hidden rounded-xl border border-white/10 bg-black text-start active:scale-[0.99]">
                  <img src={`https://i.ytimg.com/vi/${bundle.trailer.id}/hqdefault.jpg`} alt="" loading="lazy"
                    className="aspect-video w-full object-cover opacity-80 transition-opacity group-hover:opacity-100" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-sm">
                      <PlayCircle size={22} fill="rgba(255,255,255,0.15)" />
                    </span>
                  </span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-[11px] font-black text-white">
                    {t('animeDetail.trailer.watch')} · {lang === 'en' ? 'plays here' : 'يُشغَّل هنا'}
                  </span>
                </button>
              </div>
            )}

            {isMovie && staff.length > 0 && (
              <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-3">
                  <Users size={13} /> {t('animeDetail.staff.title')}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {staff.map((person, index) => (
                    <div key={`${person.person?.mal_id || index}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/5 bg-white/[0.025] p-2">
                      {person.person?.images?.jpg?.image_url ? (
                        <img src={person.person.images.jpg.image_url} alt="" loading="lazy"
                          className="h-9 w-9 flex-shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-black text-white/50">
                          {person.person?.name?.charAt(0)}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-[10.5px] font-bold text-white/85">{person.person?.name}</span>
                        <span className="mt-0.5 block truncate text-[9px] text-muted-foreground">{(person.positions || []).join('، ')}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Information */}
            <div>
              <p className="text-xs font-bold text-primary mb-3">{t('animeDetail.info.title')}</p>
              <div className="grid grid-cols-2 gap-2">
                {(isMovie ? [
                  { icon: Film,          label: t('animeDetail.info.type'),        value: typeLabelAr(item, lang) },
                  { icon: CalendarDays,  label: t('animeDetail.info.releaseDate'), value: item.aired?.from ? String(item.aired.from).slice(0, 10) : (item.year ? String(item.year) : null) },
                  { icon: Clock3,        label: t('animeDetail.info.runtime'),     value: item.duration ? movieRuntime(item.duration, lang) : null },
                  { icon: Clapperboard,  label: t('animeDetail.info.studio'),      value: studios.join(', ') || null },
                  { icon: BookOpen,      label: t('animeDetail.info.source'),      value: sourceName(item.source) },
                  { icon: ShieldHalf,    label: t('animeDetail.info.rating'),      value: item.rating },
                  { icon: Trophy,        label: t('animeDetail.info.rank'),        value: item.rank ? `#${item.rank}` : null },
                  { icon: MessageCircle, label: t('animeDetail.info.members'),     value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ] : isAnime ? [
                  { icon: Film,          label: t('animeDetail.info.type'),      value: typeLabelAr(item, lang) },
                  { icon: CalendarDays,  label: t('animeDetail.info.season'),    value: item.season ? `${seasonName(item.season, t)} ${item.year || ''}` : null },
                  { icon: BookOpen,      label: t('animeDetail.info.source'),    value: sourceName(item.source) },
                  { icon: Clapperboard,  label: t('animeDetail.info.studio'),    value: studios.join(', ') || null },
                  { icon: Clock3,        label: t('animeDetail.info.episodeDuration'), value: item.duration ? movieRuntime(item.duration, lang) : null },
                  { icon: Hash,          label: t('animeDetail.info.episodes'),  value: episodeCountText || null },
                  { icon: ShieldHalf,    label: t('animeDetail.info.rating'),    value: item.rating },
                  { icon: Trophy,        label: t('animeDetail.info.rank'),      value: item.rank ? `#${item.rank}` : null },
                  { icon: MessageCircle, label: t('animeDetail.info.members'),   value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ] : [
                  // Manga / manhwa / manhua have their own facts: author,
                  // chapters, volumes, publication years and magazine.
                  { icon: Film,          label: t('animeDetail.info.type'),      value: typeLabelAr(item, lang) },
                  { icon: CalendarDays,  label: t('animeDetail.info.pubYears'),  value: (() => { const a = yearOf(item.published?.from), b = yearOf(item.published?.to); return a ? (b && b !== a ? `${a} – ${b}` : (item.publishing ? `${a} – ${t('animeDetail.info.ongoingYear')}` : String(a))) : null; })() },
                  { icon: Users,         label: t('animeDetail.info.author'),    value: studios.join('، ') || null },
                  { icon: Hash,          label: t('animeDetail.info.chapters'),  value: (latestCh || item.chapters) ? String(latestCh || item.chapters) : (item.publishing ? t('animeDetail.status.ongoing') : null) },
                  { icon: BookOpen,      label: t('animeDetail.info.volumes'),   value: item.volumes ? String(item.volumes) : null },
                  { icon: Clapperboard,  label: t('animeDetail.info.magazine'),  value: (item.serializations || []).map(x => x.name).join('، ') || null },
                  { icon: ShieldHalf,    label: t('animeDetail.info.demographic'), value: (item.demographics || []).map(d => demoLabel(d.name, t)).join('، ') || null },
                  { icon: Trophy,        label: t('animeDetail.info.rank'),      value: item.rank ? `#${item.rank}` : null },
                  { icon: MessageCircle, label: t('animeDetail.info.members'),   value: item.members ? `${(item.members / 1000).toFixed(0)}k` : null },
                ]).filter(r => r.value).map((row, i) => {
                  const Icon = row.icon;
                  return (
                    <div key={i} className="flex items-center gap-2.5 rounded-xl bg-[#161616] border border-white/5 px-3 py-2.5 min-w-0">
                      <span className="flex-shrink-0 w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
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
          const aired = airedCount;
          return (
            <div className="mb-8 space-y-4" dir={dir}>
              <div id="zord-player-anchor" className="relative w-full min-w-0 overflow-hidden rounded-3xl border border-white/10 bg-black shadow-[0_24px_70px_-36px_rgba(0,0,0,0.95)]" style={{ height: 'min(78dvh, 56.25vw)', minHeight: 280 }}>
                <div className="h-full min-h-0">
                {inlinePlayer && sourceOpen ? (
                  <Suspense fallback={<PlayerFallback />}>
                    <OverlayBoundary resetKey={`inline:${id}:${sourceOpen.target}:${sourceOpen.chapterUrl || ''}`} onClose={() => setSourceOpen(null)}>
                    <SmartSource
                      key={`inline:${id}:${sourceOpen.target}:${sourceOpen.chapterUrl || ''}`}
                      open
                      auto
                      embedded
                      source={sourceOpen.source}
                      sources={sourceOpen.sources || (sourceOpen.source ? [sourceOpen.source] : [])}
                      target={sourceOpen.target}
                      chapterUrl={sourceOpen.chapterUrl}
                      chapters={sourceOpen.chapters || []}
                      kind="anime"
                      preferLang={chLang}
                      title={getDisplayTitle(titleItem)}
                      titles={sourceTitles}
                      officialLinks={officialLinks}
                      malId={String(id)}
                      imageUrl={image}
                      episodeDuration={item.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60}
                      episodeTotal={airedCount}
                      episodeAired={airedCount}
                      episodeTitlesMap={episodeTitles(bundle)}
                      episodeLabelsMap={episodeLabels}
                      episodeAvailability={episodeAvailability.byNumber}
                      posterUrl={image}
                      onEpisodeNavigate={(n) => openEpisode(n)}
                      onComplete={handleSourceComplete}
                      onLangChange={changeChapterLang}
                      onClose={() => setSourceOpen(null)}
                    />
                    </OverlayBoundary>
                  </Suspense>
                ) : (
                <Suspense fallback={<PlayerFallback />}>
                <VideoPlayer
                  malId={String(id)}
                  animeTitle={getDisplayTitle(titleItem)}
                  genre={item.genres?.map(g => g.name).join(', ') || item.genre || ''}
                  imageUrl={image}
                  totalEpisodes={aired || null}
                  episodeDuration={item.duration ? parseInt(item.duration) || 24 : 24}
                  trailer={bundle?.trailer || null}
                  requestedEpisode={requestedEp}
                  officialUrl={episodeAvailability.byNumber.get(Number(curEp))?.officialUrl || null}
                  officialLabel={episodeAvailability.byNumber.get(Number(curEp))?.officialLabel || ''}
                  onNotify={(n) => toast({ title: t('episodeList.notifyMe'), description: `${t('episodeList.episodeLabel', { n })}` })}
                  onOpenSource={openEpisode}
                  onEpisodeChange={setCurEp}
                  onBack={() => setActiveTab('overview')}
                />
                </Suspense>
                )}
                </div>
              </div>
              <TalkCard type="anime" work={String(id)} title={getDisplayTitle(titleItem)} last={aired} />
              <aside className="min-w-0">
                <EpisodeList malId={String(id)} workKey={String(id)} aired={aired} total={episodeTotal} poster={image} titles={episodeTitles(bundle)} labels={episodeLabels} current={curEp}
                  startDate={item?.aired?.from || (bundle?.startDate?.year ? `${bundle.startDate.year}-${String(bundle.startDate.month || 1).padStart(2, '0')}-${String(bundle.startDate.day || 1).padStart(2, '0')}` : '')}
                  year={item?.year || bundle?.startDate?.year || null}
                  anilistId={bundle?.id || item?._anilist_id || null}
                  broadcast={item?.broadcast || bundle?.broadcast || ''}
                  onPlay={openEpisode}
                  onIntent={prefetchEpisodeSource}
                  availability={episodeAvailability.byNumber}
                  onOfficial={(url) => { if (url) window.open(url, '_blank', 'noopener,noreferrer'); }}
                  onNotify={(n) => toast({ title: t('episodeList.notifyMe'), description: `${t('episodeList.episodeLabel', { n })}` })}
                  sourceLoading={sourceLoading} sourceStatus={sourceStatus}
                  onRetrySources={() => { sourceCatalogCache.delete(`anime:${id}`); setSourceRetryKey(k => k + 1); }} />
              </aside>
            </div>
          );
        })()}

        {/* ── CHAPTERS (Manga/Manhwa/Manhua) ── */}
        {activeTab === 'chapters' && !isAnime && (
          <div className="mb-8">
            {!notReleased(item.status) && <TalkCard type="manga" work={String(id)} title={getDisplayTitle(titleItem)} last={latestCh || Number(readingList[readingList.length - 1]?.chapter) || 0} className="mb-3" />}
            {notReleased(item.status) ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <BookOpen size={36} className="soon-text opacity-40 mb-3" />
                <p className="soon-text text-sm font-bold">{t('animeDetail.chapters.notYetShown')}</p>
              </div>
            ) : loadingChapters && !mdxChapters.length ? (
              <ChapterRowsSkeleton label={t('animeDetail.chapters.searchingMangaDex')} />
            ) : chaptersError && !readingList.length && !sourceLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 bg-card rounded-2xl border border-border/40">
                <AlertCircle size={32} className="text-orange-400/70" />
                <p className="text-sm text-muted-foreground text-center px-6">{chaptersError}</p>
                <AutoRetry
                  id={`anime-chapters:${id}`}
                  onRetry={() => item && loadChapters(item)}
                  reason={chaptersError || t('autoRetry.reasonSource')}
                  maxAttempts={3}
                  className="items-center text-center max-w-sm"
                />
                <a href={`https://mangadex.org/search?q=${encodeURIComponent(item.title)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 underline">{t('animeDetail.chapters.searchMangaDexLink')}</a>
              </div>
            ) : !readingList.length && !sourceLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <BookOpen size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">{t('animeDetail.chapters.noneAvailable')}</p>
                <p className="text-muted-foreground/60 text-xs mt-1">{t('animeDetail.chapters.tryOfficialTab')}</p>
                <ReportProblem type={type} id={id} title={getDisplayTitle(titleItem)} preset="chapter" className="mt-3" />
              </div>
            ) : (
              <ChapterPanel
                chapters={readingList}
                marks={marks}
                labels={chapterLabels}
                workKey={String(id)}
                continueChapter={cont}
                latestNumber={latestCh || null}
                workTitle={getDisplayTitle(titleItem)}
                cover={image}
                emptyText={t('animeDetail.chapters.noChapterFound')}
                missingCount={missingChapterCount}
                comix={comixInfo}
                officialLinks={officialLinks}
                report={{ type, id, title: getDisplayTitle(titleItem) }}
                onRetry={chaptersError ? () => loadChapters(item) : null}
                onContinue={openContinue}
                onIntent={(ch) => prefetchChapterSource(ch)}
                onOpen={(ch, idx) => {
                  const src = mangaSourceMap.get(Number(ch.num ?? ch.chapter));
                  if (shouldOpenSource(ch, src)) openSourceChapter(src.group, src.chapter);
                  else openChapter(idx);
                }}
                onToggleMark={(ch) => {
                  const wasDone = getMarks('manga', id).has(String(ch.chapter));
                  toggleMark('manga', id, ch.chapter);
                  if (!wasDone) return;
                  // Unticked means never opened: "continue" steps back to the chapter before it.
                  const before = Math.max(0, ...readingList.map((c) => Number(c.num ?? c.chapter)).filter((n) => n < Number(ch.chapter)));
                  getContinue().filter((e) => e.type === 'manga' && String(e.malId) === String(id) && Number(e.number) === Number(ch.chapter))
                    .forEach((e) => (before ? saveContinue({ ...e, number: before, page: 0 }) : removeContinue(e.key)));
                  try { localStorage.removeItem(scopedMigrate('zord_reader_resume')); } catch { /* ignore */ }
                }}
                onBulkUpTo={(n) => markUpTo('manga', id, readingList.map(c => c.chapter), n)}
                onClearMarks={() => clearMarks('manga', id)}
              />
            )}
          </div>
        )}

        {/* ── CHARACTERS ── */}
        {activeTab === 'characters' && <CharactersTab type={type} kind={isMovie ? 'movie' : type} malId={id} anilistId={bundle?.id || item?._anilist_id || null} characters={characters} />}

        {/* ── STATISTICS ── */}
        {activeTab === 'stats' && <WorkStats type={type} malId={id} item={item} />}
      </div>

      {/* ── Modals ── */}
      <ImageViewer images={gallery} title={getDisplayTitle(titleItem)} open={imageViewerOpen} startIndex={imageViewerStart} onClose={() => setImageViewerOpen(false)} />
      <WorkCovers
        images={gallery}
        title={getDisplayTitle(titleItem)}
        open={coversOpen}
        onClose={() => setCoversOpen(false)}
        onPick={(i) => { setCoversOpen(false); setImageViewerStart(i); setImageViewerOpen(true); }}
      />
      {franchiseAsk && <FranchiseAddDialog type={type} malId={id} addedStatus={franchiseAsk} onClose={() => setFranchiseAsk(null)} />}

      {!inlinePlayer && sourceOpen && (sourceOpen.sources?.length || sourceOpen.source) ? (
        <Suspense fallback={<OverlayFallback onClose={() => {
          setSourceOpen(null);
          if (immersive) leaveImmersive();
        }} />}>
        <OverlayBoundary resetKey={`src:${id}:${sourceOpen.target}:${sourceOpen.chapterUrl || ''}`} onClose={() => {
          setSourceOpen(null);
          if (immersive) leaveImmersive();
        }}>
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
          title={getDisplayTitle(titleItem)}
          titles={sourceTitles}
          officialLinks={officialLinks}
          malId={String(id)}
          imageUrl={image}
          episodeDuration={item.duration ? (parseInt(item.duration, 10) || 24) * 60 : 24 * 60}
          episodeTotal={airedCount}
          episodeAired={airedCount}
          episodeTitlesMap={episodeTitles(bundle)}
          episodeLabelsMap={episodeLabels}
          episodeAvailability={episodeAvailability.byNumber}
          posterUrl={image}
          onEpisodeNavigate={(n) => openEpisode(n)}
          onComplete={handleSourceComplete}
          onLangChange={changeChapterLang}
          onClose={() => {
            setSourceOpen(null);
            if (immersive) leaveImmersive();
          }}
        />
        </OverlayBoundary>
        </Suspense>
      ) : !inlinePlayer && sourceOpen ? (
        <PlaybackUnavailable
          kind={isAnime ? 'anime' : 'manga'}
          title={getDisplayTitle(titleItem)}
          target={sourceOpen.target}
          onClose={() => {
            setSourceOpen(null);
            if (immersive) leaveImmersive();
          }}
        />
      ) : null}

      {readerOpen && (
        <Suspense fallback={<OverlayFallback onClose={closeReader} />}>
        <OverlayBoundary resetKey={`reader:${id}:${currentChapterIdx}:${readerLang}`} onClose={closeReader}>
        <MangaReader
          pages={readerLoading ? [] : readerPages}
          loading={readerLoading}
          error={readerError}
          externalUrl={readerExternal}
          malId={String(id)}
          workTitle={getDisplayTitle(titleItem)}
          chapterTitle={chapterTitle}
          totalChapters={readingList.length}
          currentChapter={currentChapterIdx + 1}
          activeChapterIndex={(readerActive ?? currentChapterIdx) + 1}
          chapterNumber={currentChapter?.chapter ?? ''}
          lastChapterNumber={readingList[readingList.length - 1]?.chapter ?? ''}
          chapters={readingList.map((c, i) => ({ key: i, number: c.chapter ?? t('animeDetail.chapters.specialLabel'), title: c.title, external: !!(c.externalUrl || !c.pages), comixUrl: (c.gap || !c.pages) && !c.externalUrl ? comixUrl : '' }))}
          onSelectChapter={(i) => openChapter(i)}
          chapterLangCode={readerLang}
          onChapterChange={(i) => {
            if (i == null || i === (readerActive ?? currentChapterIdx)) return;
            const prev = readingList[readerActive ?? currentChapterIdx];
            const next = readingList[i];
            setReaderActive(i);
            setCurrentChapterIdx(i);
            // Only reading forward finishes a chapter; scrolling back does not.
              if (prev?.chapter != null && i > (readerActive ?? currentChapterIdx)) setMark('manga', id, prev.chapter, true);
            if (next) {
              try { localStorage.setItem(scopedMigrate('zord_reader_resume'), JSON.stringify({ id: String(id), num: next.num, page: 0, t: Date.now() })); } catch { /* full */ }
              saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(titleItem), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '', imageUrl: getBestImage(item.images),
                unit: 'chapter', number: next.chapter, chapterId: next.id, lang: next.lang, page: 0, pages: 1, chaptersTotal: readingList.length || undefined });
            }
          }}
          chapterLang={chapterLangPref()}
          onChapterLangChange={(lang) => {
            const pos = readerPosRef.current;
            reopenNumRef.current = currentChapter ? { num: currentChapter.num, frac: pos.total > 1 ? Math.min(0.999, pos.page / (pos.total - 1)) : 0 } : null;
            changeChapterLang(lang);
          }}
          initialPage={startPage}
          initialScrollRatio={startRatio}
          attribution={null}
          onPageChange={(pg, total, ratio = 0) => {
            readerPosRef.current = { page: pg, total, ratio };
            if (!currentChapter) return;
            if ((readerActive ?? currentChapterIdx) !== currentChapterIdx) return;
            try { localStorage.setItem(scopedMigrate('zord_reader_resume'), JSON.stringify({ id: String(id), num: currentChapter.num, page: pg, ratio, t: Date.now() })); } catch { /* full */ }
            saveContinue({ type: 'manga', malId: String(id), title: getDisplayTitle(titleItem), genre: item.genres?.map(g => g.name).join(', ') || item.genre || '', imageUrl: getBestImage(item.images),
              unit: 'chapter', number: currentChapter.chapter, chapterId: currentChapter.id, lang: currentChapter.lang, page: pg, ratio, pages: total, chaptersTotal: readingList.length || undefined });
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
          nextLabel={readingList[currentChapterIdx + 1] ? `${t('animeDetail.chapterWord')} ${readingList[currentChapterIdx + 1].chapter ?? ''}` : undefined}
          loadNextChapter={loadNextChapterForReader}
        />
        </OverlayBoundary>
        </Suspense>
      )}


      <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} youtubeId={bundle?.trailer?.id} title={getDisplayTitle(titleItem)} poster={image} />
    </div>
  );
}
