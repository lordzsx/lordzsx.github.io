import { memo, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, X } from 'lucide-react';
import SelectableItemCard from './SelectableItemCard';
import { useLang } from '../lib/i18n';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

// seriesStatus is the internal matching value (never translate); this only
// maps it to a display label.
function seriesStatusLabel(status, t) {
  const map = {
    'يشاهد حالياً': t('library.status.watching'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'مشاهدة لاحقاً': t('library.status.planToWatch'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'معلّق': t('library.status.onHold'),
    'متروك': t('library.status.dropped'),
  };
  return map[status] || status;
}

const STATUS_COLORS = {
  'يشاهد حالياً': '#22c55e', 'يقرأ حالياً': '#22c55e',
  'مكتمل': '#DC143C',
  'مشاهدة لاحقاً': '#3b82f6', 'قراءة لاحقاً': '#3b82f6',
  'معلّق': '#f97316', 'متروك': '#6b7280',
};

const WATCHING = ['يشاهد حالياً', 'يقرأ حالياً'];
const PLAN = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];

// Series status priority (spec §6):
// Watching if any part Watching → On hold if any On hold → Plan if none started
// → Completed only if every part Completed → otherwise Dropped.
function computeSeriesStatus(parts, section) {
  const watchLbl = section === 'manga' ? 'يقرأ حالياً' : 'يشاهد حالياً';
  const planLbl = section === 'manga' ? 'قراءة لاحقاً' : 'مشاهدة لاحقاً';
  const statuses = parts.map(p => p.status);
  if (statuses.some(s => WATCHING.includes(s))) return watchLbl;
  if (statuses.some(s => s === 'معلّق')) return 'معلّق';
  if (statuses.every(s => !s || PLAN.includes(s))) return planLbl;
  if (statuses.every(s => s === 'مكتمل')) return 'مكتمل';
  // dropped only when every part is dropped; a mix of finished + later means
  // the series is still in progress (watch later for the rest)
  if (statuses.every(s => s === 'متروك')) return 'متروك';
  if (statuses.some(s => PLAN.includes(s))) return planLbl;
  if (statuses.some(s => s === 'مكتمل')) return 'مكتمل';
  return 'متروك';
}

// Part ordering buckets: TV → Movie → Special → OVA → ONA.
function typeBucket(t, sec) {
  const s = String(t || '').toLowerCase();
  if (sec === 'manga') return /novel|رواية/.test(s) ? 'novel' : 'manga';
  if (s.includes('movie') || s.includes('فلم')) return 'movie';
  if (s.includes('special') || s.includes('خاصة')) return 'special';
  if (s.includes('ova') || s.includes('أوفا')) return 'ova';
  if (s.includes('ona') || s.includes('أونا')) return 'ona';
  return 'tv';
}
const BUCKET_ORDER = ['tv', 'movie', 'special', 'ova', 'ona', 'manga', 'novel'];
function bucketLabel(b, t) {
  const map = {
    tv: t('franchiseFolder.bucket.tv'), movie: t('franchiseFolder.bucket.movie'),
    special: t('franchiseFolder.bucket.special'), ova: t('franchiseFolder.bucket.ova'),
    ona: t('franchiseFolder.bucket.ona'), manga: t('franchiseFolder.bucket.manga'),
    novel: t('franchiseFolder.bucket.novel'),
  };
  return map[b] || b;
}

function ts(v) { const t = new Date(v?.createdAt || v?.id || 0).getTime(); return isNaN(t) ? 0 : t; }

// Official release date captured on the library record when the work was added.
function releaseMs(p) {
  const d = new Date(p?.releaseDate || p?.airedFrom || p?.publishedFrom || 0).getTime();
  return isNaN(d) ? 0 : d;
}
function seasonNum(t) {
  const m = String(t || '').match(/(?:season|part|cour|موسم|جزء)\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}
// Story order first (AniList's prequel/sequel timeline), then official release
// date, then season/part number, then the order the user added the work.
function partOrder(a, b) {
  const ta = Number(a.timelineIndex);
  const tb = Number(b.timelineIndex);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
  if (Number.isFinite(ta) && !Number.isFinite(tb)) return -1;
  if (!Number.isFinite(ta) && Number.isFinite(tb)) return 1;
  const ra = releaseMs(a), rb = releaseMs(b);
  if (ra && rb && ra !== rb) return ra - rb;
  const sa = seasonNum(a.title), sb = seasonNum(b.title);
  if (sa !== sb) return sa - sb;
  if (ra !== rb) return ra - rb;
  return ts(a) - ts(b);
}

/**
 * One library cell: a folder holding every part of a franchise.
 * The newest part is the folder cover; tapping opens the full parts list
 * in a sheet so the grid keeps its even rows.
 */
function FranchiseFolderImpl({ group, section, selectionMode, selectedIds, onSelect, onClick, onFavorite, onLongPress, favorites }) {
  const { t, dir } = useLang();
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);

  // Cover = the newest released part of the series' MAIN line: a TV-based
  // series shows its latest TV entry even if a side movie released more
  // recently, and a movie-only series shows its latest movie. Side formats
  // (OVA/special/ONA) never win the cover away from the main line; only a
  // group with none of those falls back to ranking every part together.
  const mainBucket = group.some(p => typeBucket(p.type, p.section || section) === 'tv')
    ? 'tv'
    : group.some(p => typeBucket(p.type, p.section || section) === 'movie')
      ? 'movie'
      : null;
  const coverPool = mainBucket ? group.filter(p => typeBucket(p.type, p.section || section) === mainBucket) : group;
  const hasRelease = coverPool.some(p => releaseMs(p) > 0);
  const coverRank = (p) => (hasRelease ? releaseMs(p) : ts(p));
  const cover = coverPool.reduce((a, b) => (coverRank(b) > coverRank(a) ? b : a), coverPool[0]);
  const coverImg = cover.imageUrl;
  const partsCount = group.length;

  const seriesStatus = computeSeriesStatus(group, section);
  const accentColor = STATUS_COLORS[seriesStatus] || '#DC143C';
  const seriesName = (cover.title || '')
    .replace(/\s*(Season|Part|Cour)\s*\d+/gi, '')
    .replace(/\s*:\s*.+/, '')
    .trim() || cover.title;

  // Parts grouped by type, chronological inside each type (only computed while the sheet is open).
  const sections = useMemo(() => {
    if (!open) return [];
    const buckets = {};
    group.forEach(p => { const b = typeBucket(p.type, p.section); (buckets[b] = buckets[b] || []).push(p); });
    BUCKET_ORDER.forEach(b => { if (buckets[b]) buckets[b].sort(partOrder); });
    return BUCKET_ORDER.filter(b => buckets[b]?.length).map(b => ({ bucket: b, label: bucketLabel(b, t), items: buckets[b] }));
  }, [open, group, t]);

  const handlePartClick = (item) => {
    setOpen(false);
    onClick?.(item);
  };

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        dir={dir}
        className="group relative flex h-full cursor-pointer select-none flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-card transition-all duration-300 hover:-translate-y-1 hover:border-white/20"
      >
        {/* Cover — newest part + stack hint for the older ones */}
        <div className="relative aspect-[2/3] overflow-hidden bg-muted/20">
          {partsCount >= 2 && <div className="absolute inset-0 z-[1] bg-black/25" style={{ boxShadow: 'inset -6px 6px 0 rgba(255,255,255,0.08)' }} />}
          {coverImg ? (
            <>
              <img src={coverImg} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" loading="lazy" decoding="async" />
              <img
                src={coverImg}
                alt={cover.title}
                className="relative h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.02]"
                loading="lazy" decoding="async"
              />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <span className="text-3xl font-bold text-muted-foreground/20">{cover.title?.charAt(0)}</span>
            </div>
          )}

          {seriesStatus && (
            <span className="absolute start-0 top-0 z-20 max-w-[78%] truncate rounded-none rounded-be-lg px-2 py-1 text-[8.5px] font-black leading-none text-white"
              style={{ background: accentColor }}>
              {seriesStatusLabel(seriesStatus, t)}
            </span>
          )}
          <span className="absolute bottom-1.5 end-1.5 z-20 flex items-center gap-1 text-[10px] font-black text-white zord-cover-label">
            <Layers size={10} /> {partsCount}
          </span>
        </div>

        <div className="flex min-h-[58px] flex-col justify-center border-t border-white/[0.07] px-2.5 py-2">
          <h3 className="line-clamp-2 text-[11px] font-bold leading-tight text-white" dir="auto">{seriesName}</h3>
          <span className="mt-0.5 truncate text-[9.5px] font-bold text-muted-foreground/65">
            {t('franchiseFolder.partsCount', { n: partsCount })}{seriesStatus ? ` • ${seriesStatusLabel(seriesStatus, t)}` : ''}
          </span>
        </div>
      </div>

      {/* All parts of the folder */}
      {createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center overscroll-contain"
            dir={dir}
          >
            <div className="absolute inset-0 bg-black/80" onClick={() => setOpen(false)} />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 280 }}
              className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-border/40 pb-nav-safe"
              style={{ background: '#0a0a0a' }}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3 border-b border-border/25" style={{ background: 'rgba(10,10,10,0.99)' }}>
                <div className="w-10 h-14 rounded-lg overflow-hidden bg-muted/20 flex-shrink-0">
                  {coverImg && <img decoding="async" src={coverImg} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-white line-clamp-1">{seriesName}</p>
                  <p className="text-[10px] font-bold mt-0.5" style={{ color: accentColor }}>
                    {t('franchiseFolder.partsCountPlain', { n: partsCount })}{seriesStatus ? ` · ${seriesStatusLabel(seriesStatus, t)}` : ''}
                  </p>
                </div>
                <button onClick={() => setOpen(false)} className="p-2 rounded-xl border border-border/30 text-muted-foreground active:scale-95">
                  <X size={15} />
                </button>
              </div>

              <div className="px-3 pt-3">
                {sections.map(sec => (
                  <div key={sec.bucket} className="mb-3">
                    <p className="text-[10px] font-black mb-1.5" style={{ color: accentColor }}>{sec.label}</p>
                    <div dir={dir} className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {sec.items.map((item, i) => (
                        <SelectableItemCard
                          key={item.id}
                          item={item}
                          index={i}
                          section={item.section || section}
                          isFav={!!favorites?.some(f => f.originalId === `mal_${item.malId}` && f.type === (item.section || section))}
                          selectionMode={selectionMode}
                          selected={selectedIds?.includes(item.id)}
                          onSelect={onSelect}
                          onClick={() => handlePartClick(item)}
                          onFavorite={() => onFavorite?.(item)}
                          onLongPress={() => onLongPress?.(item)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}
export default memo(FranchiseFolderImpl);
