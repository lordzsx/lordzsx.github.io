import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, Search, PlayCircle } from 'lucide-react';
import { jikanGet } from '@/lib/jikan';
import { getMarks, toggleMark, MARKS_EVENT } from '@/lib/readMarks';

/**
 * Episode list under the player: every AIRED episode (1 → latest), official
 * titles (AniList / MyAnimeList) and thumbnails, a watched mark you can tap,
 * the current episode highlighted, search, order and infinite scroll.
 */
export default function EpisodeList({ malId, aired, titles = {}, current, onPlay }) {
  const [jikanTitles, setJikanTitles] = useState({});
  const [marks, setMarks] = useState(() => getMarks('anime', malId));
  const [q, setQ] = useState('');
  const [desc, setDesc] = useState(false);
  const [shown, setShown] = useState(40);
  const sentinel = useRef(null);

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

  const watchedCount = list.filter(n => marks.has(String(n))).length;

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
      </div>
      <p className="text-[11px] text-white/45 mb-2 px-1">شاهدت {watchedCount} من {aired}</p>
      <div className="grid grid-cols-3 gap-2">
        {list.slice(0, shown).map(n => {
          const t = titles[n]?.title || jikanTitles[n] || '';
          const thumb = titles[n]?.thumb;
          const seen = marks.has(String(n));
          const cur = n === current;
          return (
            <div key={n} className={`relative rounded-xl overflow-hidden bg-[#161616] border transition-colors ${cur ? 'border-violet-500/70' : 'border-white/5'}`}>
              <button onClick={() => onPlay(n)} className="block w-full text-right">
                <span className="relative block w-full aspect-video overflow-hidden bg-[#22252b]">
                  <span className="absolute inset-0 flex items-center justify-center text-white/30 text-lg font-black tabular-nums">{n}</span>
                  {thumb && <img src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                  {cur && <span className="absolute inset-0 bg-black/45 flex items-center justify-center"><PlayCircle size={22} className="text-white" /></span>}
                  {seen && !cur && <span className="absolute inset-0 bg-black/35" />}
                </span>
                <span className="block px-2 py-1.5">
                  <span className={`block text-[11.5px] font-black tabular-nums truncate ${seen ? 'text-white/55' : 'text-white'}`}>الحلقة {n}</span>
                  {t && <span className="block text-[10px] text-white/55 truncate" dir="auto">{t}</span>}
                </span>
              </button>
              <button onClick={() => toggleMark('anime', malId, n)} aria-label={seen ? 'تمت المشاهدة' : 'لم تُشاهد'} title={seen ? 'تمت المشاهدة' : 'لم تُشاهد'}
                className={`absolute top-1 left-1 w-6 h-6 rounded-full flex items-center justify-center transition-colors ${seen ? 'bg-emerald-500 text-black' : 'bg-black/45 border border-white/25 text-transparent hover:border-white/50'}`}>
                <Check size={12} strokeWidth={3} />
              </button>
            </div>
          );
        })}
      </div>
      <div ref={sentinel} className="h-4" />
    </section>
  );
}
