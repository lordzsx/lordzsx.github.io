import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Layers, Loader2, X, Clock3, ChevronLeft } from 'lucide-react';
import { getFranchise, franchiseKey } from '@/lib/anilistWork';
import { addItem, getSection, updateItem } from '@/lib/storage';

const FORMAT_AR = { TV: 'مسلسل', TV_SHORT: 'مسلسل قصير', MOVIE: 'فلم', OVA: 'أوفا', ONA: 'أونا', SPECIAL: 'خاصة', MANGA: 'مانجا', NOVEL: 'رواية', ONE_SHOT: 'ون شوت' };
export const formatAr = (f) => FORMAT_AR[f] || f || '';

export function useFranchise(type, malId) {
  const [list, setList] = useState(null);
  useEffect(() => {
    let on = true;
    setList(null);
    getFranchise(type, malId).then(l => { if (on) setList(l); }).catch(() => { if (on) setList([]); });
    return () => { on = false; };
  }, [type, malId]);
  return list;
}

/** Row on the work page: the other medium of the same series (manga ⇄ anime). */
export function CrossMediaRow({ type, malId, list }) {
  const navigate = useNavigate();
  const other = (list || []).filter(e => e.type !== type);
  if (!other.length) return null;
  return (
    <section dir="rtl">
      <p className="text-xs font-bold text-red-400 mb-3">{type === 'anime' ? 'المانجا والروايات من نفس السلسلة' : 'الأنمي والأفلام من نفس السلسلة'}</p>
      <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
        {other.map(e => (
          <button key={`${e.type}-${e.malId}`} onClick={() => navigate(`/discover/${e.type}/${e.malId}`)} className="flex-shrink-0 w-28 text-right active:scale-95 transition-transform">
            <span className="block aspect-[2/3] rounded-xl overflow-hidden bg-[#1c1c1c] relative mb-1.5">
              {e.cover && <img decoding="async" src={e.cover} alt={e.title} loading="lazy" className="w-full h-full object-cover" />}
              <span className="absolute top-1.5 right-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 text-white/90">{formatAr(e.format)}</span>
            </span>
            <span className="block text-[11px] font-bold text-white/80 line-clamp-2 leading-tight" dir="auto">{e.title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const BUCKETS = [
  ['tv', 'الأنمي', (e) => e.type === 'anime' && ['TV', 'TV_SHORT', 'ONA'].includes(e.format)],
  ['movie', 'الأفلام', (e) => e.type === 'anime' && e.format === 'MOVIE'],
  ['ova', 'الأوفا والخاصة', (e) => e.type === 'anime' && !['TV', 'TV_SHORT', 'ONA', 'MOVIE'].includes(e.format)],
  ['manga', 'المانجا والروايات', (e) => e.type === 'manga'],
];

function FranchiseCard({ e, current, num, onOpen }) {
  return (
    <button onClick={() => onOpen(e)} className="flex-shrink-0 w-28 text-right active:scale-95 transition-transform">
      <span className={`block aspect-[2/3] rounded-xl overflow-hidden bg-[#1c1c1c] relative mb-1.5 ${current ? 'ring-2 ring-red-500' : ''}`}>
        {e.cover && <img decoding="async" src={e.cover} alt={e.title} loading="lazy" className="w-full h-full object-cover" />}
        <span className="absolute top-1.5 right-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 text-white/90">{formatAr(e.format)}</span>
        {num != null && <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white text-[11px] font-black flex items-center justify-center">{num}</span>}
        {current && <span className="absolute bottom-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">أنت هنا</span>}
      </span>
      <span className="block text-[11px] font-bold text-white/80 line-clamp-2 leading-tight" dir="auto">{e.title}</span>
      {e.year && <span className="block text-[10px] text-white/40 mt-0.5">{e.year}</span>}
    </button>
  );
}

/** The whole series on the work page: grouped by type, or a right-to-left timeline by release year. */
export function FranchiseSection({ type, malId, list }) {
  const navigate = useNavigate();
  const [timeline, setTimeline] = useState(false);
  if (!list || list.length < 2) return null;
  const open = (e) => { if (!(e.type === type && e.malId === String(malId))) navigate(`/discover/${e.type}/${e.malId}`); };
  const isCur = (e) => e.type === type && e.malId === String(malId);
  const ordered = [...list].sort((a, b) => (a.year || 9999) - (b.year || 9999));
  return (
    <section dir="rtl">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-red-400">أعمال متعلقة بالسلسلة</p>
        <button onClick={() => setTimeline(v => !v)}
          className={`flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[10.5px] font-bold border transition-colors ${timeline ? 'bg-red-600 border-red-600 text-white' : 'border-white/15 text-white/70'}`}>
          <Clock3 size={12} /> الترتيب الزمني
        </button>
      </div>
      {timeline ? (
        <div className="flex items-start gap-1 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
          {ordered.map((e, i) => (
            <div key={`${e.type}-${e.malId}`} className="flex items-center gap-1 flex-shrink-0">
              <FranchiseCard e={e} current={isCur(e)} num={i + 1} onOpen={open} />
              {i < ordered.length - 1 && <ChevronLeft size={16} className="text-white/30 -mt-8" />}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {BUCKETS.map(([k, label, test]) => {
            const items = list.filter(test);
            if (!items.length) return null;
            return (
              <div key={k}>
                <p className="text-[11px] font-bold text-white/55 mb-2">{label} · {items.length}</p>
                <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
                  {items.map(e => <FranchiseCard key={`${e.type}-${e.malId}`} e={e} current={isCur(e)} onOpen={open} />)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

const LATER = { anime: 'مشاهدة لاحقاً', manga: 'قراءة لاحقاً' };

/**
 * Popup shown right after a work is added to the library: lists the whole
 * series (anime seasons, movies, OVAs, manga, novels). On approval every
 * selected part is added — anime to anime, manga to manga — as "later", and
 * all of them share one franchise id so the library shows ONE series card.
 */
export function FranchiseAddDialog({ type, malId, addedStatus, onClose }) {
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    getFranchise(type, malId).then(l => {
      if (!on) return;
      const inLib = (e) => getSection(e.type).some(i => String(i.malId) === e.malId);
      const rest = l.filter(e => !(e.type === type && e.malId === String(malId)));
      if (!rest.length) { onClose(); return; }
      if (rest.every(inLib)) {
        const k = franchiseKey(l);
        for (const e of l) { const ex = getSection(e.type).find(i => String(i.malId) === e.malId); if (ex && ex.franchiseId !== k) updateItem(e.type, ex.id, { franchiseId: k }); }
        onClose(); return;
      }
      setList(l);
      setSel(new Set(rest.filter(e => !inLib(e)).map(e => `${e.type}:${e.malId}`)));
    }).catch(() => onClose());
    return () => { on = false; };
  }, [type, malId]);  

  if (!list) return null;
  const key = franchiseKey(list);
  const rest = list.filter(e => !(e.type === type && e.malId === String(malId)));
  const inLib = (e) => getSection(e.type).some(i => String(i.malId) === e.malId);

  const approve = () => {
    setBusy(true);
    // tag the work that was just added and every part that is already in the library
    for (const e of list) {
      const existing = getSection(e.type).find(i => String(i.malId) === e.malId);
      if (existing && existing.franchiseId !== key) updateItem(e.type, existing.id, { franchiseId: key });
    }
    for (const e of rest) {
      if (!sel.has(`${e.type}:${e.malId}`) || inLib(e)) continue;
      addItem(e.type, {
        title: e.title, imageUrl: e.cover || '', status: e.type === type && addedStatus === 'مكتمل' ? 'مكتمل' : LATER[e.type],
        type: formatAr(e.format), malId: e.malId, franchiseId: key, notes: '', genre: '',
      });
    }
    setBusy(false);
    onClose(true);
  };

  const toggle = (k) => setSel(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const groups = [['anime', 'الأنمي والأفلام'], ['manga', 'المانجا والروايات']];

  return (
    <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm" dir="rtl" onClick={() => onClose()}>
      <div className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#111317] border border-white/10" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <span className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center"><Layers size={18} /></span>
          <div className="flex-1">
            <p className="text-white font-black">أضف السلسلة كاملة؟</p>
            <p className="text-white/55 text-[11px]">{rest.length} جزء آخر من نفس السلسلة — تُضاف إلى «لاحقاً» في قسمها</p>
          </div>
          <button onClick={() => onClose()} aria-label="إغلاق" className="text-white/50"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-3 space-y-4">
          {groups.map(([g, label]) => {
            const items = rest.filter(e => e.type === g);
            if (!items.length) return null;
            return (
              <div key={g}>
                <p className="text-[11px] font-bold text-white/50 mb-2">{label}</p>
                <div className="space-y-1.5">
                  {items.map(e => {
                    const k = `${e.type}:${e.malId}`;
                    const have = inLib(e);
                    const on = have || sel.has(k);
                    return (
                      <button key={k} disabled={have} onClick={() => toggle(k)}
                        className={`w-full flex items-center gap-3 p-2 rounded-xl border text-right transition-colors ${on ? 'border-red-500/40 bg-red-500/[0.07]' : 'border-white/5 bg-white/[0.03]'} disabled:opacity-60`}>
                        <span className="w-10 h-14 rounded-lg overflow-hidden bg-white/5 flex-shrink-0">{e.cover && <img decoding="async" src={e.cover} alt="" className="w-full h-full object-cover" loading="lazy" />}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[12.5px] font-bold text-white truncate" dir="auto">{e.title}</span>
                          <span className="block text-[10.5px] text-white/50">{formatAr(e.format)}{e.year ? ` • ${e.year}` : ''}{have ? ' • في مكتبتك' : ''}</span>
                        </span>
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${on ? 'bg-red-600 text-white' : 'border border-white/25'}`}>{on && <Check size={13} />}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-2 p-4 border-t border-white/5" style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 16px)' }}>
          <button onClick={approve} disabled={busy} className="flex-1 h-12 rounded-2xl bg-red-600 text-white font-black text-sm flex items-center justify-center gap-2">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} موافق، أضف {sel.size} {sel.size === 1 ? 'جزء' : 'أجزاء'}
          </button>
          <button onClick={() => onClose()} className="h-12 px-5 rounded-2xl bg-white/5 text-white/80 text-sm font-bold">لاحقاً</button>
        </div>
      </div>
    </div>
  );
}
