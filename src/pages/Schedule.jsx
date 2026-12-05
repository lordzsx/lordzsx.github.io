import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, Clock, Star } from 'lucide-react';
import { jikanGet } from '../lib/jikan';
import { checkNewEpisodes } from '../lib/episodeChecker';
import { getDisplayTitle } from '../lib/titleSystem';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { loadPageState, savePageState } from '../lib/pageState';

const DAYS = [
  { key: 'sunday',    label: 'الأحد',    short: 'أحد' },
  { key: 'monday',    label: 'الإثنين',  short: 'إثنين' },
  { key: 'tuesday',   label: 'الثلاثاء', short: 'ثلاثاء' },
  { key: 'wednesday', label: 'الأربعاء', short: 'أربعاء' },
  { key: 'thursday',  label: 'الخميس',   short: 'خميس' },
  { key: 'friday',    label: 'الجمعة',   short: 'جمعة' },
  { key: 'saturday',  label: 'السبت',    short: 'سبت' },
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

function convertToKSA(broadcastString) {
  if (!broadcastString) return null;
  const match = broadcastString.match(/(\d{2}):(\d{2}) \(JST\)/);
  if (!match) return null;
  let h = parseInt(match[1]) - 6;
  if (h < 0) h += 24;
  const ampm = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${match[2]} ${ampm}`;
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
      {Array.from({ length: 24 }).map((_, i) => (
        <div key={i} className="aspect-[2/3] rounded-xl bg-muted/20 animate-pulse" />
      ))}
    </div>
  );
}

export default function Schedule() {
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
      setItems(all);
      setLoading(false);
    };
    fetchAll().catch(() => setLoading(false));
  }, [activeDay]);

  return (
    <div className="p-3 lg:p-5 pb-28 lg:pb-10" dir="rtl">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Calendar size={16} className="text-neon" />
        <h2 className="text-base font-bold text-foreground">جدول البث</h2>
        <span className="text-xs text-muted-foreground mr-auto">{items.length > 0 ? `${items.length} أنمي` : ''}</span>
      </div>

      {/* Today banner */}
      <div className="mb-4 p-3 rounded-2xl border border-neon/30 bg-neon/5 flex items-center gap-2">
        <Calendar size={14} className="text-neon" />
        <span className="text-xs font-bold text-neon">اليوم</span>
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
              <span>{day.short}</span>
              <span className="text-[10px] font-medium opacity-70" dir="ltr">{dateLabel(weekDates[i])}</span>
              {isToday && <span className="text-[8px] font-black opacity-80">اليوم</span>}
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
          <p className="text-muted-foreground text-sm">لا يوجد بث هذا اليوم</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeDay}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2"
          >
            {items.map((anime, i) => (
              <ScheduleCard key={anime.mal_id} anime={anime} index={i} onClick={() => navigate(`/discover/anime/${anime.mal_id}`)} />
            ))}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function ScheduleCard({ anime, index, onClick }) {
  const image = anime.images?.webp?.large_image_url || anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url;
  const ksaTime = convertToKSA(anime.broadcast?.string);
  const lp = useLongPress(() => openQuickActions(anime, 'anime'));

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: Math.min(index * 0.02, 0.4) }}
      whileTap={{ scale: 0.95 }}
      onClick={lp.wrapClick(onClick)}
      onPointerDown={lp.onPointerDown}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      className="group cursor-pointer rounded-xl overflow-hidden bg-card border border-border/40 hover:border-neon/30 transition-all duration-200"
    >
      {/* Poster */}
      <div className="aspect-[2/3] relative overflow-hidden bg-muted/20">
        {image ? (
          <img
            src={image}
            alt={anime.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-xl font-bold text-muted-foreground/20">{anime.title?.charAt(0)}</span>
          </div>
        )}

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />

        {/* Score */}
        {anime.score && (
          <div className="absolute top-1.5 left-1.5 flex items-center gap-0.5 glass rounded-md px-1.5 py-0.5">
            <Star size={8} className="text-yellow-400" fill="currentColor" />
            <span className="text-[9px] font-bold text-white">{anime.score}</span>
          </div>
        )}

        {/* Episode number — plain white, no tag / background / frame */}
        {(anime.nextEpisode || anime.episodes) != null && (
          <span className="absolute top-1.5 right-1.5 text-[9px] font-bold text-white">
            {anime.nextEpisode ? `EP ${anime.nextEpisode}` : anime.episodes}
          </span>
        )}

        {/* Bottom info */}
        <div className="absolute bottom-0 left-0 right-0 p-1.5">
          <h3 className="text-[10px] font-bold text-white line-clamp-2 leading-tight mb-1" dir="auto">{getDisplayTitle(anime)}</h3>

          <div className="flex items-center justify-between gap-1 flex-wrap">
            {anime.type && (
              <span className="text-[8px] text-white/60 bg-white/10 px-1.5 py-0.5 rounded-full font-medium">{anime.type}</span>
            )}
            {ksaTime && (
              <div className="flex items-center gap-0.5">
                <Clock size={7} className="text-neon/80" />
                <span className="text-[8px] font-bold text-neon/90">{ksaTime}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}