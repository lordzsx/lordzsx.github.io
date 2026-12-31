import { genreNameIn } from '@/lib/genres';
import TopShade from '@/components/work/TopShade';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight, CalendarDays, Clapperboard, Clock3, Heart, Info, MessageCircle,
  PlayCircle, Share2, ShieldHalf, Star, Trophy, Users,
} from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import WorkStatusBadge from '@/components/work/WorkStatusBadge';
import { resolveWorkStatus } from '@/lib/workStatus';
import ReleaseCountdown from '@/components/media/Countdown';
import { isWaiting, workMoment } from '@/lib/countdown';
import { useCountdownText } from '@/hooks/useCountdown';
import { getWorkBundle, getWorkStaff } from '@/lib/anilistWork';
import { cachedSynopsisAr, getSynopsisAr } from '@/lib/synopsisAr';
import { isBlocked, isAdultWork, sourceName } from '@/lib/contentFilter';
import { getBestImage } from '@/lib/imageUtils';
import CoversButton from '@/components/work/CoversButton';
import { useWorkCovers } from '@/hooks/useWorkCovers';
import { getDisplayTitle } from '@/lib/titleSystem';
import { addItem, deleteItem, getSection, isFavorite, toggleFavorite, updateItem, useLibraryVersion } from '@/lib/storage';
import { shareWork } from '@/lib/shareCard';
import { shareWorkWith } from '@/lib/share';
import { getOfficialPlatformLinks } from '@/lib/officialLinks';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { useLang } from '@/lib/i18n';
import { isBootPath } from '@/lib/bootPath';
import { toast } from '@/components/ui/use-toast';
import RateWork from '@/components/rating/RateWork';
import LibraryButton from '@/components/LibraryButton';
import WorkTitles from '@/components/work/WorkTitles';
import CharactersTab from '@/components/work/CharactersTab';
import { FranchiseSection, useFranchise } from '@/components/work/Franchise';
import RelatedSections from '@/components/RelatedSections';
import LoadFailed from '@/components/media/LoadFailed';
import ReportProblem from '@/components/work/ReportProblem';
import WorkPageSkeleton from '@/components/work/WorkPageSkeleton';
import TrailerModal from '@/components/TrailerModal';
import { movieRuntime, movieStatusKey } from '@/lib/movieMeta';

const yearOf = (value) => (value ? String(value).slice(0, 4) : '');

/** Closed until the film is out; it opens by itself when the countdown ends. */
function WatchFilm({ item, bundle, onWatch }) {
  const { t } = useLang();
  const waiting = useCountdownText(() => isWaiting(item, bundle));
  if (waiting) {
    return (
      <button type="button" disabled className="soon-pill flex min-h-[46px] flex-1 items-center justify-center gap-2 !rounded-xl px-3 text-sm font-black">
        <Clock3 size={17} /> {t('filter.status.upcoming')}
      </button>
    );
  }
  return (
    <motion.button whileTap={{ scale: 0.97 }} type="button" onClick={onWatch}
      className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-primary to-primary/80 px-3 text-sm font-black text-primary-foreground shadow-[0_8px_24px_-8px_rgb(var(--neon-rgb)/0.65)]">
      <PlayCircle size={18} className="fill-white/15" /> {t('animeDetail.primary.watchMovie')}
    </motion.button>
  );
}

function Fact({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/5 bg-white/[0.025] px-3 py-2.5">
      <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon size={14} />
      </span>
      <span className="min-w-0">
        <span className="mb-1 block text-[10px] leading-none text-muted-foreground">{label}</span>
        <span className="block truncate text-xs font-bold leading-none text-white/85">{value}</span>
      </span>
    </div>
  );
}

