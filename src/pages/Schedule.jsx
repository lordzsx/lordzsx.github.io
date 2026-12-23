import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar, CalendarDays, Radio, RefreshCw, Sparkles, WifiOff, Clock3,
} from 'lucide-react';
import PosterCard from '@/components/media/PosterCard';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { prefetchDetail } from '@/lib/prefetch';
import { openQuickActions } from '@/lib/quickActions';
import { detailPathFor } from '@/lib/workId';
import { checkNewEpisodes } from '@/lib/episodeChecker';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { loadPageState, savePageState } from '@/lib/pageState';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { typeLabelAr } from '@/lib/workKind';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';
import {
  readScheduleCache, writeScheduleCache, fetchScheduleDay,
  parseBroadcast, ksaTime, airingState,
} from '@/lib/scheduleData';

const DAYS = [
  { key: 'sunday', labelKey: 'schedule.day.sunday', shortKey: 'schedule.day.short.sunday' },
  { key: 'monday', labelKey: 'schedule.day.monday', shortKey: 'schedule.day.short.monday' },
  { key: 'tuesday', labelKey: 'schedule.day.tuesday', shortKey: 'schedule.day.short.tuesday' },
  { key: 'wednesday', labelKey: 'schedule.day.wednesday', shortKey: 'schedule.day.short.wednesday' },
  { key: 'thursday', labelKey: 'schedule.day.thursday', shortKey: 'schedule.day.short.thursday' },
  { key: 'friday', labelKey: 'schedule.day.friday', shortKey: 'schedule.day.short.friday' },
  { key: 'saturday', labelKey: 'schedule.day.saturday', shortKey: 'schedule.day.short.saturday' },
];

const DAY_KEYS = DAYS.map(d => d.key);
const DAY_INDEX = Object.fromEntries(DAY_KEYS.map((key, i) => [key, i]));

function getWeekDates(now) {
  const d = new Date(now);
  const sunday = new Date(d);
  sunday.setDate(d.getDate() - d.getDay());
  sunday.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const dd = new Date(sunday);
    dd.setDate(sunday.getDate() + i);
    return dd;
  });
}

function getTodayKey(now) {
  return DAY_KEYS[new Date(now).getDay()];
}

function msToNextMidnight(now) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function relativeMs(ms, isEn) {
  const abs = Math.abs(ms);
  const mins = Math.round(abs / 60000);
  if (mins < 1) return isEn ? 'now' : 'الآن';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  if (hours < 24) return `${hours}h${rest ? ` ${rest}m` : ''}`;
  const days = Math.floor(hours / 24);
  return `${days}day${days === 1 ? '' : 's'}`;
}

function dateShort(date, isEn) {
  try {
    return new Intl.DateTimeFormat(isEn ? 'en' : 'ar-u-nu-latn', { day: 'numeric', month: 'short' }).format(date);
  } catch { return `${date.getDate()}`; }
}

function fullDate(date, isEn) {
  try {
    return new Intl.DateTimeFormat(isEn ? 'en' : 'ar-u-nu-latn', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }).format(date);
  } catch { return date.toDateString(); }
}

