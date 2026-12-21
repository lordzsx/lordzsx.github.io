import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, Search, PlayCircle, ListChecks, X, LayoutGrid, List, ExternalLink, Bell } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getMarks, toggleMark, markUpTo, clearMarks, MARKS_EVENT } from '@/lib/readMarks';
import { labelText } from '@/lib/releaseLabels';
import { useLang } from '../../lib/i18n';
import AutoRetry from '@/components/AutoRetry';

const LABEL_TONE = {
  prologue: 'bg-red-500/15 text-red-300 border-red-500/30',
  finale: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  promo: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  special: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};

/**
 * Episode list under the player: every AIRED episode (1 → latest), official
 * titles (AniList / MyAnimeList) and thumbnails, a watched mark you can tap,
 * the current episode highlighted, search, order and infinite scroll.
 */
export default function EpisodeList({
  malId, aired, titles = {}, labels = {}, current, onPlay,
  sourceLoading = false, sourceStatus = '', onRetrySources,
  availability = null, onOfficial = null, onNotify = null,
}) {
  const { t, dir, lang } = useLang();
  const [jikanTitles, setJikanTitles] = useState({});
  const [fillerSet, setFillerSet] = useState(() => new Set());
  const [noFiller, setNoFiller] = useState(false);
  const [marks, setMarks] = useState(() => getMarks('anime', malId));
  const [q, setQ] = useState('');
  const [desc, setDesc] = useState(false);
  const [shown, setShown] = useState(40);
  const [view, setView] = useState(() => {
    try { return localStorage.getItem('zord_ep_view') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNum, setBulkNum] = useState('');
  const sentinel = useRef(null);
  const allNumbers = useMemo(() => Array.from({ length: aired || 0 }, (_, i) => i + 1), [aired]);

  useEffect(() => {
    let on = true;
    setJikanTitles({});
    setFillerSet(new Set());
    (async () => {
      const out = {};
      const fillers = new Set();
      for (let page = 1; page <= 20; page++) {
        try {
          const j = await jikanGet(`/anime/${malId}/episodes?page=${page}`);
          (j?.data || []).forEach(e => {
            if (!e.mal_id) return;
            if (e.title) out[e.mal_id] = e.title;
            if (e.filler) fillers.add(Number(e.mal_id));
          });
          if (on) { setJikanTitles({ ...out }); setFillerSet(new Set(fillers)); }
          if (!j?.pagination?.has_next_page) break;
          await new Promise(r => setTimeout(r, 120));
        } catch { break; }
      }
    })();
    return () => { on = false; };
  }, [malId]);

  useEffect(() => {
    const on = (e) => { if (!e.detail || String(e.detail.malId) === String(malId)) setMarks(getMarks('anime', malId)); };
    window.addEventListener(MARKS_EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(MARKS_EVENT, on); window.removeEventListener('storage', on); };
  }, [malId]);

  const list = useMemo(() => {
    const all = Array.from({ length: aired }, (_, i) => i + 1);
    const ordered = desc ? all.reverse() : all;
    const needle = q.trim().toLowerCase();
    return ordered.filter((n) => {
      if (noFiller && fillerSet.has(n)) return false;
      if (!needle) return true;
      return String(n).startsWith(needle) || (titles[n]?.title || jikanTitles[n] || '').toLowerCase().includes(needle);
    });
  }, [aired, desc, q, titles, jikanTitles, noFiller, fillerSet]);

  // infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const ob = new IntersectionObserver((es) => { if (es[0].isIntersecting) setShown(n => n + 40); }, { rootMargin: '600px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [list.length]);

  if (!aired) return <p className="text-center text-sm text-white/50 py-10">{t('episodeList.noEpisodesYet')}</p>;

  const watchedCount = allNumbers.filter(n => marks.has(String(n))).length;
  const bulkValue = Math.max(0, Math.min(aired || 0, parseInt(bulkNum, 10) || 0));
  const resume = Math.min(aired, Math.max(1, current || watchedCount + 1));
  const activeEpisode = current || resume;
  const availabilityFor = (n) => availability?.get?.(n) || availability?.[n] || null;
  const changeView = (next) => {
    setView(next);
    try { localStorage.setItem('zord_ep_view', next); } catch { /* ignore */ }
  };

  const markButton = (n, seen, cls = '') => (
    <button onClick={() => toggleMark('anime', malId, n)} aria-label={seen ? t('episodeList.watched') : t('episodeList.notWatched')} title={seen ? t('episodeList.watched') : t('episodeList.notWatched')}
      className={`rounded-full flex items-center justify-center transition-colors ${seen ? 'bg-emerald-500 text-black' : 'border border-white/25 text-transparent hover:border-white/50'} ${cls}`}>
      <Check size={12} strokeWidth={3} />
    </button>
  );

  return (
    <section dir={dir} className="mt-5">
      <div className="flex items-center gap-1.5 mb-3">
        <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl bg-[#161616] border border-white/10">
          <Search size={14} className="text-white/50 flex-shrink-0" />
          <input value={q} onChange={e => { setQ(e.target.value); setShown(40); }} inputMode="search" placeholder={t('episodeList.searchPlaceholder', { n: aired })}
            className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/45" />
        </label>
        <button onClick={() => setDesc(v => !v)} className="flex items-center gap-1 h-10 px-3 rounded-xl bg-[#161616] border border-white/10 text-white/85 text-[11px] font-bold flex-shrink-0">
          <ArrowUpDown size={13} /> {desc ? t('episodeList.newest') : t('episodeList.oldest')}
        </button>
        <button onClick={() => changeView(view === 'list' ? 'grid' : 'list')} aria-label={view === 'list' ? t('episodeList.gridView') : t('episodeList.listView')}
          title={view === 'list' ? t('episodeList.gridView') : t('episodeList.listView')}
          className="w-10 h-10 rounded-xl bg-[#161616] border border-white/10 text-white/75 flex items-center justify-center flex-shrink-0 active:scale-95">
          {view === 'list' ? <LayoutGrid size={15} /> : <List size={15} />}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 mb-2 px-1">
        <p className="flex-1 min-w-0 text-[11px] text-white/45">
          {t('episodeList.watchedOf', { watched: watchedCount, total: aired })}
          {watchedCount >= aired && aired > 0 && <span className="mr-1 text-emerald-400 font-bold">• {t('episodeList.completed')}</span>}
        </p>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => onPlay(resume)} title={t('episodeList.continueEpisode', { n: resume })}
            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-[10.5px] font-black active:scale-95">
            <PlayCircle size={12} /> {t('episodeList.continue', { n: resume })}
          </button>
          <button onClick={() => { setBulkOpen(v => !v); setBulkNum(String(watchedCount || '')); }}
            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-[10.5px] font-bold text-white/75">
            <ListChecks size={12} /> {t('episodeList.markWatched')}
          </button>
        </div>
      </div>
      {bulkOpen && (
        <div className="mb-3 rounded-xl bg-[#161616] border border-white/10 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5">
            <input value={bulkNum} onChange={e => setBulkNum(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric"
              placeholder={t('episodeList.episodeNumberPlaceholder', { n: aired })}
              className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-xs text-white outline-none placeholder:text-white/30" />
            <button onClick={() => { if (bulkValue) markUpTo('anime', malId, allNumbers, bulkValue); setBulkOpen(false); }}
              disabled={!bulkValue}
              className="h-9 px-3 rounded-lg bg-primary text-black text-[11px] font-black disabled:opacity-35">
              {t('episodeList.doneUpTo', { n: bulkValue || '…' })}
            </button>
            <button onClick={() => setBulkOpen(false)} aria-label={t('episodeList.close')} className="w-9 h-9 rounded-lg bg-white/[0.06] text-white/60 flex items-center justify-center">
              <X size={14} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => { markUpTo('anime', malId, allNumbers, aired); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[10.5px] font-bold">{t('episodeList.allEpisodesDone')}</button>
            <button onClick={() => { clearMarks('anime', malId); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-white/[0.05] border border-white/10 text-white/55 text-[10.5px] font-bold">{t('episodeList.clearAll')}</button>
          </div>
        </div>
      )}
      {(sourceLoading || sourceStatus) && (
        <div className="flex items-center gap-2 mb-2 px-1">
          <p className="flex-1 text-[10px] text-white/35">{sourceLoading ? (sourceStatus || t('episodeList.preparingEpisodes')) : sourceStatus}</p>
          {!sourceLoading && onRetrySources && (
            <AutoRetry
              compact
              id={`episode-sources:${malId}`}
              onRetry={onRetrySources}
              reason={t('autoRetry.reasonSource')}
              maxAttempts={3}
            />
          )}
        </div>
      )}
      {view === 'list' ? (
        <div className="space-y-1.5">
          {list.slice(0, shown).map(n => {
            const epTitle = titles[n]?.title || jikanTitles[n] || '';
            const thumb = titles[n]?.thumb;
            const seen = marks.has(String(n));
            const cur = n === current;
            const label = labels[n];
            return (
              <div key={n} className={`flex items-center gap-2 pr-2 pl-2 h-14 rounded-xl bg-[#161616] border transition-colors ${cur ? 'border-violet-500/70' : 'border-white/5'}`}>
                <button onClick={() => onPlay(n)} className="flex-1 min-w-0 h-full flex items-center gap-2.5 text-right">
                  <span className="relative w-16 h-9 flex-shrink-0 rounded-lg overflow-hidden bg-[#22252b]">
                    <span className="absolute inset-0 flex items-center justify-center text-white/30 text-sm font-black tabular-nums">{n}</span>
                    {thumb && <img decoding="async" src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                    {cur && <span className="absolute inset-0 bg-black/45 flex items-center justify-center"><PlayCircle size={16} className="text-white" /></span>}
                    {seen && !cur && <span className="absolute inset-0 bg-black/35" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className={`text-[12px] font-black tabular-nums truncate ${seen ? 'text-white/55' : 'text-white'}`}>{t('episodeList.episodeLabel', { n })}</span>
                      {label && <span className={`flex-shrink-0 rounded border px-1 py-0.5 text-[8.5px] font-black ${LABEL_TONE[label.tone] || LABEL_TONE.special}`}>{labelText(label, lang)}</span>}
                    </span>
                    {epTitle && <span className="block text-[10px] text-white/55 truncate" dir="auto">{epTitle}</span>}
                    {availabilityFor(n) && (
                      <span className={`mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded border px-1 py-0.5 text-[8px] font-black ${
                        availabilityFor(n).state === 'official'
                          ? 'border-blue-400/25 bg-blue-500/10 text-blue-300'
                          : availabilityFor(n).state === 'unavailable'
                            ? 'border-amber-400/20 bg-amber-400/10 text-amber-300/80'
                            : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300/80'
                      }`}>
                        {availabilityFor(n).state === 'official'
                          ? (availabilityFor(n).officialLabel || t('episodeList.official'))
                          : availabilityFor(n).state === 'unavailable'
                            ? t('episodeList.notAvailableYet')
                            : t('episodeList.inApp')}
                      </span>
                    )}
                  </span>
                </button>
                {availabilityFor(n)?.state === 'official' && availabilityFor(n).officialUrl && (
                  <a href={availabilityFor(n).officialUrl} target="_blank" rel="noopener noreferrer"
                    aria-label={t('episodeList.watchOfficial')} title={t('episodeList.watchOfficial')}
                    className="w-8 h-8 rounded-full bg-blue-500/15 border border-blue-400/25 text-blue-300 flex items-center justify-center flex-shrink-0">
                    <ExternalLink size={12} />
                  </a>
                )}
                {availabilityFor(n)?.state === 'unavailable' && onNotify && (
                  <button onClick={() => onNotify(n)} aria-label={t('episodeList.notifyMe')} title={t('episodeList.notifyMe')}
                    className="w-8 h-8 rounded-full bg-amber-400/10 border border-amber-400/20 text-amber-300 flex items-center justify-center flex-shrink-0">
                    <Bell size={12} />
                  </button>
                )}
                {markButton(n, seen, 'w-8 h-8 flex-shrink-0')}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0a0a0a] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/[0.07]">
            <p className="text-[11px] font-bold text-white/50">
              {t('episodeList.episodeOf', { current: activeEpisode, total: aired })}
            </p>
            <button
              type="button"
              onClick={() => setNoFiller((v) => !v)}
              disabled={!fillerSet.size}
              className={`h-8 px-3 rounded-full border text-[10.5px] font-black transition-colors disabled:opacity-35 ${
                noFiller ? 'bg-primary/15 border-primary/40 text-primary' : 'bg-white/[0.04] border-white/10 text-white/60'
              }`}
            >
              {t('episodeList.noFiller')}
            </button>
          </div>
          <div className="p-2.5 sm:p-3">
            <p className="mb-2 px-1 text-[10px] font-bold text-white/35">{t('episodeList.chooseEpisode')}</p>
            <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1.5 sm:gap-2">
              {list.slice(0, shown).map(n => {
                const seen = marks.has(String(n));
                const cur = n === activeEpisode;
                const label = labels[n];
                return (
                  <div
                    key={n}
                    className={`relative aspect-[1.2] rounded-xl border transition-colors ${
                      cur ? 'bg-primary border-primary text-black shadow-[0_0_18px_rgba(57,255,20,0.22)]'
                        : seen ? 'bg-emerald-500/[0.07] border-emerald-500/20 text-white/60'
                          : 'bg-[#181818] border-white/[0.055] text-white/85 hover:border-white/20'
                    }`}
                  >
                    <button type="button" onClick={() => onPlay(n)} className="absolute inset-0 flex items-center justify-center rounded-xl active:scale-95">
                      <span className="text-[13px] font-black tabular-nums leading-none">{n}</span>
                    </button>
                    {label && (
                      <span className={`pointer-events-none absolute inset-x-0 bottom-1 truncate px-1 text-center text-[7px] font-black ${cur ? 'text-black/65' : 'text-amber-300/80'}`}>
                        {labelText(label, lang)}
                      </span>
                    )}
                    {markButton(n, seen, 'absolute top-1 left-1 w-5 h-5 opacity-70 hover:opacity-100')}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {list.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + 40)}
          className="mt-3 w-full h-9 rounded-xl border border-white/10 bg-white/[0.03] text-[11px] font-bold text-white/60">
          {t('liveGrid.loadMore')}
        </button>
      )}
      <div ref={sentinel} className="h-4" />
    </section>
  );
}
