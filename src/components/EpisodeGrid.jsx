/**
 * EpisodeGrid — Episode browser with batch mark-watched, search, and progress.
 */
import { useState, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, Check, Loader2, Eye, EyeOff } from 'lucide-react';

export default function EpisodeGrid({
  episodeList = [],
  totalEpisodes = 0,
  currentEpisode,
  watchedEps = [],
  loadingEps = false,
  onSelect,
  onMarkAllWatched,
  completed = false,
}) {
  const [search, setSearch] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState(new Set());

  const epCount = episodeList.length || totalEpisodes || 0;

  const filteredEps = useMemo(() => {
    if (!search.trim()) return episodeList;
    const q = search.toLowerCase();
    return episodeList.filter(ep =>
      String(ep.mal_id).includes(q) ||
      (ep.title && ep.title.toLowerCase().includes(q))
    );
  }, [episodeList, search]);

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
    const idx = episodeList.findIndex(e => e.mal_id === epId);
    if (idx < 0) return;
    const ids = episodeList.slice(0, idx + 1).map(e => e.mal_id);
    onMarkAllWatched?.(ids);
  }, [episodeList, onMarkAllWatched]);

  if (loadingEps) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 size={18} className="text-primary animate-spin" />
        <span className="text-xs text-muted-foreground mr-2">جاري تحميل الحلقات...</span>
      </div>
    );
  }

  if (epCount === 0) return <p className="text-xs text-muted-foreground text-center py-6">لا توجد حلقات متاحة</p>;

  const watchedCount = watchedEps.length;
  const progressPct = epCount > 0 ? Math.round((watchedCount / epCount) * 100) : 0;

  return (
    <div className="space-y-3" dir="rtl">
      {watchedCount > 0 && (
        <div>
          <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
            <span>{watchedCount}/{epCount} مشاهَدة</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted/20 overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
          </div>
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
            علّم ({selected.size})
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pb-1">
        {filteredEps.length > 0 ? (
          filteredEps.map(ep => {
            const epId = ep.mal_id;
            const isWatched = watchedEps.includes(epId);
            const isCurrent = epId === currentEpisode;
            const isSelected = selected.has(epId);
            return (
              <motion.button key={epId} whileTap={{ scale: 0.92 }}
                onClick={() => bulkMode ? toggleSelected(epId) : onSelect(epId)}
                onContextMenu={(e) => { e.preventDefault(); handleMarkUpTo(epId); }}
                title={ep.title || `حلقة ${epId}`}
                className={`relative min-w-[42px] px-2 h-9 rounded-xl text-[10px] font-black transition-all select-none ${
                  isCurrent ? 'bg-red-600 text-white shadow-lg shadow-red-900/50'
                  : isSelected ? 'bg-primary/30 text-primary border border-primary/50'
                  : ep.filler ? 'bg-orange-900/30 text-orange-400 hover:bg-orange-900/50'
                  : isWatched ? 'bg-muted/20 text-muted-foreground/50'
                  : 'bg-muted/30 text-muted-foreground hover:bg-muted/50'
                }`}>
                {epId}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSelect?.(epId); }}
                  aria-label={isWatched ? 'إزالة علامة المشاهدة' : 'تعليم كمشاهدة'}
                  className={`absolute -top-2 -left-2 w-5 h-5 rounded-full flex items-center justify-center border ${
                    completed ? 'bg-red-600 border-red-400/80 text-white'
                    : isWatched ? 'bg-emerald-500 border-emerald-300/80 text-black'
                    : 'bg-black/85 border-white/25 text-white/55'
                  }`}
                >
                  {completed ? <Check size={9} strokeWidth={3} /> : isWatched ? <Eye size={10} /> : <EyeOff size={10} />}
                </button>
                {isWatched && !isCurrent && !completed && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary rounded-full flex items-center justify-center">
                    <Check size={7} className="text-black" strokeWidth={3} />
                  </span>
                )}
              </motion.button>
            );
          })
        ) : (
          Array.from({ length: Math.min(epCount, 500) }, (_, i) => i + 1).map(ep => {
            const isWatched = watchedEps.includes(ep);
            const isCurrent = ep === currentEpisode;
            return (
              <button key={ep} onClick={() => bulkMode ? toggleSelected(ep) : onSelect(ep)}
                className={`relative w-9 h-9 rounded-xl text-[11px] font-black transition-all ${
                  isCurrent ? 'bg-red-600 text-white' : isWatched ? 'bg-muted/20 text-muted-foreground/50' : 'bg-muted/30 text-muted-foreground hover:bg-muted/50'
                }`}>
                {ep}
                {isWatched && !isCurrent && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary rounded-full flex items-center justify-center">
                    <Check size={7} className="text-black" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}