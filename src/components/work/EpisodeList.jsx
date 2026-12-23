import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpDown, Bell, Check, CheckCheck, Clapperboard, ExternalLink, Eye, EyeOff,
  LayoutGrid, List, ListChecks, Loader2, Play, RotateCcw, Search, Sparkles, Tag, X, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getMarks, toggleMark, markUpTo, clearMarks, MARKS_EVENT } from '@/lib/readMarks';
import { labelText } from '@/lib/releaseLabels';
import { getCustomLabelMap, setCustomLabel, removeCustomLabel, mergeLabelMaps, LABELS_EVENT } from '@/lib/customLabels';
import LabelEditor from './LabelEditor';
import { useLang } from '../../lib/i18n';
import AutoRetry from '@/components/AutoRetry';
import { getEpisodeThumb, EPISODE_THUMBS_EVENT } from '@/lib/episodeThumbs';
import { episodeCountLabel } from '@/lib/episodeCount';
import { getScopedPref, setScopedPref } from '@/lib/prefs';
import { episodeAiringDates } from '@/lib/anilistWork';
import { getEpisodePack, PACKS_EVENT } from '@/lib/episodePackStore';
import { formatRelativeTime } from '@/lib/relativeTime';

const LABEL_TONE = {
  prologue: 'bg-red-500/15 text-red-300 border-red-500/30',
  finale: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  promo: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  special: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  custom: 'bg-primary/15 text-primary border-primary/35',
};

const DAY_MS = 24 * 60 * 60 * 1000;
const FILLER_CACHE_PREFIX = 'zord_filler_cache:';

function readFillerCache(malId) {
  try {
    const raw = JSON.parse(localStorage.getItem(`${FILLER_CACHE_PREFIX}${malId}`) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(Number).filter(Number.isFinite) : []);
  } catch { return new Set(); }
}
function writeFillerCache(malId, set) {
  if (!set?.size) return;
  try { localStorage.setItem(`${FILLER_CACHE_PREFIX}${malId}`, JSON.stringify([...set])); } catch { /* storage full */ }
}
const PAGE_SIZE_DEFAULT = 24;
const PAGE_SIZE_OPTIONS = [12, 24, 36, 48, 60];

function readPref(key, fallback) {
  return getScopedPref(key, fallback, key);
}

function writePref(key, value) {
  setScopedPref(key, value);
}

function ProgressRing({ value }) {
  const size = 52;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference;
  return (
    <div className="relative grid h-[52px] w-[52px] flex-shrink-0 place-items-center" aria-hidden="true">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-white/10" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
          className="text-primary"
        />
      </svg>
      <span className="absolute text-[10px] font-black tabular-nums text-foreground">{Math.round(value)}%</span>
    </div>
  );
}