function SkeletonGrid({ cardSize }) {
  return (
    <div className={`grid ${gridColsClass(cardSize)} gap-2.5 lg:gap-3.5`}>
      {Array.from({ length: 18 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-white/[0.05] bg-white/[0.035]">
          <div className="aspect-[2/3] animate-pulse bg-gradient-to-br from-white/[0.09] via-white/[0.035] to-white/[0.08]" />
          <div className="space-y-1.5 p-2">
            <div className="h-2.5 w-4/5 animate-pulse rounded bg-white/[0.09]" />
            <div className="h-2 w-3/5 animate-pulse rounded bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ScheduleCard({ anime, index, state, time, isEn, onOpen }) {
  const workId = anime.mal_id;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 360, damping: 30, delay: Math.min(index, 14) * 0.012 }}
      className={`relative ${state?.kind === 'live' ? 'rounded-2xl ring-1 ring-emerald-400/30' : ''}`}
      onPointerDown={() => workId && prefetchDetail('anime', workId, anime)}
    >
      <PosterCard
        image={getBestImage(anime.images)}
        title={getDisplayTitle(anime)}
        meta={anime.episodes ? (isEn ? `${anime.episodes} episodes` : `${anime.episodes} حلقة`) : ''}
        score={anime.score}
        topLeft={typeLabelAr(anime, isEn ? 'en' : 'ar')}
        topRight={time ? <span className="inline-flex items-center gap-1"><Clock3 size={9} />{time}</span> : null}
        bottomRight={state?.kind === 'live' ? (isEn ? 'LIVE' : 'الآن') : state?.kind === 'soon' ? (isEn ? `in ${relativeMs(state.inMs, true)}` : `بعد ${relativeMs(state.inMs, false)}`) : null}
        index={index}
        onLongPress={() => openQuickActions(anime, 'anime')}
        selectItem={anime}
        selectSection="anime"
        libraryId={workId}
        librarySection="anime"
        onClick={onOpen}
      />
      {state?.kind === 'live' && (
        <div className="absolute inset-x-2 bottom-0 h-0.5 overflow-hidden rounded-full bg-black/50">
          <motion.div className="h-full rounded-full bg-emerald-400" initial={{ width: 0 }} animate={{ width: `${Math.round(state.progress * 100)}%` }} transition={{ duration: 0.6 }} />
        </div>
      )}
    </motion.div>
  );
}

export default function Schedule() {
  const { t, lang, dir } = useLang();
  const isEn = lang === 'en';
  const appearance = useAppearance();
  const navigate = useNavigate();
  useScrollRestoration('schedule');

  const [now, setNow] = useState(() => new Date());
  const todayKey = getTodayKey(now);
  const [savedSched] = useState(() => loadPageState('schedule') || {});
  const [activeDay, setActiveDay] = useState(DAY_KEYS.includes(savedSched.activeDay) ? savedSched.activeDay : todayKey);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(0);

  const abortRef = useRef(null);
  const prevTodayRef = useRef(todayKey);
  const weekDates = getWeekDates(now);
  const activeIndex = DAY_INDEX[activeDay] ?? 0;
  const isToday = activeDay === todayKey;
  const activeDate = weekDates[activeIndex];

  useEffect(() => { savePageState('schedule', { activeDay }); }, [activeDay]);
  useEffect(() => () => { abortRef.current?.abort(); }, []);

  // If the clock crosses midnight while today's tab is open, follow the day.
  useEffect(() => {
    if (todayKey !== prevTodayRef.current) {
      if (activeDay === prevTodayRef.current) setActiveDay(todayKey);
      prevTodayRef.current = todayKey;
    }
  }, [todayKey, activeDay]);

  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msToNextMidnight(now));
    return () => clearTimeout(timer);
  }, [now]);

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => { checkNewEpisodes().catch(() => {}); }, []);

  const loadDay = useCallback(async (day, { force = false } = {}) => {
    abortRef.current?.abort();
    const cached = readScheduleCache(day);
    if (cached) {
      setItems(filterItems(cached.items));
      setUpdatedAt(cached.at || 0);
      setLoading(false);
      setRefreshing(false);
      if (!cached.stale && !force) return;
    } else {
      setItems([]);
      setLoading(true);
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRefreshing(true);
    setError('');
    try {
      const fresh = await fetchScheduleDay(day, { signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      const filtered = filterItems(fresh);
      setItems(filtered);
      writeScheduleCache(day, fresh);
      setUpdatedAt(Date.now());
    } catch (e) {
      if (e?.name === 'AbortError' || ctrl.signal.aborted) return;
      setError(e?.message || (isEn ? 'Could not load the schedule.' : 'تعذّر تحميل الجدول.'));
      if (!cached) setItems([]);
    } finally {
      if (!ctrl.signal.aborted) { setLoading(false); setRefreshing(false); }
    }
  }, [isEn]);

  useEffect(() => { loadDay(activeDay); }, [activeDay, loadDay]);

  // Warm the neighbouring days after the active one paints. It makes day
  // switching feel instant without fetching all seven days up front.
  useEffect(() => {
    if (loading) return undefined;
    const neighbours = [DAY_KEYS[(activeIndex + 1) % 7], DAY_KEYS[(activeIndex + 6) % 7]];
    const timer = setTimeout(() => {
      for (const day of neighbours) {
        const cached = readScheduleCache(day);
        if (cached && !cached.stale) continue;
        fetchScheduleDay(day)
          .then(list => writeScheduleCache(day, list))
          .catch(() => {});
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [activeIndex, loading]);

  // Refresh when the tab becomes visible again (a long break can cross an airing).
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') loadDay(activeDay); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [activeDay, loadDay]);

  const decorated = useMemo(() => items.map(anime => {
    const state = airingState(anime, activeDate, now.getTime());
    return {
      anime,
      state,
      time: ksaTime(anime, isEn),
      minutes: parseBroadcast(anime)?.minutes ?? Number.MAX_SAFE_INTEGER,
    };
  }), [items, activeDate, now, isEn]);

  const visible = useMemo(() => [...decorated].sort((a, b) => a.minutes - b.minutes), [decorated]);

  const liveCount = useMemo(() => decorated.filter(d => d.state.kind === 'live').length, [decorated]);
  const nextUp = useMemo(() => decorated
    .filter(d => d.state.kind === 'soon')
    .sort((a, b) => a.state.inMs - b.state.inMs)
    .slice(0, 3), [decorated]);

  const updatedLabel = updatedAt ? relativeMs(Date.now() - updatedAt, isEn) : '—';
  const dayLabel = DAYS[activeIndex] ? t(DAYS[activeIndex].labelKey) : '';

  return (
    <div className="p-3 lg:p-5 pb-28 lg:pb-10" dir={dir}>
      {/* Hero */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative mb-4 overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(220,20,60,.18),transparent_55%),radial-gradient(100%_100%_at_100%_100%,rgba(124,58,237,.13),transparent_60%)] p-4 lg:p-5"
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/15 shadow-[0_10px_24px_-14px_rgba(220,20,60,.9)]">
            <CalendarDays size={21} className="text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black text-foreground">{t('schedule.title')}</h1>
              {liveCount > 0 && (
                <span className="flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                  <Radio size={10} className="animate-pulse" /> {liveCount} {isEn ? 'live' : 'مباشر'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] font-bold text-muted-foreground">{isToday ? t('schedule.today') : dayLabel} · {fullDate(activeDate, isEn)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[9.5px] font-bold text-foreground/70">{isEn ? `${items.length} works` : `${items.length} عمل`}</span>
              <span className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[9.5px] font-bold text-foreground/70">{isEn ? `updated ${updatedLabel}` : `تحديث ${updatedLabel}`}</span>
              <span className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[9.5px] font-bold text-foreground/70">{isEn ? 'KSA time' : 'بتوقيت مكة'}</span>
            </div>
          </div>
          <button
            onClick={() => loadDay(activeDay, { force: true })}
            disabled={refreshing}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[10.5px] font-black text-foreground/70 transition-all hover:text-foreground active:scale-95 disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> {isEn ? 'Refresh' : 'تحديث'}
          </button>
        </div>
      </motion.section>

      {/* Day strip */}
      <div className="mb-3 grid grid-cols-7 gap-1">
        {DAYS.map((day, i) => {
          const isActive = day.key === activeDay;
          const isDayToday = day.key === todayKey;
          return (
            <motion.button
              key={day.key}
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveDay(day.key)}
              className={`relative flex flex-col items-center gap-0.5 rounded-2xl border px-1 py-2 text-center transition-colors ${
                isActive ? 'border-transparent text-white' : isDayToday ? 'border-primary/30 bg-primary/[0.06] text-primary' : 'border-white/[0.06] bg-white/[0.025] text-muted-foreground hover:text-foreground'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="schedule-day-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="pointer-events-none absolute inset-0 rounded-2xl bg-primary shadow-[0_10px_28px_-12px_rgba(220,20,60,.9)]"
                />
              )}
              <span className="relative z-10 text-[11.5px] font-black">{t(day.shortKey)}</span>
              <span className="relative z-10 text-[9px] font-bold opacity-65" dir="ltr">{dateShort(weekDates[i], isEn)}</span>
              {isDayToday && <span className="relative z-10 mt-0.5 h-1 w-1 rounded-full bg-current" />}
            </motion.button>
          );
        })}
      </div>

      {/* Next up strip */}
      {nextUp.length > 0 && !loading && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-black text-muted-foreground">
            <Sparkles size={12} className="text-primary" /> {isEn ? 'Coming up' : 'القادم'}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {nextUp.map(({ anime, state, time }) => (
              <button key={anime.mal_id} onClick={() => navigate(detailPathFor('anime', anime.mal_id))}
                className="flex min-w-[150px] flex-1 items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] p-2 text-start transition-colors hover:border-primary/25">
                <img src={getBestImage(anime.images)} alt="" loading="lazy" className="h-12 w-9 flex-shrink-0 rounded-md object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-[10.5px] font-black text-foreground">{getDisplayTitle(anime)}</span>
                  <span className="mt-0.5 block text-[9.5px] font-bold text-primary">{time} · {isEn ? `in ${relativeMs(state.inMs, true)}` : `بعد ${relativeMs(state.inMs, false)}`}</span>
                </span>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* Content */}
      {loading && items.length === 0 ? (
        <SkeletonGrid cardSize={appearance.cardSize} />
      ) : error && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-red-500/15 bg-red-500/[0.03] py-16 text-center">
          <WifiOff size={34} className="mb-3 text-red-400/60" />
          <p className="text-sm font-bold text-foreground">{isEn ? 'Schedule unavailable' : 'تعذّر تحميل الجدول'}</p>
          <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">{error}</p>
          <ErrorDetails details={error} context={{ source: 'Schedule' }} compact className="mt-2" />
          <button onClick={() => loadDay(activeDay, { force: true })} className="mt-4 flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-[11px] font-black text-white active:scale-95">
            <RefreshCw size={13} /> {isEn ? 'Try again' : 'إعادة المحاولة'}
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Calendar size={40} className="mb-3 text-muted-foreground/20" />
          <p className="text-sm font-bold text-muted-foreground">{t('schedule.noAiringToday')}</p>
        </div>
      ) : (
        <motion.div layout className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map(({ anime, state, time }, i) => (
              <ScheduleCard
                key={anime.mal_id}
                anime={anime}
                index={i}
                state={state}
                time={time}
                isEn={isEn}
                onOpen={() => navigate(detailPathFor('anime', anime.mal_id))}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {refreshing && items.length > 0 && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-black/80 px-3 py-1.5 text-[10px] font-black text-white/70 backdrop-blur">
          <RefreshCw size={11} className="mr-1 inline animate-spin" /> {isEn ? 'Updating…' : 'جارٍ التحديث…'}
        </div>
      )}
    </div>
  );
}