/** A standalone film page: no episodes, no chapters, no work tabs. */
export default function MovieDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const coldEntry = location.state?.restoredRoute || isBootPath(`${location.pathname}${location.search}`);
  const coldHiddenWork = coldEntry && isBlocked({ mal_id: id, section: 'anime' });
  const { t, dir, lang } = useLang();
  useScrollRestoration(`movie_${id}`);
  useLibraryVersion();

  const [item, setItem] = useState(null);
  const [bundle, setBundle] = useState(null);
  const { image, covers, onDead } = useWorkCovers('anime', id, bundle?.coverImage?.extraLarge || getBestImage(item?.images));
  const [staff, setStaff] = useState([]);
  const [relations, setRelations] = useState([]);
  const [officialLinks, setOfficialLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [retry, setRetry] = useState(0);
  const [arabicSynopsis, setArabicSynopsis] = useState(null);
  const [translating, setTranslating] = useState(lang === 'ar');
  const [showOriginal, setShowOriginal] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [isFav, setIsFav] = useState(() => isFavorite(`mal_${id}`, 'anime'));
  const franchise = useFranchise('anime', id);

  useEffect(() => {
    window.scrollTo(0, 0);
    let on = true;
    setLoading(true);
    setError(false);
    setBlocked(false);
    setItem(null);
    setBundle(null);
    setStaff([]);
    setRelations([]);
    setOfficialLinks([]);
    setShowOriginal(false);
    setIsFav(isFavorite(`mal_${id}`, 'anime'));

    getWorkBundle('anime', id).then((data) => { if (on) setBundle(data); }).catch(() => {});
    getWorkStaff('anime', id).then((data) => { if (on) setStaff(data || []); }).catch(() => {});
    getOfficialPlatformLinks(id, 'anime').then((data) => { if (on) setOfficialLinks(data || []); }).catch(() => {});

    jikanGet(`/anime/${id}/full`)
      .then((json) => {
        if (!on) return;
        const data = json?.data;
        if (!data || isBlocked(data)) {
          setBlocked(!!data);
          setItem(null);
          setLoading(false);
          return;
        }
        setItem(data);
        setError(false);
        setLoading(false);
        jikanGet(`/anime/${id}/relations`).then((j) => { if (on) setRelations(Array.isArray(j?.data) ? j.data : []); }).catch(() => {});
      })
      .catch(async () => {
        if (!on) return;
        const fallback = await getWorkBundle('anime', id, { allowStale: true }).catch(() => null);
        if (!on) return;
        if (!fallback?.title) { setError(true); setLoading(false); return; }
        if (isBlocked({ mal_id: id, section: 'anime', isAdult: fallback.isAdult, genres: fallback.genres })) {
          setBlocked(true); setLoading(false); return;
        }
        const cover = fallback.coverImage?.extraLarge || fallback.coverImage?.large || '';
        setItem({
          mal_id: Number(id),
          type: 'Movie',
          title: fallback.title?.english || fallback.title?.romaji || fallback.title?.native || '',
          title_english: fallback.title?.english || null,
          title_romaji: fallback.title?.romaji || null,
          title_japanese: fallback.title?.native || null,
          title_synonyms: fallback.synonyms || [],
          images: { jpg: { large_image_url: cover, image_url: cover } },
          synopsis: null,
          genres: (fallback.genres || []).map((name) => ({ name })),
          status: fallback.status || null,
          score: fallback.averageScore ? fallback.averageScore / 10 : null,
          duration: null,
          aired: fallback.startDate ? { from: `${fallback.startDate.year}-01-01` } : null,
        });
        setError(false);
        setLoading(false);
      });

    return () => { on = false; };
  }, [id, retry]);

  // The film page must not stay on its dark skeleton if both providers hang.
  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => {
      setLoading(false);
      setError((current) => current || true);
    }, 12000);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    let on = true;
    if (lang !== 'ar') {
      setArabicSynopsis(null);
      setTranslating(false);
      return undefined;
    }
    const cached = cachedSynopsisAr('anime', id);
    if (cached) { setArabicSynopsis(cached); setTranslating(false); return undefined; }
    setArabicSynopsis(null);
    setTranslating(true);
    getSynopsisAr('anime', id)
      .then((text) => { if (on && text) setArabicSynopsis(text); })
      .catch(() => {})
      .finally(() => { if (on) setTranslating(false); });
    return () => { on = false; };
  }, [id, lang]);

  const titleItem = useMemo(() => (item ? {
    ...item,
    title: bundle?.title?.english || item.title,
    title_english: bundle?.title?.english || item.title_english,
    title_romaji: bundle?.title?.romaji || item.title_romaji,
    title_japanese: bundle?.title?.native || item.title_japanese,
    title_synonyms: [...new Set([...(item.title_synonyms || []), ...(bundle?.synonyms || [])])],
  } : null), [item, bundle]);

  if (coldHiddenWork) return <Navigate to="/" replace />;

  if (loading) return <WorkPageSkeleton />;

  const bannedByAniList = !!bundle && isBlocked({ mal_id: id, section: 'anime', isAdult: bundle.isAdult, genres: bundle.genres });

  if (blocked || bannedByAniList) {
    // Same rule as work pages: a restored film that is now hidden must not
    // become the app's opening screen.
    if (coldEntry) return <Navigate to="/" replace />;
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 text-center" dir={dir}>
        <p className="text-muted-foreground">{t('animeDetail.blocked.message')}</p>
        <button onClick={() => navigate(-1)} className="text-primary text-sm">{t('movieDetail.back')}</button>
      </div>
    );
  }

  if (error || !item) {
    return (
      <LoadFailed id={`movie-detail:${id}`} message={t('movieDetail.loadFailed')} onRetry={() => setRetry((value) => value + 1)}
        onBack={() => navigate('/movies')} backLabel={t('movieDetail.backToMovies')} />
    );
  }

  const backdrop = bundle?.bannerImage || image;
  const studios = (item.studios || []).map((studio) => studio.name).filter(Boolean);
  const year = item.year || yearOf(item.aired?.from);
  const runtime = movieRuntime(item.duration, lang);
  const releaseDate = item.aired?.from ? String(item.aired.from).slice(0, 10) : '';
  const originalSynopsis = item.synopsis || String(bundle?.description || '').replace(/<[^>]+>/g, ' ') || '';
  const synopsis = lang === 'ar' && !showOriginal ? (arabicSynopsis || '') : originalSynopsis;
  const synopsisWaitingAr = lang === 'ar' && !showOriginal && !arabicSynopsis;
  const libItem = getSection('anime').find((entry) => String(entry.malId) === String(id));
  const currentStatus = libItem?.status || null;

  const handleAdd = (status) => {
    if (!item) return;
    if (libItem?.status === status) {
      deleteItem('anime', libItem.id);
      return;
    }
    if (libItem) {
      updateItem('anime', libItem.id, { status });
      return;
    }
    addItem('anime', {
      title: getDisplayTitle(titleItem),
      type: 'Movie',
      score: item.score || null,
      imageUrl: image,
      genre: (item.genres || []).map((genre) => genre.name).join(', '),
      rating: item.rating || null,
      isAdult: isAdultWork(item),
      status,
      notes: '',
      malId: String(id),
      airingStatus: item.status || null,
      releaseDate: item.aired?.from || null,
      title_english: item.title_english || '',
      title_japanese: item.title_japanese || '',
      synonyms: (item.title_synonyms || []).join(','),
    });
    toast({ title: t('animeDetail.toast.addedToList', { title: getDisplayTitle(titleItem), status }) });
  };

  const handleFav = () => {
    toggleFavorite({
      id: `mal_${id}`,
      title: getDisplayTitle(titleItem),
      genre: (item.genres || []).map((genre) => genre.name).join(', '),
      rating: item.rating || null,
      isAdult: isAdultWork(item),
      imageUrl: image,
      score: item.score,
    }, 'anime');
    setIsFav(isFavorite(`mal_${id}`, 'anime'));
  };

  const handleShare = async () => {
    const result = await shareWork({
      title: getDisplayTitle(titleItem),
      url: `${window.location.origin}/movies/${id}`,
      imageUrl: image,
      kindLabel: 'Movie',
      meta: [year, runtime, item.score ? `⭐ ${Number(item.score).toFixed(1)}` : ''].filter(Boolean).join(' • '),
      genres: (item.genres || []).map((genre) => genre.name).filter(Boolean),
      hook: t('movieDetail.shareHook'),
    });
    if (result === 'copied') toast({ title: t('animeDetail.toast.linkCopied') });
  };

  const statusKey = movieStatusKey(item.status);
  const status = resolveWorkStatus(/** @type {any} */ ({ type: 'anime', item, bundle }));
  const soon = status?.code === 'UPCOMING';
  const facts = [
    { icon: Clapperboard, label: t('movieDetail.facts.format'), value: 'Movie' },
    { icon: ShieldHalf, label: t('movieDetail.facts.status'), value: soon ? <span className="soon-text">{t(status.labelKey)}</span> : statusKey ? t(statusKey) : item.status },
    { icon: CalendarDays, label: t('movieDetail.facts.release'), value: releaseDate || year },
    { icon: Clock3, label: t('movieDetail.facts.runtime'), value: runtime },
    { icon: Clapperboard, label: t('movieDetail.facts.studio'), value: studios.join(', ') },
    { icon: ShieldHalf, label: t('movieDetail.facts.rating'), value: item.rating },
    { icon: Trophy, label: t('movieDetail.facts.rank'), value: item.rank ? `#${item.rank}` : '' },
    { icon: MessageCircle, label: t('movieDetail.facts.members'), value: item.members ? `${(item.members / 1000).toFixed(0)}k` : '' },
    { icon: Clapperboard, label: t('movieDetail.facts.source'), value: sourceName(item.source) },
    { icon: Heart, label: lang === 'en' ? 'Favorites' : 'المفضلة', value: bundle?.favourites ? bundle.favourites.toLocaleString(lang === 'en' ? 'en' : 'ar') : '' },
  ];
  const scoreDistribution = (bundle?.stats?.scoreDistribution || [])
    .map((row) => ({ score: Number(row.score) / 10, amount: Number(row.amount) || 0 }))
    .filter((row) => row.score > 0)
    .sort((a, b) => a.score - b.score);
  const maxScoreAmount = Math.max(1, ...scoreDistribution.map((row) => row.amount));

  return (
    <div className="relative min-h-dvh pb-28 lg:pb-10" dir={dir}>
      <TopShade />
      <button type="button" onClick={() => shareWorkWith({ type: 'movie', id, title: getDisplayTitle(titleItem), cover: image }, handleShare)} aria-label={t('movieDetail.share')}
        className="work-share fixed left-4 z-50 p-2" style={{ top: 'calc(var(--safe-top) + 12px)' }}>
        <Share2 size={22} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.4} />
      </button>
      <button type="button" onClick={() => {
        const idx = Number(window.history.state?.idx) || 0;
        navigate(idx > 0 ? -1 : '/movies', idx > 0 ? undefined : { replace: true });
      }} aria-label={t('movieDetail.back')}
        className="fixed right-4 z-[75] p-2 lg:hidden" style={{ top: 'calc(var(--safe-top) + 12px)' }}>
        <ArrowRight size={26} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />
      </button>

      <header className="relative overflow-hidden">
        {backdrop && (
          <>
            <img src={backdrop} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/80 to-background" />
            <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.07] to-transparent" />
          </>
        )}
        <div className="relative z-10 mx-auto max-w-3xl lg:max-w-[1500px] px-4 pb-6 pt-16 work-hero">
          <span className="work-hero-label mb-4 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-black text-primary">
            <Clapperboard size={11} /> {t('movieDetail.pageLabel')}
          </span>

          <div className="work-hero-top mb-4 flex items-start gap-4">
            <div className="work-hero-cover w-[132px] flex-shrink-0">
            <motion.div data-work-cover
              className="w-full overflow-hidden rounded-2xl border border-white/15 bg-muted/20 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.75)]"
              style={{ aspectRatio: '2/3' }}>
              {image ? (
                <img src={image} alt={getDisplayTitle(titleItem)} className="h-full w-full object-cover" onError={onDead} />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-4xl font-black text-muted-foreground/25">
                  {getDisplayTitle(titleItem).charAt(0)}
                </div>
              )}
            </motion.div>
            <CoversButton covers={covers} title={getDisplayTitle(titleItem)} />
            </div>

            <div className="work-hero-info min-w-0 flex-1 pt-1 lg:mb-2">
              {soon ? <div className="mb-1.5"><WorkStatusBadge status={status} /></div> : null}
              <WorkTitles item={titleItem} type="anime" titleClassName="text-xl lg:text-[34px] lg:!leading-tight" />
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {item.score ? (
                  <span className="flex items-center gap-1 rounded-full border border-yellow-500/20 bg-yellow-500/15 px-2 py-0.5 text-xs font-black text-yellow-400">
                    <Star size={11} fill="currentColor" /> {item.score}
                  </span>
                ) : null}
                <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/70">{'Movie'}</span>
                {year ? <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/60">{year}</span> : null}
                {runtime ? (
                  <span className="flex items-center gap-1 rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/60">
                    <Clock3 size={10} /> {runtime}
                  </span>
                ) : null}
                {item.rating ? <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/60">{item.rating}</span> : null}
              </div>
            </div>
          </div>

          <div className="work-hero-actions space-y-2">
            <ReleaseCountdown moment={workMoment(item, bundle)} kind="movie" />
            <div className="flex gap-2">
              <WatchFilm item={item} bundle={bundle} onWatch={() => navigate(`/watch/${id}/1`, { state: { fromWork: true } })} />
              <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={handleFav} aria-label={t('movieDetail.favorite')}
                className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border transition-all ${isFav ? 'border-red-500/30 bg-red-500/10 text-red-400' : 'border-white/10 bg-[#1c1c1c] text-white/60'}`}>
                <Heart size={17} className={isFav ? 'fill-red-400' : ''} />
              </motion.button>
            </div>
            <RateWork work={{ section: 'anime', id: String(id), title: getDisplayTitle(titleItem), image, genres: (item.genres || []).map((g) => g.name).join(', ') }} finished={currentStatus === 'مكتمل'} released={!soon}>
              <LibraryButton selectedStatus={currentStatus} section="anime" onSelect={handleAdd}
                onRemove={() => { if (libItem) deleteItem('anime', libItem.id); }} />
            </RateWork>
            <ReportProblem type="anime" id={id} title={getDisplayTitle(titleItem)} film />
          </div>
        </div>
      </header>

      <main className="work-overview mx-auto max-w-3xl lg:max-w-[1500px] space-y-5 px-4 lg:px-8" dir={dir}>
        <section className="rounded-2xl border border-white/5 bg-[#161616] p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary"><Info size={13} /> {t('movieDetail.story')}</p>
          {synopsisWaitingAr ? (
            <div className="space-y-2" aria-busy="true">
              {translating ? <p className="text-[11px] text-muted-foreground">{t('animeDetail.synopsis.translating')}</p> : null}
              <span className="block h-3 w-full rounded-full shimmer" />
              <span className="block h-3 w-[92%] rounded-full shimmer" />
              <span className="block h-3 w-[76%] rounded-full shimmer" />
            </div>
          ) : synopsis ? (
            <p className="whitespace-pre-line text-sm leading-7 text-white/80" dir="auto">{synopsis}</p>
          ) : (
            <p className="text-xs text-muted-foreground">{t('animeDetail.synopsis.empty')}</p>
          )}
          {lang === 'ar' && arabicSynopsis && originalSynopsis ? (
            <button type="button" onClick={() => setShowOriginal((value) => !value)}
              className="mt-3 text-[11px] font-bold text-muted-foreground hover:text-foreground">
              {showOriginal ? t('movieDetail.showTranslation') : t('movieDetail.showOriginal')}
            </button>
          ) : null}
          {(item.genres || []).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/5 pt-4">
              {(item.genres || []).map((genre) => (
                <span key={genre.mal_id || genre.name} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/60">
                  {genreNameIn(genre.name, lang)}
                </span>
              ))}
            </div>
          )}
        </section>

        {bundle?.trailer?.id && bundle?.trailer?.site === 'youtube' && (
          <section className="rounded-2xl border border-white/5 bg-[#161616] p-4">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary"><Clapperboard size={13} /> {t('animeDetail.trailer.title')}</p>
            <button type="button" onClick={() => setTrailerOpen(true)}
              className="group relative w-full max-w-[620px] overflow-hidden rounded-xl border border-white/10 bg-black text-start active:scale-[0.99]">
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
          </section>
        )}

        {scoreDistribution.length >= 3 && (
          <section className="rounded-2xl border border-white/5 bg-[#161616] p-4">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary">
              <Star size={13} /> {lang === 'en' ? 'Audience ratings' : 'تقييمات الجمهور'}
            </p>
            <div className="space-y-1.5">
              {scoreDistribution.map((row) => (
                <div key={row.score} className="flex items-center gap-2">
                  <span className="w-6 text-[9px] font-bold text-white/40">{Number.isInteger(row.score) ? row.score : row.score.toFixed(1)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                    <span className="block h-full rounded-full bg-gradient-to-r from-primary to-amber-400"
                      style={{ width: `${Math.max(3, (row.amount / maxScoreAmount) * 100)}%` }} />
                  </span>
                  <span className="w-9 text-end text-[8.5px] font-bold text-white/30">{row.amount.toLocaleString(lang === 'en' ? 'en' : 'ar')}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section id="movie-data" className="work-facts rounded-2xl border border-white/5 bg-[#161616] p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary">
            <Info size={13} /> {t('movieDetail.facts.title')}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {facts.map((fact, index) => <Fact key={index} {...fact} />)}
          </div>
        </section>

        {staff.length > 0 && (
          <section className="rounded-2xl border border-white/5 bg-[#161616] p-4">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary"><Users size={13} /> {t('animeDetail.staff.title')}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {staff.slice(0, 9).map((person, index) => (
                <div key={`${person.person?.mal_id || index}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/5 bg-white/[0.025] p-2">
                  {person.person?.images?.jpg?.image_url ? (
                    <img src={person.person.images.jpg.image_url} alt="" loading="lazy" className="h-9 w-9 flex-shrink-0 rounded-full object-cover" />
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
          </section>
        )}

        {officialLinks.length > 0 && (
          <section className="rounded-2xl border border-white/5 bg-[#161616] p-4">
            <p className="mb-3 text-xs font-bold text-primary">{t('movieDetail.official')}</p>
            <div className="flex flex-wrap gap-2">
              {officialLinks.map((link) => (
                <a key={link.id || link.url} href={link.url} target="_blank" rel="noopener noreferrer"
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-bold text-white/75 active:scale-95">
                  {link.label}
                </a>
              ))}
            </div>
          </section>
        )}

        <section id="movie-characters" className="rounded-2xl border border-white/5 bg-[#161616] p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-bold text-primary">
            <Users size={13} /> {t('movieDetail.characters')}
          </p>
          <CharactersTab type="anime" kind="movie" malId={id} anilistId={bundle?.id || item?._anilist_id || null} characters={[]} hideHeader />
        </section>

        <FranchiseSection type="anime" malId={id} list={franchise} />
        <RelatedSections malId={id} type="anime" relations={relations} genres={item.genres} />
      </main>
      <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)}
        youtubeId={bundle?.trailer?.id} title={getDisplayTitle(titleItem)} poster={image} />
    </div>
  );
}
