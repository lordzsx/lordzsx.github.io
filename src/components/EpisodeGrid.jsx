/**
 * EpisodeGrid — a permanent episode browser with current-episode spotlight,
 * progress, search, list/grid views, batch marking and infinite scrolling.
 */
import { useState, useMemo, useCallback, useEffect } from 'react';
import { Search, Check, Loader2, PlayCircle, LayoutGrid, List } from 'lucide-react';
import { useLang } from '@/lib/i18n';

export default function EpisodeGrid({
  episodeList = [],
  totalEpisodes = 0,
  currentEpisode,
  watchedEps = [],
  loadingEps = false,
  onSelect,
  onMarkAllWatched,
}) {
  const { t, dir } = useLang();
  const [search, setSearch] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [visibleLimit, setVisibleLimit] = useState(120);
  const [view, setView] = useState(() => {
    try { return localStorage.getItem('zord_ep_grid_view') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
  });

  useEffect(() => { setVisibleLimit(120); }, [search, episodeList]);

  const epCount = episodeList.length || totalEpisodes || 0;
  const filteredEps = useMemo(() => {
    if (!search.trim()) return episodeList;
    const q = search.toLowerCase();
    return episodeList.filter((ep) =>
      String(ep.mal_id).includes(q) || (ep.title && ep.title.toLowerCase().includes(q)),
    );
  }, [episodeList, search]);

  const totalToRender = filteredEps.length || Math.min(epCount, 500);
  const currentEp = episodeList.find((ep) => ep.mal_id === currentEpisode) || null;
  const currentTitle = currentEp?.title || t('episodeGrid.episodeTitle', { n: currentEpisode || 1 });
  const watchedCount = watchedEps.length;
  const progressPct = epCount > 0 ? Math.round((watchedCount / epCount) * 100) : 0;

  const changeView = (next) => {
    setView(next);
    try { localStorage.setItem('zord_ep_grid_view', next); } catch { /* ignore */ }
  };

  const toggleSelected = useCallback((epId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(epId)) next.delete(epId); else next.add(epId);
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
    const idx = episodeList.findIndex((e) => e.mal_id === epId);
    if (idx < 0) return;
    onMarkAllWatched?.(episodeList.slice(0, idx + 1).map((e) => e.mal_id));
  }, [episodeList, onMarkAllWatched]);

  const choose = (epId) => {
    if (bulkMode) toggleSelected(epId);
    else onSelect?.(epId);
  };

  if (loadingEps) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 size={18} className="animate-spin text-primary" />
        <span className="mr-2 text-xs text-muted-foreground">{t('episodeGrid.loading')}</span>
      </div>
    );
  }

  if (epCount === 0) {
    return <p className="py-6 text-center text-xs text-muted-foreground">{t('episodeGrid.noEpisodes')}</p>;
  }

  const renderGrid = () => (
    <div className="flex flex-wrap gap-1.5">
      {filteredEps.length > 0 ? filteredEps.slice(0, visibleLimit).map((ep) => {
        const epId = ep.mal_id;
        const isWatched = watchedEps.includes(epId);
        const isCurrent = epId === currentEpisode;
        const isSelected = selected.has(epId);
        return (
          <button key={epId} onClick={() => choose(epId)}
            onContextMenu={(e) => { e.preventDefault(); handleMarkUpTo(epId); }}
            title={ep.title || t('episodeGrid.episodeTitle', { n: epId })}
            className={`relative flex h-10 min-w-[46px] flex-col items-center justify-center rounded-xl px-2 text-[10px] font-black transition-all select-none active:scale-90 ${
              isCurrent ? 'bg-primary text-black shadow-lg shadow-primary/25'
              : isSelected ? 'border border-primary/50 bg-primary/25 text-primary'
              : ep.filler ? 'bg-orange-500/15 text-orange-300'
              : isWatched ? 'bg-muted/20 text-muted-foreground/45'
              : 'bg-muted/30 text-muted-foreground hover:bg-muted/50'
            }`}>
            <span>{epId}</span>
            {ep.filler ? <span className="text-[7px] font-bold leading-none opacity-80">{t('episodeGrid.filler')}</span> : null}
            {isWatched && !isCurrent && (
              <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-primary">
                <Check size={7} className="text-black" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      }) : Array.from({ length: Math.min(epCount, 500) }, (_, i) => i + 1).slice(0, visibleLimit).map((ep) => {
        const isWatched = watchedEps.includes(ep);
        const isCurrent = ep === currentEpisode;
        return (
          <button key={ep} onClick={() => choose(ep)}
            className={`relative h-10 min-w-[46px] rounded-xl text-[11px] font-black transition-all active:scale-90 ${
              isCurrent ? 'bg-primary text-black' : isWatched ? 'bg-muted/20 text-muted-foreground/45' : 'bg-muted/30 text-muted-foreground hover:bg-muted/50'
            }`}>
            {ep}
            {isWatched && !isCurrent && (
              <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-primary">
                <Check size={7} className="text-black" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderList = () => (
    <div className="space-y-1.5">
      {filteredEps.length > 0 ? filteredEps.slice(0, visibleLimit).map((ep) => {
        const epId = ep.mal_id;
        const isWatched = watchedEps.includes(epId);
        const isCurrent = epId === currentEpisode;
        const isSelected = selected.has(epId);
        return (
          <button key={epId} onClick={() => choose(epId)}
            onContextMenu={(e) => { e.preventDefault(); handleMarkUpTo(epId); }}
            className={`flex w-full items-center gap-2 rounded-xl border p-2 text-right transition-colors ${
              isCurrent ? 'border-primary/60 bg-primary/10'
              : isSelected ? 'border-primary/40 bg-primary/15'
              : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.06]'
            }`}>
            <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-[10px] font-black tabular-nums ${
              isCurrent ? 'bg-primary text-black' : isWatched ? 'bg-muted/25 text-muted-foreground/50' : 'bg-muted/30 text-muted-foreground'
            }`}>{epId}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-bold text-foreground" dir="auto">
                {ep.title || t('episodeGrid.episodeTitle', { n: epId })}
              </span>
              <span className="text-[9px] text-muted-foreground/60">
                {isWatched ? t('episodeGrid.watched') : t('episodeGrid.notWatched')}
                {ep.filler ? ` · ${t('episodeGrid.filler')}` : ''}
              </span>
            </span>
            {isCurrent ? <PlayCircle size={16} className="flex-shrink-0 text-primary" /> : null}
            {isWatched && !isCurrent ? <Check size={14} className="flex-shrink-0 text-primary" strokeWidth={3} /> : null}
          </button>
        );
      }) : Array.from({ length: Math.min(epCount, 500) }, (_, i) => i + 1).slice(0, visibleLimit).map((ep) => {
        const isWatched = watchedEps.includes(ep);
        const isCurrent = ep === currentEpisode;
        return (
          <button key={ep} onClick={() => choose(ep)}
            className={`flex w-full items-center gap-2 rounded-xl border p-2 text-right ${
              isCurrent ? 'border-primary/60 bg-primary/10' : 'border-white/[0.06] bg-white/[0.03]'
            }`}>
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-black ${
              isCurrent ? 'bg-primary text-black' : 'bg-muted/30 text-muted-foreground'
            }`}>{ep}</span>
            <span className="flex-1 text-[11px] font-bold text-foreground">{t('episodeGrid.episodeTitle', { n: ep })}</span>
            {isWatched && !isCurrent ? <Check size={14} className="text-primary" strokeWidth={3} /> : null}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3" dir={dir}>
      <div className="flex items-center gap-2.5 rounded-2xl border border-primary/25 bg-gradient-to-l from-primary/15 via-primary/5 to-transparent p-2.5">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary text-black">
          <PlayCircle size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-black uppercase tracking-wide text-primary/80">{t('episodeGrid.nowPlaying')}</p>
          <p className="truncate text-[11px] font-black text-foreground" dir="auto">{currentTitle}</p>
        </div>
        <span className="flex-shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-[9.5px] font-black tabular-nums text-primary">
          {currentEpisode || 1} / {epCount}
        </span>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
          <span>{t('episodeGrid.watchedCount', { watched: watchedCount, total: epCount })}</span>
          <span>{progressPct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted/20">
          <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex h-9 flex-1 items-center gap-1.5 rounded-xl border border-border/30 bg-muted/20 px-2.5">
          <Search size={12} className="flex-shrink-0 text-muted-foreground/50" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('episodeGrid.searchPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-[11px] text-foreground outline-none placeholder:text-muted-foreground/40" />
        </div>
        <button type="button" onClick={() => changeView(view === 'grid' ? 'list' : 'grid')}
          aria-label={view === 'grid' ? t('episodeGrid.listView') : t('episodeGrid.gridView')}
          title={view === 'grid' ? t('episodeGrid.listView') : t('episodeGrid.gridView')}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-border/30 bg-muted/20 text-muted-foreground active:scale-95">
          {view === 'grid' ? <List size={14} /> : <LayoutGrid size={14} />}
        </button>
        <button type="button" onClick={() => { setBulkMode((b) => !b); setSelected(new Set()); }}
          className={`h-9 flex-shrink-0 rounded-xl border px-2.5 text-[10px] font-bold transition-all ${
            bulkMode ? 'border-primary/30 bg-primary/20 text-primary' : 'border-border/30 bg-muted/20 text-muted-foreground'
          }`}>
          {t('episodeGrid.select')}
        </button>
        {!bulkMode && onMarkAllWatched ? (
          <button type="button" onClick={() => onMarkAllWatched(episodeList.map((e) => e.mal_id))}
            className="h-9 flex-shrink-0 rounded-xl border border-border/30 bg-muted/20 px-2.5 text-[10px] font-bold text-muted-foreground">
            {t('episodeGrid.markAll')}
          </button>
        ) : null}
        {bulkMode && selected.size > 0 ? (
          <button type="button" onClick={handleBulkMark}
            className="h-9 flex-shrink-0 rounded-xl bg-primary px-2.5 text-[10px] font-bold text-black">
            {t('episodeGrid.mark')} ({selected.size})
          </button>
        ) : null}
      </div>

      {bulkMode ? <p className="px-1 text-[10px] text-primary/80">{t('episodeGrid.tapToSelect')}</p> : null}

      <div className="max-h-72 overflow-y-auto pb-1"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 60 && visibleLimit < totalToRender) {
            setVisibleLimit((n) => Math.min(n + 120, totalToRender));
          }
        }}>
        {view === 'grid' ? renderGrid() : renderList()}
      </div>

      {visibleLimit < totalToRender ? (
        <button type="button" onClick={() => setVisibleLimit((n) => Math.min(n + 120, totalToRender))}
          className="mt-2 h-9 w-full rounded-xl border border-white/10 bg-white/[0.05] text-[11px] font-bold text-white/70">
          {t('episodeGrid.showMore', { shown: visibleLimit, total: totalToRender })}
        </button>
      ) : null}
    </div>
  );
}
