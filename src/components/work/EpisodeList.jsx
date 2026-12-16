import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, Search, PlayCircle, ListChecks, X, LayoutGrid, List } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getMarks, toggleMark, markUpTo, clearMarks, MARKS_EVENT } from '@/lib/readMarks';
import { sourceChapterMap } from '@/lib/sourcePick';

/**
 * Episode list under the player: every AIRED episode (1 → latest), official
 * titles (AniList / MyAnimeList) and thumbnails, a watched mark you can tap,
 * the current episode highlighted, search, order and infinite scroll.
 */
export default function EpisodeList({
  malId, aired, titles = {}, current, onPlay,
  sourceGroups = [], sourceLoading = false, sourceStatus = '', onRetrySources,
}) {
  const [jikanTitles, setJikanTitles] = useState({});
  const [marks, setMarks] = useState(() => getMarks('anime', malId));
  const [q, setQ] = useState('');
  const [desc, setDesc] = useState(false);
  const [shown, setShown] = useState(40);
  const [view, setView] = useState(() => {
    try { return localStorage.getItem('zord_ep_view') === 'grid' ? 'grid' : 'list'; } catch { return 'list'; }
  });
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNum, setBulkNum] = useState('');
  const sentinel = useRef(null);
  const sourceMap = useMemo(() => sourceChapterMap(sourceGroups), [sourceGroups]);
  const allNumbers = useMemo(() => Array.from({ length: aired || 0 }, (_, i) => i + 1), [aired]);

  useEffect(() => {
    let on = true;
    setJikanTitles({});
    (async () => {
      const out = {};
      for (let page = 1; page <= 10; page++) {
        try {
          const j = await jikanGet(`/anime/${malId}/episodes?page=${page}`);
          (j?.data || []).forEach(e => { if (e.mal_id && e.title) out[e.mal_id] = e.title; });
          if (on) setJikanTitles({ ...out });
          if (!j?.pagination?.has_next_page) break;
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
    if (!needle) return ordered;
    return ordered.filter(n => String(n).startsWith(needle) || (titles[n]?.title || jikanTitles[n] || '').toLowerCase().includes(needle));
  }, [aired, desc, q, titles, jikanTitles]);

  // infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const ob = new IntersectionObserver((es) => { if (es[0].isIntersecting) setShown(n => n + 40); }, { rootMargin: '600px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [list.length]);

  if (!aired) return <p className="text-center text-sm text-white/50 py-10">لم تُعرض أي حلقة بعد</p>;

  const watchedCount = allNumbers.filter(n => marks.has(String(n))).length;
  const bulkValue = Math.max(0, Math.min(aired || 0, parseInt(bulkNum, 10) || 0));
  const resume = Math.min(aired, Math.max(1, current || watchedCount + 1));
  const changeView = (next) => {
    setView(next);
    try { localStorage.setItem('zord_ep_view', next); } catch { /* ignore */ }
  };

  const markButton = (n, seen, cls = '') => (
    <button onClick={() => toggleMark('anime', malId, n)} aria-label={seen ? 'تمت المشاهدة' : 'لم تُشاهد'} title={seen ? 'تمت المشاهدة' : 'لم تُشاهد'}
      className={`rounded-full flex items-center justify-center transition-colors ${seen ? 'bg-emerald-500 text-black' : 'border border-white/25 text-transparent hover:border-white/50'} ${cls}`}>
      <Check size={12} strokeWidth={3} />
    </button>
  );

  return (
    <section dir="rtl" className="mt-5">
      <div className="flex items-center gap-1.5 mb-3">
        <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl bg-[#161616] border border-white/10">
          <Search size={14} className="text-white/50 flex-shrink-0" />
          <input value={q} onChange={e => { setQ(e.target.value); setShown(40); }} inputMode="search" placeholder={`ابحث في ${aired} حلقة`}
            className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/45" />
        </label>
        <button onClick={() => setDesc(v => !v)} className="flex items-center gap-1 h-10 px-3 rounded-xl bg-[#161616] border border-white/10 text-white/85 text-[11px] font-bold flex-shrink-0">
          <ArrowUpDown size={13} /> {desc ? 'الأحدث' : 'الأقدم'}
        </button>
        <button onClick={() => changeView(view === 'list' ? 'grid' : 'list')} aria-label={view === 'list' ? 'عرض شبكة' : 'عرض قائمة'}
          title={view === 'list' ? 'عرض شبكة' : 'عرض قائمة'}
          className="w-10 h-10 rounded-xl bg-[#161616] border border-white/10 text-white/75 flex items-center justify-center flex-shrink-0 active:scale-95">
          {view === 'list' ? <LayoutGrid size={15} /> : <List size={15} />}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 mb-2 px-1">
        <p className="flex-1 min-w-0 text-[11px] text-white/45">
          شاهدت <span className="text-white/80 font-black">{watchedCount}</span> من {aired}
          {watchedCount >= aired && aired > 0 && <span className="mr-1 text-emerald-400 font-bold">• مكتمل</span>}
        </p>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => onPlay(resume)} title={`متابعة الحلقة ${resume}`}
            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-[10.5px] font-black active:scale-95">
            <PlayCircle size={12} /> متابعة {resume}
          </button>
          <button onClick={() => { setBulkOpen(v => !v); setBulkNum(String(watchedCount || '')); }}
            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-[10.5px] font-bold text-white/75">
            <ListChecks size={12} /> تحديد المشاهدة
          </button>
        </div>
      </div>
      {bulkOpen && (
        <div className="mb-3 rounded-xl bg-[#161616] border border-white/10 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5">
            <input value={bulkNum} onChange={e => setBulkNum(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric"
              placeholder={`رقم الحلقة (1–${aired})`}
              className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-xs text-white outline-none placeholder:text-white/30" />
            <button onClick={() => { if (bulkValue) markUpTo('anime', malId, allNumbers, bulkValue); setBulkOpen(false); }}
              disabled={!bulkValue}
              className="h-9 px-3 rounded-lg bg-primary text-black text-[11px] font-black disabled:opacity-35">
              تم حتى {bulkValue || '…'}
            </button>
            <button onClick={() => setBulkOpen(false)} aria-label="إغلاق" className="w-9 h-9 rounded-lg bg-white/[0.06] text-white/60 flex items-center justify-center">
              <X size={14} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => { markUpTo('anime', malId, allNumbers, aired); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[10.5px] font-bold">تمّت كل الحلقات</button>
            <button onClick={() => { clearMarks('anime', malId); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-white/[0.05] border border-white/10 text-white/55 text-[10.5px] font-bold">مسح الكل</button>
          </div>
        </div>
      )}
      {(sourceLoading || sourceStatus) && (
        <div className="flex items-center gap-2 mb-2 px-1">
          <p className="flex-1 text-[10px] text-white/35">{sourceLoading ? (sourceStatus || 'جاري تجهيز مصادر الحلقات…') : sourceStatus}</p>
          {!sourceLoading && onRetrySources && (
            <button onClick={onRetrySources} className="text-[10px] font-bold text-primary">تحديث المصادر</button>
          )}
        </div>
      )}
      {view === 'list' ? (
        <div className="space-y-1.5">
          {list.slice(0, shown).map(n => {
            const t = titles[n]?.title || jikanTitles[n] || '';
            const thumb = titles[n]?.thumb;
            const seen = marks.has(String(n));
            const cur = n === current;
            const source = sourceMap.get(n);
            return (
              <div key={n} className={`flex items-center gap-2 pr-2 pl-2 h-14 rounded-xl bg-[#161616] border transition-colors ${cur ? 'border-violet-500/70' : 'border-white/5'}`}>
                <button onClick={() => onPlay(n)} className="flex-1 min-w-0 h-full flex items-center gap-2.5 text-right">
                  <span className="relative w-16 h-9 flex-shrink-0 rounded-lg overflow-hidden bg-[#22252b]">
                    <span className="absolute inset-0 flex items-center justify-center text-white/30 text-sm font-black tabular-nums">{n}</span>
                    {thumb && <img src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                    {cur && <span className="absolute inset-0 bg-black/45 flex items-center justify-center"><PlayCircle size={16} className="text-white" /></span>}
                    {seen && !cur && <span className="absolute inset-0 bg-black/35" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[12px] font-black tabular-nums truncate ${seen ? 'text-white/55' : 'text-white'}`}>الحلقة {n}</span>
                    {t && <span className="block text-[10px] text-white/55 truncate" dir="auto">{t}</span>}
                  </span>
                  <span className={`flex-shrink-0 max-w-20 truncate rounded px-1.5 py-0.5 text-[8.5px] font-bold ${source ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20' : 'bg-white/5 text-white/40 border border-white/10'}`}>
                    {source ? source.group.source.name : 'تلقائي'}
                  </span>
                </button>
                {markButton(n, seen, 'w-8 h-8 flex-shrink-0')}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {list.slice(0, shown).map(n => {
            const t = titles[n]?.title || jikanTitles[n] || '';
            const thumb = titles[n]?.thumb;
            const seen = marks.has(String(n));
            const cur = n === current;
            const source = sourceMap.get(n);
            return (
              <div key={n} className={`relative rounded-xl overflow-hidden bg-[#161616] border transition-colors ${cur ? 'border-violet-500/70' : 'border-white/5'}`}>
                <button onClick={() => onPlay(n)} className="block w-full text-right">
                  <span className="relative block w-full aspect-video overflow-hidden bg-[#22252b]">
                    <span className="absolute inset-0 flex items-center justify-center text-white/30 text-lg font-black tabular-nums">{n}</span>
                    {thumb && <img src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                    {cur && <span className="absolute inset-0 bg-black/45 flex items-center justify-center"><PlayCircle size={22} className="text-white" /></span>}
                    {seen && !cur && <span className="absolute inset-0 bg-black/35" />}
                    <span className={`absolute bottom-1 right-1 max-w-[calc(100%-8px)] truncate rounded px-1.5 py-0.5 text-[8.5px] font-bold ${source ? 'bg-black/65 text-emerald-300' : 'bg-black/55 text-white/45'}`}>
                      {source ? source.group.source.name : 'بحث تلقائي'}
                    </span>
                  </span>
                  <span className="block px-2 py-1.5">
                    <span className={`block text-[11.5px] font-black tabular-nums truncate ${seen ? 'text-white/55' : 'text-white'}`}>الحلقة {n}</span>
                    {t && <span className="block text-[10px] text-white/55 truncate" dir="auto">{t}</span>}
                  </span>
                </button>
                {markButton(n, seen, 'absolute top-1 left-1 w-6 h-6')}
              </div>
            );
          })}
        </div>
      )}
      <div ref={sentinel} className="h-4" />
    </section>
  );
}
