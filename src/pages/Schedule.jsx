import Cover from '@/components/media/Cover';
import LibraryMark from '@/components/media/LibraryMark';
import SelectMark from '@/components/media/SelectMark';
import { useSelectable } from '@/lib/multiSelect';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar, RefreshCw, WifiOff, Play,
} from 'lucide-react';
import PageHead from '@/components/PageHead';
import { RowCardSkeleton } from '@/components/media/Volume';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { detailPathFor } from '@/lib/workId';
import { checkNewEpisodes } from '@/lib/episodeChecker';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { loadPageState, savePageState } from '@/lib/pageState';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { typeLabelAr } from '@/lib/workKind';
import UnifiedFilter, { EMPTY_FILTER, FilterTrigger } from '@/components/UnifiedFilter';
import { matchesFilter } from '@/lib/filterMatch';
import { narrows, normalizeFilter } from '@/lib/filterSpec';
import { presentTypes } from '@/lib/filterOptions';
import { presentGenreIds } from '@/lib/genres';
import { useFilterable } from '@/hooks/useFilterable';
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
  const [d, h, m] = isEn ? ['d', 'h', 'm'] : [' ي', ' س', ' د'];
  if (mins < 60) return `${mins}${m}`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  // Past a few hours the minutes only crowd the band; the airing time sits beside it.
  if (hours < 24) return `${hours}${h}${rest && hours < 3 ? ` ${rest}${m}` : ''}`;
  const days = Math.floor(hours / 24);
  return `${days}${d}`;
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

function ScheduleCard({ anime, state, time, onOpen }) {
  const { t, lang } = useLang();
  const pick = useSelectable([{ item: anime, section: 'anime' }]);
  return (
    <motion.button
      {...pick.cardProps}
      data-selected={pick.state === 'all' ? '' : undefined}
      type="button"
      layout
      variants={{
        hide: { opacity: 0.85, y: 46, scale: 0.97 },
        show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 1000, damping: 34, mass: 0.4 } },
      }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      onClick={(e) => { if (!pick.press(e)) onOpen(); }}
      className="sched-card group"
      data-state={state.kind}
    >
      <span className="sched-card-art">
        <Cover src={getBestImage(anime.images)} workId={anime.mal_id} title={getDisplayTitle(anime)} loading="lazy" />
        {pick.selecting ? null : <LibraryMark section="anime" workId={anime.mal_id} item={anime} className="absolute start-1.5 top-1.5" />}
        <span className="sched-card-time">{time || t('schedule.noTime')}</span>
        {state.kind === 'live' && <span className="sched-card-live">{t('schedule.now')}</span>}
        <SelectMark pick={pick} />
      </span>
      <span className="sched-card-title">{getDisplayTitle(anime)}</span>
      <span className="sched-card-meta">{typeLabelAr(anime, lang === 'en' ? 'en' : 'ar')}</span>
    </motion.button>
  );
}

