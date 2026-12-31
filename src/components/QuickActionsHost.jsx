import WorkThumb from '@/components/media/WorkThumb';
import { askFranchise } from '@/lib/franchiseSync';
import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { CheckSquare,
  X, Heart, Trash2, Info, PlayCircle, CheckCircle2, Clock3,
  PauseCircle, MinusCircle, Star, ExternalLink,
} from 'lucide-react';
import { startMultiSelect } from '@/lib/multiSelect';
import { getSection, addItem, updateItem, deleteItem, toggleFavorite, getFavorites, useLibraryVersion } from '../lib/storage';
import { isAdultWork } from '../lib/contentFilter';
import { getBestImage } from '../lib/imageUtils';
import { getDisplayTitle } from '../lib/titleSystem';
import { isNotStarted, getDisplayStatus } from '../lib/smartStatus';
import { getRating, openRating } from '@/lib/ratings';
import { useLang } from '../lib/i18n';
import { detailPathFor } from '../lib/workId';
import { normalizeWorkType, typeNameIn } from '../lib/workKind';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

const ANIME_STATUSES = ['يشاهد حالياً', 'مكتمل', 'مشاهدة لاحقاً', 'معلّق', 'متروك'];
const MANGA_STATUSES = ['يقرأ حالياً', 'مكتمل', 'قراءة لاحقاً', 'معلّق', 'متروك'];

const STATUS_META = {
  'يشاهد حالياً': { Icon: PlayCircle, tone: '#22c55e' },
  'يقرأ حالياً': { Icon: PlayCircle, tone: '#22c55e' },
  'مكتمل': { Icon: CheckCircle2, tone: '#DC143C' },
  'مشاهدة لاحقاً': { Icon: Clock3, tone: '#3b82f6' },
  'قراءة لاحقاً': { Icon: Clock3, tone: '#3b82f6' },
  'معلّق': { Icon: PauseCircle, tone: '#f97316' },
  'متروك': { Icon: MinusCircle, tone: '#6b7280' },
};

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
    year: rawItem.year || (rawItem.aired?.from || rawItem.published?.from || '').slice(0, 4),
    isAdult: rawItem.isAdult === true || rawItem.adult === true || rawItem.nsfw === true || isAdultWork({ ...rawItem, genre, rating }),
  };
}

