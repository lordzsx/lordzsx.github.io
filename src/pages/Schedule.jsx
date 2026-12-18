import { useState, useEffect } from 'react';
import WorkPoster from '@/components/media/WorkPoster';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar } from 'lucide-react';
import { jikanGet } from '../lib/jikan';
import { checkNewEpisodes } from '../lib/episodeChecker';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { loadPageState, savePageState } from '../lib/pageState';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';

// Static (key, labelKey, shortKey) rows -- translated with t() at render time.
const DAYS = [
  { key: 'sunday',    labelKey: 'schedule.day.sunday',    shortKey: 'schedule.day.short.sunday' },
  { key: 'monday',    labelKey: 'schedule.day.monday',    shortKey: 'schedule.day.short.monday' },
  { key: 'tuesday',   labelKey: 'schedule.day.tuesday',   shortKey: 'schedule.day.short.tuesday' },
  { key: 'wednesday', labelKey: 'schedule.day.wednesday', shortKey: 'schedule.day.short.wednesday' },
  { key: 'thursday',  labelKey: 'schedule.day.thursday',  shortKey: 'schedule.day.short.thursday' },
  { key: 'friday',    labelKey: 'schedule.day.friday',    shortKey: 'schedule.day.short.friday' },
  { key: 'saturday',  labelKey: 'schedule.day.saturday',  shortKey: 'schedule.day.short.saturday' },
];

const DAY_ABR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_ABR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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

function dateLabel(date) {
  return `${DAY_ABR[date.getDay()]} ${date.getDate()} ${MONTH_ABR[date.getMonth()]}`;
}

function getTodayKey(now) {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return days[new Date(now).getDay()];
}

function msToNextMidnight(now) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function convertToKSA(broadcastString, t) {
  if (!broadcastString) return null;
  const match = broadcastString.match(/(\d{2}):(\d{2}) \(JST\)/);
  if (!match) return null;
  let h = parseInt(match[1]) - 6;
  if (h < 0) h += 24;
  const ampm = h >= 12 ? t('schedule.pm') : t('schedule.am');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${match[2]} ${ampm}`;
}

function SkeletonGrid() {
  const appearance = useAppearance();
  return (
    <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
      {Array.from({ length: 24 }).map((_, i) => (
        <div key={i} className="aspect-[2/3] rounded-2xl bg-muted/25 animate-pulse" />
      ))}
    </div>
  );
}

export default function Schedule() {
  const { t, dir } = useLang();
  const appearance = useAppearance();
  const navigate = useNavigate();
  useScrollRestoration('schedule');
  const [now, setNow] = useState(new Date());
  const todayKey = getTodayKey(now);
  const [savedSched] = useState(() => loadPageState('schedule') || {});
  const validDays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const [activeDay, setActiveDay] = useState(validDays.includes(savedSched.activeDay) ? savedSched.activeDay : todayKey);
  useEffect(() => { savePageState('schedule', { activeDay }); }, [activeDay]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const weekDates = getWeekDates(now);
  const todayFullLabel = `${DAY_FULL[now.getDay()]}, ${now.getDate()} ${MONTH_FULL[now.getMonth()]} ${now.getFullYear()}`;

  // Auto-advance to the new week at midnight (Sat → Sun) without manual refresh
  useEffect(() => {
    const t = setTimeout(() => setNow(new Date()), msToNextMidnight(now));
    return () => clearTimeout(t);
  }, [now]);

  // Link schedule → notifications: check today's airing against the user's library
  useEffect(() => { checkNewEpisodes().catch(() => {}); }, []);

  useEffect(() => {
    setLoading(true);
    setItems([]);
    const fetchAll = async () => {
      let all = [];
      const seen = new Set();
      for (let p = 1; p <= 3; p++) {
        const json = await jikanGet(`/schedules?filter=${activeDay}&limit=25&page=${p}`);
        const newItems = (json.data || []).filter(item => {
          if (seen.has(item.mal_id)) return false;
          seen.add(item.mal_id);
          if (item.status && item.status !== 'Currently Airing') return false;
          return true;
        });
        all = [...all, ...newItems];
        if (!json.pagination?.has_next_page) break;
        await new Promise(r => setTimeout(r, 300));
      }
      setItems(filterItems(all));
      setLoading(false);
    };
    fetchAll().catch(() => setLoading(false));
  }, [activeDay]);

  return (
    <div className="p-3 lg:p-5 pb-28 lg:pb-10" dir={dir}>
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Calendar size={16} className="text-neon" />
        <h2 className="text-base font-bold text-foreground">{t('schedule.title')}</h2>
        <span className="text-xs text-muted-foreground mr-auto">{items.length > 0 ? t('schedule.animeCount', { n: items.length }) : ''}</span>
      </div>

      {/* Today banner */}
      <div className="mb-4 p-3 rounded-2xl border border-neon/30 bg-neon/5 flex items-center gap-2">
        <Calendar size={14} className="text-neon" />
        <span className="text-xs font-bold text-neon">{t('schedule.today')}</span>
        <span className="text-xs text-foreground/80 mr-auto" dir="ltr">{todayFullLabel}</span>
      </div>

      {/* Day Tabs — fixed grid (Sun→Sat), no horizontal scroll, English dates */}
      <div className="grid grid-cols-7 gap-1 mb-4">
        {DAYS.map((day, i) => {
          const isToday = day.key === todayKey;
          const isActive = day.key === activeDay;
          return (
            <button
              key={day.key}
              onClick={() => setActiveDay(day.key)}
              className={`flex flex-col items-center gap-0.5 py-2 rounded-xl text-sm font-bold transition-all border ${
                isActive
                  ? 'text-black border-transparent'
                  : isToday
                  ? 'border-neon/40 text-neon bg-neon/5'
                  : 'border-border/30 text-muted-foreground bg-muted/10'
              }`}
              style={isActive ? { background: 'rgb(var(--neon-rgb))', boxShadow: '0 0 12px rgb(var(--neon-rgb) / 0.4)' } : {}}
            >
              <span>{t(day.shortKey)}</span>
              <span className="text-[10px] font-medium opacity-70" dir="ltr">{dateLabel(weekDates[i])}</span>
              {isToday && <span className="text-[8px] font-black opacity-80">{t('schedule.today')}</span>}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <SkeletonGrid />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Calendar size={40} className="text-muted-foreground/20 mb-3" />
          <p className="text-muted-foreground text-sm">{t('schedule.noAiringToday')}</p>
        </div>
      ) : (
        <AnimatePresence initial={false}>
          <motion.div
            key={activeDay}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}
          >
            {items.map((anime, i) => (
              <ScheduleCard key={anime.mal_id} anime={anime} index={i} onClick={() => navigate(`/discover/anime/${anime.mal_id}`)} t={t} />
            ))}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function ScheduleCard({ anime, index, t }) {
  const ksaTime = convertToKSA(anime.broadcast?.string, t);
  const ep = anime.nextEpisode ? t('schedule.episodeNumber', { n: anime.nextEpisode }) : (anime.episodes ? t('schedule.episodesCount', { n: anime.episodes }) : '');
  return (
    <WorkPoster
      item={anime}
      section="anime"
      index={index}
      meta={[ksaTime ? `${ksaTime} ${t('schedule.mecca')}` : '', ep].filter(Boolean).join(' • ')}
      topRight={ksaTime || null}
    />
  );
}
