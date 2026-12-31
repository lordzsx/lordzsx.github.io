import { genreNameIn } from '@/lib/genres';
import TopShade from '@/components/work/TopShade';
import { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { shareWorkWith } from '@/lib/share';
import {
  ArrowRight, BookOpen, Heart, Bell, ExternalLink, Info, Film, Users,
  BarChart3, PlayCircle, Star, Tag, CalendarDays, Hash,
  MessageCircle, ChevronDown, ChevronUp, Share2, ShieldHalf,
} from 'lucide-react';
import { getWorkBundleByAniListId, airedEpisodes, episodeTitles, getAniListCharacters } from '../lib/anilistWork';
import { findMangaDexForMal, getMangaDexChaptersFull, getChapterPages, getMangaDexManga } from '../lib/mangadex';
import { useLang } from '../lib/i18n';
import CoversButton from '@/components/work/CoversButton';
import { useWorkCovers } from '@/hooks/useWorkCovers';
import { getLibraryEntry } from '../lib/libraryMarks';
import { aniListWorkId, mangaDexWorkId } from '../lib/workId';
import { getDisplayTitle } from '../lib/titleSystem';
import { latestChapterNumber } from '../lib/chapterCount';
import { buildFullChapterList } from '../lib/chapterAvailability';
import { chapterLang } from '../lib/chapterLang';
import { getOfficialPlatformLinks } from '../lib/officialLinks';
import { GENRE_COLORS } from '../lib/genreColors';
import { typeLabelAr } from '../lib/workKind';
import {
  addItem, getSection, updateItem, deleteItem,
  toggleFavorite, isFavorite, isNotifEnabled, toggleNotifEnabled, addNotification, useLibraryVersion,
} from '../lib/storage';
import { isBlocked, isAdultWork } from '../lib/contentFilter';
import RateWork from '../components/rating/RateWork';
import LibraryButton from '../components/LibraryButton';
import ImageViewer from '../components/ImageViewer';
import { ensureContinue, saveContinue, getContinueFor } from '../lib/continueStore';
import { getMarks, hydrateMarks, toggleMark, markUpTo, clearMarks, MARKS_EVENT } from '../lib/readMarks';
import { buildChapterLabels, buildEpisodeLabels, hasSequelRelation, resolveSeasonNumber } from '../lib/releaseLabels';
import { resolveWorkStatus, latestReleaseTimestamp } from '../lib/workStatus';
import ChapterPanel from '../components/work/ChapterPanel';
import EpisodeList from '../components/work/EpisodeList';
import TalkCard from '../components/talk/TalkCard';
import WorkTitles from '../components/work/WorkTitles';
import LoadFailed from '@/components/media/LoadFailed';
import ReportProblem from '@/components/work/ReportProblem';
import WorkPageSkeleton, { ChapterRowsSkeleton } from '@/components/work/WorkPageSkeleton';
import WorkStats from '../components/work/WorkStats';
import ReleaseCountdown from '@/components/media/Countdown';
import { workMoment } from '@/lib/countdown';
import WorkStatusBadge, { WorkTypeBadge } from '../components/work/WorkStatusBadge';
import CharactersTab from '../components/work/CharactersTab';
import { useBackClose } from '@/hooks/useBackClose';
import LogoLoader from '@/components/LogoLoader';

const MangaReader = lazy(() => import('../components/MangaReader'));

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

const COUNTRY_LABEL = (code, lang) => ({
  JP: lang === 'en' ? 'Japan' : 'اليابان',
  CN: lang === 'en' ? 'China' : 'الصين',
  KR: lang === 'en' ? 'Korea' : 'كوريا',
  TW: lang === 'en' ? 'Taiwan' : 'تايوان',
}[code] || code || null);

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

function mangaDexBundle(m) {
  if (!m) return null;
  return {
    ...m,
    title: { english: m.title_english, romaji: m.title, native: m.title_japanese },
    synonyms: m.title_synonyms || [],
    type: 'MANGA',
    format: 'MANGA',
    averageScore: null,
    startDate: { year: m.year || null },
    episodes: null,
  };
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
 * Detail page for a work that has no MyAnimeList id. It uses the same hero,
 * action row, tabs, synopsis/info cards, chapter browser and read marks as
 * MAL-backed pages; only the metadata source differs.
 */
export default function ExternalWorkDetail({ source = 'al' }) {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const { t, dir, lang } = useLang();
  const isManga = type === 'manga';
  const isMangaDex = source === 'md';

  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [activeTab, setActiveTab] = useState('overview');
  const [posterBroken, setPosterBroken] = useState(false);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  const [chapters, setChapters] = useState(null);
  const [mdxStatus, setMdxStatus] = useState(null);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [charData, setCharData] = useState({ characters: [], staff: [] });

  const [readerOpen, setReaderOpen] = useState(false);
  useBackClose(readerOpen, () => setReaderOpen(false));
  const [readerIdx, setReaderIdx] = useState(0);
  const [readerPages, setReaderPages] = useState([]);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerExternal, setReaderExternal] = useState(null);
  const [readerError, setReaderError] = useState(null);

  const section = isManga ? 'manga' : 'anime';
  const workId = isMangaDex ? mangaDexWorkId(id) : aniListWorkId(id);
  const favId = `mal_${workId}`;
  const libVersion = useLibraryVersion();
  const currentStatus = useMemo(
    () => getLibraryEntry(section, workId)?.status || null,
    [section, workId, libVersion],
  );
  const isFav = isFavorite(favId, section);
  const notifOn = isNotifEnabled(favId, section);

  const [marks, setMarks] = useState(() => getMarks('manga', workId));
  const [animeMarks, setAnimeMarks] = useState(() => getMarks('anime', workId));
  const [epNotice, setEpNotice] = useState(false);
  const [seasonNumber, setSeasonNumber] = useState(null);

  useEffect(() => {
    setActiveTab('overview');
    setPosterBroken(false);
    setSynopsisExpanded(false);
  }, [type, id, source]);

  useEffect(() => {
    const refresh = () => {
      setMarks(getMarks('manga', workId));
      setAnimeMarks(getMarks('anime', workId));
    };
    refresh();
    setEpNotice(false);
    window.addEventListener(MARKS_EVENT, refresh);
    hydrateMarks('manga', workId).catch(() => {});
    hydrateMarks('anime', workId).catch(() => {});
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(MARKS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [workId]);

  useEffect(() => {
    let on = true;
    setLoading(true); setError(false); setBundle(null); setChapters(null); setMdxStatus(null); setCharData({ characters: [], staff: [] });
    const request = isMangaDex
      ? getMangaDexManga(id).then(mangaDexBundle)
      : getWorkBundleByAniListId(type, id);
    // A source that cannot be reached right now should not hide a work the
    // device has already seen: fall back to the stored copy before giving up.
    const stale = () => (isMangaDex
      ? Promise.resolve(null)
      : getWorkBundleByAniListId(type, id, { allowStale: true }).catch(() => null));

    request.then(async (b) => {
      if (!on) return;
      const work = b || await stale();
      if (!on) return;
      if (!work) { setError(true); setLoading(false); return; }
      if (isBlocked({ ...work, title: workTitle(work), genres: work.genres })) {
        setError('hidden'); setLoading(false); return;
      }
      setBundle(work);
      setLoading(false);
    }).catch(async () => {
      const work = await stale();
      if (!on) return;
      if (work) { setBundle(work); setLoading(false); return; }
      setError(true); setLoading(false);
    });
    return () => { on = false; };
  }, [type, id, isMangaDex, retry]);

  useEffect(() => {
    if (!bundle) return undefined;
    let on = true;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      const request = isMangaDex
        ? getMangaDexManga(id).then(mangaDexBundle)
        : getWorkBundleByAniListId(type, id, { fresh: true });
      request.then((b) => { if (on && b) setBundle((prev) => ({ ...prev, ...b })); }).catch(() => {});
    };
    const timer = setInterval(refresh, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      on = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [bundle?.id, id, type, isMangaDex]);

  const [chaptersFailed, setChaptersFailed] = useState(false);
  const chaptersReqRef = useRef(0);
  const loadChapters = useCallback(({ silent = false } = {}) => {
    if (!isManga || !bundle) return;
    const req = ++chaptersReqRef.current;
    if (!silent) setChaptersLoading(true);
    const onFirst = (first) => {
      if (req !== chaptersReqRef.current) return;
      setChapters((prev) => (prev?.length > first.length ? prev : first));
    };
    const load = isMangaDex
      ? getMangaDexChaptersFull({ id, attributes: bundle }, onFirst)
      : (() => {
        const titles = [bundle.title?.romaji, bundle.title?.english, bundle.title?.native, ...(bundle.synonyms || [])].filter(Boolean);
        return findMangaDexForMal(null, titles, { aniListId: bundle.id })
          .then((match) => {
            setMdxStatus(match?.attributes?.status || null);
            return match ? getMangaDexChaptersFull(match, onFirst) : [];
          });
      })();
    load.then((list) => {
      if (req !== chaptersReqRef.current) return;
      setChapters(list || []);
      setChaptersFailed(false);
    }).catch(() => {
      if (req === chaptersReqRef.current && !silent) { setChapters((prev) => prev || []); setChaptersFailed(true); }
    }).finally(() => {
      if (req === chaptersReqRef.current && !silent) setChaptersLoading(false);
    });
  }, [isManga, bundle, isMangaDex, id]);

  useEffect(() => {
    if (!isManga || !bundle || chapters !== null) return;
    loadChapters();
  }, [isManga, bundle, chapters, loadChapters]);

  useEffect(() => {
    if (!isManga || !bundle) return undefined;
    const refresh = () => {
      if (document.visibilityState === 'visible') loadChapters({ silent: true });
    };
    const timer = setInterval(refresh, 2 * 60 * 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [isManga, bundle, loadChapters]);

  useEffect(() => {
    setSeasonNumber(null);
    if (isManga || !bundle) return undefined;
    let on = true;
    resolveSeasonNumber(bundle).then((n) => { if (on) setSeasonNumber(n); }).catch(() => {});
    return () => { on = false; };
  }, [isManga, bundle]);

  useEffect(() => {
    if (!bundle || isMangaDex) { setCharData({ characters: [], staff: [] }); return undefined; }
    let on = true;
    getAniListCharacters(section, bundle.id)
      .then((data) => { if (on) setCharData(data); })
      .catch(() => { if (on) setCharData({ characters: [], staff: [] }); });
    return () => { on = false; };
  }, [bundle, isMangaDex, section]);

  const handleAddToList = useCallback((status) => {
    if (!bundle) return;
    const existing = getSection(section).find(i => i.malId === workId);
    if (existing?.status === status) { deleteItem(section, existing.id); return; }
    if (existing) { updateItem(section, existing.id, { status }); return; }
    const genre = (bundle.genres || []).join(', ');
    addItem(section, {
      title: workTitle(bundle),
      type: {
        TV: 'TV', TV_SHORT: 'TV Short', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA',
        SPECIAL: 'Special', MUSIC: 'Music', MANGA: 'Manga', ONE_SHOT: 'One-shot',
      }[bundle.format] || (isManga ? 'Manga' : 'TV'),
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
    const genre = (bundle.genres || []).join(', ');
    toggleFavorite({
      id: favId,
      title: workTitle(bundle),
      genre,
      rating: null,
      isAdult: isAdultWork({ isAdult: bundle.isAdult, genre }),
      imageUrl: bundle.coverImage?.extraLarge || bundle.coverImage?.large || null,
      score: bundle.averageScore ? +(bundle.averageScore / 10).toFixed(2) : null,
    }, section);
  }, [bundle, favId, section]);

  const handleNotif = useCallback(() => toggleNotifEnabled(favId, section), [favId, section]);

  // One row per chapter number. MangaDex often has fewer uploads than the
  // work's official chapter count (missing translations, DMCA gaps), so the
  // list is padded up to the authoritative total; the reader reports those
  // rows as unavailable instead of silently hiding the gap.
  const lastChapterReleaseAt = useMemo(() => latestReleaseTimestamp(chapters), [chapters]);
  const workStatus = useMemo(() => resolveWorkStatus({
    type: isManga ? 'manga' : 'anime',
    bundle,
    mangaDexStatus: isMangaDex ? bundle?.status : mdxStatus,
    lastReleaseAt: lastChapterReleaseAt,
  }), [isManga, isMangaDex, bundle, mdxStatus, lastChapterReleaseAt]);

  const [comixLatest, setComixLatest] = useState(0);
  const chapterStats = useMemo(() => buildFullChapterList({
    chapters: chapters || [],
    maxChapter: Math.min(5000, Math.max(Number(bundle?.chapters) || 0, Number(comixLatest) || 0)),
    preferredLang: chapterLang(),
  }), [chapters, bundle?.chapters, comixLatest]);
  const readingList = chapterStats.list;

  const [officialLinks, setOfficialLinks] = useState([]);
  useEffect(() => {
    setOfficialLinks([]);
    if (!isManga || isMangaDex) return undefined;
    let on = true;
    getOfficialPlatformLinks(null, 'manga', { aniListId: id }).then((links) => { if (on) setOfficialLinks(links); }).catch(() => {});
    return () => { on = false; };
  }, [isManga, isMangaDex, id]);

  const openChapter = useCallback(async (idx) => {
    const ch = readingList[idx];
    if (!ch || !bundle) return;
    setReaderIdx(idx); setReaderOpen(true); setReaderLoading(true); setReaderError(null); setReaderPages([]);
    setReaderExternal(ch.officialUrl || (ch.gap || !ch.pages ? officialLinks[0]?.url : null) || null);
    if (ch.gap || !ch.pages || ch.externalUrl) {
      setReaderError(t(ch.officialUrl ? 'animeDetail.reader.officialOnly' : 'animeDetail.reader.unavailable'));
      setReaderLoading(false);
      return;
    }
    const cover = bundle.coverImage?.extraLarge || bundle.coverImage?.large || null;
    const title = workTitle(bundle);
    ensureContinue({ type: 'manga', malId: workId, title, imageUrl: cover, unit: 'chapter', number: ch.chapter ?? ch.num, page: 0, pages: 1, chaptersTotal: readingList.length || undefined });
    try {
      const pages = await getChapterPages(ch.id);
      if (!pages.length) { setReaderError(t('animeDetail.reader.unavailable')); setReaderLoading(false); return; }
      setReaderPages(pages); setReaderLoading(false);
      saveContinue({ type: 'manga', malId: workId, title, imageUrl: cover, unit: 'chapter', number: ch.chapter ?? ch.num, page: 0, pages: pages.length, chaptersTotal: readingList.length || undefined });
    } catch { setReaderError(t('animeDetail.reader.unavailable')); setReaderLoading(false); }
  }, [readingList, t, bundle, workId, officialLinks]);

  const onReaderPageChange = useCallback((page) => {
    const ch = readingList?.[readerIdx];
    if (!ch || !bundle) return;
    saveContinue({
      type: 'manga', malId: workId, title: workTitle(bundle),
      imageUrl: bundle.coverImage?.extraLarge || bundle.coverImage?.large || null,
      unit: 'chapter', number: ch.chapter ?? ch.num, page, pages: readerPages.length || 1, chaptersTotal: readingList.length || undefined,
    });
  }, [readingList, readerIdx, bundle, workId, readerPages.length]);

  const titleItem = useMemo(() => titleItemFrom(bundle, isManga), [bundle, isManga]);
  useEffect(() => {
    if (!isManga || !bundle) return undefined;
    let on = true;
    latestChapterNumber({
      malId: bundle.idMal || null,
      titles: [getDisplayTitle(titleItem), titleItem.title_english, titleItem.title, ...(titleItem.title_synonyms || [])],
      year: bundle.startDate?.year || null,
      anilistCount: bundle.chapters || 0,
    }).then((n) => { if (on) setComixLatest(n || 0); }).catch(() => {});
    return () => { on = false; };
  }, [isManga, bundle?.idMal, bundle?.chapters, bundle?.startDate?.year, titleItem]);
  const latestNumber = useMemo(() => {
    const nums = readingList.map(c => Number(c.chapter ?? c.num)).filter(Number.isFinite);
    const known = nums.length ? Math.max(...nums) : 0;
    return Math.max(known, Number(bundle?.chapters) || 0, Number(comixLatest) || 0) || null;
  }, [readingList, bundle?.chapters, comixLatest]);
  const chapterLabels = useMemo(() => (isManga
    ? buildChapterLabels({ chapters: readingList, total: latestNumber || 0, status: bundle?.status || '', hasSequel: hasSequelRelation(bundle) })
    : new Map()), [isManga, readingList, latestNumber, bundle?.status, bundle]);
  const cont = isManga ? getContinueFor('manga', workId) : null;
  const epAired = !isManga ? airedEpisodes(bundle) : 0;
  const epMeta = useMemo(() => (!isManga ? episodeTitles(bundle) : {}), [isManga, bundle]);
  const episodeLabels = useMemo(() => (!isManga
    ? buildEpisodeLabels({
      // Use the announced episode count, never the count aired so far:
      // otherwise a currently airing episode 5/12 looks like a finale.
      total: Number(bundle?.episodes) || 0,
      status: bundle?.status || '',
      seasonNumber,
      hasSequel: hasSequelRelation(bundle),
      titles: epMeta,
      stillAiring: !!bundle?.nextAiringEpisode?.episode,
    })
    : {}), [isManga, bundle, epMeta, seasonNumber]);

  const openAnimeEpisode = useCallback((n) => {
    const meta = epMeta[n] || {};
    if (meta.url) { window.open(meta.url, '_blank', 'noopener,noreferrer'); return; }
    setEpNotice(true);
  }, [epMeta]);

  const lastWatchedEpisode = useMemo(() => {
    const nums = [...animeMarks].map(Number).filter(Number.isFinite);
    return nums.length ? Math.max(...nums) : 0;
  }, [animeMarks]);

  const handlePrimary = useCallback(() => {
    if (!isManga) {
      setActiveTab('episodes');
      if (epAired) openAnimeEpisode(Math.min(epAired, lastWatchedEpisode + 1 || 1));
      return;
    }
    if (!readingList.length) { setActiveTab('chapters'); return; }
    const found = cont?.number != null
      ? readingList.findIndex(c => String(c.chapter ?? c.num) === String(cont.number))
      : -1;
    const firstReadable = readingList.findIndex(c => !c.gap && c.pages > 0 && !c.externalUrl);
    openChapter(found >= 0 && !readingList[found]?.gap ? found : (firstReadable >= 0 ? firstReadable : 0));
  }, [isManga, readingList, cont, epAired, lastWatchedEpisode, openAnimeEpisode, openChapter]);

  const handleShare = useCallback(async () => {
    const url = window.location.href;
    const title = workTitle(bundle);
    try {
      if (navigator.share) await navigator.share({ title, url });
      else await navigator.clipboard?.writeText(url);
    } catch { /* user cancelled */ }
  }, [bundle]);

  const { image: cover, covers, onDead } = useWorkCovers(isManga ? 'manga' : 'anime', isMangaDex ? mangaDexWorkId(id) : aniListWorkId(id),
    bundle?.coverImage?.extraLarge || bundle?.coverImage?.large || bundle?.coverImage?.medium);

  if (loading) {
    return <WorkPageSkeleton />;
  }
  // Hidden works say so once; only a real failure is worth trying again.
  if (error === 'hidden') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center" dir={dir}>
        <p className="text-muted-foreground">{t('externalWork.notFound')}</p>
        <button type="button" onClick={() => navigate(-1)} className="min-h-11 text-sm font-bold text-primary">{t('animeDetail.back')}</button>
      </div>
    );
  }
  if (error || !bundle) {
    return <LoadFailed id={`external-work:${id}`} message={t('externalWork.notFound')} onRetry={() => setRetry((n) => n + 1)} onBack={() => navigate(-1)} />;
  }

  const title = workTitle(bundle);
  const year = bundle.startDate?.year;
  const sourceUrl = isMangaDex ? `https://mangadex.org/title/${id}` : `https://anilist.co/${isManga ? 'manga' : 'anime'}/${id}`;
  const paragraphs = descriptionParagraphs(bundle.description);
  const synopsis = paragraphs.join('\n\n');
  const synopsisShort = synopsis.length > 300 && !synopsisExpanded ? `${synopsis.slice(0, 300).trim()}...` : synopsis;
  const score = bundle.averageScore ? (bundle.averageScore / 10).toFixed(1) : null;
  const hasProgress = isManga ? cont?.number != null : lastWatchedEpisode > 0;
  const progressChapter = isManga ? cont?.number : (lastWatchedEpisode || null);
  const progressPct = isManga && cont?.pages > 0
    ? Math.min(100, Math.round(((cont.page || 0) + 1) / cont.pages * 100))
    : 0;
  const notReleased = /NOT_YET_RELEASED/i.test(String(bundle.status || ''));

  const TABS = [
    { key: 'overview', label: t('animeDetail.tabs.overview'), icon: Info },
    ...(isManga
      ? [{ key: 'chapters', label: t('animeDetail.tabs.chapters'), icon: BookOpen }]
      : [{ key: 'episodes', label: t('animeDetail.tabs.episodes'), icon: Film }]),
    { key: 'characters', label: t('animeDetail.tabs.characters'), icon: Users },
    { key: 'stats', label: t('animeDetail.tabs.stats'), icon: BarChart3 },
  ];

  const infoRows = [
    { icon: Film, label: t('animeDetail.info.type'), value: typeLabelAr(titleItem, lang) },
    { icon: CalendarDays, label: t('animeDetail.info.pubYears'), value: year ? String(year) : null },
    { icon: Hash, label: isManga ? t('animeDetail.info.chapters') : t('animeDetail.info.episodes'), value: isManga ? (Math.max(Number(bundle.chapters) || 0, Number(latestNumber) || 0) || null) : (epAired || bundle.episodes || null) },
    { icon: BookOpen, label: t('animeDetail.info.volumes'), value: bundle.volumes ? String(bundle.volumes) : null },
    { icon: Star, label: t('animeDetail.info.score'), value: score },
    { icon: ShieldHalf, label: t('animeDetail.info.country'), value: COUNTRY_LABEL(bundle.countryOfOrigin, lang) },
    { icon: MessageCircle, label: t('animeDetail.info.members'), value: bundle.popularity ? `${Math.round(bundle.popularity / 1000)}k` : null },
  ].filter((row) => row.value);

  if (readerOpen) {
    return (
      <Suspense fallback={<LogoLoader />}>
        <MangaReader
          pages={readerPages}
          loading={readerLoading}
          error={readerError}
          externalUrl={readerExternal}
          workKey={workId}
          workTitle={title}
          chapterNumber={readingList?.[readerIdx]?.chapter ?? readingList?.[readerIdx]?.num ?? ''}
          chapters={readingList.map(c => ({ key: c.id, number: c.chapter ?? c.num, title: c.title || '' }))}
          currentChapter={readerIdx + 1}
          onSelectChapter={(i) => openChapter(i)}
          attribution={{ source: 'MangaDex' }}
          onClose={() => setReaderOpen(false)}
          onNextChapter={readerIdx < readingList.length - 1 ? () => openChapter(readerIdx + 1) : undefined}
          onPrevChapter={readerIdx > 0 ? () => openChapter(readerIdx - 1) : undefined}
          onRetry={() => openChapter(readerIdx)}
          onPageChange={onReaderPageChange}
        />
      </Suspense>
    );
  }

  return (
    <div className="relative min-h-dvh pb-28 lg:pb-10">
      <TopShade />
      <button
        onClick={() => shareWorkWith({ type, id, source, title: workTitle(bundle), cover: bundle.coverImage?.extraLarge || bundle.coverImage?.large }, handleShare)}
        aria-label={t('animeDetail.aria.share')}
        className="work-share fixed left-4 z-50 p-2"
        style={{ top: 'calc(var(--safe-top) + 12px)' }}
      >
        <Share2 size={22} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.4} />
      </button>
      <button onClick={() => navigate(-1)} className="fixed right-4 z-50 p-2 lg:hidden" style={{ top: 'calc(var(--safe-top) + 12px)' }}>
        <ArrowRight size={26} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />
      </button>

      <div className="relative overflow-hidden">
        {cover && (
          <>
            <img decoding="async" src={cover} alt="" className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-35" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/80 to-background" />
            <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.07] to-transparent" />
          </>
        )}
        {!cover && <div className="absolute inset-0 bg-background" />}

        <div className="relative z-10 max-w-3xl lg:max-w-[1500px] mx-auto px-4 pt-14 pb-6 work-hero" dir={dir}>
          <div className="work-hero-top flex gap-4 items-start mb-4">
            <div className="work-hero-cover w-[132px] flex-shrink-0">
            <motion.button
              data-work-cover
              onClick={() => cover && setImageViewerOpen(true)}
              className="relative w-full rounded-2xl overflow-hidden border border-white/15 active:scale-95 transition-transform shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)] no-callout"
              style={{ aspectRatio: '2/3', WebkitTouchCallout: 'none' }}
            >
              {cover && !posterBroken
                ? <img decoding="async" src={cover} alt={title} className="w-full h-full object-cover" onError={() => { if (!onDead()) setPosterBroken(true); }} />
                : <div className="w-full h-full bg-muted/30 flex items-center justify-center"><span className="text-4xl text-muted-foreground/30">{title?.charAt(0)}</span></div>
              }
              <div className="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-2xl pointer-events-none" />
            </motion.button>
            <CoversButton covers={covers} title={title} />
            </div>

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.05 }}
              className="work-hero-info flex-1 min-w-0 pt-1">
              <div className="mb-2.5">
                {workStatus && <div className="mb-1.5"><WorkStatusBadge status={workStatus} /></div>}
                <WorkTitles item={titleItem} type={section} titleClassName="text-xl lg:text-[34px] lg:!leading-tight" />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap mb-3.5">
                {score && (
                  <div className="flex items-center gap-1 bg-yellow-500/15 border border-yellow-500/20 rounded-full px-2 py-0.5">
                    <Star size={11} className="text-yellow-400" fill="currentColor" />
                    <span className="text-xs font-black text-yellow-400">{score}</span>
                  </div>
                )}
                {titleItem.type && (
                  <WorkTypeBadge label={typeLabelAr(titleItem, lang)} item={titleItem} section={type} />
                )}
                {year && (
                  <span className="text-[10px] font-bold text-white/60 bg-white/10 border border-white/10 px-2 py-0.5 rounded-full">{year}</span>
                )}
              </div>
            </motion.div>
          </div>

          <div className="work-hero-actions space-y-2">
            <ReleaseCountdown moment={workMoment(null, bundle)} kind={isManga ? 'manga' : bundle.format === 'MOVIE' ? 'movie' : 'anime'} />
            <div className="flex gap-2">
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={handlePrimary}
                disabled={notReleased}
                className="flex-1 flex flex-col items-center justify-center gap-1 min-h-[44px] py-1.5 px-3 rounded-xl bg-gradient-to-l from-primary to-primary/80 text-primary-foreground font-black disabled:opacity-40 shadow-[0_8px_24px_-8px_rgb(var(--neon-rgb)/0.65)]">
                <span className="flex items-center gap-2 text-sm">
                  {isManga ? <BookOpen size={16} /> : <PlayCircle size={17} className="fill-white/15" />}
                  {hasProgress
                    ? (isManga ? t('animeDetail.primary.continueReading') : t('animeDetail.primary.continueWatching'))
                    : (isManga ? t('animeDetail.primary.startReading') : t('animeDetail.primary.startWatching'))}
                  {progressChapter != null && (
                    <span className="text-[11px] font-bold opacity-85">• {isManga ? t('animeDetail.chapterWord') : t('animeDetail.episodeWord')} {progressChapter}</span>
                  )}
                </span>
                {isManga && progressPct > 0 && (
                  <span className="block w-full h-1 rounded-full bg-black/30 overflow-hidden" dir={dir}>
                    <span className="block h-full rounded-full bg-white" style={{ width: `${progressPct}%` }} />
                  </span>
                )}
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleFav} aria-label={t('animeDetail.aria.favorite')}
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${isFav ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Heart size={17} className={isFav ? 'fill-red-400' : ''} />
              </motion.button>
              <motion.button whileTap={{ scale: 0.88 }} onClick={handleNotif} aria-label={t('animeDetail.aria.notifications')}
                className={`w-11 h-11 flex flex-shrink-0 items-center justify-center rounded-xl border transition-all ${notifOn ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-[#1c1c1c] border-white/10 text-white/60'}`}>
                <Bell size={17} className={notifOn ? 'fill-primary' : ''} />
              </motion.button>
            </div>
            <RateWork work={{ section, id: workId, title, image: cover, genres: (bundle.genres || []).join(', ') }} finished={currentStatus === 'مكتمل'} released={!notReleased}>
              <LibraryButton selectedStatus={currentStatus} section={section} onSelect={handleAddToList} onRemove={handleRemove} />
            </RateWork>
            <ReportProblem type={type} id={id} source={source} title={title} number={progressChapter ?? null} />
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-8 max-w-3xl lg:max-w-[1500px] mx-auto" dir={dir}>
        <div className="relative flex bg-[#161616] border border-white/5 rounded-2xl p-1 mb-5 gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-white/70'
                }`}
              >
                {active && (
                  <motion.span layoutId="external-work-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-l from-primary to-primary/80 shadow-[0_6px_16px_-6px_rgb(var(--neon-rgb)/0.7)]" />
                )}
                <Icon size={12} className="relative max-[400px]:hidden" /> <span className="relative">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'overview' && (
          <div className="work-overview space-y-5">
            <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-3">
                <Info size={13} /> {t('animeDetail.synopsis.title')}
              </p>
              {synopsis ? (
                <>
                  <p className="text-sm leading-7 whitespace-pre-line text-white/80" dir="auto">{synopsisShort}</p>
                  {synopsis.length > 300 && (
                    <button onClick={() => setSynopsisExpanded((v) => !v)} className="flex items-center gap-1 text-[11px] text-primary font-bold mt-3">
                      {synopsisExpanded ? <><ChevronUp size={13} /> {t('animeDetail.synopsis.showLess')}</> : <><ChevronDown size={13} /> {t('animeDetail.synopsis.showMore')}</>}
                    </button>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">{t('animeDetail.synopsis.empty')}</p>
              )}
              {bundle.genres?.length > 0 && (
                <div className="mt-4 pt-4 border-t border-white/5 flex flex-wrap gap-1.5">
                  {bundle.genres.map((g, i) => (
                    <button key={g} onClick={() => navigate(`/discover?type=${section}&q=${encodeURIComponent(g)}`)}
                      className={`flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-full border font-bold transition-opacity hover:opacity-70 whitespace-nowrap ${GENRE_COLORS[i % GENRE_COLORS.length]}`}>
                      <Tag size={9} /> {genreNameIn(g, lang)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="work-facts">
              <p className="text-xs font-bold text-primary mb-3">{t('animeDetail.info.title')}</p>
              <div className="grid grid-cols-2 gap-2">
                {infoRows.map((row, i) => {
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

            <div className="rounded-2xl bg-[#161616] border border-white/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-primary mb-2">
                <ExternalLink size={13} /> {t('externalWork.sourceTitle')}
              </p>
              <p className="text-[11px] text-amber-400/90 bg-amber-400/10 rounded-lg py-2 px-3 leading-relaxed">{t('externalWork.noMalNotice')}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/[0.06] border border-white/10 px-2 py-1 text-[10px] font-bold text-white/55">
                  {isMangaDex ? t('externalWork.sourceMangaDex') : t('externalWork.sourceAniList')}
                </span>
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[11px] font-bold text-primary">
                  <ExternalLink size={11} /> {t('externalWork.openSource')}
                </a>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'chapters' && isManga && (
          <div className="mb-8">
            {!notReleased && <TalkCard type="manga" work={workId} title={title} last={Number(latestNumber) || 0} className="mb-3" />}
            {notReleased ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <BookOpen size={36} className="soon-text opacity-40 mb-3" />
                <p className="soon-text text-sm font-bold">{t('animeDetail.chapters.notYetShown')}</p>
              </div>
            ) : chaptersLoading && !chapters?.length ? (
              <ChapterRowsSkeleton label={t('animeDetail.chapters.searchingMangaDex')} />
            ) : readingList.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center">
                <BookOpen size={30} className="text-white/15 mx-auto mb-2" />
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
            ) : (
              <ChapterPanel
                chapters={readingList}
                marks={marks}
                labels={chapterLabels}
                workKey={workId}
                continueChapter={cont}
                latestNumber={latestNumber}
                missingCount={chapterStats.missing}
                officialLinks={officialLinks}
                report={{ type, id, source, title }}
                onRetry={chaptersFailed ? () => loadChapters() : null}
                workTitle={title}
                cover={cover}
                emptyText={t('externalWork.noChapters')}
                onOpen={(_ch, i) => openChapter(i)}
                onToggleMark={(ch) => {
                  toggleMark('manga', workId, ch.chapter);
                  setMarks(getMarks('manga', workId));
                }}
                onBulkUpTo={(n) => {
                  markUpTo('manga', workId, readingList.map(c => c.chapter), n);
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

        {activeTab === 'episodes' && !isManga && (
          <div className="mb-8">
            {epAired === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Film size={36} className="text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground text-sm">{t('externalWork.noEpisodes')}</p>
              </div>
            ) : (
              <>
                <TalkCard type="anime" work={workId} title={title} last={epAired} />
                <EpisodeList
                  malId={workId}
                  workKey={workId}
                  aired={epAired}
                  titles={epMeta}
                  labels={episodeLabels}
                  current={lastWatchedEpisode || 0}
                  onPlay={openAnimeEpisode}
                />
                <p className="mt-3 flex items-center gap-1.5 text-white/40 text-[11px]">
                  <BookOpen size={13} /> {t('externalWork.animeComingSoon')}
                </p>
                {epNotice && <p className="mt-1.5 text-[11px] font-bold text-amber-300/90">{t('externalWork.episodeAired')}: {t('externalWork.openSource')}</p>}
              </>
            )}
          </div>
        )}

        {activeTab === 'characters' && (
          <CharactersTab
            type={section}
            malId={null}
            characters={charData.characters}
            staff={charData.staff}
            item={titleItem}
          />
        )}

        {activeTab === 'stats' && (
          <WorkStats type={section} malId={workId} item={titleItem} />
        )}
      </div>

      <ImageViewer images={covers.map((c) => c.full)} title={title} open={imageViewerOpen} onClose={() => setImageViewerOpen(false)} />
    </div>
  );
}
