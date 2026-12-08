/**
 * EpisodeGrid — Episode browser with batch mark-watched, search, and progress.
 */
import { useState, useMemo, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Check, Loader2, Eye, EyeOff, ListFilter } from 'lucide-react';

const arabicNumberFormat = new Intl.NumberFormat('ar-u-nu-arab', { maximumFractionDigits: 2 });
const normalizeEpisodeDigits = value => String(value)
  .replace(/[٠-٩۰-۹]/g, digit => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x0660 && code <= 0x0669 ? code - 0x0660 : code - 0x06f0);
  });
const formatEpisodeNumber = value => {
  const number = Number(value);
  return Number.isFinite(number) ? arabicNumberFormat.format(number) : String(value ?? '');
};

/**
 * @param {{
 *   episodeList?: Array<{ mal_id?: number|string, episode?: number|string, id?: number|string, title?: string, filler?: boolean }>,
 *   totalEpisodes?: number,
 *   currentEpisode: number,
 *   watchedEps?: Array<number|string>,
 *   loadingEps?: boolean,
 *   episodesError?: string|null,
 *   refreshingEps?: boolean,
 *   onSelect?: (episode: number|string) => void,
 *   onRetry?: () => void,
 *   onMarkAllWatched?: (episodes: Array<number|string>) => void,
 *   onToggleWatched?: (episode: number|string) => void,
 *   completed?: boolean
 * }} props
 */
