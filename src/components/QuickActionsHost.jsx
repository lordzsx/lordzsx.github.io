import { askFranchise } from '@/lib/franchiseSync';
import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Heart, Trash2, ArrowLeft, Info } from 'lucide-react';
import { getSection, addItem, updateItem, deleteItem, toggleFavorite, getFavorites, useLibraryVersion } from '../lib/storage';
import { isAdultWork } from '../lib/contentFilter';
import { getBestImage } from '../lib/imageUtils';
import { getDisplayTitle } from '../lib/titleSystem';
import { isNotStarted, getDisplayStatus, UPCOMING_LABEL } from '../lib/smartStatus';
import { useLang } from '../lib/i18n';
import { detailPathFor } from '../lib/workId';

const ANIME_STATUSES = ['يشاهد حالياً', 'مكتمل', 'مشاهدة لاحقاً', 'معلّق', 'متروك'];
const MANGA_STATUSES = ['يقرأ حالياً', 'مكتمل', 'قراءة لاحقاً', 'معلّق', 'متروك'];

// Status value is the internal matching/storage key (never translate); this
// only maps it to a display label.
function statusLabel(status, t) {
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

function genreText(rawItem) {
  const list = [
    rawItem.genre,
    ...(rawItem.genres || []),
    ...(rawItem.explicit_genres || []),
    ...(rawItem.themes || []),
  ].filter(Boolean);
  return [...new Set(list.map(g => typeof g === 'string' ? g : (g.name || g.title || '')).filter(Boolean))].join(', ');
}

function normalizeItem(rawItem, section) {
  const malId = rawItem.malId ? String(rawItem.malId) : String(rawItem.mal_id || '');
  const title = rawItem.title ? getDisplayTitle(rawItem) : (rawItem.title || '');
  const imageUrl = rawItem.imageUrl || getBestImage(rawItem.images);
  const score = rawItem.score ?? null;
  const airingStatus = rawItem.airingStatus || rawItem.status || null;
  const genre = genreText(rawItem);
  const rating = rawItem.rating || rawItem.contentRating || rawItem.content_rating || null;
  return {
    malId, title, imageUrl, score, airingStatus, type: rawItem.type, genre, rating,
    isAdult: rawItem.isAdult === true || rawItem.adult === true || rawItem.nsfw === true || isAdultWork({ ...rawItem, genre, rating }),
  };
}

export default function QuickActionsHost() {
  const { t, dir } = useLang();
  useLibraryVersion();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState(null);
  const [warning, setWarning] = useState('');
  const [tick, setTick] = useState(0);
  const openedAt = useRef(0); // hooks must stay above the early return below

  useEffect(() => {
    const handler = (e) => {
      const { item, section } = e.detail || {};
      if (!item) return;
      setPayload({ item, section });
      openedAt.current = Date.now();
      setOpen(true);
      setWarning('');
    };
    const closer = () => setOpen(false);
    window.addEventListener('zord-quick-actions', handler);
    window.addEventListener('zord-multiselect-start', closer);
    window.addEventListener('zord-multiselect-close', closer);
    return () => {
      window.removeEventListener('zord-quick-actions', handler);
      window.removeEventListener('zord-multiselect-start', closer);
      window.removeEventListener('zord-multiselect-close', closer);
    };
  }, []);

  if (!payload) return null;
  const { item: rawItem, section } = payload;
  const isAnime = section === 'anime';
  const norm = normalizeItem(rawItem, section);
  const libItems = getSection(section);
  const existing = norm.malId ? libItems.find(i => String(i.malId) === norm.malId) : null;
  const inLibrary = !!existing;
  const favId = `mal_${norm.malId}`;
  const isFav = getFavorites().some(f => f.originalId === favId && f.type === section);

  // locked = upcoming (not started) → manual status change disabled
  const locked = isNotStarted(existing || norm);
  const statuses = isAnime ? ANIME_STATUSES : MANGA_STATUSES;
  // Upcoming works may still be saved as "watch/read later" — the card shows
  // «قريباً» automatically and returns to that tab once airing starts.
  const PLAN_STATUSES = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];
  const canPick = (s) => !locked || PLAN_STATUSES.includes(s);

  const close = () => setOpen(false);
  // The finger lift after a long-press lands on the backdrop — ignore it
  const closeFromBackdrop = () => { if (Date.now() - openedAt.current > 600) setOpen(false); };

  const doFavorite = () => {
    toggleFavorite({
      id: favId, title: norm.title, imageUrl: norm.imageUrl, score: norm.score,
      genre: norm.genre, rating: norm.rating, isAdult: norm.isAdult,
    }, section);
    setTick(t => t + 1);
  };

  const doStatus = (status) => {
    if (locked && !PLAN_STATUSES.includes(status)) {
      setWarning(t('quickActionsHost.notStartedWarning'));
      return;
    }
    if (inLibrary && existing) {
      updateItem(section, existing.id, { status });
    } else {
      addItem(section, {
        title: norm.title,
        type: norm.type || (isAnime ? 'تلفاز' : 'مانجا'),
        score: norm.score,
        imageUrl: norm.imageUrl,
        genre: norm.genre || '',
        rating: norm.rating,
        isAdult: norm.isAdult,
        status,
        notes: '',
        episodes: rawItem.episodes || null,
        chapters: rawItem.chapters || null,
        volumes: rawItem.volumes || null,
        malId: norm.malId,
        airingStatus: norm.airingStatus,
        title_english: rawItem.title_english || '',
        title_japanese: rawItem.title_japanese || '',
        synonyms: (rawItem.title_synonyms || []).join(','),
      });
      askFranchise(section, norm.malId, status);
    }
    setTick(t => t + 1);
  };

  const doRemove = () => {
    if (existing) deleteItem(section, existing.id);
    setTick(t => t + 1);
    close();
  };

  const doDetails = () => {
    close();
    if (norm.malId) navigate(detailPathFor(section, norm.malId));
  };

  const display = getDisplayStatus(existing || norm);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={closeFromBackdrop}
            className="fixed inset-0 z-[120] bg-black/70"
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="fixed bottom-0 left-0 right-0 z-[121] rounded-t-3xl border-t border-border/40 pb-nav-safe"
            style={{ background: 'rgba(8,8,8,0.98)', backdropFilter: 'blur(28px)' }}
            dir={dir}
          >
            {/* Header */}
            <div className="flex items-center gap-3 p-4 border-b border-border/20">
              <div className="w-11 h-14 rounded-lg overflow-hidden bg-muted/20 flex-shrink-0">
                {norm.imageUrl
                  ? <img decoding="async" src={norm.imageUrl} alt={norm.title} className="w-full h-full object-cover" />
                  : <div className="w-full h-full flex items-center justify-center text-muted-foreground/30 font-black text-lg">{norm.title?.charAt(0)}</div>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground line-clamp-1">{norm.title}</p>
                {display.label && (
                  <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: display.color }}>
                    {display.label}
                  </span>
                )}
              </div>
              <button onClick={close} className="p-2 text-muted-foreground"><X size={18} /></button>
            </div>

            {/* Warning for locked works */}
            <AnimatePresence>
              {warning && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  className="mx-4 mt-3 rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2"
                  style={{ background: 'rgba(250,204,21,0.12)', border: '1px solid rgba(250,204,21,0.4)', color: '#FACC15' }}
                >
                  <Info size={13} /> {warning}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Statuses */}
            <div className="p-4">
              <p className="text-[11px] text-muted-foreground mb-2 font-bold">{t('quickActionsHost.status')}</p>
              <div className="grid grid-cols-3 gap-2">
                {statuses.map(s => {
                  const active = inLibrary && existing?.status === s;
                  const disabled = !canPick(s);
                  return (
                    <button
                      key={s}
                      onClick={() => doStatus(s)}
                      disabled={disabled}
                      className={`py-2.5 rounded-xl text-[11px] font-bold border transition-all ${
                        disabled
                          ? 'border-white/5 text-white/20 bg-white/[0.02] cursor-not-allowed'
                          : active
                          ? 'text-white'
                          : 'border-border/30 text-muted-foreground bg-white/[0.03] active:scale-95'
                      }`}
                      style={!disabled && active ? { background: '#DC143C', borderColor: '#DC143C' } : {}}
                    >
                      {statusLabel(s, t)}
                    </button>
                  );
                })}
              </div>
              {locked && (
                <p className="text-[10px] text-yellow-400/80 mt-2 text-center">
                  {UPCOMING_LABEL} — {t('quickActionsHost.lockedNote')}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="px-4 pb-4 space-y-2">
              <ActionRow icon={<Heart size={16} className={isFav ? 'text-crimson fill-crimson' : 'text-foreground'} />} label={isFav ? t('quickActionsHost.removeFromFavorites') : t('quickActionsHost.addToFavorites')} onClick={doFavorite} />
              {inLibrary && <ActionRow icon={<Trash2 size={16} className="text-crimson" />} label={t('quickActionsHost.removeFromLibrary')} onClick={doRemove} danger />}
              <ActionRow icon={<ArrowLeft size={16} className="text-primary" />} label={t('quickActionsHost.goToDetails')} onClick={doDetails} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function ActionRow({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-border/20 active:scale-[0.98] transition-all"
    >
      {icon}
      <span className={`text-sm font-bold ${danger ? 'text-crimson' : 'text-foreground'}`}>{label}</span>
    </button>
  );
}