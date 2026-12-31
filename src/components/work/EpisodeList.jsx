import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  ArrowUpDown, ChevronLeft, ChevronRight, Clapperboard, LayoutGrid, List, Loader2, Play, RotateCcw, Search,
  SlidersHorizontal, X,
} from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getMarks, toggleMark, markUpTo, clearMarks, MARKS_EVENT } from '@/lib/readMarks';
import { labelText } from '@/lib/releaseLabels';
import { getCustomLabelMap, setCustomLabel, removeCustomLabel, mergeLabelMaps, LABELS_EVENT } from '@/lib/customLabels';
import LabelEditor from './LabelEditor';
import { EpisodeCard, EpisodeRow, EpisodeSheet, EpisodeStill, useEpisodeLayout } from './EpisodeParts';
import { useLang } from '../../lib/i18n';
import AutoRetry from '@/components/AutoRetry';
import { getEpisodeThumb, EPISODE_THUMBS_EVENT } from '@/lib/episodeThumbs';
import { episodeCountLabel } from '@/lib/episodeCount';
import { getScopedPref, setScopedPref } from '@/lib/prefs';
import { episodeAiringDates } from '@/lib/anilistWork';
import { getEpisodePack, PACKS_EVENT } from '@/lib/episodePackStore';
import { formatRelativeTime } from '@/lib/relativeTime';