export default function EpisodeGrid({
  episodeList = [],
  totalEpisodes = 0,
  currentEpisode,
  watchedEps = [],
  loadingEps = false,
  episodesError = null,
  refreshingEps = false,
  onSelect,
  onRetry,
  onMarkAllWatched,
  onToggleWatched,
  completed = false,
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [visibleCount, setVisibleCount] = useState(100);

  const epCount = episodeList.length || totalEpisodes || 0;
  const displayEpisodes = episodeList;

  const filteredEps = useMemo(() => {
    const q = normalizeEpisodeDigits(search.trim()).toLowerCase();
    return displayEpisodes.filter(ep => {
      const id = ep.mal_id ?? ep.episode ?? ep.id;
      const watched = watchedEps.includes(id) || watchedEps.includes(Number(id));
      if (filter === 'unwatched' && watched) return false;
      if (filter === 'watched' && !watched) return false;
      if (filter === 'filler' && !ep.filler) return false;
      return !q
        || normalizeEpisodeDigits(id).includes(q)
        || (ep.title && normalizeEpisodeDigits(ep.title).toLowerCase().includes(q));
    });
  }, [displayEpisodes, filter, search, watchedEps]);
  const visibleEpisodes = filteredEps.slice(0, visibleCount);

  useEffect(() => {
    setVisibleCount(100);
  }, [filter, search, displayEpisodes.length]);

  const toggleSelected = useCallback((epId) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(epId) ? next.delete(epId) : next.add(epId);
      return next;
    });
  }, []);

  const handleBulkMark = useCallback(() => {
    if (selected.size === 0) return;
    onMarkAllWatched?.(Array.from(selected));
    setSelected(new Set());
    setBulkMode(false);
  }, [selected, onMarkAllWatched]);

  const handleMarkUpTo = useCallback((epId) => {
    if (!episodeList.length) return;
    const idx = displayEpisodes.findIndex(e => (e.mal_id ?? e.episode ?? e.id) === epId);
    if (idx < 0) return;
    const ids = displayEpisodes.slice(0, idx + 1).map(e => e.mal_id ?? e.episode ?? e.id);
    onMarkAllWatched?.(ids);
  }, [displayEpisodes, onMarkAllWatched]);

  if (loadingEps) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 size={18} className="text-primary animate-spin" />
        <span className="text-xs text-muted-foreground mr-2">جاري تحميل الحلقات...</span>
      </div>
    );
  }

  if (episodesError && displayEpisodes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" role="alert">
        <p className="text-xs text-muted-foreground">{episodesError}</p>
        <button onClick={onRetry} disabled={refreshingEps}
          className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-bold text-primary disabled:opacity-50">
          {refreshingEps ? 'جارٍ التحديث…' : 'إعادة تحميل الحلقات'}
        </button>
      </div>
    );
  }

  if (displayEpisodes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-xs text-muted-foreground">
          {epCount > 0 ? `تعذّر جلب تفاصيل الحلقات (${epCount} متوقعة)` : 'لا توجد حلقات منشورة حالياً'}
        </p>
        {onRetry && <button onClick={onRetry} className="text-xs font-bold text-primary">تحديث القائمة</button>}
      </div>
    );
  }

  const watchedCount = watchedEps.length;
  const progressPct = epCount > 0 ? Math.min(100, Math.round((watchedCount / epCount) * 100)) : 0;

  return (
    <div className="space-y-3" dir="rtl">
      {watchedCount > 0 && (
        <div>
          <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
            <span>{formatEpisodeNumber(Math.min(watchedCount, epCount))}/{formatEpisodeNumber(epCount)} مشاهَدة</span>
            <span>{formatEpisodeNumber(progressPct)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted/20 overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}
      {episodesError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2" role="status">
          <p className="text-[10px] text-amber-200/80">{episodesError}</p>
          <button onClick={onRetry} disabled={refreshingEps} className="shrink-0 text-[10px] font-bold text-primary">
            {refreshingEps ? 'جارٍ التحديث…' : 'إعادة المحاولة'}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="flex-1 flex items-center gap-1.5 bg-muted/20 rounded-xl px-2.5 h-8 border border-border/30">
          <Search size={11} className="text-muted-foreground/50" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="بحث في الحلقات..."
            className="flex-1 bg-transparent text-[11px] outline-none text-foreground placeholder:text-muted-foreground/40" />
        </div>
        <button onClick={() => { setBulkMode(b => !b); setSelected(new Set()); }}
          className={`px-2.5 h-8 rounded-xl text-[10px] font-bold border transition-all flex-shrink-0 ${
            bulkMode ? 'bg-primary/20 text-primary border-primary/30' : 'bg-muted/20 text-muted-foreground border-border/30'
          }`}>
          تحديد
        </button>
        {!bulkMode && onMarkAllWatched && (
          <button onClick={() => onMarkAllWatched(episodeList.map(e => e.mal_id))}
            className="px-2.5 h-8 rounded-xl text-[10px] font-bold border bg-muted/20 text-muted-foreground border-border/30 flex-shrink-0">
            الكل ✓
          </button>
        )}
        {bulkMode && selected.size > 0 && (
          <button onClick={handleBulkMark} className="px-2.5 h-8 rounded-xl text-[10px] font-bold bg-primary text-black flex-shrink-0">
            علّم ({formatEpisodeNumber(selected.size)})
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <ListFilter size={13} className="shrink-0 text-muted-foreground" />
        {[['all', 'الكل'], ['unwatched', 'غير مشاهدة'], ['watched', 'مشاهدة'], ['filler', 'حشو']].map(([key, label]) => (
          <button key={key} onClick={() => setFilter(key)}
            className={`shrink-0 rounded-full border px-2.5 h-7 text-[9px] font-bold ${filter === key ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/30 bg-muted/10 text-muted-foreground'}`}>
            {label}
          </button>
        ))}
        <span className="mr-auto shrink-0 text-[9px] text-muted-foreground">{formatEpisodeNumber(filteredEps.length)} حلقة</span>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-72 overflow-y-auto pb-2 pr-1">
        {filteredEps.length > 0 ? (
          visibleEpisodes.map(ep => {
            const epId = ep.mal_id ?? ep.episode ?? ep.id;
            const isWatched = watchedEps.includes(epId) || watchedEps.includes(Number(epId));
            const isCurrent = Number(epId) === Number(currentEpisode);
            const isSelected = selected.has(epId);
            return (
              <motion.div key={epId} whileTap={{ scale: 0.97 }} className="relative min-w-0">
                <button onClick={() => bulkMode ? toggleSelected(epId) : onSelect(epId)}
                  onContextMenu={(e) => { e.preventDefault(); handleMarkUpTo(epId); }}
                  title={ep.title || `حلقة ${formatEpisodeNumber(epId)}`}
                  className={`w-full min-h-[58px] rounded-xl border px-1.5 pt-1.5 pb-2 text-right transition-all ${
                    isCurrent ? 'border-red-500/60 bg-red-600/20 text-white'
                    : isSelected ? 'border-primary/50 bg-primary/20 text-primary'
                    : ep.filler ? 'border-orange-500/20 bg-orange-900/20 text-orange-300'
                    : isWatched ? 'border-border/20 bg-muted/10 text-muted-foreground/70'
                    : 'border-border/30 bg-muted/20 text-foreground hover:border-primary/40'
                  }`}>
                  <span className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black">الحلقة {formatEpisodeNumber(epId)}</span>
                    {isWatched && <Check size={11} className="text-emerald-400" />}
                  </span>
                  {ep.title && <span className="mt-1 block truncate text-[9px] opacity-65">{ep.title}</span>}
                  {ep.filler && <span className="mt-1 block text-[8px] text-orange-300/70">حشو</span>}
                </button>
                <button type="button" onClick={() => onToggleWatched?.(epId)}
                  aria-label={isWatched
                    ? `إزالة علامة مشاهدة الحلقة ${formatEpisodeNumber(epId)}`
                    : `تعليم الحلقة ${formatEpisodeNumber(epId)} كمشاهدة`}
                  className={`absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border ${
                    completed ? 'border-red-400/80 bg-red-600 text-white'
                    : isWatched ? 'border-emerald-300/80 bg-emerald-500 text-black'
                    : 'border-white/20 bg-black/70 text-white/60'
                  }`}>
                  {completed ? <Check size={9} strokeWidth={3} /> : isWatched ? <Eye size={10} /> : <EyeOff size={10} />}
                </button>
              </motion.div>
            );
          })
        ) : (
          <p className="col-span-full py-4 text-center text-xs text-muted-foreground">لا توجد حلقات مطابقة لهذا البحث أو الفلتر</p>
        )}
      </div>
      {filteredEps.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount(count => Math.min(count + 100, filteredEps.length))}
          className="w-full rounded-xl border border-border/30 bg-muted/20 py-2 text-xs font-bold text-foreground hover:border-primary/40"
        >
          تحميل {formatEpisodeNumber(Math.min(100, filteredEps.length - visibleCount))} حلقة إضافية
        </button>
      )}
    </div>
  );
}