export default function QuickActionsHost() {
  const { t, lang, dir } = useLang();
  useLibraryVersion();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState(null);
  const [warning, setWarning] = useState('');
  const [, setTick] = useState(0);
  const sheetRef = useRef(null);
  const openedAt = useRef(0);

  useBodyScrollLock(open);
  useBackClose(open, () => setOpen(false));

  useEffect(() => {
    const handler = (event) => {
      const { item, section } = event.detail || {};
      if (!item) return;
      setPayload({ item, section });
      openedAt.current = Date.now();
      setOpen(true);
      setWarning('');
    };
    const closer = () => setOpen(false);
    window.addEventListener('zord-quick-actions', handler);
    window.addEventListener('zord-multiselect-start', closer);
    return () => {
      window.removeEventListener('zord-quick-actions', handler);
      window.removeEventListener('zord-multiselect-start', closer);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(sheetRef.current?.querySelectorAll('button:not([disabled])') || []);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const focusTimer = setTimeout(() => sheetRef.current?.querySelector('button:not([disabled])')?.focus(), 80);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!payload) return null;

  const { item: rawItem, section } = payload;
  const isAnime = section === 'anime';
  const norm = normalizeItem(rawItem, section);
  const libItems = getSection(section);
  const existing = norm.malId ? libItems.find(i => String(i.malId) === norm.malId) : null;
  const inLibrary = !!existing;
  const favId = `mal_${norm.malId}`;
  const isFav = getFavorites().some(f => f.originalId === favId && f.type === section);
  const locked = isNotStarted(existing || norm);
  const statuses = isAnime ? ANIME_STATUSES : MANGA_STATUSES;
  const PLAN_STATUSES = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];
  const canPick = (status) => !locked || PLAN_STATUSES.includes(status);
  const display = getDisplayStatus(existing || norm);
  const typeLabel = typeNameIn(normalizeWorkType(norm, isAnime ? 'anime' : 'manga'), lang);

  const close = () => setOpen(false);
  const closeFromBackdrop = () => {
    if (Date.now() - openedAt.current > 450) setOpen(false);
  };

  const doFavorite = () => {
    toggleFavorite({
      id: favId, title: norm.title, imageUrl: norm.imageUrl, score: norm.score,
      genre: norm.genre, rating: norm.rating, isAdult: norm.isAdult,
    }, section);
    setTick(value => value + 1);
  };

  const doStatus = (status) => {
    if (!canPick(status)) {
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
    setWarning('');
    setTick(value => value + 1);
  };

  const doRemove = () => {
    if (existing) deleteItem(section, existing.id);
    setTick(value => value + 1);
    setOpen(false);
  };

  const mine = getRating(section, norm.malId);
  const doRate = () => {
    setOpen(false);
    openRating({ section, id: norm.malId, title: norm.title, image: norm.imageUrl, genres: norm.genre });
  };

  const doDetails = () => {
    setOpen(false);
    if (norm.malId) navigate(detailPathFor(section, norm.malId));
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120]" dir={dir}>
          <motion.button
            type="button"
            aria-label={t('nav.close')}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={closeFromBackdrop}
            className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
          />
          <motion.section
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={norm.title}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/10 bg-[#0b0b0d]/98 shadow-[0_-24px_80px_-24px_rgba(0,0,0,.95)] backdrop-blur-2xl"
            style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 14px)' }}
          >
            <div className="sticky top-0 z-20 bg-[#0b0b0d]/95 px-4 pb-2 pt-2 backdrop-blur-xl">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
              <div className="flex items-start gap-3">
                <div className="h-16 w-11 flex-shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/5">
                  {norm.imageUrl
                    ? <WorkThumb section={section} workId={norm.malId} src={norm.imageUrl} className="h-full w-full object-cover" />
                    : <div className="flex h-full w-full items-center justify-center text-lg font-black text-white/20">{norm.title?.charAt(0)}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <h2 className="min-w-0 flex-1 text-[15px] font-black leading-snug text-white" dir="auto">{norm.title}</h2>
                    <button type="button" onClick={close} aria-label={t('nav.close')}
                      className="-me-1 grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/55 active:scale-90">
                      <X size={17} />
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9.5px] font-bold text-white/45">
                    {typeLabel ? <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-white/65">{typeLabel}</span> : null}
                    {norm.year ? <span>{norm.year}</span> : null}
                    {norm.score ? <span className="inline-flex items-center gap-1 text-yellow-400"><Star size={9} fill="currentColor" />{Number(norm.score).toFixed(1)}</span> : null}
                    {display.label ? <span className="rounded-full px-2 py-0.5 font-black text-white" style={{ background: display.color }}>{display.label}</span> : null}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 pt-1">
              <AnimatePresence initial={false}>
                {warning ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="mb-3 flex items-center gap-2 overflow-hidden rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-[10.5px] font-bold text-yellow-300"
                  >
                    <Info size={13} className="flex-shrink-0" /> {warning}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[10px] font-black uppercase tracking-[0.12em] text-white/35">{t('quickActionsHost.status')}</p>
                {locked ? (
                  <span className="inline-flex items-center gap-1 rounded-full soon-pill px-2 py-0.5 text-[8.5px] font-black">
                    <Clock3 size={9} /> {t('library.status.comingSoon')}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {statuses.map((status) => {
                  const active = inLibrary && existing?.status === status;
                  const disabled = !canPick(status);
                  const meta = STATUS_META[status] || STATUS_META['متروك'];
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => doStatus(status)}
                      disabled={disabled}
                      aria-pressed={active}
                      className={`relative flex min-h-[46px] items-center gap-2.5 rounded-2xl border px-3 text-start transition-all active:scale-[0.98] ${
                        disabled
                          ? 'cursor-not-allowed border-white/[0.04] bg-white/[0.015] text-white/20'
                          : active
                          ? 'border-white/15 bg-white/[0.08] text-white'
                          : 'border-white/[0.07] bg-white/[0.035] text-white/70 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-lg" style={{ background: `${meta.tone}${disabled ? '14' : '24'}`, color: disabled ? undefined : meta.tone }}>
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1 text-[11px] font-black">{statusLabel(status, t)}</span>
                      {active ? <CheckCircle2 size={14} className="flex-shrink-0" style={{ color: meta.tone }} /> : null}
                    </button>
                  );
                })}
              </div>

              {locked ? (
                <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-sky-300/15 bg-sky-400/[0.06] px-3 py-2 text-[9.5px] leading-relaxed text-sky-100/70">
                  <Info size={12} className="mt-0.5 flex-shrink-0 text-sky-300/80" />
                  <span>{t('quickActionsHost.notStartedWarning')}</span>
                </div>
              ) : null}

              <div className="my-3 h-px bg-white/[0.06]" />

              <div className="grid grid-cols-2 gap-2">
                <ActionRow
                  icon={<Heart size={16} className={isFav ? 'text-crimson' : 'text-white/65'} fill={isFav ? 'currentColor' : 'none'} />}
                  label={isFav ? t('quickActionsHost.removeFromFavorites') : t('quickActionsHost.addToFavorites')}
                  onClick={doFavorite}
                />
                {!locked ? (
                  <ActionRow
                    icon={<Star size={16} className={mine?.s ? 'text-primary' : 'text-white/65'} fill={mine?.s ? 'currentColor' : 'none'} />}
                    label={mine?.s ? `${t('rating.yours')}: ${mine.s}` : t('rating.rate')}
                    onClick={doRate}
                  />
                ) : null}
                <div className={locked ? '' : 'col-span-2 grid'}><ActionRow icon={<ExternalLink size={16} className="text-primary" />} label={t('quickActionsHost.goToDetails')} onClick={doDetails} /></div>
              </div>

              <button
                type="button"
                onClick={() => { setOpen(false); startMultiSelect(rawItem, section); }}
                className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 text-[11.5px] font-black text-white/75 transition-all active:scale-[0.99]"
              >
                <CheckSquare size={15} className="text-primary" /> {t('multiSelectBar.selectSeveral')}
              </button>

              {inLibrary ? (
                <button
                  type="button"
                  onClick={doRemove}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-crimson/20 bg-crimson/[0.06] px-4 py-3 text-[11.5px] font-black text-crimson transition-all active:scale-[0.99]"
                >
                  <Trash2 size={15} /> {t('quickActionsHost.removeFromLibrary')}
                </button>
              ) : null}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function ActionRow({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[46px] w-full items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-3 text-start text-[11px] font-black text-white/75 transition-all active:scale-[0.98]"
    >
      {icon}
      <span className="min-w-0 flex-1">{label}</span>
    </button>
  );
}