function EpisodeThumb({ n, thumb, fallback, seen, current, compact = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [thumb, fallback]);
  const source = !failed ? (thumb || fallback) : (thumb ? fallback : null);
  // A deterministic crop makes each unwatched card feel like a still from
  // that episode instead of repeating the same centred poster.
  const position = `${14 + ((n * 37) % 72)}% ${18 + ((n * 53) % 64)}%`;
  return (
    <div className={`relative overflow-hidden bg-[#15171c] ${compact ? 'h-14 w-24 rounded-xl' : 'aspect-video w-full'}`}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(57,255,20,0.16),transparent_58%)]" />
      <span className={`absolute inset-0 grid place-items-center font-black tabular-nums text-white/20 ${compact ? 'text-lg' : 'text-2xl'}`}>{n}</span>
      {source && (
        <img
          decoding="async" src={source} alt="" loading="lazy"
          onError={() => setFailed(true)}
          style={!thumb && fallback ? { objectPosition: position } : undefined}
          className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105 ${seen ? 'opacity-55 grayscale-[35%]' : ''}`}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
      {seen && (
        <span className="absolute end-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-black shadow-lg">
          <Check size={12} strokeWidth={3.5} />
        </span>
      )}
      {current && (
        <span className="absolute start-1.5 top-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[8px] font-black text-black">
          {n}
        </span>
      )}
    </div>
  );
}

function Stat({ label, value, tone = 'default' }) {
  const tones = {
    default: 'text-foreground',
    primary: 'text-primary',
    emerald: 'text-emerald-400',
    amber: 'text-amber-300',
  };
  return (
    <div className="rounded-xl border border-border/40 bg-background/35 px-2.5 py-2">
      <p className={`text-base font-black leading-none tabular-nums ${tones[tone] || tones.default}`}>{value}</p>
      <p className="mt-1 truncate text-[9.5px] font-bold text-muted-foreground">{label}</p>
    </div>
  );
}

/**
 * Episode hub under the player: progress, resume card, filters, animated
 * episode cards, bulk marking and explicit pagination. Every aired episode is
 * available from 1 → latest, with official titles and thumbnails when known.
 */
export default function EpisodeList({
  malId, aired, total = 0, titles = {}, labels = {}, current, onPlay, workKey = '', poster = '', sidebar = false,
  startDate = '', broadcast = '', year = null, anilistId = null,
  sourceLoading = false, sourceStatus = '', onRetrySources,
  availability = null, onOfficial = null, onNotify = null, onIntent = null,
}) {
  const { t, dir, lang } = useLang();
  const reduceMotion = useReducedMotion();
  const [jikanTitles, setJikanTitles] = useState({});
  const [jikanAired, setJikanAired] = useState({});
  const [jikanDurations, setJikanDurations] = useState({});
  const [alDates, setAlDates] = useState({});
  const [needAlDates, setNeedAlDates] = useState(false);
  const [packVersion, setPackVersion] = useState(0);
  const [, setThumbVersion] = useState(0);
  const [fillerSet, setFillerSet] = useState(() => readFillerCache(malId));
  const [noFiller, setNoFiller] = useState(false);
  const [marks, setMarks] = useState(() => getMarks('anime', malId));
  const [q, setQ] = useState('');
  const [desc, setDesc] = useState(() => readPref('zord_ep_sort', 'newest') !== 'oldest');
  const [pageSize, setPageSize] = useState(() => {
    const saved = parseInt(readPref('zord_ep_page_size', String(PAGE_SIZE_DEFAULT)), 10);
    return PAGE_SIZE_OPTIONS.includes(saved) ? saved : PAGE_SIZE_DEFAULT;
  });
  const [page, setPage] = useState(1);
  const [view, setView] = useState(() => {
    const saved = readPref('zord_ep_view', '');
    if (saved === 'list' || saved === 'grid') return saved;
    return sidebar && typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches ? 'list' : 'grid';
  });
  const filterKey = `zord_ep_filter_${malId}`;
  const [filter, setFilter] = useState(() => {
    const saved = readPref(filterKey, 'all');
    return ['all', 'unwatched', 'watched'].includes(saved) ? saved : 'all';
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNum, setBulkNum] = useState('');
  const [jumpNum, setJumpNum] = useState('');
  const [customLabels, setCustomLabels] = useState(() => getCustomLabelMap('episode', workKey || malId));
  const [editing, setEditing] = useState(null);
  const listTopRef = useRef(null);
  const labelMap = useMemo(() => mergeLabelMaps(new Map(Object.entries(labels || {})), customLabels), [labels, customLabels]);
  const labelFor = (n) => labelMap.get(String(n)) || null;
  const thumbFor = (n) => titles[n]?.thumb || getEpisodeThumb(workKey || malId, n);
  const durationFor = (n) => jikanDurations[n] || titles[n]?.duration || '';
  // AniList's airing schedule knows episodes that MAL still counts as
  // un-aired (ONE PIECE is 1189 on AniList while MAL says 1180). Use the
  // newest schedule row that has already aired, never a future one.
  const alLatest = useMemo(() => {
    const now = Date.now();
    let latest = 0;
    for (const [n, when] of Object.entries(alDates)) {
      const ts = Date.parse(when);
      if (Number.isFinite(ts) && ts <= now) latest = Math.max(latest, Number(n) || 0);
    }
    return latest;
  }, [alDates]);
  const airedCount = Math.max(aired || 0, alLatest);
  const sourceTotal = Math.max(Number(total) || 0, aired || 0);
  const allNumbers = useMemo(() => Array.from({ length: airedCount || 0 }, (_, i) => i + 1), [airedCount]);
  const totalCount = Math.max(sourceTotal, airedCount);
  const countText = episodeCountLabel(airedCount, totalCount);
  // Jikan's per-episode dates are the exact source. When Jikan is unavailable,
  // the premiere date + weekly schedule still gives every episode a useful
  // release age instead of hiding the feature on the whole list.
  const estimatedDates = useMemo(() => {
    const dates = {};
    const start = Date.parse(startDate || (year ? `${year}-01-01` : ''));
    if (!Number.isFinite(start) || !totalCount) return dates;
    // A weekly estimate drifts badly across a long-running show's breaks.
    if (totalCount > 60) return dates;
    const daily = /daily|يومي/i.test(String(broadcast || ''));
    const step = daily ? DAY_MS : 7 * DAY_MS;
    const limit = Math.min(totalCount, 3000);
    for (let n = 1; n <= limit; n += 1) dates[n] = new Date(start + (n - 1) * step).toISOString();
    return dates;
  }, [startDate, broadcast, totalCount, year]);
  const airedRaw = (n) => jikanAired[n] || alDates[n] || estimatedDates[n] || '';
  const airedFor = (n) => {
    const raw = airedRaw(n);
    if (!raw) return '';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return '';
    try { return date.toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; }
  };
  const airedAgo = (n) => {
    const raw = airedRaw(n);
    return raw ? formatRelativeTime(raw, lang) : '';
  };

  useEffect(() => {
    let on = true;
    setJikanTitles({});
    setJikanAired({});
    setAlDates({});
    setNeedAlDates(false);
    setFillerSet(readFillerCache(malId));
    (async () => {
      const out = {};
      const dates = {};
      const durations = {};
      const fillers = new Set();
      for (let page = 1; page <= 20; page++) {
        try {
          const j = await jikanGet(`/anime/${malId}/episodes?page=${page}`);
          (j?.data || []).forEach((e) => {
            if (!e.mal_id) return;
            if (e.title) out[e.mal_id] = e.title;
            if (e.aired) dates[e.mal_id] = e.aired;
            if (e.duration) durations[e.mal_id] = e.duration;
            if (e.filler) fillers.add(Number(e.mal_id));
          });
          if (on) {
            setJikanTitles({ ...out }); setJikanAired({ ...dates }); setJikanDurations({ ...durations });
            if (fillers.size) writeFillerCache(malId, fillers);
            setFillerSet((prev) => new Set([...prev, ...fillers]));
          }
          if (!j?.pagination?.has_next_page) break;
          await new Promise((r) => setTimeout(r, 120));
        } catch { break; }
      }
      // Jikan can be down while the page still renders. Ask AniList for the
      // exact airing schedule instead of leaving every button without a date.
      if (on && Object.keys(dates).length < sourceTotal) setNeedAlDates(true);
    })();
    return () => { on = false; };
  }, [malId, sourceTotal]);

  useEffect(() => {
    if (!needAlDates || !anilistId) return undefined;
    let on = true;
    episodeAiringDates(anilistId, {
      total: sourceTotal,
      onPage: (dates) => {
        if (!on) return false;
        if (dates && Object.keys(dates).length) setAlDates(dates);
        return true;
      },
    }).catch(() => {});
    return () => { on = false; };
  }, [needAlDates, anilistId, sourceTotal]);

  useEffect(() => {
    const sync = () => setThumbVersion((v) => v + 1);
    window.addEventListener(EPISODE_THUMBS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EPISODE_THUMBS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    const on = (e) => {
      if (!e.detail || String(e.detail.malId) === String(malId)) setMarks(getMarks('anime', malId));
    };
    window.addEventListener(MARKS_EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(MARKS_EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, [malId]);

  const list = useMemo(() => {
    const all = Array.from({ length: airedCount || 0 }, (_, i) => i + 1);
    const ordered = desc ? all.reverse() : all;
    const needle = q.trim().toLowerCase();
    return ordered.filter((n) => {
      const seen = marks.has(String(n));
      if (filter === 'watched' && !seen) return false;
      if (filter === 'unwatched' && seen) return false;
      if (noFiller && fillerSet.has(n)) return false;
      if (!needle) return true;
      return String(n).startsWith(needle) || (titles[n]?.title || jikanTitles[n] || '').toLowerCase().includes(needle)
        || (labelFor(n) ? labelText(labelFor(n), lang).toLowerCase().includes(needle) : false);
    });
  }, [airedCount, desc, q, titles, jikanTitles, noFiller, fillerSet, filter, marks, labelMap, lang]);

  useEffect(() => { setPage(1); }, [q, filter, noFiller, desc, pageSize]);

  useEffect(() => {
    const key = workKey || malId;
    setCustomLabels(getCustomLabelMap('episode', key));
    const onLabels = (e) => {
      if (!e.detail || (String(e.detail.workKey ?? '') === String(key ?? '') && e.detail.unit === 'episode')) {
        setCustomLabels(getCustomLabelMap('episode', key));
      }
    };
    window.addEventListener(LABELS_EVENT, onLabels);
    return () => window.removeEventListener(LABELS_EVENT, onLabels);
  }, [workKey, malId]);

  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const pageSafe = Math.min(page, totalPages);
  const visible = list.slice((pageSafe - 1) * pageSize, pageSafe * pageSize);
  const pageNumbers = useMemo(() => {
    const wanted = new Set([1, totalPages, pageSafe, pageSafe - 1, pageSafe + 1]);
    return [...wanted].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  }, [pageSafe, totalPages]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    if (pageSafe <= 1 || !listTopRef.current) return;
    listTopRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, [pageSafe, reduceMotion]);

  useEffect(() => {
    const refresh = () => setPackVersion((value) => value + 1);
    window.addEventListener(PACKS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PACKS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const packFor = useMemo(() => {
    const id = workKey || malId;
    return (n) => getEpisodePack(id, n);
  }, [workKey, malId, packVersion]);

  if (!airedCount) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="mt-5 rounded-3xl border border-border/50 bg-card/60 px-6 py-12 text-center"
      >
        <Clapperboard size={34} className="mx-auto mb-3 text-muted-foreground/30" />
        <p className="text-sm font-bold text-muted-foreground">{t('episodeList.noEpisodesYet')}</p>
      </motion.div>
    );
  }

  const watchedCount = allNumbers.filter((n) => marks.has(String(n))).length;
  const remaining = Math.max(0, airedCount - watchedCount);
  const fillerCount = allNumbers.filter((n) => fillerSet.has(n)).length;
  const progress = airedCount ? (watchedCount / airedCount) * 100 : 0;
  const currentNum = Number(current) || 0;
  const currentValid = currentNum >= 1 && currentNum <= airedCount ? currentNum : null;
  const firstUnwatched = allNumbers.find((n) => !marks.has(String(n))) || null;
  const nextUp = (currentValid && !marks.has(String(currentValid)) ? currentValid : firstUnwatched) || null;
  const activeEpisode = currentValid || nextUp || airedCount;
  const allWatched = watchedCount >= airedCount && airedCount > 0;
  const bulkValue = Math.max(0, Math.min(airedCount || 0, parseInt(bulkNum, 10) || 0));
  const availabilityFor = (n) => availability?.get?.(n) || availability?.[n] || null;
  const epTitle = (n) => titles[n]?.title || jikanTitles[n] || '';

  const changeView = (next) => {
    setView(next);
    writePref('zord_ep_view', next);
  };
  const changeSort = () => {
    const next = !desc;
    setDesc(next);
    writePref('zord_ep_sort', next ? 'newest' : 'oldest');
  };
  const changePageSize = (next) => {
    const size = PAGE_SIZE_OPTIONS.includes(Number(next)) ? Number(next) : PAGE_SIZE_DEFAULT;
    setPageSize(size);
    writePref('zord_ep_page_size', String(size));
  };
  const changeFilter = (next) => {
    setFilter(next);
    writePref(filterKey, next);
  };
  const openOfficial = (url) => {
    if (!url) return;
    if (onOfficial) onOfficial(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  const markButton = (n, seen, cls = '') => (
    <motion.button
      type="button"
      whileTap={{ scale: 0.82 }}
      onClick={(e) => { e.stopPropagation(); toggleMark('anime', malId, n); }}
      aria-label={seen ? t('episodeList.watched') : t('episodeList.notWatched')}
      aria-pressed={seen}
      title={seen ? t('episodeList.watched') : t('episodeList.notWatched')}
      className={`grid place-items-center rounded-full border transition-colors ${
        seen ? 'border-emerald-400/40 bg-emerald-500 text-black' : 'border-white/20 bg-black/35 text-white/20 hover:border-white/50 hover:text-white/55'
      } ${cls}`}
    >
      <Check size={12} strokeWidth={3.5} />
    </motion.button>
  );

  const labelBadge = (n, extra = '') => {
    const label = labelFor(n);
    if (!label) return null;
    return (
      <span className={`inline-flex max-w-full items-center truncate rounded-md border px-1.5 py-0.5 text-[8px] font-black ${LABEL_TONE[label.tone] || LABEL_TONE.special} ${extra}`}>
        {labelText(label, lang)}
      </span>
    );
  };

  const availabilityBadge = (n) => {
    const a = availabilityFor(n);
    if (!a) return null;
    if (a.state === 'official') {
      return <span className="inline-flex max-w-full items-center truncate rounded-md border border-blue-400/25 bg-blue-500/10 px-1.5 py-0.5 text-[8px] font-black text-blue-300">{a.officialLabel || t('episodeList.official')}</span>;
    }
    if (a.state === 'unavailable') {
      return <span className="inline-flex items-center rounded-md border border-amber-400/20 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-black text-amber-300/85">{t('episodeList.notAvailableYet')}</span>;
    }
    return <span className="inline-flex items-center rounded-md border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-black text-emerald-300/85">{t('episodeList.inApp')}</span>;
  };

  const packBadge = (n) => {
    const pack = packFor(n);
    if (!pack) return null;
    if (pack.complete) {
      return <span className="inline-flex items-center rounded-md border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-black text-emerald-300/85" dir="ltr">RAW+AR+EN</span>;
    }
    const availabilityNow = pack.availability || {};
    const missing = ['raw', 'ar', 'en'].filter((mode) => availabilityNow[mode] !== true).map((mode) => mode.toUpperCase()).join('/');
    return <span className="inline-flex items-center rounded-md border border-amber-400/20 bg-amber-400/10 px-1.5 py-0.5 text-[8px] font-black text-amber-300/85" dir="ltr">{missing}?</span>;
  };

  const renderCard = (n, index) => {
    const seen = marks.has(String(n));
    const cur = n === currentNum;
    const next = n === nextUp && !seen;
    const title = epTitle(n);
    const a = availabilityFor(n);
    return (
      <motion.div
        key={n}
        initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
        transition={{ duration: 0.22, delay: Math.min(index, 8) * 0.018 }}
        whileHover={reduceMotion ? undefined : { y: -3 }}
        className={`group relative overflow-hidden rounded-2xl border bg-card/80 transition-colors ${
          cur ? 'border-primary/65 shadow-[0_0_0_1px_rgba(57,255,20,0.2),0_12px_30px_-18px_rgba(57,255,20,0.55)]'
            : next ? 'border-primary/45 ring-1 ring-primary/20 hover:border-primary/60'
              : 'border-border/45 hover:border-primary/30'
        }`}
      >
        <button type="button" onClick={() => onPlay?.(n)} onPointerEnter={() => onIntent?.(n)} onTouchStart={() => onIntent?.(n)} onFocus={() => onIntent?.(n)} className="block w-full text-start">
          <div className="relative">
            <EpisodeThumb n={n} thumb={thumbFor(n)} fallback={poster} seen={seen} current={cur} />
            <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors group-hover:bg-black/30">
              <span className="grid h-9 w-9 scale-90 place-items-center rounded-full border border-white/25 bg-black/45 text-white opacity-0 backdrop-blur-sm transition-all group-hover:scale-100 group-hover:opacity-100">
                <Play size={15} fill="currentColor" />
              </span>
            </span>
            <span className="absolute bottom-1.5 start-1.5 flex items-center gap-1">
              {labelBadge(n)}
              {availabilityBadge(n)}
              {packBadge(n)}
            </span>
          </div>
          <div className="p-2.5">
            <div className="flex items-center gap-1.5">
              <span className={`truncate text-[12px] font-black tabular-nums ${seen ? 'text-muted-foreground' : 'text-foreground'}`}>
                {t('episodeList.episodeLabel', { n })}
              </span>
              {cur && <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[7.5px] font-black text-primary">{t('episodeList.current')}</span>}
              {seen && !cur && <CheckCheck size={12} className="flex-shrink-0 text-emerald-400" />}
            </div>
            {title ? (
              <p className="mt-0.5 line-clamp-2 min-h-[26px] text-[10.5px] leading-[1.3] text-muted-foreground" dir="auto">{title}</p>
            ) : (
              <p className="mt-0.5 min-h-[26px] text-[10.5px] text-muted-foreground/45">{t('episodeList.chooseEpisode')}</p>
            )}
            {(airedFor(n) || airedAgo(n) || fillerSet.has(n)) && (
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[8.5px] font-bold text-muted-foreground/60">
                {airedAgo(n) && <span className="text-primary/75">{airedAgo(n)}</span>}
                {airedFor(n) && <span dir="ltr">• {airedFor(n)}</span>}
                {durationFor(n) && <span dir="ltr">• {durationFor(n)}</span>}
                {fillerSet.has(n) && <span className="rounded bg-amber-400/10 px-1 py-0.5 text-amber-300/80">{t('episodeList.filler')}</span>}
              </p>
            )}
          </div>
        </button>
        <div className="absolute end-2 top-2 z-10 flex flex-col items-center gap-1">
          {markButton(n, seen, 'h-6 w-6')}
          <button type="button" onClick={() => setEditing({ number: n, value: customLabels.get(String(n)) ? labelText(customLabels.get(String(n)), lang) : '' })}
            aria-label={t('labels.edit')} title={t('labels.edit')}
            className="grid h-6 w-6 place-items-center rounded-full border border-white/15 bg-black/45 text-white/55 backdrop-blur-sm hover:text-primary">
            <Tag size={10} />
          </button>
        </div>
        {a?.state === 'official' && a.officialUrl && (
          <button type="button" onClick={() => openOfficial(a.officialUrl)} aria-label={t('episodeList.watchOfficial')} title={t('episodeList.watchOfficial')}
            className="absolute bottom-14 end-2 z-10 grid h-7 w-7 place-items-center rounded-full border border-blue-400/25 bg-blue-500/20 text-blue-200 backdrop-blur-sm transition-colors hover:bg-blue-500/30">
            <ExternalLink size={12} />
          </button>
        )}
        {a?.state === 'unavailable' && onNotify && (
          <button type="button" onClick={() => onNotify(n)} aria-label={t('episodeList.notifyMe')} title={t('episodeList.notifyMe')}
            className="absolute bottom-14 end-2 z-10 grid h-7 w-7 place-items-center rounded-full border border-amber-400/25 bg-amber-400/15 text-amber-200 backdrop-blur-sm transition-colors hover:bg-amber-400/25">
            <Bell size={12} />
          </button>
        )}
      </motion.div>
    );
  };

  const renderRow = (n, index) => {
    const seen = marks.has(String(n));
    const cur = n === currentNum;
    const next = n === nextUp && !seen;
    const title = epTitle(n);
    const a = availabilityFor(n);
    return (
      <motion.div
        key={n}
        initial={reduceMotion ? false : { opacity: 0, x: dir === 'rtl' ? 8 : -8 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduceMotion ? undefined : { opacity: 0, x: dir === 'rtl' ? 8 : -8 }}
        transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.015 }}
        className={`group relative flex items-center gap-2 rounded-2xl border p-1.5 pe-2 transition-colors ${
          cur ? 'border-primary/55 bg-primary/[0.055]'
            : next ? 'border-primary/35 bg-primary/[0.035] hover:border-primary/55'
              : 'border-border/40 bg-card/65 hover:border-primary/25 hover:bg-card'
        }`}
      >
        <button type="button" onClick={() => onPlay?.(n)} onPointerEnter={() => onIntent?.(n)} onTouchStart={() => onIntent?.(n)} onFocus={() => onIntent?.(n)} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
          <EpisodeThumb n={n} thumb={thumbFor(n)} fallback={poster} seen={seen} current={cur} compact />
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={`truncate text-[12px] font-black tabular-nums ${seen ? 'text-muted-foreground' : 'text-foreground'}`}>{t('episodeList.episodeLabel', { n })}</span>
              {cur && <span className="flex-shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[7.5px] font-black text-primary">{t('episodeList.current')}</span>}
              {labelBadge(n)}
            </span>
            {title && <span className="mt-0.5 block truncate text-[10.5px] text-muted-foreground" dir="auto">{title}</span>}
            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
              {airedAgo(n) && <span className="text-[8.5px] font-bold text-primary/70">{airedAgo(n)}</span>}
              {airedFor(n) && <span className="text-[8.5px] font-bold text-muted-foreground/55" dir="ltr">• {airedFor(n)}</span>}
              {durationFor(n) && <span className="text-[8.5px] font-bold text-muted-foreground/55" dir="ltr">• {durationFor(n)}</span>}
              {fillerSet.has(n) && <span className="rounded bg-amber-400/10 px-1 py-0.5 text-[8px] font-black text-amber-300/80">{t('episodeList.filler')}</span>}
              {availabilityBadge(n)}
              {packBadge(n)}
              {seen && <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-emerald-400/85"><Check size={9} strokeWidth={3} /> {t('episodeList.watched')}</span>}
            </span>
          </span>
        </button>
        <div className="flex flex-shrink-0 items-center gap-1">
          {a?.state === 'official' && a.officialUrl && (
            <button type="button" onClick={() => openOfficial(a.officialUrl)} aria-label={t('episodeList.watchOfficial')} title={t('episodeList.watchOfficial')}
              className="grid h-7 w-7 place-items-center rounded-full border border-blue-400/25 bg-blue-500/10 text-blue-300 transition-colors hover:bg-blue-500/20">
              <ExternalLink size={12} />
            </button>
          )}
          {a?.state === 'unavailable' && onNotify && (
            <button type="button" onClick={() => onNotify(n)} aria-label={t('episodeList.notifyMe')} title={t('episodeList.notifyMe')}
              className="grid h-7 w-7 place-items-center rounded-full border border-amber-400/20 bg-amber-400/10 text-amber-300 transition-colors hover:bg-amber-400/20">
              <Bell size={12} />
            </button>
          )}
          <button type="button" onClick={() => setEditing({ number: n, value: customLabels.get(String(n)) ? labelText(customLabels.get(String(n)), lang) : '' })}
            aria-label={t('labels.edit')} title={t('labels.edit')}
            className="grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/40 transition-colors hover:text-primary">
            <Tag size={11} />
          </button>
          {markButton(n, seen, 'h-7 w-7')}
        </div>
      </motion.div>
    );
  };

  return (
    <section dir={dir} className={`mt-5 ${sidebar ? 'lg:mt-0 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden' : ''}`}>
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative overflow-hidden rounded-3xl border border-border/50 bg-card/70 p-4 shadow-[0_18px_45px_-30px_rgba(0,0,0,0.9)] sm:p-5 lg:flex-shrink-0"
      >
        <div className="pointer-events-none absolute -start-16 -top-20 h-48 w-48 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex items-start gap-3">
          <div className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
            <Clapperboard size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black text-foreground">{t('episodeList.hubTitle')}</h2>
              {countText && (
                <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[9px] font-black tabular-nums text-primary" dir="ltr">
                  {countText}
                </span>
              )}
              {allWatched && <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[9px] font-black text-emerald-300">{t('episodeList.completed')}</span>}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t('episodeList.hubSubtitle', { total: airedCount, watched: watchedCount })}</p>
          </div>
          <ProgressRing value={progress} />
        </div>

        <div className="relative mt-4 grid grid-cols-3 gap-2 lg:hidden">
          <Stat label={t('episodeList.watchedStat')} value={watchedCount} tone="emerald" />
          <Stat label={t('episodeList.remaining')} value={remaining} tone="primary" />
          <Stat label={t('episodeList.filler')} value={fillerCount} tone="amber" />
        </div>

        <div className="relative mt-3 rounded-2xl border border-border/45 bg-background/40 p-3 lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.14em] text-primary/85">
                {allWatched ? <CheckCheck size={11} /> : <Play size={10} fill="currentColor" />}
                {allWatched ? t('episodeList.completed') : t('episodeList.nextUp')}
              </p>
              <p className="mt-1 truncate text-sm font-black text-foreground">
                {allWatched ? t('episodeList.allWatched') : t('episodeList.episodeLabel', { n: activeEpisode })}
              </p>
              {!allWatched && epTitle(activeEpisode) && <p className="mt-0.5 truncate text-[10px] text-muted-foreground" dir="auto">{epTitle(activeEpisode)}</p>}
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onPlay?.(allWatched ? activeEpisode : nextUp || activeEpisode)}
              className="flex h-10 flex-shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 text-[11px] font-black text-black shadow-[0_8px_22px_-10px_rgba(57,255,20,0.75)] transition-colors hover:bg-primary/90"
            >
              <Play size={14} fill="currentColor" />
              {allWatched ? t('episodeList.replay', { n: activeEpisode }) : t('episodeList.continue', { n: nextUp || activeEpisode })}
            </motion.button>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-primary via-emerald-300 to-primary"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            />
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center gap-2 lg:hidden">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => { setBulkOpen((v) => !v); setBulkNum(String(watchedCount || '')); }}
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10.5px] font-black transition-colors ${
              bulkOpen ? 'border-primary/45 bg-primary/10 text-primary' : 'border-border/50 bg-background/40 text-muted-foreground hover:text-foreground'
            }`}
          >
            <ListChecks size={13} /> {t('episodeList.markWatched')}
          </motion.button>
          <button
            type="button"
            onClick={() => setNoFiller((v) => !v)}
            disabled={!fillerSet.size}
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10.5px] font-black transition-colors disabled:opacity-35 ${
              noFiller ? 'border-amber-400/40 bg-amber-400/10 text-amber-300' : 'border-border/50 bg-background/40 text-muted-foreground hover:text-foreground'
            }`}
          >
            <Sparkles size={12} /> {t('episodeList.noFiller')}
          </button>
          <span className="ms-auto text-[10px] font-bold tabular-nums text-muted-foreground/70">
            {t('episodeList.episodeOf', { current: activeEpisode, total: airedCount })}
          </span>
        </div>
      </motion.div>

      <AnimatePresence initial={false}>
        {bulkOpen && (
          <motion.div
            key="bulk"
            initial={reduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="mt-3 rounded-2xl border border-border/50 bg-card/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black text-foreground">{t('episodeList.markThrough')}</p>
                <button type="button" onClick={() => setBulkOpen(false)} aria-label={t('episodeList.close')} className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.05] text-muted-foreground hover:text-foreground">
                  <X size={14} />
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <label className="relative flex-1">
                  <input
                    value={bulkNum}
                    onChange={(e) => setBulkNum(e.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    placeholder={t('episodeList.episodeNumberPlaceholder', { n: airedCount })}
                    className="h-10 w-full rounded-xl border border-border/50 bg-background/50 px-3 pe-12 text-xs font-bold text-foreground outline-none placeholder:text-muted-foreground/40 focus:border-primary/40"
                  />
                  <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[10px] font-bold tabular-nums text-muted-foreground/60">/ {airedCount}</span>
                </label>
                <button
                  type="button"
                  onClick={() => { if (bulkValue) markUpTo('anime', malId, allNumbers, bulkValue); setBulkOpen(false); }}
                  disabled={!bulkValue}
                  className="h-10 flex-shrink-0 rounded-xl bg-primary px-3 text-[11px] font-black text-black transition-opacity disabled:opacity-35"
                >
                  {t('episodeList.doneUpTo', { n: bulkValue || '…' })}
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { markUpTo('anime', malId, allNumbers, airedCount); setBulkOpen(false); }}
                  className="h-9 flex-1 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-[10.5px] font-black text-emerald-300 hover:bg-emerald-500/15">
                  {t('episodeList.allEpisodesDone')}
                </button>
                <button type="button" onClick={() => { clearMarks('anime', malId); setBulkOpen(false); }}
                  className="h-9 flex-1 rounded-xl border border-border/50 bg-background/40 text-[10.5px] font-black text-muted-foreground hover:text-foreground">
                  {t('episodeList.clearAll')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {(sourceLoading || sourceStatus) && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            className="mt-3 flex items-center gap-2 rounded-xl border border-border/40 bg-card/50 px-3 py-2 lg:hidden"
          >
            {sourceLoading ? <Loader2 size={13} className="animate-spin text-primary" /> : <Eye size={13} className="text-muted-foreground" />}
            <p className="flex-1 truncate text-[10px] text-muted-foreground">{sourceLoading ? (sourceStatus || t('episodeList.preparingEpisodes')) : sourceStatus}</p>
            {!sourceLoading && onRetrySources && (
              <AutoRetry compact id={`episode-sources:${malId}`} onRetry={onRetrySources} reason={t('autoRetry.reasonSource')} maxAttempts={3} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <LayoutGroup>
        <div className="mt-3 rounded-2xl border border-border/45 bg-card/55 p-2 backdrop-blur-sm lg:mt-2 lg:flex-shrink-0">
          <div className="flex items-center gap-1.5">
            <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border/45 bg-background/45 px-3">
              <Search size={14} className="flex-shrink-0 text-muted-foreground/70" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                inputMode="search"
                placeholder={t('episodeList.searchPlaceholder', { n: airedCount })}
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/45"
              />
              {q && (
                <button type="button" onClick={() => setQ('')} aria-label={t('episodeList.clearSearch')} className="grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-white/[0.06] text-muted-foreground hover:text-foreground">
                  <X size={12} />
                </button>
              )}
            </label>
            <div className="flex h-10 flex-shrink-0 items-center rounded-xl border border-border/45 bg-background/45 p-0.5">
              {[
                { id: 'grid', icon: LayoutGrid, label: t('episodeList.gridView') },
                { id: 'list', icon: List, label: t('episodeList.listView') },
              ].map(({ id, icon: Icon, label }) => (
                <button key={id} type="button" onClick={() => changeView(id)} aria-label={label} title={label}
                  className="relative grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground">
                  {view === id && <motion.span layoutId="ep-view-pill" className="absolute inset-0 rounded-lg bg-primary/15 ring-1 ring-primary/25" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                  <Icon size={15} className={`relative ${view === id ? 'text-primary' : ''}`} />
                </button>
              ))}
            </div>
            <button type="button" onClick={changeSort}
              className="flex h-10 flex-shrink-0 items-center gap-1 rounded-xl border border-border/45 bg-background/45 px-2.5 text-[10.5px] font-black text-muted-foreground transition-colors hover:text-foreground">
              <ArrowUpDown size={13} />
              <span className="hidden sm:inline">{desc ? t('episodeList.newest') : t('episodeList.oldest')}</span>
            </button>
          </div>

          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[
              { id: 'all', label: t('episodeList.filterAll') },
              { id: 'unwatched', label: t('episodeList.filterUnwatched') },
              { id: 'watched', label: t('episodeList.filterWatched') },
            ].map((f) => (
              <button key={f.id} type="button" onClick={() => changeFilter(f.id)}
                className={`relative flex-shrink-0 rounded-full px-3 py-1.5 text-[10px] font-black transition-colors ${filter === f.id ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
                {filter === f.id && <motion.span layoutId="ep-filter-pill" className="absolute inset-0 rounded-full border border-primary/30 bg-primary/10" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                <span className="relative">{f.label}</span>
              </button>
            ))}
            <span className="ms-auto flex-shrink-0 text-[9.5px] font-bold tabular-nums text-muted-foreground/60">
              {list.length} / {airedCount}
            </span>
          </div>
        </div>
      </LayoutGroup>

      {!list.length ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl border border-border/45 bg-card/50 px-5 py-10 text-center lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <EyeOff size={28} className="mx-auto mb-2 text-muted-foreground/30" />
          <p className="text-xs font-bold text-muted-foreground">{t('episodeList.emptyFilter')}</p>
          <button type="button" onClick={() => { setQ(''); setFilter('all'); setNoFiller(false); }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-[10.5px] font-black text-foreground">
            <RotateCcw size={12} /> {t('episodeList.resetFilters')}
          </button>
        </motion.div>
      ) : view === 'list' ? (
        <motion.div ref={listTopRef} layout className="mt-3 space-y-1.5 lg:mt-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pe-1">
          <AnimatePresence initial={false}>
            {visible.map((n, i) => renderRow(n, i))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div ref={listTopRef} className="episode-grid-shell mt-3 lg:mt-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pe-1">
          <motion.div layout className="episode-grid">
            <AnimatePresence initial={false}>
              {visible.map((n, i) => renderCard(n, i))}
            </AnimatePresence>
          </motion.div>
        </div>
      )}

      <div className="mt-3 rounded-2xl border border-border/45 bg-card/55 p-2 lg:mt-2 lg:flex-shrink-0" dir={dir}>
        {totalPages > 1 && <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={pageSafe <= 1}
            className="flex h-9 items-center gap-1 rounded-xl border border-border/45 bg-background/40 px-2.5 text-[10.5px] font-black text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35">
            <ChevronRight size={13} /> {t('episodeList.previousPage')}
          </button>
          <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {pageNumbers.map((n, i) => (
              <Fragment key={n}>
                {i > 0 && n - pageNumbers[i - 1] > 1 && <span className="px-1 text-[10px] text-muted-foreground/50">…</span>}
                <button type="button" onClick={() => setPage(n)} aria-label={t('episodeList.goToPage', { n })}
                  className={`grid h-8 min-w-8 place-items-center rounded-lg px-1.5 text-[10.5px] font-black tabular-nums transition-colors ${n === pageSafe ? 'bg-primary text-black' : 'text-muted-foreground hover:bg-white/[0.06] hover:text-foreground'}`}>
                  {n}
                </button>
              </Fragment>
            ))}
          </div>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={pageSafe >= totalPages}
            className="flex h-9 items-center gap-1 rounded-xl border border-border/45 bg-background/40 px-2.5 text-[10.5px] font-black text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35">
            {t('episodeList.nextPage')} <ChevronLeft size={13} />
          </button>
        </div>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/30 pt-2">
          <span className="text-[9.5px] font-bold tabular-nums text-muted-foreground/65">
            {t('episodeList.pageOf', { current: pageSafe, total: totalPages })}
          </span>
          <label className="flex items-center gap-1.5 text-[9.5px] font-bold text-muted-foreground/65">
            <input
              value={jumpNum}
              onChange={(e) => setJumpNum(e.target.value.replace(/[^\d]/g, ''))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const n = Number(jumpNum);
                if (n >= 1 && n <= airedCount) setPage(Math.ceil(n / pageSize));
              }}
              inputMode="numeric"
              placeholder={t('episodeList.jumpPlaceholder')}
              className="h-8 w-20 rounded-lg border border-border/45 bg-background/50 px-2 text-[10px] font-bold text-foreground outline-none placeholder:text-muted-foreground/45"
            />
            <button type="button" onClick={() => { const n = Number(jumpNum); if (n >= 1 && n <= airedCount) setPage(Math.ceil(n / pageSize)); }}
              className="h-8 rounded-lg border border-border/45 bg-background/50 px-2 text-[10px] font-black text-muted-foreground hover:text-foreground">
              {t('episodeList.jumpGo')}
            </button>
          </label>
          <label className="flex items-center gap-1.5 text-[9.5px] font-bold text-muted-foreground/65">
            {t('episodeList.perPage')}
            <select value={pageSize} onChange={(e) => changePageSize(e.target.value)}
              className="h-8 rounded-lg border border-border/45 bg-background/50 px-2 text-[10px] font-black text-foreground outline-none">
              {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
      </div>
      <LabelEditor
        open={!!editing}
        unit="episode"
        number={editing?.number}
        value={editing?.value || ''}
        onSave={(text) => setCustomLabel('episode', workKey || malId, editing?.number, text)}
        onRemove={() => removeCustomLabel('episode', workKey || malId, editing?.number)}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}
