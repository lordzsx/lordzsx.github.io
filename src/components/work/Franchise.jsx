import { useEffect, useState } from 'react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useNavigate } from 'react-router-dom';
import { Check, Layers, Loader2, X, Clock3, ChevronRight } from 'lucide-react';
import { getFranchise, franchiseKey } from '@/lib/anilistWork';
import { addItem, getSection, updateItem } from '@/lib/storage';
import { useLang } from '../../lib/i18n';
import { normalizeWorkType } from '@/lib/workKind';
import { getFranchiseScope, setFranchiseScope } from '@/lib/franchiseSync';

export const formatLabel = (f) => normalizeWorkType({ format: f }, 'anime') || f || '';
// Tag every part of this franchise that is already in the library with the
// same franchiseId, derived from AniList's own relation graph (prequel/
// sequel/side-story edges). This is cheap (no new items added) and safe to
// run unconditionally -- it's what lets the library/Anime/Manga pages group
// a franchise correctly even for a user who never explicitly asks to add
// the rest of the series, instead of relying on fragile title matching.
function tagExistingWithFranchise(list) {
  const key = franchiseKey(list);
  for (const e of list) {
    const existing = getSection(e.type).find(i => String(i.malId) === e.malId);
    if (existing && existing.franchiseId !== key) updateItem(e.type, existing.id, { franchiseId: key });
  }
}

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
export function CrossMediaRow({ type, list }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const other = (list || []).filter(e => e.type !== type);
  if (!other.length) return null;
  return (
    <section dir={dir}>
      <p className="text-xs font-bold text-red-400 mb-3">{type === 'anime' ? t('franchise.mangaNovelsCrossMedia') : t('franchise.animeMoviesCrossMedia')}</p>
      <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
        {other.map(e => (
          <button key={`${e.type}-${e.malId}`} onClick={() => navigate(e.format === 'MOVIE' ? `/movies/${e.malId}` : `/discover/${e.type}/${e.malId}`)} className="w-28 flex-shrink-0 text-start transition-transform active:scale-95">
            <span className="relative mb-1.5 block aspect-[2/3] overflow-hidden rounded-xl bg-[#1c1c1c]">
              {e.cover && <img decoding="async" src={e.cover} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" />}
              {e.cover && <img decoding="async" src={e.cover} alt={e.title} loading="lazy" className="relative h-full w-full object-contain" />}
              <span className="absolute end-1.5 top-1.5 text-[9px] font-bold text-white/90 zord-cover-label">{formatLabel(e.format, t)}</span>
            </span>
            <span className="block text-[11px] font-bold text-white/80 line-clamp-2 leading-tight" dir="auto">{e.title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Story order first (AniList's prequel/sequel timeline), then official
// release year, then title. Works with no timeline index fall back to year.
function orderPart(a, b) {
  const ta = Number(a.timelineIndex);
  const tb = Number(b.timelineIndex);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
  if (Number.isFinite(ta) && !Number.isFinite(tb)) return -1;
  if (!Number.isFinite(ta) && Number.isFinite(tb)) return 1;
  return (a.year || 9999) - (b.year || 9999)
    || String(a.title || '').localeCompare(String(b.title || ''));
}

const BUCKETS = [
  ['tv', 'franchise.bucketAnime', (e) => e.type === 'anime' && ['TV', 'TV_SHORT', 'ONA'].includes(e.format)],
  ['movie', 'franchise.bucketMovies', (e) => e.type === 'anime' && e.format === 'MOVIE'],
  ['ova', 'franchise.bucketOvaSpecial', (e) => e.type === 'anime' && !['TV', 'TV_SHORT', 'ONA', 'MOVIE'].includes(e.format)],
  ['manga', 'franchise.bucketMangaNovel', (e) => e.type === 'manga'],
];

function FranchiseCard({ e, current, num, onOpen, t }) {
  return (
    <button onClick={() => onOpen(e)} className="w-28 flex-shrink-0 text-start transition-transform active:scale-95">
      <span className={`block aspect-[2/3] rounded-xl overflow-hidden bg-[#1c1c1c] relative mb-1.5 ${current ? 'ring-2 ring-red-500' : ''}`}>
        {e.cover && <img decoding="async" src={e.cover} alt={e.title} loading="lazy" className="w-full h-full object-cover" />}
        <span className="absolute top-1.5 right-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 text-white/90">{formatLabel(e.format, t)}</span>
        {num != null && <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white text-[11px] font-black flex items-center justify-center">{num}</span>}
        {current && <span className="absolute bottom-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">{t('franchise.youAreHere')}</span>}
      </span>
      <span className="block text-[11px] font-bold text-white/80 line-clamp-2 leading-tight" dir="auto">{e.title}</span>
      {e.year && <span className="block text-[10px] text-white/40 mt-0.5">{e.year}</span>}
    </button>
  );
}

/** The whole series on the work page: grouped by type, or a right-to-left timeline by release year. */
export function FranchiseSection({ type, malId, list }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const [timeline, setTimeline] = useState(false);
  if (!list || list.length < 2) return null;
  const open = (e) => { if (!(e.type === type && e.malId === String(malId))) navigate(e.format === 'MOVIE' ? `/movies/${e.malId}` : `/discover/${e.type}/${e.malId}`); };
  const isCur = (e) => e.type === type && e.malId === String(malId);
  const ordered = [...list].sort((a, b) =>
    (a.timelineIndex || 9999) - (b.timelineIndex || 9999)
    || (a.year || 9999) - (b.year || 9999)
    || String(a.title || '').localeCompare(String(b.title || '')));
  return (
    <section dir={dir}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-bold text-red-400">{t('franchise.relatedWorks')}</p>
        <button onClick={() => setTimeline(v => !v)}
          className={`flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[10.5px] font-bold border transition-colors ${timeline ? 'bg-red-600 border-red-600 text-white' : 'border-white/15 text-white/70'}`}>
          <Clock3 size={12} /> {t('franchise.timeline')}
        </button>
      </div>
      {timeline ? (
        <div dir="ltr" className="flex items-start gap-1 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
          {ordered.map((e, i) => (
            <div key={`${e.type}-${e.malId}`} className="flex items-center gap-1 flex-shrink-0">
              <FranchiseCard e={e} current={isCur(e)} num={i + 1} onOpen={open} t={t} />
              {i < ordered.length - 1 && <ChevronRight size={16} className="text-white/30 -mt-8" />}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {BUCKETS.map(([k, labelKey, test]) => {
            const items = list.filter(test).sort(orderPart);
            if (!items.length) return null;
            return (
              <div key={k}>
                <p className="text-[11px] font-bold text-white/55 mb-2">{t(labelKey)} · {items.length}</p>
                <div dir={dir} className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
                  {items.map(e => <FranchiseCard key={`${e.type}-${e.malId}`} e={e} current={isCur(e)} onOpen={open} t={t} />)}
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
  const { t, dir } = useLang();
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState(getFranchiseScope);
  useBodyScrollLock(!!list);

  useEffect(() => {
    let on = true;
    getFranchise(type, malId).then(l => {
      if (!on) return;
      const inLib = (e) => getSection(e.type).some(i => String(i.malId) === e.malId);
      const rest = l.filter(e => !(e.type === type && e.malId === String(malId)));
      if (!rest.length) { onClose(); return; }
      if (rest.every(inLib)) {
        tagExistingWithFranchise(l);
        onClose(); return;
      }
      setList(l);
      setSel(new Set(rest.filter(e => !inLib(e)).map(e => `${e.type}:${e.malId}`)));
    }).catch(() => onClose());
    return () => { on = false; };
  }, [type, malId]);  

  if (!list) return null;
  const key = franchiseKey(list);
  const scopedList = list.filter((e) => scope === 'both' || e.type === scope);
  const rest = scopedList.filter(e => !(e.type === type && e.malId === String(malId)));
  const libKeys = new Set();
  for (const section of ['anime', 'manga']) {
    for (const i of getSection(section)) libKeys.add(`${section}:${String(i.malId)}`);
  }
  const inLib = (e) => libKeys.has(`${e.type}:${String(e.malId)}`);

  // Tag the just-added work (and any siblings already in the library) with
  // the franchiseId regardless of whether the user adds more parts now --
  // declining the popup should not mean the library keeps grouping this
  // work by fragile title matching forever.
  const dismiss = () => { tagExistingWithFranchise(list); onClose(); };

  const approve = () => {
    setBusy(true);
    tagExistingWithFranchise(list);
    for (const e of rest) {
      if (!sel.has(`${e.type}:${e.malId}`) || inLib(e)) continue;
      addItem(e.type, {
        title: e.title, imageUrl: e.cover || '', status: e.type === type && addedStatus === 'مكتمل' ? 'مكتمل' : LATER[e.type],
        type: normalizeWorkType({ format: e.format }, 'anime') || e.format || '', malId: e.malId, franchiseId: key, timelineIndex: e.timelineIndex ?? null, notes: '', genre: '',
        releaseDate: e.year ? `${e.year}-01-01` : null,
      });
    }
    setBusy(false);
    onClose(true);
  };

  const toggle = (k) => setSel(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const groups = [['anime', t('franchise.groupAnimeMovies')], ['manga', t('franchise.groupMangaNovels')]]
    .filter(([g]) => scope === 'both' || scope === g);
  const selectedCount = rest.filter((e) => !inLib(e) && sel.has(`${e.type}:${e.malId}`)).length;
  const setGroup = (items, on) => {
    setSel((current) => {
      const next = new Set(current);
      for (const e of items) {
        if (inLib(e)) continue;
        if (on) next.add(`${e.type}:${e.malId}`);
        else next.delete(`${e.type}:${e.malId}`);
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm" dir={dir} onClick={dismiss}>
      <div className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#111317] border border-white/10" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <span className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center"><Layers size={18} /></span>
          <div className="flex-1">
            <p className="text-white font-black">{t('franchise.addWholeSeries')}</p>
            <p className="text-white/55 text-[11px]">{t('franchise.otherPartsHint', { n: rest.length })}</p>
          </div>
          <button onClick={dismiss} aria-label={t('franchise.close')} className="text-white/50"><X size={18} /></button>
        </div>
        <div className="px-5 pb-1">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.025] p-1">
            {[['both', t('franchise.scopeBoth')], ['anime', t('franchise.scopeAnime')], ['manga', t('franchise.scopeManga')]].map(([value, label]) => (
              <button key={value} type="button" onClick={() => { setScope(value); setFranchiseScope(value); }}
                className={`h-8 flex-1 rounded-lg text-[10.5px] font-black transition-colors ${scope === value ? 'bg-red-600 text-white' : 'text-white/50 hover:bg-white/[0.05] hover:text-white'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-y-auto px-5 pb-3 space-y-4">
          {groups.map(([g, label]) => {
            const items = rest.filter(e => e.type === g);
            if (!items.length) return null;
            return (
              <div key={g}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-white/50">{label}</p>
                  <button type="button"
                    onClick={() => {
                      const selectable = items.filter((e) => !inLib(e));
                      const allOn = selectable.length > 0 && selectable.every((e) => sel.has(`${e.type}:${e.malId}`));
                      setGroup(items, !allOn);
                    }}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[9.5px] font-black text-white/60 hover:border-red-400/40 hover:text-white">
                    {items.filter((e) => !inLib(e)).every((e) => sel.has(`${e.type}:${e.malId}`)) && items.some((e) => !inLib(e)) ? t('franchise.deselectAll') : t('franchise.selectAll')}
                  </button>
                </div>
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
                          <span className="block text-[10.5px] text-white/50">{formatLabel(e.format, t)}{e.year ? ` • ${e.year}` : ''}{have ? ` • ${t('franchise.inYourLibrary')}` : ''}</span>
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
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {t('franchise.approveAddParts', { n: selectedCount, unit: selectedCount === 1 ? t('franchise.unitPartSingular') : t('franchise.unitPartPlural') })}
          </button>
          <button onClick={dismiss} className="h-12 px-5 rounded-2xl bg-white/5 text-white/80 text-sm font-bold">{t('franchise.later')}</button>
        </div>
      </div>
    </div>
  );
}
