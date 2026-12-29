import { sheetTransition } from '@/lib/motion';
import { memo, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Layers, Minus, X } from 'lucide-react';
import SelectableItemCard from './SelectableItemCard';
import Volume, { VolumeText } from './media/Volume';
import { useLang } from '../lib/i18n';
import { useSelectable } from '../lib/multiSelect';
import { useLongPress } from '../hooks/useLongPress';
import { LIBRARY_MARK_META } from '../lib/libraryMarks';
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
  if (sec === 'manga') return 'manga';
  if (s.includes('movie') || s.includes('فلم') || s.includes('فيلم')) return 'movie';
  if (s.includes('special') || s.includes('خاص')) return 'special';
  if (s.includes('ova') || s.includes('أوفا')) return 'ova';
  if (s.includes('ona') || s.includes('أونا')) return 'ona';
  return 'tv';
}
const BUCKET_ORDER = ['tv', 'movie', 'special', 'ova', 'ona', 'manga'];
function bucketLabel(b) {
  return ({ tv: 'TV', movie: 'Movie', special: 'Special', ova: 'OVA', ona: 'ONA', manga: 'Manga' })[b] || b;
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
// Official release date, then season/part number, then AniList's timeline,
// then the order the user added the work.
function partOrder(a, b) {
  // Release order first; a part with no date yet (announced) goes last.
  const ra = releaseMs(a), rb = releaseMs(b);
  if (ra && rb && ra !== rb) return ra - rb;
  if (Boolean(ra) !== Boolean(rb)) return ra ? -1 : 1;
  const sa = seasonNum(a.title), sb = seasonNum(b.title);
  if (sa !== sb) return sa - sb;
  const ta = Number(a.timelineIndex);
  const tb = Number(b.timelineIndex);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
  if (Number.isFinite(ta) && !Number.isFinite(tb)) return -1;
  if (!Number.isFinite(ta) && Number.isFinite(tb)) return 1;
  if (ra !== rb) return ra - rb;
  return ts(a) - ts(b);
}

/**
 * One library cell: a folder holding every part of a franchise.
 * The newest part is the folder cover; tapping opens the full parts list
 * in a sheet so the grid keeps its even rows.
 */
function FranchiseFolderImpl({ group, section, onClick, onFavorite, favorites }) {
  const { t, lang, dir } = useLang();
  const [open, setOpen] = useState(false);
  const textDir = lang === 'en' ? 'ltr' : 'rtl';
  useBodyScrollLock(open);
  // The folder stands for all its parts: one tap selects the whole series.
  const pick = useSelectable(group.map((item) => ({ item, section: item.section || section })));
  const lp = useLongPress(() => { if (pick.selecting) pick.rangeTo(); else pick.toggle(); });
  const handleFolderClick = (e) => {
    if (e.shiftKey) pick.rangeTo();
    else if (pick.selecting) pick.toggle();
    else setOpen(true);
  };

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
    return BUCKET_ORDER.filter(b => buckets[b]?.length).map(b => ({ bucket: b, label: bucketLabel(b), items: buckets[b] }));
  }, [open, group, t]);

  const handlePartClick = (item) => {
    setOpen(false);
    onClick?.(item);
  };

  return (
    <>
      <div {...pick.cardProps} data-selected={pick.state === 'all' ? '' : undefined} className="vol-card group relative min-w-0">
      <button
        type="button"
        onClick={lp.wrapClick(handleFolderClick)}
        onPointerDown={lp.onPointerDown}
        onPointerMove={(e) => { if (e.buttons === 1) lp.onPointerLeave(); }}
        onPointerUp={lp.onPointerUp}
        onPointerLeave={lp.onPointerLeave}
        onPointerCancel={lp.onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        dir={dir}
        className="vol-press block w-full min-w-0 select-none text-start"
      >
        {/* A box set: the newest part in front, the older ones behind it. */}
        <span className="vol-set block" data-count={Math.min(partsCount, 3)} style={{ '--tone': accentColor }}>
          <Volume
            image={coverImg}
            title={cover.title}
            tone={accentColor}
            tab={pick.selecting ? null : (lang !== 'en' && LIBRARY_MARK_META[seriesStatus]?.short) || seriesStatusLabel(seriesStatus, t)}
            main={<span className="inline-flex items-center gap-1"><Layers size={11} /> {t('franchiseFolder.partsCountPlain', { n: partsCount })}</span>}
          >
            {pick.selecting ? (
              <span className="vol-check" data-on={pick.state !== 'none' ? '' : undefined}>
                {pick.state === 'all' ? <Check size={14} strokeWidth={3.5} /> : pick.state === 'some' ? <Minus size={14} strokeWidth={3.5} /> : null}
              </span>
            ) : null}
          </Volume>
        </span>
        <VolumeText title={seriesName} />
      </button>
      {/* While selecting, a tap picks the series, so its parts get their own door. */}
      {pick.selecting ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={t('multiSelectBar.openSeries')} title={t('multiSelectBar.openSeries')} className="vol-btn">
          <span><Layers size={13} /></span>
        </button>
      ) : null}
      </div>

      {/* All parts of the folder */}
      {createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            data-ms-scope
            className="fixed inset-0 z-[60] flex items-end justify-center overscroll-contain"
            dir={dir}
          >
            <div className="absolute inset-0 bg-black/80" onClick={() => setOpen(false)} />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={sheetTransition}
              className="zord-sheet zord-sheet-wide relative w-full max-w-3xl max-h-[88vh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-border/40 pb-nav-safe"
              style={{ background: '#0a0a0a' }}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3 border-b border-border/25" style={{ background: 'rgba(10,10,10,0.99)' }}>
                <div className="vol-mini w-10">
                  {coverImg && <img decoding="async" src={coverImg} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-white line-clamp-1">{seriesName}</p>
                  <p className="text-[10px] font-bold mt-0.5" style={{ color: accentColor }}>
                    <bdi>{t('franchiseFolder.partsCountPlain', { n: partsCount })}{seriesStatus ? ` · ${seriesStatusLabel(seriesStatus, t)}` : ''}</bdi>
                  </p>
                </div>
                <button onClick={() => setOpen(false)} className="p-2 rounded-xl border border-border/30 text-muted-foreground active:scale-95">
                  <X size={15} />
                </button>
              </div>

              <div dir={textDir} className="px-3 pt-3">
                {sections.map(sec => (
                  <div key={sec.bucket} className="mb-3">
                    <p className="text-[10px] font-black mb-1.5" style={{ color: accentColor }}>{sec.label}</p>
                    <div dir={textDir} className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {sec.items.map((item, i) => (
                        <SelectableItemCard
                          key={item.id}
                          item={item}
                          index={i}
                          section={item.section || section}
                          isFav={!!favorites?.some(f => f.originalId === `mal_${item.malId}` && f.type === (item.section || section))}
                          onClick={() => handlePartClick(item)}
                          onFavorite={() => onFavorite?.(item)}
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
