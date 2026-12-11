import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, X } from 'lucide-react';
import SelectableItemCard from './SelectableItemCard';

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
const BUCKET_LABEL = { tv: 'مسلسل', movie: 'فلم', special: 'خاصة', ova: 'أوفا', ona: 'أونا', manga: 'مانجا', novel: 'رواية' };

function ts(v) { const t = new Date(v?.createdAt || v?.id || 0).getTime(); return isNaN(t) ? 0 : t; }

// Official release date captured on the library record when the work was added.
function releaseMs(p) {
  const d = new Date(p?.releaseDate || p?.airedFrom || p?.publishedFrom || 0).getTime();
  return isNaN(d) ? 0 : d;
}
function seasonNum(t) {
  const m = String(t || '').match(/(?:season|part|cour)\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}
// Parts ordered by official release date (never by the order the user added
// them): real release date first, then season/part number, then add order.
function partOrder(a, b) {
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
export default function FranchiseFolder({ group, section, selectionMode, selectedIds, onSelect, onClick, onFavorite, onLongPress, favorites }) {
  const [open, setOpen] = useState(false);

  // Cover = the newest released part (official release date when known,
  // otherwise the part added last).
  const hasRelease = group.some(p => releaseMs(p) > 0);
  const coverRank = (p) => (hasRelease ? releaseMs(p) : ts(p));
  const cover = group.reduce((a, b) => (coverRank(b) > coverRank(a) ? b : a), group[0]);
  const coverImg = cover.imageUrl;
  const partsCount = group.length;

  const seriesStatus = computeSeriesStatus(group, section);
  const accentColor = STATUS_COLORS[seriesStatus] || '#DC143C';
  const seriesName = (cover.title || '')
    .replace(/\s*(Season|Part|Cour)\s*\d+/gi, '')
    .replace(/\s*:\s*.+/, '')
    .trim() || cover.title;

  // Parts grouped by type, chronological inside each type.
  const buckets = {};
  group.forEach(p => { const b = typeBucket(p.type, p.section); (buckets[b] = buckets[b] || []).push(p); });
  BUCKET_ORDER.forEach(b => { if (buckets[b]) buckets[b].sort(partOrder); });
  const sections = BUCKET_ORDER.filter(b => buckets[b]?.length).map(b => ({ bucket: b, label: BUCKET_LABEL[b], items: buckets[b] }));

  const handlePartClick = (item) => {
    setOpen(false);
    onClick?.(item);
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        whileHover={{ y: -4, transition: { duration: 0.2 } }}
        onClick={() => setOpen(true)}
        className="group relative flex flex-col h-full rounded-xl overflow-hidden bg-card border border-border/50 hover:border-neon/20 transition-all duration-300 cursor-pointer select-none"
      >
        {/* Cover — newest part + stack hint for the older ones */}
        <div className="aspect-[3/4] relative overflow-hidden bg-muted/20">
          {partsCount >= 3 && (
            <div className="absolute inset-0 opacity-40" style={{ transform: 'translate(-7px, 7px)' }}>
              {coverImg && <img src={coverImg} alt="" className="w-full h-full object-cover" />}
            </div>
          )}
          {partsCount >= 2 && (
            <div className="absolute inset-0 opacity-65" style={{ transform: 'translate(-3.5px, 3.5px)' }}>
              {coverImg && <img src={coverImg} alt="" className="w-full h-full object-cover" />}
            </div>
          )}
          <div className="absolute inset-0 overflow-hidden">
            {coverImg ? (
              <img
                src={coverImg}
                alt={cover.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-deep-sea/20 to-charcoal">
                <span className="text-3xl font-bold text-muted-foreground/20">{cover.title?.charAt(0)}</span>
              </div>
            )}
          </div>

          {/* Folder badge with the number of parts */}
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1 rounded-md px-1.5 py-0.5" style={{ background: `${accentColor}dd` }}>
            <Layers size={9} className="text-white" />
            <span className="text-[9px] font-black text-white">{partsCount}</span>
          </div>

          {seriesStatus && (
            <div className="absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-0.5" style={{ background: 'rgba(0,0,0,0.7)' }}>
              <span className="text-[8.5px] font-black" style={{ color: accentColor }}>{seriesStatus}</span>
            </div>
          )}
        </div>

        {/* Same title block as a single card, so every row stays level */}
        <div className="bg-black px-2 py-1.5 h-[50px] flex flex-col overflow-hidden">
          <h3 className="text-[11px] font-bold text-white line-clamp-2 leading-tight" dir="auto">{seriesName}</h3>
          <span className="mt-auto text-[9px] font-black" style={{ color: accentColor }}>{partsCount} أجزاء · مجلد</span>
        </div>
      </motion.div>

      {/* All parts of the folder */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center"
            dir="rtl"
          >
            <div className="absolute inset-0 bg-black/80" onClick={() => setOpen(false)} />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 280 }}
              className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-t-3xl border-t border-border/40 pb-nav-safe"
              style={{ background: '#0a0a0a' }}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3 border-b border-border/25" style={{ background: 'rgba(10,10,10,0.97)', backdropFilter: 'blur(18px)' }}>
                <div className="w-10 h-14 rounded-lg overflow-hidden bg-muted/20 flex-shrink-0">
                  {coverImg && <img src={coverImg} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-white line-clamp-1">{seriesName}</p>
                  <p className="text-[10px] font-bold mt-0.5" style={{ color: accentColor }}>
                    {partsCount} أجزاء{seriesStatus ? ` · ${seriesStatus}` : ''}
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
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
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
      </AnimatePresence>
    </>
  );
}