export default function Schedule() {
  const { t, lang, dir } = useLang();
  const isEn = lang === 'en';
  const navigate = useNavigate();
  useScrollRestoration('schedule');

  const [now, setNow] = useState(() => new Date());
  const todayKey = getTodayKey(now);
  const [savedSched] = useState(() => loadPageState('schedule') || {});
  const [activeDay, setActiveDay] = useState(DAY_KEYS.includes(savedSched.activeDay) ? savedSched.activeDay : todayKey);
  const [filter, setFilter] = useState(() => normalizeFilter(savedSched.filter));
  const [filterOpen, setFilterOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(0);

  // The first day comes with the page; only a change of day moves its cards.
  const dayMoved = useRef(false);
  const [dayAtOpen] = useState(activeDay);
  if (activeDay !== dayAtOpen) dayMoved.current = true;
  const abortRef = useRef(null);
  const prevTodayRef = useRef(todayKey);
  const weekDates = getWeekDates(now);
  const activeIndex = DAY_INDEX[activeDay] ?? 0;
  const isToday = activeDay === todayKey;
  const activeDate = weekDates[activeIndex];

  useEffect(() => { savePageState('schedule', { activeDay, filter }); }, [activeDay, filter]);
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
      const fresh = await fetchScheduleDay(day, { signal: ctrl.signal, fresh: !!cached });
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
        fetchScheduleDay(day, { fresh: !!cached })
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

  const { rows, pending } = useFilterable(items, 'anime', filterOpen || narrows(filter));
  const wanted = useMemo(() => rows.filter((r) => matchesFilter(r.work, filter)).map((r) => r.item), [rows, filter]);
  const works = useMemo(() => rows.map((r) => r.work), [rows]);
  const filterOptions = useMemo(() => ({ type: presentTypes(works) }), [works]);
  const availableGenres = useMemo(() => presentGenreIds(works), [works]);
  const hasRatings = items.some((it) => it.rating);

  const decorated = useMemo(() => wanted.map(anime => {
    const state = airingState(anime, activeDate, now.getTime());
    return {
      anime,
      state,
      time: ksaTime(anime, isEn),
      minutes: parseBroadcast(anime)?.minutes ?? Number.MAX_SAFE_INTEGER,
    };
  }), [wanted, activeDate, now, isEn]);

  // The day is read as a timeline: everything that airs at the same minute
  // shares one heading; works without a known time close the day.
  const slots = useMemo(() => {
    const byTime = new Map();
    [...decorated].sort((a, b) => a.minutes - b.minutes).forEach((entry) => {
      const slot = byTime.get(entry.minutes) || { minutes: entry.minutes, time: entry.time, state: entry.state, entries: [] };
      if (entry.state.kind === 'live') slot.state = entry.state;
      slot.entries.push(entry);
      byTime.set(entry.minutes, slot);
    });
    return [...byTime.values()];
  }, [decorated]);
  const nextSlot = slots.find((slot) => slot.state.kind === 'soon');
  const nextUp = nextSlot?.entries?.[0];
  const cards = useMemo(() => [...decorated].sort((a, b) => a.minutes - b.minutes), [decorated]);

  const updatedLabel = updatedAt ? relativeMs(Date.now() - updatedAt, isEn) : '—';
  const dayLabel = DAYS[activeIndex] ? t(DAYS[activeIndex].labelKey) : '';

  return (
    <div className="page-x py-4 pb-28 lg:py-6 lg:pb-10" dir={dir}>
      <PageHead
        title={t('schedule.title')}
        note={`${fullDate(activeDate, isEn)}${isEn ? ', KSA time' : '، بتوقيت مكة'}`}
        side={(
          <div className="flex items-center gap-2">
          <span className="hidden lg:block"><FilterTrigger value={filter} onOpen={() => setFilterOpen(true)} /></span>
          <button
            type="button"
            onClick={() => loadDay(activeDay, { force: true })}
            disabled={refreshing}
            aria-label={t('schedule.refresh', { ago: updatedLabel })}
            title={t('schedule.refresh', { ago: updatedLabel })}
            className="page-icon"
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
          </button>
          </div>
        )}
      />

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
              className={`relative flex flex-col items-center gap-0.5 min-w-0 rounded-xl border px-1 py-2 max-[350px]:px-0 text-center transition-colors ${
                isActive ? 'border-transparent text-primary-foreground' : isDayToday ? 'border-primary/30 bg-primary/[0.06] text-primary' : 'border-white/[0.06] bg-white/[0.025] text-muted-foreground hover:text-foreground'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="schedule-day-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="pointer-events-none absolute inset-0 rounded-xl bg-primary"
                  style={{ boxShadow: '0 6px 20px hsl(var(--primary) / 0.45)' }}
                />
              )}
              <span className="relative z-10 text-[11.5px] font-black max-[350px]:text-[10px] max-[350px]:tracking-tighter">{t(day.shortKey)}</span>
              <span className="relative z-10 text-[9px] font-bold opacity-65" dir="ltr">{dateShort(weekDates[i], isEn)}</span>
              {isDayToday && <span className="relative z-10 mt-0.5 h-1 w-1 rounded-full bg-current" />}
            </motion.button>
          );
        })}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 lg:hidden">
        <FilterTrigger value={filter} onOpen={() => setFilterOpen(true)} />
      </div>

      <AnimatePresence>
        {nextUp && (
          <motion.button
            type="button"
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onClick={() => navigate(detailPathFor('anime', nextUp.anime.mal_id))}
            className="sched-next"
          >
            <span className="sched-next-thumb">
              <Cover src={getBestImage(nextUp.anime.images)} workId={nextUp.anime.mal_id} title={getDisplayTitle(nextUp.anime)} loading="lazy" />
            </span>
            <span className="min-w-0 flex-1 text-start">
              <span className="sched-next-kicker">{isEn ? 'Next up' : 'التالي'} <LibraryMark section="anime" workId={nextUp.anime.mal_id} className="ms-1.5 align-middle" /></span>
              <span className="sched-next-title">{getDisplayTitle(nextUp.anime)}</span>
              <span className="sched-next-meta">{nextSlot.time} · {isEn ? `in ${relativeMs(nextSlot.state.inMs, true)}` : `بعد ${relativeMs(nextSlot.state.inMs, false)}`}</span>
            </span>
            <span className="sched-next-go" aria-hidden="true"><Play size={14} className="rtl:-scale-x-100" /></span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Content */}
      {loading && items.length === 0 ? (
        <div className="work-rows">{Array.from({ length: 9 }, (_, i) => <RowCardSkeleton key={i} />)}</div>
      ) : error && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-red-500/15 bg-red-500/[0.03] py-16 text-center">
          <WifiOff size={34} className="mb-3 text-red-400/60" />
          <p className="text-sm font-bold text-foreground">{isEn ? 'Schedule unavailable' : 'تعذّر تحميل الجدول'}</p>
          <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">{error}</p>
          <ErrorDetails details={error} context={{ source: 'Schedule' }} compact className="mt-2" />
          <button onClick={() => loadDay(activeDay, { force: true })} className="mt-4 flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-[11px] font-black text-primary-foreground active:scale-95">
            <RefreshCw size={13} /> {isEn ? 'Try again' : 'إعادة المحاولة'}
          </button>
        </div>
      ) : slots.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Calendar size={40} className="mb-3 text-muted-foreground/20" />
          <p className="text-sm font-bold text-muted-foreground">{items.length ? t('filter.showNone') : t('schedule.noAiringToday')}</p>
          {items.length > 0 && <button type="button" onClick={() => setFilter(EMPTY_FILTER)} className="mt-4 h-11 rounded-xl border border-primary/30 px-5 text-[12.5px] font-bold text-primary active:scale-[.97]">{t('filter.clearAll')}</button>}
        </div>
      ) : (
        <motion.div key={activeDay} className="sched-grid" initial={dayMoved.current ? 'hide' : false} animate="show"
          variants={{ show: { transition: { staggerChildren: 0.02, delayChildren: 0.18 } } }}>
          {cards.map(({ anime, state, time }) => (
            <ScheduleCard key={anime.mal_id} anime={anime} state={state} time={time}
              onOpen={() => navigate(detailPathFor('anime', anime.mal_id))} />
          ))}
        </motion.div>
      )}

      {refreshing && items.length > 0 && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 lg:bottom-6 -translate-x-1/2 rounded-full border border-white/10 bg-black/80 px-3 py-1.5 text-[10px] font-black text-white/70 backdrop-blur">
          <RefreshCw size={11} className="mr-1 inline animate-spin" /> {isEn ? 'Updating…' : 'جارٍ التحديث…'}
        </div>
      )}

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={filter} onChange={setFilter}
        facets={['type', 'year', ...(hasRatings ? ['rating'] : []), 'score', 'genres']} options={filterOptions} availableGenres={availableGenres}
        countFor={(draft) => works.reduce((n, work) => n + (matchesFilter(work, draft) ? 1 : 0), 0)}
        note={pending ? t('filter.factsLoading', { n: pending }) : ''} />
    </div>
  );
}