const LABEL_TONE = {
  prologue: 'bg-red-500/15 text-red-300',
  finale: 'bg-amber-400/15 text-amber-300',
  promo: 'bg-blue-500/15 text-blue-300',
  special: 'bg-violet-500/15 text-violet-300',
  custom: 'bg-primary/15 text-primary',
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
const DEFAULT_VIEW = { phone: 'list', tablet: 'grid', desktop: 'grid' };
const PAGE_SIZE_OPTIONS = [12, 24, 36, 48, 60];

function readPref(key, fallback) {
  return getScopedPref(key, fallback, key);
}

function writePref(key, value) {
  setScopedPref(key, value);
}

const TOOL = 'flex h-11 flex-shrink-0 items-center justify-center gap-1.5 rounded-xl bg-foreground/[0.06] text-[13px] font-bold text-foreground/85 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-35';

/**
 * Episode hub under the player, with its own layout per device:
 *   phone    resume strip, touch rows, tools in a bottom sheet;
 *   tablet   resume picture beside progress and filters, three cards a row;
 *   desktop  a side panel that stays in view beside the episodes.
 * Each device remembers its own grid/list choice.
 */
export default function EpisodeList({
  malId, aired, total = 0, titles = {}, labels = {}, current, onPlay, workKey = '', poster = '',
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
  const [sectionRef, layout] = useEpisodeLayout();
  const [views, setViews] = useState(() => Object.fromEntries(['phone', 'tablet', 'desktop'].map((device) => {
    const saved = readPref(`zord_ep_view_${device}`, '');
    return [device, saved === 'list' || saved === 'grid' ? saved : DEFAULT_VIEW[device]];
  })));
  const view = views[layout];
  const filterKey = `zord_ep_filter_${malId}`;
  const [filter, setFilter] = useState(() => {
    const saved = readPref(filterKey, 'all');
    return ['all', 'unwatched', 'watched'].includes(saved) ? saved : 'all';
  });
  const [toolsOpen, setToolsOpen] = useState(false);
  const closeTools = useCallback(() => setToolsOpen(false), []);
  const [bulkNum, setBulkNum] = useState('');
  const [jumpNum, setJumpNum] = useState('');
  const [customLabels, setCustomLabels] = useState(() => getCustomLabelMap('episode', workKey || malId));
  const [editing, setEditing] = useState(null);
  const listTopRef = useRef(null);
  const pendingJump = useRef(null);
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
  // Runs after the reset above, so a jump that had to clear the filters still lands.
  useEffect(() => {
    if (!pendingJump.current) return;
    const index = list.indexOf(pendingJump.current);
    pendingJump.current = null;
    if (index >= 0) setPage(Math.floor(index / pageSize) + 1);
  }, [list, pageSize]);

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
    setViews((prev) => ({ ...prev, [layout]: next }));
    writePref(`zord_ep_view_${layout}`, next);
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

  const goToPage = (n) => {
    setPage(Math.max(1, Math.min(totalPages, n)));
    requestAnimationFrame(() => listTopRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }));
  };
  // Jump follows the order on screen; a filtered-out episode clears the filters first.
  const jumpTo = () => {
    const n = Number(jumpNum);
    if (!(n >= 1 && n <= airedCount)) return;
    setToolsOpen(false);
    const index = list.indexOf(n);
    if (index >= 0) { goToPage(Math.floor(index / pageSize) + 1); return; }
    pendingJump.current = n;
    setQ('');
    setNoFiller(false);
    changeFilter('all');
  };
  const pageRange = (p) => {
    const first = list[(p - 1) * pageSize];
    const last = list[Math.min(p * pageSize, list.length) - 1];
    return `${first} – ${last}`;
  };

  if (!airedCount) {
    return (
      <section ref={sectionRef} dir={dir} className="mt-5 rounded-3xl bg-card px-6 py-12 text-center">
        <Clapperboard size={34} className="mx-auto mb-3 text-muted-foreground/40" />
        <p className="text-sm font-bold text-muted-foreground">{t('episodeList.noEpisodesYet')}</p>
      </section>
    );
  }

  const phone = layout === 'phone';
  const desktop = layout === 'desktop';
  const labelBadge = (n) => {
    const label = labelFor(n);
    if (!label) return null;
    return (
      <span className={`min-w-0 truncate rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${LABEL_TONE[label.tone] || LABEL_TONE.special}`}>
        {labelText(label, lang)}
      </span>
    );
  };
  const noteBadge = (text) => <span className="min-w-0 truncate rounded-md bg-amber-400/10 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-300">{text}</span>;
  const packBadge = (n) => {
    const pack = packFor(n);
    if (!pack) return null;
    if (pack.complete) return <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-bold text-primary" dir="ltr">RAW+AR+EN</span>;
    const missing = ['raw', 'ar', 'en'].filter((mode) => (pack.availability || {})[mode] !== true).map((mode) => mode.toUpperCase()).join('/');
    return <span dir="ltr">{noteBadge(`${missing}?`)}</span>;
  };
  const episodeFor = (n) => {
    const seen = marks.has(String(n));
    const a = availabilityFor(n);
    let extra = null;
    if (a?.state === 'official' && a.officialUrl) extra = { kind: 'official', label: t('episodeList.watchOfficial'), onClick: () => openOfficial(a.officialUrl) };
    else if (a?.state === 'unavailable' && onNotify) extra = { kind: 'notify', label: t('episodeList.notifyMe'), onClick: () => onNotify(n) };
    const ago = airedAgo(n);
    const date = airedFor(n);
    const duration = durationFor(n);
    return {
      n, seen, extra, ago, date, duration,
      name: t('episodeList.episodeLabel', { n }),
      title: epTitle(n),
      thumb: thumbFor(n),
      poster,
      current: n === currentNum,
      metaShort: [ago || date, duration].filter(Boolean).join('، '),
      watchedLabel: `${t('episodeList.episodeLabel', { n })}: ${seen ? t('episodeList.watched') : t('episodeList.notWatched')}`,
      editLabel: `${t('labels.edit')} (${n})`,
      onPlay: () => onPlay?.(n),
      onIntent: () => onIntent?.(n),
      onToggle: () => toggleMark('anime', malId, n),
      onEditLabel: () => setEditing({ number: n, value: customLabels.get(String(n)) ? labelText(customLabels.get(String(n)), lang) : '' }),
      badges: (
        <>
          {labelBadge(n)}
          {fillerSet.has(n) && noteBadge(t('episodeList.filler'))}
          {a?.state === 'official' && <span className="min-w-0 truncate rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-blue-300">{a.officialLabel || t('episodeList.official')}</span>}
          {a?.state === 'unavailable' && <span className="soon-pill min-w-0 truncate px-1.5 py-0.5 text-[10.5px] font-bold">{t('episodeList.notAvailableYet')}</span>}
          {packBadge(n)}
        </>
      ),
    };
  };

  const resumeNumber = allWatched ? activeEpisode : nextUp || activeEpisode;
  const progressText = t('episodeList.watchedOf', { watched: watchedCount, total: airedCount });
  const progressBar = (
    <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10" role="progressbar" aria-label={progressText} aria-valuemin={0} aria-valuemax={airedCount} aria-valuenow={watchedCount}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress}%` }} />
    </div>
  );
  const resumeLabel = allWatched ? t('episodeList.replay', { n: resumeNumber }) : t('episodeList.continueEpisode', { n: resumeNumber });
  const resume = (
    <button type="button" onClick={() => onPlay?.(resumeNumber)} onPointerEnter={() => onIntent?.(resumeNumber)} onTouchStart={() => onIntent?.(resumeNumber)}
      className={`group relative block w-full overflow-hidden rounded-2xl text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${phone ? 'h-24' : desktop ? 'aspect-video' : 'h-44'}`}>
      <EpisodeStill n={resumeNumber} thumb={thumbFor(resumeNumber)} fallback={poster} className="h-full w-full" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/25" />
      <span className={`absolute inset-x-0 bottom-0 flex items-center gap-3 p-3 ${phone ? 'top-0' : ''}`}>
        <span className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform group-active:scale-95">
          <Play size={20} fill="currentColor" />
        </span>
        <span className="min-w-0 text-white">
          <span className="block truncate text-[15px] font-black">{resumeLabel}</span>
          {epTitle(resumeNumber) && <span className="mt-0.5 block truncate text-xs text-white/75"><bdi>{epTitle(resumeNumber)}</bdi></span>}
        </span>
      </span>
    </button>
  );

  const filterCounts = { all: airedCount, unwatched: remaining, watched: watchedCount };
  const filters = [
    { id: 'all', label: t('episodeList.filterAll') },
    { id: 'unwatched', label: t('episodeList.filterUnwatched') },
    { id: 'watched', label: t('episodeList.filterWatched') },
  ].map((f) => {
    const on = filter === f.id;
    return (
      <button key={f.id} type="button" onClick={() => changeFilter(f.id)} aria-pressed={on}
        className={`flex items-center gap-1.5 rounded-xl text-[12.5px] font-bold transition-colors ${desktop ? 'h-10 w-full justify-between px-3' : 'h-10 flex-auto justify-center whitespace-nowrap px-2'} ${
          on ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
        }`}>
        {f.label} <span className="tabular-nums opacity-65">{filterCounts[f.id]}</span>
      </button>
    );
  });

  const sortButton = (
    <button type="button" onClick={changeSort} className={`${TOOL} px-3`}>
      <ArrowUpDown size={15} /> {desc ? t('episodeList.newest') : t('episodeList.oldest')}
    </button>
  );
  const viewSwitch = (
    <div className="flex h-11 flex-shrink-0 items-center rounded-xl bg-foreground/[0.06] p-1">
      {[
        { id: 'grid', icon: LayoutGrid, label: t('episodeList.gridView') },
        { id: 'list', icon: List, label: t('episodeList.listView') },
      ].map(({ id, icon: Icon, label }) => (
        <button key={id} type="button" onClick={() => changeView(id)} aria-label={label} aria-pressed={view === id} title={label}
          className={`grid h-9 w-10 place-items-center rounded-lg transition-colors ${view === id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
  const search = (
    <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-foreground/[0.06] px-3 focus-within:ring-2 focus-within:ring-primary/60">
      <Search size={16} className="flex-shrink-0 text-muted-foreground" />
      <input value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" aria-label={t('episodeList.searchPlaceholder', { n: airedCount })}
        placeholder={t('episodeList.searchPlaceholder', { n: airedCount })}
        className={`min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground/70 ${phone ? 'text-base' : 'text-[13px]'}`} />
      {q && (
        <button type="button" onClick={() => setQ('')} aria-label={t('episodeList.clearSearch')} className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground">
          <X size={15} />
        </button>
      )}
    </label>
  );

  const fieldClass = `h-11 w-full min-w-0 rounded-xl bg-foreground/[0.06] px-3 font-bold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/70 focus:ring-2 focus:ring-primary/60 ${phone ? 'text-base' : 'text-[13px]'}`;
  const tools = (
    <div className={`grid gap-4 ${layout === 'tablet' ? 'grid-cols-2' : ''}`}>
      <form onSubmit={(e) => { e.preventDefault(); jumpTo(); }} className="flex gap-2">
        <input value={jumpNum} onChange={(e) => setJumpNum(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" aria-label={t('episodeList.jumpPlaceholder')} placeholder={t('episodeList.jumpPlaceholder')} className={fieldClass} />
        <button type="submit" className={`${TOOL} px-4`}>{t('episodeList.jumpGo')}</button>
      </form>
      <label className="flex items-center justify-between gap-3 text-[13px] font-bold text-muted-foreground">
        {t('episodeList.perPage')}
        <select value={pageSize} onChange={(e) => changePageSize(e.target.value)} className="h-11 rounded-xl bg-muted px-3 text-[13px] font-bold text-foreground outline-none focus:ring-2 focus:ring-primary/60">
          {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      {fillerCount > 0 && (
        <label className="flex h-11 cursor-pointer items-center justify-between gap-3 text-[13px] font-bold text-muted-foreground">
          <span>{t('episodeList.noFiller')} <span className="tabular-nums opacity-65">({fillerCount})</span></span>
          <input type="checkbox" checked={noFiller} onChange={(e) => setNoFiller(e.target.checked)} className="h-5 w-5 accent-[hsl(var(--primary))]" />
        </label>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (!bulkValue) return; markUpTo('anime', malId, allNumbers, bulkValue); setBulkNum(''); setToolsOpen(false); }}
        className={`border-t border-border pt-4 ${layout === 'tablet' ? 'col-span-2' : ''}`}>
        <p className="mb-2 text-[13px] font-bold text-foreground">{t('episodeList.markThrough')}</p>
        <div className="flex gap-2">
          <input value={bulkNum} onChange={(e) => setBulkNum(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" aria-label={t('episodeList.markThrough')} placeholder={t('episodeList.episodeNumberPlaceholder', { n: airedCount })} className={fieldClass} />
          <button type="submit" disabled={!bulkValue} className="h-11 flex-shrink-0 rounded-xl bg-primary px-4 text-[13px] font-black text-primary-foreground disabled:opacity-35">{t('episodeList.doneUpTo', { n: bulkValue || '…' })}</button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { markUpTo('anime', malId, allNumbers, airedCount); setToolsOpen(false); }} className={TOOL}>{t('episodeList.allEpisodesDone')}</button>
          <button type="button" onClick={() => { clearMarks('anime', malId); setToolsOpen(false); }} className={TOOL}>{t('episodeList.clearAll')}</button>
        </div>
      </form>
    </div>
  );
  const toolsButton = (
    <button type="button" onClick={() => setToolsOpen((v) => !v)} aria-expanded={toolsOpen} aria-label={t('episodeList.tools')} title={t('episodeList.tools')}
      className={`${TOOL} w-11 ${toolsOpen ? '!bg-primary/15 !text-primary' : ''}`}>
      <SlidersHorizontal size={17} />
    </button>
  );

  const heading = (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-black text-foreground">{t('episodeList.hubTitle')} <span className="text-[13px] font-bold tabular-nums text-muted-foreground" dir="ltr">{countText}</span></h2>
      <p className="text-[12.5px] font-bold tabular-nums text-muted-foreground">{allWatched ? t('episodeList.allWatched') : progressText}</p>
    </div>
  );

  const statusLine = (sourceLoading || sourceStatus) && (
    <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground" role="status">
      {sourceLoading && <Loader2 size={14} className="animate-spin text-primary motion-reduce:animate-none" />}
      <p className="min-w-0 flex-1 truncate">{sourceStatus || t('episodeList.preparingEpisodes')}</p>
      {!sourceLoading && onRetrySources && (
        <AutoRetry compact id={`episode-sources:${malId}`} onRetry={onRetrySources} reason={t('autoRetry.reasonSource')} maxAttempts={3} />
      )}
    </div>
  );

  const Previous = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const pager = totalPages > 1 && (
    <nav className="flex items-center justify-between gap-2 pt-2" aria-label={t('episodeList.pageOf', { current: pageSafe, total: totalPages })}>
      <button type="button" onClick={() => goToPage(pageSafe - 1)} disabled={pageSafe <= 1} aria-label={t('episodeList.previousPage')} className={`${TOOL} min-w-11 px-3`}>
        <Previous size={17} /> {!phone && t('episodeList.previousPage')}
      </button>
      {phone ? (
        <select value={pageSafe} onChange={(e) => goToPage(Number(e.target.value))} aria-label={t('episodeList.pageOf', { current: pageSafe, total: totalPages })} dir="ltr"
          className="h-11 min-w-0 flex-1 rounded-xl bg-muted px-3 text-center text-[13px] font-bold tabular-nums text-foreground outline-none focus:ring-2 focus:ring-primary/60">
          {Array.from({ length: totalPages }, (_, i) => <option key={i + 1} value={i + 1}>{pageRange(i + 1)}</option>)}
        </select>
      ) : (
        <div className="flex items-center gap-1">
          {pageNumbers.map((n, i) => (
            <Fragment key={n}>
              {i > 0 && n - pageNumbers[i - 1] > 1 && <span className="px-1 text-xs text-muted-foreground">…</span>}
              <button type="button" onClick={() => goToPage(n)} aria-label={t('episodeList.goToPage', { n })} aria-current={n === pageSafe ? 'page' : undefined}
                className={`grid h-10 min-w-10 place-items-center rounded-xl px-2 text-[13px] font-bold tabular-nums transition-colors ${n === pageSafe ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground'}`}>
                {n}
              </button>
            </Fragment>
          ))}
        </div>
      )}
      <button type="button" onClick={() => goToPage(pageSafe + 1)} disabled={pageSafe >= totalPages} aria-label={t('episodeList.nextPage')} className={`${TOOL} min-w-11 px-3`}>
        {!phone && t('episodeList.nextPage')} <Next size={17} />
      </button>
    </nav>
  );

  const episodes = !list.length ? (
    <div className="rounded-2xl bg-card px-5 py-12 text-center">
      <p className="text-[13px] font-bold text-muted-foreground">{t('episodeList.emptyFilter')}</p>
      <button type="button" onClick={() => { setQ(''); changeFilter('all'); setNoFiller(false); }} className={`${TOOL} mx-auto mt-3 px-4`}>
        <RotateCcw size={14} /> {t('episodeList.resetFilters')}
      </button>
    </div>
  ) : view === 'list' ? (
    <ul className={layout === 'tablet' ? 'grid grid-cols-2 gap-x-3 gap-y-1' : 'space-y-1'}>
      {visible.map((n) => <EpisodeRow key={n} ep={episodeFor(n)} layout={layout} />)}
    </ul>
  ) : (
    <ul className={`grid gap-x-3 gap-y-5 ${phone ? 'grid-cols-2' : 'grid-cols-3'} ${desktop ? 'gap-x-4 gap-y-6' : ''}`}>
      {visible.map((n) => <EpisodeCard key={n} ep={episodeFor(n)} />)}
    </ul>
  );

  return (
    <section ref={sectionRef} dir={dir} data-episode-layout={layout} className="mt-5">
      {desktop ? (
        <div className="grid grid-cols-[288px_minmax(0,1fr)] items-start gap-6">
          <aside className="sticky top-20 max-h-[calc(100dvh-6rem)] space-y-4 overflow-y-auto rounded-3xl bg-card p-4 [scrollbar-width:thin]">
            {heading}
            {progressBar}
            {resume}
            <div className="space-y-0.5">{filters}</div>
            <div className="border-t border-border pt-4">{tools}</div>
          </aside>
          <div ref={listTopRef} className="min-w-0 scroll-mt-20 space-y-4">
            <div className="flex items-center gap-2">{search}{sortButton}{viewSwitch}</div>
            {statusLine}
            {episodes}
            {pager}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {phone ? (
            <>
              {heading}
              {progressBar}
              {resume}
            </>
          ) : (
            <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 rounded-3xl bg-card p-4">
              {resume}
              <div className="flex min-w-0 flex-col justify-between gap-3">
                {heading}
                {progressBar}
                <div className="flex gap-1">{filters}</div>
                <div className="flex gap-2">{sortButton}{viewSwitch}{toolsButton}</div>
              </div>
            </div>
          )}
          {!phone && toolsOpen && <div className="rounded-3xl bg-card p-4">{tools}</div>}
          <div ref={listTopRef} className="scroll-mt-20 space-y-3">
            <div className="flex items-center gap-2">{search}{phone && toolsButton}</div>
            {phone && <div className="flex gap-1">{filters}</div>}
            {statusLine}
            {episodes}
            {pager}
          </div>
        </div>
      )}
      {phone && (
        <EpisodeSheet open={toolsOpen} title={t('episodeList.tools')} closeLabel={t('episodeList.close')} dir={dir} onClose={closeTools}>
          <div className="mb-4 flex items-center justify-between gap-2">{sortButton}{viewSwitch}</div>
          {tools}
        </EpisodeSheet>
      )}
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
