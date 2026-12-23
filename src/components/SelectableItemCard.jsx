import { useState } from 'react';
import { Heart, CheckCircle2 } from 'lucide-react';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { startMultiSelect } from '../lib/multiSelect';
import { getDisplayStatus } from '../lib/smartStatus';
import { resolveWorkStatus } from '../lib/workStatus';
import { useLang } from '../lib/i18n';
import { detailPathFor, workIdFor } from '../lib/workId';
import { normalizeWorkType, typeLabelAr } from '../lib/workKind';

const LIBRARY_STATUS_KEYS = {
  'يشاهد حالياً': 'library.status.watching',
  'يقرأ حالياً': 'library.status.reading',
  'مكتمل': 'library.status.completed',
  'مشاهدة لاحقاً': 'library.status.planToWatch',
  'قراءة لاحقاً': 'library.status.planToRead',
  'معلّق': 'library.status.onHold',
  'متروك': 'library.status.dropped',
  'قريباً': 'library.status.comingSoon',
};

const PUBLICATION_TONES = {
  ONGOING: '#5eead4', FINISHED: '#d4d4d8', UPCOMING: '#7dd3fc',
  ON_HIATUS: '#fcd34d', CANCELLED: '#fda4af',
};

export default function SelectableItemCard({
  item, index = 0, isFav, onClick, onFavorite, onDelete,
  selectionMode, selected, onSelect, onLongPress,
  section = 'anime',
}) {
  const { t, dir } = useLang();
  const [imgError, setImgError] = useState(false);
  const display = getDisplayStatus(item);
  const publication = resolveWorkStatus({
    type: section === 'manga' ? 'manga' : 'anime',
    item,
  });
  const statusColor = display.color || '#6b7280';
  const statusLabel = display.label
    ? t(LIBRARY_STATUS_KEYS[display.label] || display.label)
    : t('library.status.all');
  const publicationText = publication ? t(publication.labelKey) : '';
  const publicationLabel = publicationText && publicationText !== statusLabel ? publicationText : '';
  const publicationTone = publication && publicationLabel ? (PUBLICATION_TONES[publication.code] || '#d4d4d8') : '';
  const typeLabel = section === 'manga' ? typeLabelAr(item) : normalizeWorkType(item, 'anime');

  const lp = useLongPress(
    () => { if (!selectionMode) openQuickActions(item, section); },
    450,
    () => { if (selectionMode) return; if (onLongPress) { window.dispatchEvent(new CustomEvent('zord-multiselect-close')); onLongPress(item); } else startMultiSelect(item, section); },
  );

  const menuWorkId = workIdFor(item);
  const detailPath = menuWorkId ? detailPathFor(section, menuWorkId) : null;
  const openInNewTab = () => { if (detailPath) window.open(detailPath, '_blank', 'noopener,noreferrer'); };
  const handleClick = (e) => {
    if (selectionMode) onSelect?.(item.id, false);
    else if ((e?.metaKey || e?.ctrlKey) && detailPath) { e.preventDefault(); openInNewTab(); }
    else onClick?.();
  };

  return (
    <div
      onClick={lp.wrapClick(handleClick)}
      onPointerDown={lp.onPointerDown}
      onPointerMove={(e) => { if (e.buttons === 1) lp.onPointerLeave(); }}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      onAuxClick={(e) => {
        if (e.button !== 1 || selectionMode || !detailPath) return;
        e.preventDefault();
        openInNewTab();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (selectionMode) return;
        window.dispatchEvent(new CustomEvent('zord-context-menu', {
          detail: { item, section, path: detailPath, x: e.clientX, y: e.clientY },
        }));
      }}
      dir={dir}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') handleClick(e); }}
      className={`group relative flex h-full cursor-pointer select-none flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-card transition-all duration-300 hover:-translate-y-1 hover:border-white/20 ${
        selected ? 'ring-2 ring-primary/45' : ''
      } ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={{
        borderColor: selected ? 'rgb(var(--neon-rgb))' : statusColor,
        boxShadow: selected
          ? '0 0 0 1px rgb(var(--neon-rgb) / .55)'
          : `0 0 0 1px ${statusColor}66, 0 12px 28px -20px ${statusColor}`,
        ...(index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : {}),
      }}
    >
      {selectionMode && (
        <div className={`absolute inset-0 z-30 transition-all ${selected ? 'bg-primary/20' : 'bg-black/0'}`}>
          <div className={`absolute start-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${
            selected ? 'border-primary bg-primary' : 'border-white/50 bg-black/30'
          }`}>
            {selected && <CheckCircle2 size={14} className="text-black" fill="currentColor" />}
          </div>
        </div>
      )}

      <div className="relative aspect-[2/3] overflow-hidden bg-muted/20">
        {item.imageUrl && !imgError ? (
          <>
            <img
              decoding="async" src={item.imageUrl} alt="" aria-hidden="true" loading="lazy"
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
            />
            <img
              decoding="async" src={item.imageUrl} alt={item.title} loading="lazy"
              className="relative h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.02]"
              onError={() => setImgError(true)}
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-3xl font-bold text-muted-foreground/20">{item.title?.charAt(0)}</span>
          </div>
        )}

        {/* The library state is flush to the cover corner: colour only, no gap. */}
        <span className="absolute start-0 top-0 z-20 max-w-[62%] truncate rounded-none rounded-be-lg px-2 py-1 text-[8.5px] font-black leading-none text-white"
          style={{ background: statusColor, boxShadow: `0 7px 18px -10px ${statusColor}` }}>
          {statusLabel}
        </span>

        {publicationLabel && (
          <span className="absolute end-1.5 top-1.5 z-20 max-w-[36%] truncate text-[8.5px] font-black leading-none zord-cover-label"
            style={{ color: publicationTone }}>
            {publicationLabel}
          </span>
        )}

        {onFavorite && !selectionMode && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFavorite(); }}
            aria-label={t('animeDetail.aria.favorite')}
            aria-pressed={!!isFav}
            className="absolute end-0 top-5 z-20 grid h-9 w-9 place-items-center text-white/70 drop-shadow-[0_1px_4px_rgba(0,0,0,.95)] transition-transform active:scale-90"
          >
            <Heart size={14} className={isFav ? 'fill-crimson text-crimson' : 'text-white/70'} />
          </button>
        )}

        {typeLabel ? (
          <span className="absolute start-1.5 top-7 z-20 max-w-[62%] truncate rounded-md bg-black/55 px-1.5 py-0.5 text-[8.5px] font-black text-yellow-300 backdrop-blur-sm">
            {typeLabel}
          </span>
        ) : null}

        {/* Keep the artwork itself nearly clean: rating only. */}
        <div className="absolute inset-x-2 bottom-2 z-20 flex items-end justify-between gap-1">
          {item.score ? (
            <span className="flex items-center gap-1 text-[9.5px] font-black text-yellow-400 zord-cover-label">
              ★ <span>{Number(item.score) ? Number(item.score).toFixed(1) : item.score}</span>
            </span>
          ) : <span />}
        </div>
      </div>

      <div
        className="relative flex min-h-[58px] flex-col justify-center border-t px-2.5 py-2"
        style={{
          borderTopColor: `${statusColor}99`,
          background: `linear-gradient(180deg, ${statusColor}0d, ${statusColor}1f)`,
        }}
      >
        <h3 className="zord-title line-clamp-2 text-[11px] font-bold leading-tight text-white" dir="auto">{item.title}</h3>
        {(item.episodes || item.chapters) ? (
          <p className="zord-title mt-0.5 truncate text-[9.5px] font-bold text-muted-foreground/65" dir="ltr">
            {item.episodes ? `${item.episodes} EP` : `${item.chapters} CH`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
